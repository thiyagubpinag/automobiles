import { useEffect, useState } from 'react';
import { useLang } from './i18n.jsx';
import Icon from './Icons.jsx';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENTS, money, todayStr } from './util.js';

// One page used for both "Money In" and "Money Out" (kind = 'income' | 'expense').
export default function EntryPage({ kind, itemNames, todayEntries, onSaved }) {
  const { t, tc } = useLang();
  const isIn = kind === 'income';
  const categories = isIn ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const blank = { date: todayStr(), category: categories[0], item: '', quantity: '', vehicle: '', description: '', payment: 'Cash', amount: '' };
  const [f, setF] = useState(blank);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(id);
  }, [saved]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = (k, v) => () => setF({ ...f, [k]: v });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, kind }),
      });
      if (!res.ok) throw new Error();
      setF({ ...blank, date: f.date, category: f.category, payment: f.payment });
      setSaved(true);
      onSaved();
    } catch {
      setError(t('saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  const mine = todayEntries.filter((x) => x.kind === kind);
  const total = mine.reduce((s, x) => s + x.amount, 0);

  return (
    <section className={`page ${isIn ? 'is-in' : 'is-out'}`}>
      <div className="page-head">
        <span className="badge-icon">
          <Icon name={isIn ? 'in' : 'out'} size={26} />
        </span>
        <div>
          <h2>{t(isIn ? 'titleIn' : 'titleOut')}</h2>
          <p>{t(isIn ? 'subIn' : 'subOut')}</p>
        </div>
      </div>

      <div className="two-col">
        <form className="card" onSubmit={submit}>
          <label className="amount-box">
            <span>{t('totalAmount')}</span>
            <div>
              <b>₹</b>
              <input type="number" inputMode="decimal" min="0" step="0.01" value={f.amount} onChange={set('amount')} placeholder="0" required />
            </div>
          </label>

          <div className="field">
            <span className="field-label">{t('whatFor')}</span>
            <div className="chips">
              {categories.map((c) => (
                <button type="button" key={c} className={`chip ${f.category === c ? 'on' : ''}`} onClick={pick('category', c)}>
                  {tc(c)}
                </button>
              ))}
            </div>
          </div>

          <div className="row2">
            <label className="field">
              <span className="field-label">{t('itemName')}</span>
              <input list={`items-${kind}`} value={f.item} onChange={set('item')} placeholder={t('itemPlaceholder')} />
              <datalist id={`items-${kind}`}>
                {itemNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span className="field-label">{t('quantity')}</span>
              <input type="number" inputMode="decimal" min="0" step="any" value={f.quantity} onChange={set('quantity')} placeholder="0" />
            </label>
          </div>

          <div className="field">
            <span className="field-label">{t('paidBy')}</span>
            <div className="chips">
              {PAYMENTS.map((p) => (
                <button type="button" key={p} className={`chip ${f.payment === p ? 'on' : ''}`} onClick={pick('payment', p)}>
                  {tc(p)}
                </button>
              ))}
            </div>
          </div>

          <div className="row3">
            <label className="field">
              <span className="field-label">{t('date')}</span>
              <input type="date" value={f.date} onChange={set('date')} required />
            </label>
            <label className="field">
              <span className="field-label">{t('vehicle')}</span>
              <input value={f.vehicle} onChange={set('vehicle')} placeholder="TN 01 AB 1234" />
            </label>
            <label className="field">
              <span className="field-label">{t('note')}</span>
              <input value={f.description} onChange={set('description')} placeholder={t('notePlaceholder')} />
            </label>
          </div>

          {error && <p className="error">{error}</p>}
          {saved && (
            <p className="toast" role="status">
              <Icon name="check" size={18} /> {t('savedOk')}
            </p>
          )}
          <button className="save" disabled={saving}>
            {saving ? t('saving') : t('save')}
          </button>
        </form>

        <aside className="card today">
          <div className="today-head">
            <h3>{t('todayEntries')}</h3>
            <strong className="amt">{money(total)}</strong>
          </div>
          {mine.length === 0 ? (
            <p className="muted">{t('noEntries')}</p>
          ) : (
            <ul>
              {mine.map((x) => (
                <li key={x.id}>
                  <div>
                    <b>{x.item || tc(x.category)}</b>
                    <small>
                      {[x.item ? tc(x.category) : '', x.quantity || '', x.vehicle].filter(Boolean).join(' · ')}
                    </small>
                  </div>
                  <span className="amt">{money(x.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}
