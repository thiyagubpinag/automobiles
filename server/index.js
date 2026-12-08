import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const backupDir = path.join(dataDir, 'backups');
fs.mkdirSync(backupDir, { recursive: true });

// The whole database is this one file. Copy it to back up your data.
const dbFile = path.join(dataDir, 'shop.db');
const db = new DatabaseSync(dbFile);
db.exec(`
  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,                       -- YYYY-MM-DD
    kind TEXT NOT NULL CHECK (kind IN ('income','expense')),
    category TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    vehicle TEXT NOT NULL DEFAULT '',
    payment TEXT NOT NULL DEFAULT 'cash',
    amount REAL NOT NULL CHECK (amount > 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(date);
`);

// Add item name / quantity columns to databases created before this feature existed
const cols = db.prepare('PRAGMA table_info(entries)').all().map((c) => c.name);
if (!cols.includes('item')) db.exec("ALTER TABLE entries ADD COLUMN item TEXT NOT NULL DEFAULT ''");
if (!cols.includes('quantity')) db.exec('ALTER TABLE entries ADD COLUMN quantity REAL NOT NULL DEFAULT 0');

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
  } catch (err) {
    console.error('Automatic backup failed:', err.message);
  }
}
autoBackup();

const app = express();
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

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);

// List entries between ?from= and ?to= (inclusive)
app.get('/api/entries', (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'from/to must be YYYY-MM-DD' });
  const rows = db
    .prepare('SELECT * FROM entries WHERE date BETWEEN ? AND ? ORDER BY date DESC, id DESC')
    .all(from, to);
  res.json(rows);
});

app.post('/api/entries', (req, res) => {
  const { date, kind, category, description = '', vehicle = '', payment = 'cash', amount, item = '', quantity = 0 } = req.body;
  const amt = Number(amount);
  const qty = Number(quantity) || 0;
  if (qty < 0) return res.status(400).json({ error: 'Quantity cannot be negative' });
  if (!isDate(date)) return res.status(400).json({ error: 'Invalid date' });
  if (!['income', 'expense'].includes(kind)) return res.status(400).json({ error: 'Invalid type' });
  if (!category) return res.status(400).json({ error: 'Category required' });
  if (!(amt > 0)) return res.status(400).json({ error: 'Amount must be more than 0' });
  const info = db
    .prepare('INSERT INTO entries (date, kind, category, description, vehicle, payment, amount, item, quantity) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(date, kind, category, description, vehicle, payment, amt, String(item).trim(), qty);
  autoBackup();
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

// Item names used before (for suggestions while typing)
app.get('/api/item-names', (_req, res) => {
  const rows = db.prepare("SELECT item FROM entries WHERE item <> '' GROUP BY item COLLATE NOCASE ORDER BY item COLLATE NOCASE").all();
  res.json(rows.map((r) => r.item));
});

// Per-item totals between ?from= and ?to=: quantity sold / bought and money
app.get('/api/items', (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'from/to must be YYYY-MM-DD' });
  const rows = db
    .prepare(
      `SELECT item,
              COALESCE(SUM(CASE WHEN kind='income'  THEN quantity END),0) AS sold_qty,
              COALESCE(SUM(CASE WHEN kind='income'  THEN amount   END),0) AS sold_amount,
              COALESCE(SUM(CASE WHEN kind='expense' THEN quantity END),0) AS bought_qty,
              COALESCE(SUM(CASE WHEN kind='expense' THEN amount   END),0) AS bought_amount
       FROM entries WHERE item <> '' AND date BETWEEN ? AND ?
       GROUP BY item COLLATE NOCASE ORDER BY item COLLATE NOCASE`
    )
    .all(from, to);
  res.json(rows);
});

app.delete('/api/entries/:id', (req, res) => {
  db.prepare('DELETE FROM entries WHERE id = ?').run(Number(req.params.id));
  autoBackup();
  res.status(204).end();
});

// Totals per day between ?from= and ?to=
app.get('/api/daily', (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'from/to must be YYYY-MM-DD' });
  const rows = db
    .prepare(
      `SELECT date,
              COALESCE(SUM(CASE WHEN kind='income'  THEN amount END),0) AS income,
              COALESCE(SUM(CASE WHEN kind='expense' THEN amount END),0) AS expense
       FROM entries WHERE date BETWEEN ? AND ? GROUP BY date ORDER BY date`
    )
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
