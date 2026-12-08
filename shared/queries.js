// SQL and validation shared by the desktop server (server/index.js) and the Android app (src/api.js),
// so both always behave the same way.

// dates are stored as text YYYY-MM-DD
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
  itemNames: "SELECT item FROM entries WHERE item <> '' GROUP BY item COLLATE NOCASE ORDER BY item COLLATE NOCASE",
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

// ---- Restore from a backup .json file (the file made by "Backup now" on the phone) ----

// Returns { error } or { entries }
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'Not a valid backup file' };
  }
  const entries = Array.isArray(data) ? data : data?.entries;
  if (!Array.isArray(entries)) return { error: 'Not a valid backup file' };
  return { entries };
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
