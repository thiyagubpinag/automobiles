import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGES, useLang } from './i18n.jsx';
import Icon from './Icons.jsx';
import Logo from './Logo.jsx';
import EntryPage from './EntryPage.jsx';
import ItemsPage from './ItemsPage.jsx';
import Dashboard from './Dashboard.jsx';
import Records from './Records.jsx';
import { api } from './api.js';
import { rangeFor, todayStr } from './util.js';

const TABS = [
  ['in', 'tabIn', 'in'],
  ['out', 'tabOut', 'out'],
  ['stock', 'tabStock', 'box'],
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
  const [custom, setCustom] = useState(() => ({ from: rangeFor('month').from, to: todayStr() })); // for the 'Custom' range
  const [entries, setEntries] = useState([]);
  const [todayEntries, setTodayEntries] = useState([]);
  const [daily, setDaily] = useState([]);
  const [items, setItems] = useState([]);
  const [itemNames, setItemNames] = useState([]);
  const [stock, setStock] = useState([]);
  const [error, setError] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');

  async function backupNow() {
    setBackupMsg(t('backupSaving'));
    try {
      setBackupMsg(t('backupSaved', { name: await api.backup() }));
    } catch {
      setBackupMsg(t('backupFailed'));
    }
  }

  const fileInput = useRef(null);
  async function restoreFile(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the same file be chosen again later
    if (!file) return;
    setBackupMsg(t('restoring'));
    try {
      let text;
      if (/\.xlsx$/i.test(file.name)) {
        const { xlsxToBackupText } = await import('./excel.js');
        text = await xlsxToBackupText(await file.arrayBuffer()); // Excel backup -> same data the .json backup holds
      } else {
        text = await file.text();
      }
      const r = await api.restore(text);
      setBackupMsg(t('restoreDone', r) + (r.invalid ? t('restoreInvalid', r) : ''));
      load();
    } catch {
      setBackupMsg(t('restoreFailed'));
    }
  }

  const load = useCallback(async () => {
    try {
      const { from, to } = rangeFor(range, custom);
      const today = todayStr();
      const [e, d, i, n, td, st] = await Promise.all([
        api.entries(from, to),
        api.daily(from, to),
        api.items(from, to),
        api.itemNames(),
        api.entries(today, today),
        api.products(),
      ]);
      setEntries(e);
      setDaily(d);
      setItems(i);
      setItemNames(n);
      setStock(st);
      setTodayEntries(td);
      setError(false);
    } catch {
      setError(true);
    }
  }, [range, custom]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(id) {
    if (!window.confirm(t('confirmDelete'))) return;
    try {
      await api.remove(id);
    } finally {
      load();
    }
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
            <input ref={fileInput} type="file" hidden onChange={restoreFile} />
            <button className="restore" onClick={() => fileInput.current.click()} title={t('restore')}>
              <Icon name="restore" size={18} />
              <span>{t('restore')}</span>
            </button>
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

        {tab === 'in' && <EntryPage kind="income" itemNames={itemNames} stock={stock} todayEntries={todayEntries} onSaved={load} />}
        {tab === 'out' && <EntryPage kind="expense" itemNames={itemNames} stock={stock} todayEntries={todayEntries} onSaved={load} />}
        {tab === 'stock' && <ItemsPage stock={stock} onChanged={load} />}
        {tab === 'dash' && <Dashboard range={range} setRange={setRange} custom={custom} setCustom={setCustom} entries={entries} daily={daily} items={items} />}
        {tab === 'list' && <Records range={range} setRange={setRange} custom={custom} setCustom={setCustom} entries={entries} onDelete={remove} />}
      </main>
    </>
  );
}
