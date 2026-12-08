import { createContext, useContext, useEffect, useState } from 'react';

// To add another language: copy one block below, translate the values, add it to LANGUAGES.
// Category / payment keys (e.g. 'Washing', 'Cash') are what is stored in the database;
// only their display text is translated, so old entries keep working in any language.
const en = {
  appTitle: 'Shop Revenue',
  tagline: 'Automobile shop accounts',
  language: 'Language',
  tabIn: 'Money In',
  tabOut: 'Money Out',
  tabDash: 'Revenue Dashboard',
  tabList: 'Records',
  titleIn: 'Record money in',
  titleOut: 'Record money out',
  subIn: 'Add what the shop earned — services, parts sold, washing.',
  subOut: 'Add what the shop spent — parts bought, salary, rent.',
  savedOk: 'Saved successfully',
  todayEntries: "Today's entries",
  todayTotal: 'Today total',
  all: 'All time',
  incomeByCat: 'Money in by category',
  expenseByCat: 'Money out by category',
  search: 'Search item, vehicle, note…',
  filterAll: 'All',
  showing: 'Showing',
  total: 'Total',
  backupNow: 'Backup now',
  backupSaving: 'Saving backup…',
  backupSaved: 'Backup saved: {name}',
  backupFailed: 'Backup failed',
  restore: 'Restore',
  restoring: 'Restoring…',
  restoreDone: 'Restored: {added} new entries added, {skipped} were already there.',
  restoreInvalid: ' {invalid} invalid rows skipped.',
  restoreFailed: 'Restore failed. Please choose a backup .json file.',
  noServer: 'Cannot reach the shop database. Make sure the app is started (npm start).',
  addEntry: 'Add an entry',
  date: 'Date',
  whatFor: 'What for',
  itemName: 'Item name (optional)',
  itemPlaceholder: 'e.g. Engine oil 1L',
  quantity: 'Quantity (optional)',
  totalAmount: 'Total amount (₹)',
  paidBy: 'Paid by',
  vehicle: 'Vehicle number (optional)',
  note: 'Note (optional)',
  notePlaceholder: 'e.g. Oil change',
  save: 'Save entry',
  saving: 'Saving…',
  saveFailed: 'Could not save. Please try again.',
  today: 'Today',
  week: 'Last 7 days',
  month: 'This month',
  '30': 'Last 30 days',
  moneyIn: 'Money In',
  moneyOut: 'Money Out',
  profit: 'Profit',
  loss: 'Loss',
  dayByDay: 'Day by day',
  legendIn: 'in',
  legendOut: 'out',
  itemsTitle: 'Items sold & bought',
  item: 'Item',
  soldQty: 'Sold qty',
  soldAmt: 'Sold ₹',
  boughtQty: 'Bought qty',
  boughtAmt: 'Bought ₹',
  entries: 'Entries',
  noEntries: 'Nothing recorded for this period yet.',
  qty: 'Qty',
  amount: 'Amount',
  confirmDelete: 'Delete this entry?',
  deleteEntry: 'Delete entry',
  cat: {
    'Service / Repair': 'Service / Repair',
    'Spare parts sale': 'Spare parts sale',
    Washing: 'Washing',
    'Other income': 'Other income',
    'Spare parts purchase': 'Spare parts purchase',
    Salary: 'Salary',
    Rent: 'Rent',
    Electricity: 'Electricity',
    Tools: 'Tools',
    'Other expense': 'Other expense',
    Cash: 'Cash',
    UPI: 'UPI',
    Card: 'Card',
  },
};

