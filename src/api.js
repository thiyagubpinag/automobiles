import { Capacitor } from '@capacitor/core';
import {
  SCHEMA, SQL, UID_INDEX, ADD_UID_COLUMN, SET_UID,
  validateEntry, parseBackup, planRestore, newUid, uidBackfill,
} from '../shared/queries.js';

// One API for the whole UI.
//  - In a browser (desktop):  talks to the local Node server (server/index.js).
//  - In the Android app:      reads/writes a SQLite database stored on the phone itself.

export const isNative = Capacitor.isNativePlatform();

const p2 = (n) => String(n).padStart(2, '0');
const dayStamp = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/* ------------------------------------------------------------------ desktop */

async function http(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.status === 204 ? null : res.json();
}

const webApi = {
  entries: (from, to) => http(`/api/entries?from=${from}&to=${to}`),
  daily: (from, to) => http(`/api/daily?from=${from}&to=${to}`),
  items: (from, to) => http(`/api/items?from=${from}&to=${to}`),
  itemNames: () => http('/api/item-names'),
  add: (entry) =>
    http('/api/entries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) }),
  remove: (id) => http(`/api/entries/${id}`, { method: 'DELETE' }),
  // text = contents of a backup .json file -> { added, skipped, invalid }
  restore: (text) => http('/api/restore', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: text }),
  async backup() {
    const { name } = await http('/api/backup', { method: 'POST' });
    // also download a copy, e.g. to save on a USB drive
    const a = document.createElement('a');
    a.href = `/api/backup/${name}`;
    a.click();
    return name;
  },
};

/* ------------------------------------------------------------------ android */

let dbPromise;
function getDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite');
      const sqlite = new SQLiteConnection(CapacitorSQLite);
      const exists = (await sqlite.isConnection('shop', false)).result;
      const db = exists
        ? await sqlite.retrieveConnection('shop', false)
        : await sqlite.createConnection('shop', false, 'no-encryption', 1, false);
      await db.open();
      await db.execute(SCHEMA);
      await migrateUid(db);
      return db;
    })().catch((err) => {
      dbPromise = undefined; // try again next time
      throw err;
    });
  }
  return dbPromise;
}

// Same upgrade as the desktop server: every entry gets a permanent unique ID
async function migrateUid(db) {
  try {
    await db.query('SELECT uid FROM entries LIMIT 1');
  } catch {
    await db.execute(ADD_UID_COLUMN); // database made before IDs existed
  }
  const rows = (await db.query('SELECT * FROM entries ORDER BY id')).values ?? [];
  const fill = uidBackfill(rows);
  if (fill.length) await db.executeSet(fill.map((values) => ({ statement: SET_UID, values })));
  await db.execute(UID_INDEX);
}

async function query(sql, params) {
  const db = await getDb();
  return (await db.query(sql, params)).values ?? [];
}

// Backup file = a JSON copy of every entry
async function snapshot() {
  const rows = await query('SELECT * FROM entries ORDER BY id');
  return JSON.stringify({ app: 'shop-revenue', exported_at: new Date().toISOString(), entries: rows }, null, 2);
}

async function writeBackup(path, directory) {
  const { Filesystem, Encoding } = await import('@capacitor/filesystem');
  return Filesystem.writeFile({ path, data: await snapshot(), directory, encoding: Encoding.UTF8, recursive: true });
}

// One file per day inside the app's private storage, refreshed after every add/delete
async function autoBackup() {
  try {
    const { Directory } = await import('@capacitor/filesystem');
    await writeBackup(`backups/auto-${dayStamp(new Date())}.json`, Directory.Data);
  } catch (err) {
    console.error('Automatic backup failed', err);
  }
}

const nativeApi = {
  entries: (from, to) => query(SQL.list, [from, to]),
  daily: (from, to) => query(SQL.daily, [from, to]),
  items: (from, to) => query(SQL.items, [from, to]),
  itemNames: async () => (await query(SQL.itemNames)).map((r) => r.item),
  async add(entry) {
    const v = validateEntry(entry);
    if (v.error) throw new Error(v.error);
    const db = await getDb();
    const res = await db.run(SQL.insert, [...v.params, newUid()]);
    await autoBackup();
    return { id: res.changes?.lastId };
  },
  async remove(id) {
    const db = await getDb();
    await db.run(SQL.remove, [Number(id)]);
    await autoBackup();
  },
  async restore(text) {
    const parsed = parseBackup(text);
    if (parsed.error) throw new Error(parsed.error);
    const plan = planRestore(await query('SELECT * FROM entries'), parsed.entries);
    if (plan.rows.length) {
      const db = await getDb();
      await db.executeSet(plan.rows.map((values) => ({ statement: SQL.insertRestore, values }))); // one transaction
      await autoBackup();
    }
    return { added: plan.rows.length, skipped: plan.skipped, invalid: plan.invalid };
  },
  // Saves a dated backup file and opens the Android share sheet (Drive, WhatsApp, Files, e-mail …)
  async backup() {
    const d = new Date();
    const name = `backup-${dayStamp(d)}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}.json`;
    const { Directory } = await import('@capacitor/filesystem');
    await writeBackup(`backups/${name}`, Directory.Data);
    const { uri } = await writeBackup(name, Directory.Cache);
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: name, files: [uri], dialogTitle: name });
    } catch {
      // the user closed the share sheet – the backup file is still saved inside the app
    }
    return name;
  },
};

export const api = isNative ? nativeApi : webApi;
