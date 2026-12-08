import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useLang } from './i18n.jsx';
import Icon from './Icons.jsx';
import { api } from './api.js';
import { PAYMENTS, money, todayStr } from './util.js';

const num = (n) => Math.round(n * 1000) / 1000; // hides floating-point noise like 0.30000000000000004

// Purchases and sales of one item, each can be edited (date, quantity, amount) or deleted
function History({ name, onChanged }) {
  const { t, tc } = useLang();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null); // { id, date, quantity, amount }
  const [error, setError] = useState('');

  const reload = useCallback(async () => setRows(await api.itemEntries(name)), [name]);
  useEffect(() => {
    reload();
  }, [reload]);

  async function save() {
    setError('');
    try {
      await api.updateEntry(edit.id, edit);
      setEdit(null);
      await reload();
      onChanged();
    } catch {
      setError(t('saveFailed'));
    }
  }

  async function del(id) {
    if (!window.confirm(t('confirmDelete'))) return;
    await api.remove(id);
    await reload();
    onChanged();
  }

  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });

  if (!rows) return null;
  if (rows.length === 0) return <p className="muted">{t('histEmpty')}</p>;
  return (
    <>
      {error && <p className="error">{error}</p>}
      <table className="hist">
        <thead>
          <tr>
            <th>{t('date')}</th>
            <th />
            <th className="right">{t('qty')}</th>
            <th className="right">{t('amount')}</th>
            <th>{t('paidBy')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((x) =>
            edit?.id === x.id ? (
              <tr key={x.id}>
                <td>
                  <input className="mini wide" type="date" value={edit.date} onChange={set('date')} />
                </td>
                <td>{t(x.kind === 'income' ? 'sold' : 'bought')}</td>
                <td className="right">
                  <input className="mini" type="number" inputMode="decimal" min="0" step="any" value={edit.quantity} onChange={set('quantity')} />
                </td>
                <td className="right">
                  <input className="mini" type="number" inputMode="decimal" min="0" step="0.01" value={edit.amount} onChange={set('amount')} />
                </td>
                <td>{tc(x.payment)}</td>
                <td>
                  <div className="acts">
                    <button type="button" className="restock" onClick={save}>
                      <Icon name="check" size={14} /> {t('saveBtn')}
                    </button>
                    <button type="button" className="del" onClick={() => setEdit(null)} aria-label={t('cancel')} title={t('cancel')}>
                      <Icon name="x" size={18} />
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              <tr key={x.id}>
                <td>{x.date}</td>
                <td>
                  <span className={`dot ${x.kind === 'income' ? 'in' : 'out'}`} title={t(x.kind === 'income' ? 'sold' : 'bought')}>
                    <Icon name={x.kind === 'income' ? 'in' : 'out'} size={14} />
                  </span>{' '}
                  {t(x.kind === 'income' ? 'sold' : 'bought')}
                </td>
                <td className="right">{num(x.quantity)}</td>
                <td className={`right amt ${x.kind === 'income' ? 'in' : 'out'}`}>{money(x.amount)}</td>
                <td>{tc(x.payment)}</td>
                <td>
                  <div className="acts">
                    <button type="button" className="del" onClick={() => setEdit({ id: x.id, date: x.date, quantity: x.quantity, amount: x.amount })} aria-label={t('editEntry')} title={t('editEntry')}>
                      <Icon name="edit" size={18} />
                    </button>
                    <button type="button" className="del" onClick={() => del(x.id)} aria-label={t('deleteEntry')} title={t('deleteEntry')}>
                      <Icon name="trash" size={18} />
                    </button>
                  </div>
                </td>
              </tr>
            )
          )}
        </tbody>
      </table>
    </>
  );
}

