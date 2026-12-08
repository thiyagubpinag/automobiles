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
    quantity REAL NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(date);
`;

export const SQL = {
  list: 'SELECT * FROM entries WHERE date BETWEEN ? AND ? ORDER BY date DESC, id DESC',
  insert:
    'INSERT INTO entries (date, kind, category, description, vehicle, payment, amount, item, quantity) VALUES (?,?,?,?,?,?,?,?,?)',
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
