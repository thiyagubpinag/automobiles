// Excel (.xlsx) backup files: sheet "Entries" (one row per entry) and sheet "Items" (item list).
// The library is loaded only when a backup or restore is actually used.

const ENTRY_COLS = ['date', 'kind', 'category', 'description', 'vehicle', 'payment', 'amount', 'item', 'quantity', 'created_at', 'uid'];
const ITEM_COLS = ['name', 'opening_qty'];

// entries / products = rows straight from the database -> the .xlsx file as base64 text
export async function toXlsxBase64(entries, products) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const pick = (rows, cols) => rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? ''])));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pick(entries, ENTRY_COLS), { header: ENTRY_COLS }), 'Entries');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pick(products, ITEM_COLS), { header: ITEM_COLS }), 'Items');
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}

// Excel may turn a typed date into a date number; bring it back to YYYY-MM-DD text
function asDate(XLSX, v) {
  if (typeof v !== 'number') return String(v ?? '').trim();
  const d = XLSX.SSF.parse_date_code(v);
  return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : '';
}

// the .xlsx file (ArrayBuffer) -> the same JSON text that parseBackup() reads
export async function xlsxToBackupText(buffer) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(buffer, { type: 'array' });
  const rows = (name) => (wb.Sheets[name] ? XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: '' }) : null);
  const sheet = rows('Entries');
  if (!sheet) throw new Error('No "Entries" sheet in this Excel file');
  const entries = sheet.map((r) => {
    const e = { ...r };
    e.date = asDate(XLSX, r.date);
    for (const k of ['kind', 'category', 'description', 'vehicle', 'payment', 'item', 'created_at', 'uid']) e[k] = String(r[k] ?? '').trim();
    if (!e.uid) delete e.uid;
    if (!e.created_at) delete e.created_at;
    return e;
  });
  return JSON.stringify({ entries, products: rows('Items') ?? [] });
}
