import { useCallback, useEffect, useState } from 'react';

const INCOME_CATEGORIES = ['Service / Repair', 'Spare parts sale', 'Washing', 'Other income'];
const EXPENSE_CATEGORIES = ['Spare parts purchase', 'Salary', 'Rent', 'Electricity', 'Tools', 'Other expense'];
const PAYMENTS = ['Cash', 'UPI', 'Card'];

const pad = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => fmtDate(new Date());
const money = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function rangeFor(key) {
  const now = new Date();
  const to = fmtDate(now);
  if (key === 'today') return { from: to, to };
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

const RANGES = [
  ['today', 'Today'],
  ['week', 'Last 7 days'],
  ['month', 'This month'],
  ['30', 'Last 30 days'],
];

function EntryForm({ onSaved, itemNames }) {
  const blank = { date: todayStr(), kind: 'income', category: INCOME_CATEGORIES[0], item: '', quantity: '', vehicle: '', description: '', payment: 'Cash', amount: '' };
  const [f, setF] = useState(blank);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const categories = f.kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setKind = (kind) => setF({ ...f, kind, category: (kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES)[0] });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(f),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Could not save');
      setF({ ...blank, date: f.date, kind: f.kind, category: f.category, payment: f.payment });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Add an entry</h2>
      <div className="toggle">
        <button type="button" className={f.kind === 'income' ? 'active in' : ''} onClick={() => setKind('income')}>
          + Money In (earned)
        </button>
        <button type="button" className={f.kind === 'expense' ? 'active out' : ''} onClick={() => setKind('expense')}>
          − Money Out (spent)
        </button>
      </div>
      <div className="grid">
        <label>
          Date
          <input type="date" value={f.date} onChange={set('date')} required />
        </label>
        <label>
          What for
          <select value={f.category} onChange={set('category')}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Item name (optional)
          <input list="item-names" value={f.item} onChange={set('item')} placeholder="e.g. Engine oil 1L" />
          <datalist id="item-names">
            {itemNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </label>
        <label>
          Quantity (optional)
          <input type="number" inputMode="decimal" min="0" step="any" value={f.quantity} onChange={set('quantity')} placeholder="0" />
        </label>
        <label>
          Total amount (₹)
          <input type="number" inputMode="decimal" min="0" step="0.01" value={f.amount} onChange={set('amount')} placeholder="0" required />
        </label>
        <label>
          Paid by
          <select value={f.payment} onChange={set('payment')}>
            {PAYMENTS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Vehicle number (optional)
          <input value={f.vehicle} onChange={set('vehicle')} placeholder="TN 01 AB 1234" />
        </label>
        <label>
          Note (optional)
          <input value={f.description} onChange={set('description')} placeholder="e.g. Oil change" />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <button className="save" disabled={saving}>
        {saving ? 'Saving…' : 'Save entry'}
      </button>
    </form>
  );
}

function Chart({ days }) {
  const max = Math.max(1, ...days.map((d) => Math.max(d.income, d.expense)));
  return (
    <div className="chart">
      {days.map((d) => (
        <div className="day" key={d.date} title={`${d.date}\nIn: ${money(d.income)}\nOut: ${money(d.expense)}`}>
          <div className="bars">
            <div className="bar in" style={{ height: `${(d.income / max) * 100}%` }} />
            <div className="bar out" style={{ height: `${(d.expense / max) * 100}%` }} />
          </div>
          <span>{d.date.slice(8)}</span>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [range, setRange] = useState('today');
  const [entries, setEntries] = useState([]);
  const [daily, setDaily] = useState([]);
  const [items, setItems] = useState([]);
  const [itemNames, setItemNames] = useState([]);
  const [error, setError] = useState('');
  const [backupMsg, setBackupMsg] = useState('');

  async function backupNow() {
    setBackupMsg('Saving backup…');
    try {
      const res = await fetch('/api/backup', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setBackupMsg(`Backup saved in the data/backups folder: ${body.name}`);
      // also download a copy, e.g. to save on a USB drive
      const a = document.createElement('a');
      a.href = `/api/backup/${body.name}`;
      a.click();
    } catch (err) {
      setBackupMsg(err.message || 'Backup failed');
    }
  }

  const load = useCallback(async () => {
    try {
      const { from, to } = rangeFor(range);
      const q = `from=${from}&to=${to}`;
      const [e, d, i, n] = await Promise.all([
        fetch(`/api/entries?${q}`),
        fetch(`/api/daily?${q}`),
        fetch(`/api/items?${q}`),
        fetch('/api/item-names'),
      ]);
      if (!e.ok || !d.ok || !i.ok || !n.ok) throw new Error();
      setEntries(await e.json());
      setDaily(await d.json());
      setItems(await i.json());
      setItemNames(await n.json());
      setError('');
    } catch {
      setError('Cannot reach the shop database. Make sure the app is started (npm run dev).');
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(id) {
    if (!window.confirm('Delete this entry?')) return;
    await fetch(`/api/entries/${id}`, { method: 'DELETE' });
    load();
  }

  const income = entries.filter((x) => x.kind === 'income').reduce((s, x) => s + x.amount, 0);
  const expense = entries.filter((x) => x.kind === 'expense').reduce((s, x) => s + x.amount, 0);
  const profit = income - expense;

  return (
    <div className="app">
      <header>
        <div>
          <h1>🔧 Shop Revenue</h1>
          <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <button className="backup" onClick={backupNow}>
          💾 Backup now
        </button>
      </header>
      {backupMsg && <p className="muted backup-msg">{backupMsg}</p>}

      {error && <p className="error banner">{error}</p>}

      <EntryForm onSaved={load} itemNames={itemNames} />

      <div className="tabs">
        {RANGES.map(([k, label]) => (
          <button key={k} className={range === k ? 'active' : ''} onClick={() => setRange(k)}>
            {label}
          </button>
        ))}
      </div>

      <div className="summary">
        <div className="card in">
          <span>Money In</span>
          <strong>{money(income)}</strong>
        </div>
        <div className="card out">
          <span>Money Out</span>
          <strong>{money(expense)}</strong>
        </div>
        <div className={`card ${profit >= 0 ? 'in' : 'out'}`}>
          <span>{profit >= 0 ? 'Profit' : 'Loss'}</span>
          <strong>{money(Math.abs(profit))}</strong>
        </div>
      </div>

      {range !== 'today' && daily.length > 0 && (
        <div className="card">
          <h2>
            Day by day <small className="legend"><i className="in" /> in <i className="out" /> out</small>
          </h2>
          <Chart days={daily} />
        </div>
      )}

      {items.length > 0 && (
        <div className="card">
          <h2>Items sold &amp; bought</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="right">Sold qty</th>
                  <th className="right">Sold ₹</th>
                  <th className="right">Bought qty</th>
                  <th className="right">Bought ₹</th>
                </tr>
              </thead>
              <tbody>
                {items.map((x) => (
                  <tr key={x.item}>
                    <td>{x.item}</td>
                    <td className="right">{x.sold_qty}</td>
                    <td className="right amt in">{money(x.sold_amount)}</td>
                    <td className="right">{x.bought_qty}</td>
                    <td className="right amt out">{money(x.bought_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <h2>Entries ({entries.length})</h2>
        {entries.length === 0 ? (
          <p className="muted">Nothing recorded for this period yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>What for</th>
                  <th>Item</th>
                  <th className="right">Qty</th>
                  <th>Vehicle</th>
                  <th>Note</th>
                  <th>Paid by</th>
                  <th className="right">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {entries.map((x) => (
                  <tr key={x.id}>
                    <td>{x.date}</td>
                    <td>{x.category}</td>
                    <td>{x.item}</td>
                    <td className="right">{x.quantity || ''}</td>
                    <td>{x.vehicle}</td>
                    <td>{x.description}</td>
                    <td>{x.payment}</td>
                    <td className={`right amt ${x.kind === 'income' ? 'in' : 'out'}`}>
                      {x.kind === 'income' ? '+' : '−'}
                      {money(x.amount)}
                    </td>
                    <td>
                      <button className="del" onClick={() => remove(x.id)} aria-label="Delete entry">
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
