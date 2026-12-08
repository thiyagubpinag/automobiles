import { useLang } from './i18n.jsx';
import { RANGES } from './util.js';

export default function RangeTabs({ range, setRange }) {
  const { t } = useLang();
  return (
    <div className="pills" role="tablist">
      {RANGES.map((k) => (
        <button key={k} role="tab" aria-selected={range === k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>
          {t(k)}
        </button>
      ))}
    </div>
  );
}
