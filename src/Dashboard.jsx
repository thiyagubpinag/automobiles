import { useLang } from './i18n.jsx';
import Icon from './Icons.jsx';
import RangeTabs from './RangeTabs.jsx';
import { compact, money } from './util.js';

// Days -> bars. A long range (more than ~5 weeks) is summed per month so the bars stay readable.
function bars(daily, locale) {
  const span = daily.length > 1 ? (new Date(daily[daily.length - 1].date) - new Date(daily[0].date)) / 86400000 : 0;
  if (span <= 35) return { byMonth: false, items: daily.map((d) => ({ key: d.date, label: d.date.slice(8), tip: d.date, income: d.income, expense: d.expense })) };
  const m = new Map();
  for (const d of daily) {
    const k = d.date.slice(0, 7);
    const cur = m.get(k) || { key: k, income: 0, expense: 0 };
    cur.income += d.income;
    cur.expense += d.expense;
    m.set(k, cur);
  }
  // every month from the first to the last one gets a bar, also months with no entries (zero)
  const items = [];
  const first = [...m.keys()][0];
  const last = [...m.keys()].pop();
  let y = Number(first.slice(0, 4));
  let mo = Number(first.slice(5, 7));
  for (;;) {
    const key = `${y}-${String(mo).padStart(2, '0')}`;
    const x = m.get(key) || { key, income: 0, expense: 0 };
    const label = new Date(y, mo - 1, 1).toLocaleDateString(locale, { month: 'short', year: '2-digit' });
    items.push({ ...x, label, tip: label });
    if (key >= last) break;
    mo++;
    if (mo > 12) { mo = 1; y++; }
  }
  return { byMonth: true, items };
}

function Chart({ days }) {
  const { t } = useLang();
  const max = Math.max(1, ...days.map((d) => Math.max(d.income, d.expense)));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const every = Math.ceil(days.length / 15);
  return (
    <div className="plot">
      <div className="lines">
        {ticks.map((p) => (
          <div key={p} className="line" style={{ bottom: `${p * 100}%` }}>
            <span>{compact(max * p)}</span>
          </div>
        ))}
      </div>
      <div className="cols">
        {days.map((d, i) => (
          <div className="col" key={d.key} title={`${d.tip}\n${t('legendIn')}: ${money(d.income)}\n${t('legendOut')}: ${money(d.expense)}`}>
            <div className="bars">
              <i className="in" style={{ height: `${(d.income / max) * 100}%` }} />
              <i className="out" style={{ height: `${(d.expense / max) * 100}%` }} />
            </div>
            <span className="lbl">{i % every === 0 ? d.label : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Breakdown({ title, rows, tone }) {
  const { tc } = useLang();
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <div className="card">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p className="muted">—</p>
      ) : (
        <ul className="breakdown">
          {rows.map((r) => (
            <li key={r.category}>
              <div className="b-top">
                <span>{tc(r.category)}</span>
                <b>
                  {money(r.amount)} <small>{Math.round((r.amount / total) * 100)}%</small>
                </b>
              </div>
              <div className="track">
                <div className={`fill ${tone}`} style={{ width: `${(r.amount / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function groupByCategory(entries, kind) {
  const m = new Map();
  for (const x of entries) if (x.kind === kind) m.set(x.category, (m.get(x.category) || 0) + x.amount);
  return [...m].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

export default function Dashboard({ range, setRange, custom, setCustom, entries, daily, items }) {
  const { t, locale } = useLang();
  const chart = bars(daily, locale);
  const income = entries.filter((x) => x.kind === 'income').reduce((s, x) => s + x.amount, 0);
  const expense = entries.filter((x) => x.kind === 'expense').reduce((s, x) => s + x.amount, 0);
  const profit = income - expense;

  return (
    <section className="page">
      <div className="page-head between">
        <div className="page-head">
          <span className="badge-icon dash">
            <Icon name="dash" size={26} />
          </span>
          <h2>{t('tabDash')}</h2>
        </div>
        <RangeTabs range={range} setRange={setRange} custom={custom} setCustom={setCustom} />
      </div>

      <div className="kpis">
        <div className="kpi in">
          <span className="kpi-icon">
            <Icon name="in" />
          </span>
          <div>
            <small>{t('moneyIn')}</small>
            <strong>{money(income)}</strong>
          </div>
        </div>
        <div className="kpi out">
          <span className="kpi-icon">
            <Icon name="out" />
          </span>
          <div>
            <small>{t('moneyOut')}</small>
            <strong>{money(expense)}</strong>
          </div>
        </div>
        <div className={`kpi ${profit >= 0 ? 'profit' : 'loss'}`}>
          <span className="kpi-icon">
            <Icon name="trend" />
          </span>
          <div>
            <small>{profit >= 0 ? t('profit') : t('loss')}</small>
            <strong>{money(Math.abs(profit))}</strong>
          </div>
        </div>
        <div className="kpi neutral">
          <span className="kpi-icon">
            <Icon name="receipt" />
          </span>
          <div>
            <small>{t('entries')}</small>
            <strong>{entries.length}</strong>
          </div>
        </div>
      </div>

      {daily.length > 1 && (
        <div className="card">
          <div className="card-head">
            <h3>{t(chart.byMonth ? 'monthByMonth' : 'dayByDay')}</h3>
            <span className="legend">
              <i className="in" /> {t('legendIn')} <i className="out" /> {t('legendOut')}
            </span>
          </div>
          <Chart days={chart.items} />
        </div>
      )}

      <div className="two-col even">
        <Breakdown title={t('incomeByCat')} rows={groupByCategory(entries, 'income')} tone="in" />
        <Breakdown title={t('expenseByCat')} rows={groupByCategory(entries, 'expense')} tone="out" />
      </div>

      {items.length > 0 && (
        <div className="card">
          <h3>{t('itemsTitle')}</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('item')}</th>
                  <th className="right">{t('soldQty')}</th>
                  <th className="right">{t('soldAmt')}</th>
                  <th className="right">{t('boughtQty')}</th>
                  <th className="right">{t('boughtAmt')}</th>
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
    </section>
  );
}
