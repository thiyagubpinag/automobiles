// These English values are what gets stored in the database; they are translated only for display.
export const INCOME_CATEGORIES = ['Service / Repair', 'Spare parts sale', 'Washing', 'Other income'];
// 'Spare parts purchase' is not listed: buying stock is recorded from the Items tab (it still exists for those entries)
export const EXPENSE_CATEGORIES = ['Salary', 'Rent', 'Electricity', 'Tools', 'Other expense'];
export const PAYMENTS = ['Cash', 'UPI', 'Card'];

const pad = (n) => String(n).padStart(2, '0');
export const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => fmtDate(new Date());
export const money = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const compact = (n) => '₹' + Number(n).toLocaleString('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

export const RANGES = ['today', 'week', 'month', '30', 'all'];

export function rangeFor(key) {
  const now = new Date();
  const to = fmtDate(now);
  if (key === 'today') return { from: to, to };
  if (key === 'all') return { from: '2000-01-01', to };
  if (key === 'week') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return { from: fmtDate(d), to };
  }
  if (key === 'month') return { from: fmtDate(new Date(now.getFullYear(), now.getMonth(), 1)), to };
  const d = new Date(now);
  d.setDate(d.getDate() - 29);
  return { from: fmtDate(d), to };
}
