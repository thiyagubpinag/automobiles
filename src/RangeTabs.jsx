import { useLang } from './i18n.jsx';
import { RANGES } from './util.js';

export default function RangeTabs({ range, setRange, custom, setCustom }) {
  const { t } = useLang();
  return (
    <div className="range">
      <div className="pills" role="tablist">
        {RANGES.map((k) => (
          <button key={k} role="tab" aria-selected={range === k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>
            {t(k)}
          </button>
        ))}
      </div>
      {range === 'custom' && (
        <div className="custom-range">
          <label>
            <span>{t('from')}</span>
            <input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          </label>
          <label>
            <span>{t('to')}</span>
            <input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          </label>
        </div>
      )}
    </div>
  );
}
