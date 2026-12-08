import { useState } from 'react';
import { useLang } from './i18n.jsx';
import Icon from './Icons.jsx';
import RangeTabs from './RangeTabs.jsx';
import { money } from './util.js';

export default function Records({ range, setRange, custom, setCustom, entries, onDelete }) {
  const { t, tc } = useLang();
  const [type, setType] = useState('all');
  const [q, setQ] = useState('');

  const needle = q.trim().toLowerCase();
  const rows = entries.filter(
    (x) =>
      (type === 'all' || x.kind === type) &&
      (!needle || [x.item, x.vehicle, x.description, x.category, tc(x.category)].some((s) => String(s || '').toLowerCase().includes(needle)))
  );
  const sum = rows.reduce((s, x) => s + (x.kind === 'income' ? x.amount : -x.amount), 0);

  return (
    <section className="page">
      <div className="page-head between">
        <div className="page-head">
          <span className="badge-icon list">
            <Icon name="list" size={26} />
          </span>
          <h2>{t('tabList')}</h2>
        </div>
        <RangeTabs range={range} setRange={setRange} custom={custom} setCustom={setCustom} />
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="seg">
            {[
              ['all', t('filterAll')],
              ['income', t('moneyIn')],
              ['expense', t('moneyOut')],
            ].map(([k, label]) => (
              <button key={k} className={`${type === k ? 'on' : ''} ${k}`} onClick={() => setType(k)}>
                {label}
              </button>
            ))}
          </div>
          <label className="search">
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} />
          </label>
        </div>

        <p className="muted count">
          {t('showing')}: {rows.length} · {t('total')}:{' '}
          <b className={sum >= 0 ? 'amt in' : 'amt out'}>
            {sum < 0 ? '−' : ''}
            {money(Math.abs(sum))}
          </b>
        </p>

        {rows.length === 0 ? (
          <p className="muted empty">{t('noEntries')}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('date')}</th>
                  <th />
                  <th>{t('whatFor')}</th>
                  <th>{t('item')}</th>
                  <th className="right">{t('qty')}</th>
                  <th>{t('vehicle').replace(/\s*\(.*\)$/, '')}</th>
                  <th>{t('note').replace(/\s*\(.*\)$/, '')}</th>
                  <th>{t('paidBy')}</th>
                  <th className="right">{t('amount')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id}>
                    <td>{x.date}</td>
                    <td>
                      <span className={`dot ${x.kind === 'income' ? 'in' : 'out'}`} title={t(x.kind === 'income' ? 'moneyIn' : 'moneyOut')}>
                        <Icon name={x.kind === 'income' ? 'in' : 'out'} size={14} />
                      </span>
                    </td>
                    <td>{tc(x.category)}</td>
                    <td>{x.item}</td>
                    <td className="right">{x.quantity || ''}</td>
                    <td>{x.vehicle}</td>
                    <td>{x.description}</td>
                    <td>{tc(x.payment)}</td>
                    <td className={`right amt ${x.kind === 'income' ? 'in' : 'out'}`}>
                      {x.kind === 'income' ? '+' : '−'}
                      {money(x.amount)}
                    </td>
                    <td>
                      <button className="del" onClick={() => onDelete(x.id)} aria-label={t('deleteEntry')} title={t('deleteEntry')}>
                        <Icon name="trash" size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