export default function ItemsPage({ stock, onChanged }) {
  const { t, tc } = useLang();
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr());
  const [dateChosen, setDateChosen] = useState(false); // until chosen, the purchase uses today's date
  const [payment, setPayment] = useState('Cash');
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const qtyBox = useRef(null);
  const [editing, setEditing] = useState(null); // { id, name, opening_qty }
  const [open, setOpen] = useState(null); // id of the item whose history is shown
  const [rowError, setRowError] = useState('');

  const needle = q.trim().toLowerCase();
  const rows = stock.filter((x) => !needle || x.name.toLowerCase().includes(needle));
  const stockOf = (x) => num(x.opening_qty + x.bought_qty - x.sold_qty);
  const outCount = stock.filter((x) => stockOf(x) <= 0).length;

  // Quantity + amount => saved as a Money Out entry (spare parts purchase), so the spending is tracked.
  // Name only => just adds the item to the list.
  async function add(e) {
    e.preventDefault();
    setError('');
    setOk('');
    const clean = name.trim();
    const n = Number(qty) || 0;
    const a = Number(amount) || 0;
    if (!clean) return;
    const existing = stock.find((x) => x.name.toLowerCase() === clean.toLowerCase());
    const exists = !!existing;
    try {
      if (n > 0 || a > 0) {
        if (!(n > 0)) return setError(t('stockNeedQty'));
        if (!(a > 0)) return setError(t('stockNeedAmount'));
        await api.add({ date: dateChosen ? date : todayStr(), kind: 'expense', category: 'Spare parts purchase', item: existing ? existing.name : clean, quantity: n, amount: a, payment });
        setOk(t('stockAdded'));
      } else {
        if (exists) return setError(t('itemExists'));
        await api.addProduct({ name: clean, opening_qty: 0 });
      }
      setName('');
      setQty('');
      setAmount('');
      onChanged();
    } catch {
      setError(t('saveFailed'));
    }
  }

  function restock(x) {
    setName(x.name);
    setOk('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    qtyBox.current?.focus();
  }

  async function remove(x) {
    if (!window.confirm(t('confirmRemoveItem'))) return;
    await api.removeProduct(x.id);
    if (open === x.id) setOpen(null);
    onChanged();
  }

  async function saveEdit() {
    setRowError('');
    const clean = editing.name.trim();
    if (!clean) return setRowError(t('saveFailed'));
    if (stock.some((x) => x.id !== editing.id && x.name.toLowerCase() === clean.toLowerCase())) return setRowError(t('itemExists'));
    try {
      await api.updateProduct(editing.id, { name: editing.name, opening_qty: editing.opening_qty });
      setEditing(null);
      setOpen(null); // the item may have a new name
      onChanged();
    } catch {
      setRowError(t('saveFailed'));
    }
  }

  return (
    <section className="page">
      <div className="page-head">
        <span className="badge-icon stock">
          <Icon name="box" size={26} />
        </span>
        <div>
          <h2>{t('stockTitle')}</h2>
          <p>{t('stockSub')}</p>
        </div>
      </div>

      <div className="kpis two">
        <div className="kpi neutral">
          <span className="kpi-icon">
            <Icon name="box" />
          </span>
          <div>
            <small>{t('itemsCount')}</small>
            <strong>{stock.length}</strong>
          </div>
        </div>
        <div className={`kpi ${outCount ? 'out' : 'in'}`}>
          <span className="kpi-icon">
            <Icon name={outCount ? 'out' : 'check'} />
          </span>
          <div>
            <small>{t('outOfStock')}</small>
            <strong>{outCount}</strong>
          </div>
        </div>
      </div>

      <form className="card add-item" onSubmit={add}>
        <label className="field grow">
          <span className="field-label">{t('newItemName')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('itemPlaceholder')} required />
        </label>
        <label className="field">
          <span className="field-label">{t('qtyBought')}</span>
          <input ref={qtyBox} type="number" inputMode="decimal" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          <span className="field-label">{t('amountSpent')}</span>
          <input type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          <span className="field-label">{t('date')}</span>
          <input type="date" value={dateChosen ? date : todayStr()} onChange={(e) => { setDateChosen(true); setDate(e.target.value); }} required />
        </label>
        <label className="field">
          <span className="field-label">{t('paidBy')}</span>
          <select value={payment} onChange={(e) => setPayment(e.target.value)}>
            {PAYMENTS.map((p) => (
              <option key={p} value={p}>
                {tc(p)}
              </option>
            ))}
          </select>
        </label>
        <button className="add-btn">
          <Icon name="plus" size={18} /> {t('addItem')}
        </button>
        <p className="muted full">{t('addStockHint')}</p>
        {error && <p className="error full">{error}</p>}
        {ok && <p className="toast full">{ok}</p>}
      </form>

      <div className="card">
        <div className="toolbar">
          <label className="search">
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchItems')} />
          </label>
        </div>
        <p className="muted count">{t('allTimeNote')}</p>

        {rows.length === 0 ? (
          <p className="muted empty">{t('noItems')}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('item')}</th>
                  <th className="right" title={t('openingHelp')}>
                    {t('openingStock')}
                  </th>
                  <th className="right">{t('bought')}</th>
                  <th className="right">{t('sold')}</th>
                  <th className="right">{t('inStock')}</th>
                  <th className="right">{t('boughtMoney')}</th>
                  <th className="right">{t('soldMoney')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => {
                  const left = stockOf(x);
                  const isEdit = editing?.id === x.id;
                  const setE = (k) => (e) => setEditing({ ...editing, [k]: e.target.value });
                  return (
                    <Fragment key={x.id}>
                      <tr>
                        <td>
                          {isEdit ? (
                            <input className="mini name" value={editing.name} onChange={setE('name')} autoFocus />
                          ) : (
                            <button type="button" className="linkish" onClick={() => setOpen(open === x.id ? null : x.id)} title={t('history')}>
                              <b>{x.name}</b>
                            </button>
                          )}
                        </td>
                        <td className="right">
                          {isEdit ? (
                            <input className="mini" type="number" inputMode="decimal" min="0" step="any" value={editing.opening_qty} onChange={setE('opening_qty')} />
                          ) : (
                            num(x.opening_qty)
                          )}
                        </td>
                        <td className="right">{num(x.bought_qty)}</td>
                        <td className="right">{num(x.sold_qty)}</td>
                        <td className="right">
                          <span className={`stock-pill ${left <= 0 ? 'zero' : 'ok'}`}>{left}</span>
                        </td>
                        <td className="right amt out">{money(x.bought_amount)}</td>
                        <td className="right amt in">{money(x.sold_amount)}</td>
                        <td>
                          <div className="acts">
                            {isEdit ? (
                              <>
                                <button type="button" className="restock" onClick={saveEdit}>
                                  <Icon name="check" size={14} /> {t('saveBtn')}
                                </button>
                                <button type="button" className="del" onClick={() => setEditing(null)} aria-label={t('cancel')} title={t('cancel')}>
                                  <Icon name="x" size={18} />
                                </button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="restock" onClick={() => restock(x)} title={t('addStockTo')}>
                                  <Icon name="plus" size={14} /> {t('addStock')}
                                </button>
                                <button type="button" className="del" onClick={() => setOpen(open === x.id ? null : x.id)} aria-label={t('history')} title={t('history')}>
                                  <Icon name="list" size={18} />
                                </button>
                                <button
                                  type="button"
                                  className="del"
                                  onClick={() => {
                                    setRowError('');
                                    setEditing({ id: x.id, name: x.name, opening_qty: x.opening_qty });
                                  }}
                                  aria-label={t('editItem')}
                                  title={t('editItem')}
                                >
                                  <Icon name="edit" size={18} />
                                </button>
                                <button type="button" className="del" onClick={() => remove(x)} aria-label={t('removeItem')} title={t('removeItem')}>
                                  <Icon name="trash" size={18} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isEdit && rowError && (
                        <tr>
                          <td colSpan={8}>
                            <p className="error">{rowError}</p>
                          </td>
                        </tr>
                      )}
                      {open === x.id && !isEdit && (
                        <tr className="hist-row">
                          <td colSpan={8}>
                            <History name={x.name} onChanged={onChanged} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
