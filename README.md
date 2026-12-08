# Automobile Shop Revenue

Simple local app to record daily money in / money out for an automobile shop and see revenue and profit.
Everything runs on your own computer. Data is stored in one SQLite file: `data/shop.db`.

## Requirements
- Node.js 22.5 or newer (uses the built-in `node:sqlite`, nothing else to install for the database)

## First time
```
npm install
```

## Run every day
```
npm start
```
Then open http://localhost:3001

(For development with hot reload use `npm run dev` and open http://localhost:5173.)

## Backup
Copy the file `data/shop.db` to a USB drive / cloud folder. To restore, put it back in `data/`.

## Using the app
Four tabs at the top (bottom bar on a phone):
- **வரவு / Money In** and **செலவு / Money Out** – add an entry (big amount box, tap a category, item name + quantity are optional).
- **Revenue Dashboard** – money in, money out, profit, day-by-day chart, breakdown by category and items sold/bought.
- **Records** – full list with filters (all / in / out), search and delete.

Older notes:
1. Choose **Money In** (customer paid) or **Money Out** (shop spent).
2. Pick what it was for, type the amount, press **Save entry**.
3. Use Today / Last 7 days / This month / Last 30 days to see totals, profit and a day-by-day chart.

## Backups
- **Automatic:** after every entry you add or delete, the app refreshes `data/backups/auto-YYYY-MM-DD.db` (one file per day, so there is a copy of each day's last state).
- **Manual:** press **Backup now** at the top of the page. It saves a new `data/backups/backup-<date>_<time>.db` (never overwritten) and also downloads a copy you can keep on a USB drive.
- **Restore:** stop the app, copy the backup file to `data/shop.db`, start the app again.
- Backups in `data/backups` are on the same computer, so copy them elsewhere now and then.

## Language
The app opens in **Tamil (தமிழ்)** by default. Use the language box at the top to switch to English; the choice is remembered on that computer.
Existing entries keep working in either language (categories are stored once and only their display text is translated).
To add another language, edit `src/i18n.jsx`: copy the `ta` block, translate the values and add it to `LANGUAGES`.
