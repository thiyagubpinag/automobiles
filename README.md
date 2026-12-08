# Garage Ledger – Automobile Shop Revenue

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
3. Pick a period to see totals, profit and a chart: Today, Last 7 days, This month, Last month, Last 30 days, Last 2 / 3 / 6 months, Last 1 year, All time, or "Pick dates" for your own From/To range.

## Items & stock
The **Items** tab (பொருட்கள்) is your item list. Items added here appear as suggestions in the *Item name* box on the Money In / Money Out pages, and any new item name you type there is added to the list automatically.
- **Add stock:** enter the item name, the **quantity bought** and the **amount spent** (plus date and how it was paid) and press the button. This is saved as a **Money Out** entry (*Spare parts purchase*), so the spending shows up in Records and the Revenue Dashboard. Leave quantity and amount empty to only add the name. The *Add stock* button on a row fills in the name for you.
- **Table** (all time): opening stock, bought, sold, **in stock** (= opening stock + bought − sold; red when 0 or less), money spent buying and money earned selling.
- **Opening stock:** type the quantity the shop already had before using the app directly in the table (saved when you click away). It has no cost attached.
- An item that has entries cannot be removed; unused items show a bin icon. Selling uses the same *Item name* + *Quantity* boxes on **Money In**.
- Phone backups (`.xlsx`) include the item list and opening stock, and Restore brings them back.

## Backups
- **Automatic:** after every entry you add or delete, the app refreshes `data/backups/auto-YYYY-MM-DD.db` (one file per day, so there is a copy of each day's last state).
- **Manual:** press **Backup now** at the top of the page. It saves a new `data/backups/backup-<date>_<time>.db` (never overwritten) and also downloads a copy you can keep on a USB drive.
- **Restore:** stop the app, copy the backup file to `data/shop.db`, start the app again.
- Backups in `data/backups` are on the same computer, so copy them elsewhere now and then.

## Language
The app opens in **Tamil (தமிழ்)** by default. Use the language box at the top to switch to English; the choice is remembered on that computer.
Existing entries keep working in either language (categories are stored once and only their display text is translated).
To add another language, edit `src/i18n.jsx`: copy the `ta` block, translate the values and add it to `LANGUAGES`.

## Android app (runs fully on the phone, no computer needed)
The same app can be installed on an Android phone. It has its **own SQLite database stored on the phone**
(separate from the `data/shop.db` file on the computer). Needs Android 8.0 or newer.

One-time setup on the computer:
1. Install **Android Studio** (https://developer.android.com/studio). It includes the Java and Android SDK needed.
   When it asks, let it install the SDK platform it suggests (API 37).
2. In this project folder run `npm install` once.

Build and run:
1. `npm run android:sync` – builds the website and copies it into the `android/` project (repeat after every code change).
2. `npm run android:open` – opens the project in Android Studio. Wait for the "Gradle sync" to finish.
3. **On a phone:** turn on *Developer options → USB debugging*, connect the phone with a USB cable, choose it in the device list at the top and press the green **Run** button.
   **On an emulator:** create one in *Device Manager* and press **Run**.

Make an installable APK file to give to the shop:
- Android Studio → **Build → Build Bundle(s) / APK(s) → Build APK(s)**. The file appears in `android/app/build/outputs/apk/debug/app-debug.apk`.
- Send it to the phone (USB, WhatsApp, Drive), open it and allow *Install unknown apps* when asked.

Notes
- **Backup now** on the phone saves a `backup-<date>_<time>.xlsx` Excel file (sheets "Entries" and "Items"; open it in Excel or Google Sheets) and opens the share sheet – send it to Google Drive / WhatsApp / e-mail to keep it safe. A copy of the day's data is also refreshed automatically inside the app after every change.
- **Uninstalling the app deletes its data**, so take a backup first.
- **Restore (மீட்டெடு):** press **Restore** at the top and pick a backup `.xlsx` Excel file (the one made by *Backup now* on the phone; older `.json` backups still work). Entries that are missing are added back; entries already in the app are skipped, so restoring the same file twice does not create duplicates. It never deletes anything. Every entry has a permanent unique ID (`uid`, a random UUID made when the entry is saved and stored in backups) and that ID decides "already in the app". Entries made before IDs existed got an ID worked out from their contents, so old backup files still restore without duplicates. Deleting an entry and then restoring an old backup brings it back. A backup from the phone can also be restored into the desktop app the same way. (The desktop *Backup now* makes a `.db` file; to restore that one, stop the app and copy it over `data/shop.db`.)
- The app icon is made from `assets/`; to change it run `npx @capacitor/assets generate --android`.
- The desktop app (`npm start`) and the Android app share the same code and the same database layout (`shared/queries.js`).
