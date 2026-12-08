import { useCallback, useEffect, useState } from 'react';
import { LANGUAGES, useLang } from './i18n.jsx';
import Icon from './Icons.jsx';
import Logo from './Logo.jsx';
import EntryPage from './EntryPage.jsx';
import Dashboard from './Dashboard.jsx';
import Records from './Records.jsx';
import { rangeFor, todayStr } from './util.js';

const TABS = [
  ['in', 'tabIn', 'in'],
  ['out', 'tabOut', 'out'],
  ['dash', 'tabDash', 'dash'],
  ['list', 'tabList', 'list'],
];

export default function App() {
  const { lang, setLang, locale, t } = useLang();
  const [tab, setTabState] = useState(() => (TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'in'));
  const setTab = (k) => {
    location.hash = k; // keeps the same tab after a page refresh
    setTabState(k);
  };
  const [range, setRange] = useState('month');
  const [entries, setEntries] = useState([]);
  const [todayEntries, setTodayEntries] = useState([]);
  const [daily, setDaily] = useState([]);
  const [items, setItems] = useState([]);
  const [itemNames, setItemNames] = useState([]);
  const [error, setError] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');

  async function backupNow() {
    setBackupMsg(t('backupSaving'));
    try {
      const res = await fetch('/api/backup', { method: 'POST' });
      if (!res.ok) throw new Error();
      const body = await res.json();
      setBackupMsg(t('backupSaved', { name: body.name }));
      // also download a copy, e.g. to save on a USB drive
      const a = document.createElement('a');
      a.href = `/api/backup/${body.name}`;
      a.click();
    } catch {
      setBackupMsg(t('backupFailed'));
    }
  }

  const load = useCallback(async () => {
    try {
      const { from, to } = rangeFor(range);
      const q = `from=${from}&to=${to}`;
      const today = todayStr();
      const [e, d, i, n, td] = await Promise.all([
        fetch(`/api/entries?${q}`),
        fetch(`/api/daily?${q}`),
        fetch(`/api/items?${q}`),
        fetch('/api/item-names'),
        fetch(`/api/entries?from=${today}&to=${today}`),
      ]);
      if (![e, d, i, n, td].every((r) => r.ok)) throw new Error();
      setEntries(await e.json());
      setDaily(await d.json());
      setItems(await i.json());
      setItemNames(await n.json());
      setTodayEntries(await td.json());
      setError(false);
    } catch {
      setError(true);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(id) {
    if (!window.confirm(t('confirmDelete'))) return;
    await fetch(`/api/entries/${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <div className="brand">
            <Logo size={44} />
            <div>
              <h1>{t('appTitle')}</h1>
              <small>{t('tagline')}</small>
            </div>
          </div>

          <nav className="nav" aria-label="Main">
            {TABS.map(([key, label, icon]) => (
              <button key={key} className={`${tab === key ? 'on' : ''} n-${key}`} onClick={() => setTab(key)} aria-current={tab === key ? 'page' : undefined}>
                <Icon name={icon} size={20} />
                <span>{t(label)}</span>
              </button>
            ))}
          </nav>

          <div className="actions">
            <label className="lang">
              <Icon name="globe" size={18} />
              <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('language')}>
                {Object.entries(LANGUAGES).map(([code, l]) => (
                  <option key={code} value={code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <button className="backup" onClick={backupNow} title={t('backupNow')}>
              <Icon name="backup" size={18} />
              <span>{t('backupNow')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <p className="date-line">{new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        {backupMsg && <p className="notice">{backupMsg}</p>}
        {error && <p className="notice bad">{t('noServer')}</p>}

        {tab === 'in' && <EntryPage kind="income" itemNames={itemNames} todayEntries={todayEntries} onSaved={load} />}
        {tab === 'out' && <EntryPage kind="expense" itemNames={itemNames} todayEntries={todayEntries} onSaved={load} />}
        {tab === 'dash' && <Dashboard range={range} setRange={setRange} entries={entries} daily={daily} items={items} />}
        {tab === 'list' && <Records range={range} setRange={setRange} entries={entries} onDelete={remove} />}
      </main>
    </>
  );
}
