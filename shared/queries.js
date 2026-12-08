// SQL and validation shared by the desktop server (server/index.js) and the Android app (src/api.js),
// so both always behave the same way.

// dates are stored as text YYYY-MM-DD.
// `products` is the item list: names shown in the item box, with the stock the shop already had at the start.
// (No SQL comments inside SCHEMA: the Android SQLite plugin splits it into statements itself.)
export const SCHEMA = `
  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('income','expense')),
    category TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    vehicle TEXT NOT NULL DEFAULT '',
    payment TEXT NOT NULL DEFAULT 'cash',
    amount REAL NOT NULL CHECK (amount > 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    item TEXT NOT NULL DEFAULT '',
    quantity REAL NOT NULL DEFAULT 0,
    uid TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(date);

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    opening_qty REAL NOT NULL DEFAULT 0 CHECK (opening_qty >= 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`;

// Every entry has a permanent unique ID (uid) that never changes and is stored in backups.
// Old databases get the column first, then uidBackfill() fills in the old rows, then the unique index is made.
export const UID_INDEX = 'CREATE UNIQUE INDEX IF NOT EXISTS idx_entries_uid ON entries(uid)';
export const ADD_UID_COLUMN = 'ALTER TABLE entries ADD COLUMN uid TEXT';
export const SET_UID = 'UPDATE entries SET uid = ? WHERE id = ?';

export const SQL = {
  list: 'SELECT * FROM entries WHERE date BETWEEN ? AND ? ORDER BY date DESC, id DESC',
  insert:
    'INSERT INTO entries (date, kind, category, description, vehicle, payment, amount, item, quantity, uid) VALUES (?,?,?,?,?,?,?,?,?,?)',
  insertRestore:
    'INSERT INTO entries (date, kind, category, description, vehicle, payment, amount, item, quantity, created_at, uid) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
  remove: 'DELETE FROM entries WHERE id = ?',
  itemNames: 'SELECT name FROM products ORDER BY name COLLATE NOCASE',
  // every item in the list with its totals over ALL entries; in stock = opening_qty + bought_qty - sold_qty
  stock: `SELECT p.id, p.name, p.opening_qty,
                 COALESCE(SUM(CASE WHEN e.kind='expense' THEN e.quantity END),0) AS bought_qty,
                 COALESCE(SUM(CASE WHEN e.kind='expense' THEN e.amount   END),0) AS bought_amount,
                 COALESCE(SUM(CASE WHEN e.kind='income'  THEN e.quantity END),0) AS sold_qty,
                 COALESCE(SUM(CASE WHEN e.kind='income'  THEN e.amount   END),0) AS sold_amount,
                 COUNT(e.id) AS entry_count
          FROM products p LEFT JOIN entries e ON e.item = p.name COLLATE NOCASE
          GROUP BY p.id ORDER BY p.name COLLATE NOCASE`,
  addProduct: 'INSERT INTO products (name, opening_qty) VALUES (?,?)',
  ensureProduct: 'INSERT OR IGNORE INTO products (name) VALUES (?)',
  restoreProduct: 'INSERT OR IGNORE INTO products (name, opening_qty) VALUES (?,?)',
  productName: 'SELECT name FROM products WHERE id = ?',
  // rename / change opening stock; entries that used the old name are renamed too (run both together)
  updateProduct: 'UPDATE products SET name = ?, opening_qty = ? WHERE id = ?',
  renameEntries: 'UPDATE entries SET item = ? WHERE item = ? COLLATE NOCASE',
  // deleting an item keeps its entries (money totals stay right) but unlinks them from the item
  clearItem: "UPDATE entries SET item = '', quantity = 0 WHERE item = ? COLLATE NOCASE",
  removeProduct: 'DELETE FROM products WHERE id = ?',
  itemEntries: 'SELECT id, date, kind, quantity, amount, payment FROM entries WHERE item = ? COLLATE NOCASE ORDER BY date DESC, id DESC',
  updateEntry: 'UPDATE entries SET date = ?, quantity = ?, amount = ? WHERE id = ?',
  // puts every item name used in older entries into the list (safe to run again)
  backfillProducts: "INSERT OR IGNORE INTO products (name) SELECT DISTINCT item FROM entries WHERE item <> ''",
  items: `SELECT item,
              COALESCE(SUM(CASE WHEN kind='income'  THEN quantity END),0) AS sold_qty,
              COALESCE(SUM(CASE WHEN kind='income'  THEN amount   END),0) AS sold_amount,
              COALESCE(SUM(CASE WHEN kind='expense' THEN quantity END),0) AS bought_qty,
              COALESCE(SUM(CASE WHEN kind='expense' THEN amount   END),0) AS bought_amount
       FROM entries WHERE item <> '' AND date BETWEEN ? AND ?
       GROUP BY item COLLATE NOCASE ORDER BY item COLLATE NOCASE`,
  daily: `SELECT date,
              COALESCE(SUM(CASE WHEN kind='income'  THEN amount END),0) AS income,
              COALESCE(SUM(CASE WHEN kind='expense' THEN amount END),0) AS expense
       FROM entries WHERE date BETWEEN ? AND ? GROUP BY date ORDER BY date`,
};

