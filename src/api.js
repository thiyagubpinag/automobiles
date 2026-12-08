import { Capacitor } from '@capacitor/core';
import {
  SCHEMA, SQL, UID_INDEX, ADD_UID_COLUMN, SET_UID,
  validateEntry, validateEntryEdit, validateProduct, parseBackup, planRestore, restoreProducts, newUid, uidBackfill,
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
  products: () => http('/api/products'),
  addProduct: (p) =>
    http('/api/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }),
  updateProduct: (id, p) =>
    http(`/api/products/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }),
  itemEntries: (name) => http(`/api/item-entries?name=${encodeURIComponent(name)}`),
  updateEntry: (id, e) =>
    http(`/api/entries/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) }),
  removeProduct: (id) => http(`/api/products/${id}`, { method: 'DELETE' }),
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
  await db.run(SQL.backfillProducts); // item list: names used by older entries
}

async function query(sql, params) {
  const db = await getDb();
  return (await db.query(sql, params)).values ?? [];
}

// Automatic backup file = a JSON copy of every entry; manual backup = the same data as an Excel file
async function snapshotRows() {
  const entries = await query('SELECT * FROM entries ORDER BY id');
  const products = await query('SELECT name, opening_qty FROM products ORDER BY id');
  return { entries, products };
}

async function writeBackup(path, directory) {
  const { Filesystem, Encoding } = await import('@capacitor/filesystem');
  const { entries, products } = await snapshotRows();
  const json = JSON.stringify({ app: 'shop-revenue', exported_at: new Date().toISOString(), entries, products }, null, 2);
  return Filesystem.writeFile({ path, data: json, directory, encoding: Encoding.UTF8, recursive: true });
}

async function writeExcelBackup(path, directory) {
  const { Filesystem } = await import('@capacitor/filesystem');
  const { toXlsxBase64 } = await import('./excel.js');
  const { entries, products } = await snapshotRows();
  return Filesystem.writeFile({ path, data: await toXlsxBase64(entries, products), directory, recursive: true }); // no encoding = binary (base64 in)
}

// Deletes the oldest backup files so the folder cannot grow forever: keeps `keep` newest files that start with `prefix`
async function prune(prefix, keep) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { files } = await Filesystem.readdir({ path: 'backups', directory: Directory.Data });
  const names = files.map((f) => f.name ?? f).filter((n) => n.startsWith(prefix) && /\.(json|xlsx)$/.test(n)).sort();
  for (const n of names.slice(0, -keep)) await Filesystem.deleteFile({ path: `backups/${n}`, directory: Directory.Data });
}

// One file per day inside the app's private storage, refreshed after every add/delete (last 7 days kept)
async function autoBackup() {
  try {
    const { Directory } = await import('@capacitor/filesystem');
    await writeBackup(`backups/auto-${dayStamp(new Date())}.json`, Directory.Data);
    await prune('auto-', 7);
  } catch (err) {
    console.error('Automatic backup failed', err);
  }
}

const nativeApi = {
  entries: (from, to) => query(SQL.list, [from, to]),
  daily: (from, to) => query(SQL.daily, [from, to]),
  items: (from, to) => query(SQL.items, [from, to]),
  itemNames: async () => (await query(SQL.itemNames)).map((r) => r.name),
  products: () => query(SQL.stock),
  async addProduct(p) {
    const v = validateProduct(p);
    if (v.error) throw new Error(v.error);
    const db = await getDb();
    await db.run(SQL.addProduct, v.params); // throws if the name already exists
    await autoBackup();
  },
  async updateProduct(id, p) {
    const v = validateProduct(p);
    if (v.error) throw new Error(v.error);
    const old = (await query(SQL.productName, [Number(id)]))[0];
    if (!old) return;
    const db = await getDb();
    await db.executeSet([
      { statement: SQL.updateProduct, values: [...v.params, Number(id)] }, // fails if the new name is taken
      { statement: SQL.renameEntries, values: [v.params[0], old.name] },
    ]);
    await autoBackup();
  },
  async removeProduct(id) {
    const old = (await query(SQL.productName, [Number(id)]))[0];
    if (!old) return;
    const db = await getDb();
    await db.executeSet([
      { statement: SQL.clearItem, values: [old.name] },
      { statement: SQL.removeProduct, values: [Number(id)] },
    ]);
    await autoBackup();
  },
  itemEntries: (name) => query(SQL.itemEntries, [name]),
  async updateEntry(id, e) {
    const v = validateEntryEdit(e);
    if (v.error) throw new Error(v.error);
    const db = await getDb();
    await db.run(SQL.updateEntry, [...v.params, Number(id)]);
    await autoBackup();
  },
  async add(entry) {
    const v = validateEntry(entry);
    if (v.error) throw new Error(v.error);
    const db = await getDb();
    const res = await db.run(SQL.insert, [...v.params, newUid()]);
    if (v.params[7]) await db.run(SQL.ensureProduct, [v.params[7]]); // new item names join the item list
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
    const items = restoreProducts(parsed.products, plan.rows);
    const set = [
      ...plan.rows.map((values) => ({ statement: SQL.insertRestore, values })),
      ...items.map((values) => ({ statement: SQL.restoreProduct, values })),
    ];
    if (set.length) {
      const db = await getDb();
      await db.executeSet(set); // one transaction
      await autoBackup();
    }
    return { added: plan.rows.length, skipped: plan.skipped, invalid: plan.invalid };
  },
  // Saves a dated Excel file and opens the Android share sheet (Drive, WhatsApp, Files, e-mail …)
  async backup() {
    const d = new Date();
    const name = `backup-${dayStamp(d)}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}.xlsx`;
    const { Directory } = await import('@capacitor/filesystem');
    await writeExcelBackup(`backups/${name}`, Directory.Data);
    await prune('backup-', 10).catch(() => {}); // keep the last 10 manual backups inside the app
    const { uri } = await writeExcelBackup(name, Directory.Cache);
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