const ta = {
  appTitle: 'கடை வருவாய்',
  tagline: 'ஆட்டோமொபைல் கடை கணக்கு',
  language: 'மொழி',
  tabIn: 'வரவு',
  tabOut: 'செலவு',
  tabDash: 'வருவாய் டாஷ்போர்டு',
  tabList: 'பதிவுகள் பட்டியல்',
  titleIn: 'வரவைப் பதிவு செய்',
  titleOut: 'செலவைப் பதிவு செய்',
  subIn: 'கடைக்கு வந்த பணத்தைச் சேர்க்கவும் — சர்வீஸ், உதிரிபாகங்கள் விற்பனை, வாகனம் கழுவுதல்.',
  subOut: 'கடை செலவழித்த பணத்தைச் சேர்க்கவும் — உதிரிபாகங்கள், சம்பளம், வாடகை.',
  savedOk: 'வெற்றிகரமாகச் சேமிக்கப்பட்டது',
  todayEntries: 'இன்றைய பதிவுகள்',
  todayTotal: 'இன்றைய மொத்தம்',
  all: 'எல்லா நாட்களும்',
  incomeByCat: 'வரவு – வகை வாரியாக',
  expenseByCat: 'செலவு – வகை வாரியாக',
  search: 'பொருள், வாகனம், குறிப்பு தேடு…',
  filterAll: 'அனைத்தும்',
  showing: 'காட்டப்படுவது',
  total: 'மொத்தம்',
  backupNow: 'காப்புப்பிரதி எடு',
  backupSaving: 'காப்புப்பிரதி சேமிக்கப்படுகிறது…',
  backupSaved: 'காப்புப்பிரதி சேமிக்கப்பட்டது: {name}',
  backupFailed: 'காப்புப்பிரதி தோல்வியடைந்தது',
  restore: 'மீட்டெடு',
  restoring: 'மீட்டெடுக்கிறது…',
  restoreDone: 'மீட்டெடுக்கப்பட்டது: {added} புதிய பதிவுகள் சேர்க்கப்பட்டன, {skipped} ஏற்கனவே இருந்தன.',
  restoreInvalid: ' {invalid} தவறான வரிகள் தவிர்க்கப்பட்டன.',
  restoreFailed: 'மீட்டெடுக்க முடியவில்லை. காப்புப்பிரதி .json கோப்பைத் தேர்ந்தெடுக்கவும்.',
  noServer: 'கடை தரவுத்தளத்தை அணுக முடியவில்லை. செயலி இயங்குகிறதா என்று பார்க்கவும் (npm start).',
  addEntry: 'பதிவைச் சேர்',
  date: 'தேதி',
  whatFor: 'எதற்காக',
  itemName: 'பொருளின் பெயர் (விருப்பம்)',
  itemPlaceholder: 'எ.கா. என்ஜின் ஆயில் 1L',
  quantity: 'எண்ணிக்கை (விருப்பம்)',
  totalAmount: 'மொத்தத் தொகை (₹)',
  paidBy: 'பணம் செலுத்திய முறை',
  vehicle: 'வாகன எண் (விருப்பம்)',
  note: 'குறிப்பு (விருப்பம்)',
  notePlaceholder: 'எ.கா. ஆயில் மாற்றம்',
  save: 'பதிவைச் சேமி',
  saving: 'சேமிக்கிறது…',
  saveFailed: 'சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.',
  today: 'இன்று',
  week: 'கடந்த 7 நாட்கள்',
  month: 'இந்த மாதம்',
  '30': 'கடந்த 30 நாட்கள்',
  moneyIn: 'வரவு',
  moneyOut: 'செலவு',
  profit: 'லாபம்',
  loss: 'நஷ்டம்',
  dayByDay: 'நாள் வாரியாக',
  legendIn: 'வரவு',
  legendOut: 'செலவு',
  itemsTitle: 'விற்ற & வாங்கிய பொருட்கள்',
  item: 'பொருள்',
  soldQty: 'விற்ற எண்ணிக்கை',
  soldAmt: 'விற்ற தொகை ₹',
  boughtQty: 'வாங்கிய எண்ணிக்கை',
  boughtAmt: 'வாங்கிய தொகை ₹',
  entries: 'பதிவுகள்',
  noEntries: 'இந்தக் காலத்தில் இன்னும் எந்தப் பதிவும் இல்லை.',
  qty: 'எண்ணிக்கை',
  amount: 'தொகை',
  confirmDelete: 'இந்தப் பதிவை நீக்கவா?',
  deleteEntry: 'பதிவை நீக்கு',
  cat: {
    'Service / Repair': 'சர்வீஸ் / பழுது பார்த்தல்',
    'Spare parts sale': 'உதிரிபாகங்கள் விற்பனை',
    Washing: 'வாகனம் கழுவுதல்',
    'Other income': 'மற்ற வருமானம்',
    'Spare parts purchase': 'உதிரிபாகங்கள் வாங்கியது',
    Salary: 'சம்பளம்',
    Rent: 'வாடகை',
    Electricity: 'மின்கட்டணம்',
    Tools: 'கருவிகள்',
    'Other expense': 'மற்ற செலவு',
    Cash: 'பணம்',
    UPI: 'UPI',
    Card: 'கார்டு',
  },
};

// code -> { label shown in the language picker, locale for dates, texts }
export const LANGUAGES = {
  ta: { label: 'தமிழ்', locale: 'ta-IN', text: ta },
  en: { label: 'English', locale: 'en-IN', text: en },
};

const DEFAULT_LANG = 'ta'; // Tamil first
const LangContext = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => {
    const saved = localStorage.getItem('lang');
    return saved in LANGUAGES ? saved : DEFAULT_LANG;
  });

  useEffect(() => {
    localStorage.setItem('lang', lang);
    document.documentElement.lang = lang;
    document.title = LANGUAGES[lang].text.appTitle;
  }, [lang]);

  const { text, locale } = LANGUAGES[lang];
  // t('key') or t('key', { name: 'x' }) for "{name}" placeholders
  const t = (key, vars = {}) => String(text[key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  // translate a stored category / payment value; unknown (custom or old) values are shown as stored
  const tc = (value) => text.cat[value] ?? value;

  return <LangContext.Provider value={{ lang, setLang, locale, t, tc }}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