export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);

// Returns { error } or { params } (params match SQL.insert placeholders)
export function validateEntry(body) {
  const { date, kind, category, description = '', vehicle = '', payment = 'cash', amount, item = '', quantity = 0 } = body || {};
  const amt = Number(amount);
  const qty = Number(quantity) || 0;
  if (qty < 0) return { error: 'Quantity cannot be negative' };
  if (!isDate(date)) return { error: 'Invalid date' };
  if (!['income', 'expense'].includes(kind)) return { error: 'Invalid type' };
  if (!category) return { error: 'Category required' };
  if (!(amt > 0)) return { error: 'Amount must be more than 0' };
  return { params: [date, kind, category, description, vehicle, payment, amt, String(item).trim(), qty] };
}

// Edit of an existing entry's date / quantity / amount. Returns { error } or { params: [date, quantity, amount] }
export function validateEntryEdit(body) {
  const amt = Number(body?.amount);
  const qty = Number(body?.quantity) || 0;
  if (!isDate(body?.date)) return { error: 'Invalid date' };
  if (!(amt > 0)) return { error: 'Amount must be more than 0' };
  if (qty < 0) return { error: 'Quantity cannot be negative' };
  return { params: [body.date, qty, amt] };
}

// Returns { error } or { params: [name, opening_qty] }
export function validateProduct(body) {
  const name = String(body?.name ?? '').trim();
  const opening = Number(body?.opening_qty) || 0;
  if (!name) return { error: 'Item name required' };
  if (opening < 0) return { error: 'Opening stock cannot be negative' };
  return { params: [name, opening] };
}

// ---- Restore from a backup .json file (the file made by "Backup now" on the phone) ----

// Returns { error } or { entries, products }
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'Not a valid backup file' };
  }
  const entries = Array.isArray(data) ? data : data?.entries;
  if (!Array.isArray(entries)) return { error: 'Not a valid backup file' };
  const products = Array.isArray(data?.products) ? data.products : [];
  return { entries, products };
}

// Item-list rows [[name, opening_qty], ...] to add (SQL.restoreProduct ignores names already there):
// the backup's own item list plus every item name used by the entries being restored.
export function restoreProducts(products, entryRows) {
  const m = new Map();
  for (const p of products) {
    const v = validateProduct(p);
    if (!v.error && !m.has(v.params[0].toLowerCase())) m.set(v.params[0].toLowerCase(), v.params);
  }
  for (const r of entryRows) {
    const name = r[7]; // item is the 8th value of an entry row
    if (name && !m.has(name.toLowerCase())) m.set(name.toLowerCase(), [name, 0]);
  }
  return [...m.values()];
}

// ---- Unique IDs ----

// A new random ID for each new entry
export function newUid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
}

const contentKey = (r) =>
  JSON.stringify([
    r.date, r.kind, r.category, r.description || '', r.vehicle || '', r.payment || '',
    Number(r.amount), String(r.item || '').trim(), Number(r.quantity) || 0, r.created_at || '',
  ]);

// Small 64-bit string hash (cyrb53, two halves) -> 16 hex characters
function hash(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

// Entries made before IDs existed (in the database or in an old backup file) get an ID worked out
// from their contents, so the same old entry always gets the same ID wherever it is found.
// `rows` must be in their original order; identical rows are told apart by their position.
function legacyUids(rows) {
  const seen = new Map();
  return rows.map((r) => {
    const k = contentKey(r);
    const n = seen.get(k) || 0;
    seen.set(k, n + 1);
    return `legacy-${hash(k)}-${n}`;
  });
}

// For a database upgrade: [[uid, id], ...] for rows that have no uid yet (`rows` ordered by id)
export function uidBackfill(rows) {
  const todo = rows.filter((r) => !r.uid);
  const uids = legacyUids(todo);
  return todo.map((r, i) => [uids[i], r.id]);
}

// Merge, never replace: entries whose ID is already stored are skipped (so restoring the same
// file twice adds nothing), invalid rows are skipped, everything else is returned as rows
// for SQL.insertRestore.
export function planRestore(existing, incoming) {
  const have = new Set(existing.map((r) => r.uid).filter(Boolean));
  const old = legacyUids(incoming.filter((r) => r && !r.uid));
  let oldIndex = 0;
  const rows = [];
  let skipped = 0;
  let invalid = 0;
  for (const r of incoming) {
    const legacy = r && !r.uid ? old[oldIndex++] : null; // keep the numbering in step with legacyUids()
    const v = validateEntry(r);
    if (v.error) {
      invalid++;
      continue;
    }
    const uid = r.uid || legacy;
    if (have.has(uid)) {
      skipped++;
      continue;
    }
    have.add(uid);
    rows.push([...v.params, r.created_at || new Date().toISOString().slice(0, 19).replace('T', ' '), uid]);
  }
  return { rows, skipped, invalid };
}
