import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA, SQL, UID_INDEX, ADD_UID_COLUMN, SET_UID,
  isDate, validateEntry, validateEntryEdit, validateProduct, parseBackup, planRestore, restoreProducts, newUid, uidBackfill,
} from '../shared/queries.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const backupDir = path.join(dataDir, 'backups');
fs.mkdirSync(backupDir, { recursive: true });

// The whole database is this one file. Copy it to back up your data.
const dbFile = path.join(dataDir, 'shop.db');
const db = new DatabaseSync(dbFile);
db.exec(SCHEMA);

// Add item name / quantity columns to databases created before this feature existed
const cols = db.prepare('PRAGMA table_info(entries)').all().map((c) => c.name);
if (!cols.includes('item')) db.exec("ALTER TABLE entries ADD COLUMN item TEXT NOT NULL DEFAULT ''");
if (!cols.includes('quantity')) db.exec('ALTER TABLE entries ADD COLUMN quantity REAL NOT NULL DEFAULT 0');

// Give every entry a permanent unique ID (old entries get one now), then make it unique
if (!cols.includes('uid')) db.exec(ADD_UID_COLUMN);
{
  const fill = uidBackfill(db.prepare('SELECT * FROM entries ORDER BY id').all());
  if (fill.length) {
    const setUid = db.prepare(SET_UID);
    db.exec('BEGIN');
    for (const [uid, id] of fill) setUid.run(uid, id);
    db.exec('COMMIT');
  }
}
db.exec(UID_INDEX);

// Item list: add every item name that older entries already used
db.exec(SQL.backfillProducts);

// Backups: consistent copies of the database made with SQLite's VACUUM INTO.
const p2 = (n) => String(n).padStart(2, '0');
function backup(name) {
  const file = path.join(backupDir, name);
  fs.rmSync(file, { force: true });
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return name;
}
// Automatic: one file per day, refreshed after every add/delete, so the latest data is always saved.
function autoBackup() {
  const d = new Date();
  try {
    backup(`auto-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}.db`);
    // keep only the 14 newest automatic backups (manual "Backup now" files are never deleted)
    const autos = fs.readdirSync(backupDir).filter((n) => /^auto-[\d-]+\.db$/.test(n)).sort();
    for (const n of autos.slice(0, -14)) fs.rmSync(path.join(backupDir, n), { force: true });
  } catch (err) {
    console.error('Automatic backup failed:', err.message);
  }
}
autoBackup();

const app = express();

// Restore: body is the text of a backup .json file. Adds missing entries, skips ones already stored.
app.post('/api/restore', express.text({ type: '*/*', limit: '50mb' }), (req, res) => {
  const parsed = parseBackup(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const plan = planRestore(db.prepare('SELECT * FROM entries').all(), parsed.entries);
  db.exec('BEGIN');
  try {
    const insert = db.prepare(SQL.insertRestore);
    for (const row of plan.rows) insert.run(...row);
    const addProduct = db.prepare(SQL.restoreProduct);
    for (const p of restoreProducts(parsed.products, plan.rows)) addProduct.run(...p);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Restore failed: ' + err.message });
  }
  autoBackup();
  res.json({ added: plan.rows.length, skipped: plan.skipped, invalid: plan.invalid });
});

app.use(express.json());

// Manual "Backup now": a new timestamped file that is never overwritten
app.post('/api/backup', (_req, res) => {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}`;
  try {
    res.status(201).json({ name: backup(`backup-${stamp}.db`) });
  } catch (err) {
    res.status(500).json({ error: 'Backup failed: ' + err.message });
  }
});

// Download a backup file (so it can be copied to a USB drive / other computer)
app.get('/api/backup/:name', (req, res) => {
  if (!/^(backup|auto)-[\d_-]+\.db$/.test(req.params.name)) return res.status(400).end();
  const file = path.join(backupDir, req.params.name);
  if (!fs.existsSync(file)) return res.status(404).end();
  res.download(file);
});

// List entries between ?from= and ?to= (inclusive)
app.get('/api/entries', (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'from/to must be YYYY-MM-DD' });
  const rows = db
    .prepare(SQL.list)
    .all(from, to);
  res.json(rows);
});

app.post('/api/entries', (req, res) => {
  const v = validateEntry(req.body);
  if (v.error) return res.status(400).json({ error: v.error });
  const info = db.prepare(SQL.insert).run(...v.params, newUid());
  if (v.params[7]) db.prepare(SQL.ensureProduct).run(v.params[7]); // new item names join the item list
  autoBackup();
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

// Item names in the item list (for suggestions while typing)
app.get('/api/item-names', (_req, res) => {
  const rows = db.prepare(SQL.itemNames).all();
  res.json(rows.map((r) => r.name));
});

// Item list with stock: opening stock, bought, sold (all time)
app.get('/api/products', (_req, res) => {
  res.json(db.prepare(SQL.stock).all());
});

app.post('/api/products', (req, res) => {
  const v = validateProduct(req.body);
  if (v.error) return res.status(400).json({ error: v.error });
  try {
    const info = db.prepare(SQL.addProduct).run(...v.params);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Item already exists' });
  }
});

// Edit an item: new name and/or opening stock. Entries that used the old name follow the new one.
app.put('/api/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const v = validateProduct(req.body);
  if (v.error) return res.status(400).json({ error: v.error });
  const old = db.prepare(SQL.productName).get(id);
  if (!old) return res.status(404).end();
  db.exec('BEGIN');
  try {
    db.prepare(SQL.updateProduct).run(...v.params, id);
    db.prepare(SQL.renameEntries).run(v.params[0], old.name);
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    return res.status(409).json({ error: 'Item already exists' });
  }
  autoBackup();
  res.status(204).end();
});

// Delete an item. Its entries stay (money totals unchanged) but are no longer linked to an item.
app.delete('/api/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const old = db.prepare(SQL.productName).get(id);
  if (!old) return res.status(204).end();
  db.exec('BEGIN');
  try {
    db.prepare(SQL.clearItem).run(old.name);
    db.prepare(SQL.removeProduct).run(id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: err.message });
  }
  autoBackup();
  res.status(204).end();
});

// Every purchase / sale of one item (?name=)
app.get('/api/item-entries', (req, res) => {
  res.json(db.prepare(SQL.itemEntries).all(String(req.query.name || '')));
});

// Change the date / quantity / amount of an existing entry
app.put('/api/entries/:id', (req, res) => {
  const v = validateEntryEdit(req.body);
  if (v.error) return res.status(400).json({ error: v.error });
  db.prepare(SQL.updateEntry).run(...v.params, Number(req.params.id));
  autoBackup();
  res.status(204).end();
});

// Per-item totals between ?from= and ?to=: quantity sold / bought and money
app.get('/api/items', (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'from/to must be YYYY-MM-DD' });
  const rows = db
    .prepare(SQL.items)
    .all(from, to);
  res.json(rows);
});

app.delete('/api/entries/:id', (req, res) => {
  db.prepare(SQL.remove).run(Number(req.params.id));
  autoBackup();
  res.status(204).end();
});

// Totals per day between ?from= and ?to=
app.get('/api/daily', (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'from/to must be YYYY-MM-DD' });
  const rows = db
    .prepare(SQL.daily)
    .all(from, to);
  res.json(rows);
});

// Serve the built website when running `npm start`
const dist = path.join(root, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`Shop app running. Database file: ${dbFile}\nAPI on http://localhost:${port}`));
