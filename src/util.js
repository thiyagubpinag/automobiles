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

export const RANGES = ['today', 'week', 'month', 'prev', '30', '2m', '3m', '6m', '1y', 'all', 'custom'];

// the date N whole months before `now` (31 Aug minus 6 months = 28 Feb, not 3 Mar)
function monthsAgo(now, n) {
  const d = new Date(now.getFullYear(), now.getMonth() - n, 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(now.getDate(), last));
  return d;
}

const MONTHS = { '2m': 2, '3m': 3, '6m': 6, '1y': 12 };
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

// { from, to } (both YYYY-MM-DD) for a range key. `custom` = { from, to } is used for the 'custom' key.
export function rangeFor(key, custom) {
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
  if (key === 'prev') {
    return {
      from: fmtDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: fmtDate(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (MONTHS[key]) return { from: fmtDate(monthsAgo(now, MONTHS[key])), to };
  if (key === 'custom') {
    const from = isDay(custom?.from) ? custom.from : to;
    const end = isDay(custom?.to) ? custom.to : to;
    return from <= end ? { from, to: end } : { from: end, to: from }; // swapped dates still work
  }
  const d = new Date(now);
  d.setDate(d.getDate() - 29);
  return { from: fmtDate(d), to };
}
