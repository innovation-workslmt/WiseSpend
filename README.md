<p align="center">
  <img src="assets/logo.png" alt="WiseSpend — black, lime and champagne gold finance tracker" width="680">
</p>

<p align="center">
  A premium, minimalist personal finance tracker for income, expenses, transfers and accounts.<br>
  Black interface, lime accent, champagne gold details. Windows, macOS, Linux and Android.<br>
  No account, no cloud, no tracking — your data stays on your device.
</p>

<p align="center">
  <sub><b>Version 2.2.1</b> · previously released as <b>Sable</b></sub>
</p>

---

## What's new in 2.2

2.2 puts WiseSpend on a phone. The same `index.html`, the same `calc.js`, the same records and the
same features — wrapped in Capacitor, with a phone layout of its own and a data-safety layer that
matters more on a device you could drop in a river.

- **A real Android app.** `com.wisespend.finance`, minSdk 23, targetSdk 35, built from this repository
  with Capacitor. No remote site is loaded: the whole app is inside the APK, and the release APK is
  built **without the INTERNET permission**, so it cannot phone home even by accident.
- **A mobile interface, not a shrunken desktop one.** Bottom navigation (Overview, Transactions,
  Budgets, Insights, Accounts), a floating **Add** button, a bottom-sheet entry form with a large
  amount field, compact KPI cards, quick tiles for budgets and goals, and a "More" sheet for goals,
  recurring, forecast, net worth, calendar, categories and settings. Safe areas, keyboard-aware
  scrolling, haptic feedback, dark and light themes.
- **Data that survives.** The WebView store is still the app's own ledger, but every save is mirrored
  to the app's private files (`WiseSpend/wisespend-ledger.json`) plus five rotating snapshots, and a
  recovery boot path restores the ledger if the WebView store is ever cleared or corrupted. Android
  auto-backup includes both copies.
- **Backups you can actually move.** JSON export through the Android share sheet (Drive, Files, mail),
  JSON restore by picking a file, CSV export, and an "On this device" panel that can restore any of
  the rolling copies. Restores **merge**: they never overwrite the ledger that is already there, and
  the same transaction arriving twice is detected by id *and* by content.
- **Native touches that earn their place.** Splash screen and adaptive icon from the existing artwork,
  status-bar styling that follows the theme, bill reminders for the next 30 days of recurring
  payments, and an optional app lock that uses the phone's own fingerprint/face/PIN — WiseSpend never
  stores a password or any biometric data.

See [Android](#android) for the build and signing steps.

## What's new in 2.1

2.1 turns WiseSpend from a ledger into a planning tool. You can now edit what you already recorded,
search and filter it, set budgets, save towards goals, watch recurring payments, read insights, project
the next 90 days and see your whole net worth. Nothing left the machine: it is still one desktop app
with local storage, and 2.0 data carries over untouched.

Every feature below is a real screenshot of this build, filled with a sample month.

### Overview

<p align="center">
  <img src="assets/screenshot-overview.png" alt="WiseSpend overview with balance, income, spending, savings, account cards, six-month money flow and spending by category" width="880">
</p>

The starting point: total balance, this month's income, spending and savings, one card per account,
six months of money in and out, and where the money went — with the savings rate on the spending card.

### Edit, duplicate and undo

<p align="center">
  <img src="assets/screenshot-edit-transaction.png" alt="Editing an existing transaction in WiseSpend" width="880">
</p>

Every row in the log has **✎ edit**, **⧉ duplicate** and **✕ delete**. Editing opens the same sheet
already filled in, so a wrong category or amount is a two-click fix. Delete asks once (*Sure?*) and then
offers **Undo** for six seconds, because a mis-tap should never cost a record.

### Find anything

<p align="center">
  <img src="assets/screenshot-transactions.png" alt="WiseSpend transactions with search, type, account, category, month and date filters plus a running net" width="880">
</p>

Search by note, amount, category or account while you type. Narrow it by type, account, category, month
or a date range, then sort newest, oldest, highest or lowest. The strip above the list always shows how
many transactions are in view and their net — transfers are excluded, as they always are.

### Budgets

<p align="center">
  <img src="assets/screenshot-budgets.png" alt="WiseSpend budgets with an overall limit and per-category progress" width="880">
</p>

Set one overall monthly limit and a limit per category. Each bar shows what is spent, what is left and
whether you have gone over. **Copy to next month** repeats the plan, and a comparison against last
month shows the direction of travel.

### Savings goals

<p align="center">
  <img src="assets/screenshot-goals.png" alt="WiseSpend savings goals with gold progress rings, required monthly amount and on-track state" width="880">
</p>

Give a goal a target, a date and what you have already saved. The ring shows progress; the line below
shows the amount needed per month and whether you are **On track** or **Behind** for the date you chose.
**Contribute** and **Withdraw** move real money: the goal updates and a matching expense or income is
added to the account you pick.

### Recurring and subscriptions

<p align="center">
  <img src="assets/screenshot-recurring.png" alt="WiseSpend recurring payments and subscriptions with monthly and yearly totals" width="880">
</p>

Salaries, rent, bills and subscriptions with a daily, weekly, monthly, quarterly or yearly cadence.
Subscription totals are normalised to a month and a year, and the next 30 days of payments are listed
in date order so nothing sneaks up on you.

### Insights

<p align="center">
  <img src="assets/screenshot-insights.png" alt="WiseSpend insights with plain-language findings, a six-month chart, top categories and essential versus discretionary spending" width="880">
</p>

WiseSpend Intelligence reads your records and states the facts in plain language: spending against last
month, savings rate, the most expensive day, the largest category, and repeated charges it thinks are
recurring. Below it: six months of income against spending, the top categories, and the split between
essential and discretionary spending (mark categories as essential in Settings).

### Forecast

<p align="center">
  <img src="assets/screenshot-forecast.png" alt="WiseSpend cash-flow forecast for the next 30, 60 and 90 days" width="880">
</p>

A 30, 60 and 90-day projection from your current balance, the last 90 days of daily income and spending,
and what your goals ask for each month. Recurring payments are already inside that history, so they are
counted exactly once — adding the schedule again would make every projection too pessimistic.

### Net worth

<p align="center">
  <img src="assets/screenshot-networth.png" alt="WiseSpend net worth with accounts, assets, liabilities, loans, credit cards and reconciliation" width="880">
</p>

Accounts plus assets, minus liabilities and loan balances, in one figure. Loans keep their principal,
rate, EMI and remaining balance; credit cards show what is outstanding; **Reconcile** records the
difference when the real balance and the app disagree.

### Calendar and reminders

<p align="center">
  <img src="assets/screenshot-calendar.png" alt="WiseSpend financial calendar with recurring payments, goal deadlines and reminders" width="880">
</p>

One timeline of what is coming: recurring payments, goal deadlines and the reminders you add yourself.

### Settings and personalisation

<p align="center">
  <img src="assets/screenshot-settings.png" alt="WiseSpend settings for theme, accent, currency, essential categories and data tools" width="880">
</p>

Dark or light, lime / gold / jade accent, currency code, symbol and locale, essential labels for the
insights split, and all the data tools in one place.

### The basics, unchanged

<p align="center">
  <img src="assets/screenshot-add-transaction.png" alt="WiseSpend new transaction sheet with expense, income and transfer modes" width="820">
</p>

<p align="center"><sub><b>Add transaction</b> — Expense, Income or Transfer in one focused sheet. <b>N</b> opens it anywhere.</sub></p>

<p align="center">
  <img src="assets/screenshot-accounts.png" alt="WiseSpend account cards for a bank, wallet, savings and credit card" width="880">
</p>

<p align="center"><sub><b>Accounts</b> — one card per bank, wallet or card, each with its own accent and balance.</sub></p>

<p align="center">
  <img src="assets/screenshot-categories.png" alt="WiseSpend expense and income categories with emoji and colour" width="880">
</p>

<p align="center"><sub><b>Categories</b> — expense and income categories with emoji and colour, each with its own log.</sub></p>

### Your data, and getting it out

- **Backup JSON** writes the whole store to a file; **Import JSON** merges it back, skipping anything
  already there by id.
- **Export CSV** and **Import CSV** move transactions in and out of spreadsheets. Rows that are already
  present are not imported twice.
- Every save keeps a rotating local snapshot — the last five — so a bad import or a wrong delete is
  recoverable.
- All of it is local. There is no account, no sync and no network call.

## Design system

WiseSpend is built from a small, fixed set of tokens. Nothing in the app uses a colour outside this list.

### Colour

| Token | Value | Used for |
|---|---|---|
| Main background | `#08080A` | App canvas |
| Soft background | `#0B0B0E` | Recessed areas, light-theme hints |
| Surface · primary | `#101014` | Cards and panels |
| Surface · secondary | `#15151A` | Inputs, filter chips, hovered rows |
| Surface · raised | `#1B1B21` | Tracks, pressed states, badges |
| Border · subtle | `rgba(255,255,255,.075)` | Card and section borders |
| Border · strong | `rgba(255,255,255,.14)` | Inputs, buttons, sheet edge |
| Text · primary | `#F4F3EE` | Headings and amounts |
| Text · secondary | `#D6D5CE` | Row titles, secondary figures |
| Text · muted | `#8B8A93` | Labels, navigation, captions |
| Text · faint | `#65646D` | Metadata, timestamps, emoji-free hints |
| Lime · primary | `#CDEF6E` | Primary buttons, active navigation, focus, highlights |
| Lime · deep | `#A9CE3F` | Gradient end of lime fills and bars |
| Jade | `#79E2AF` | Income, positive values |
| Coral | `#FF8F7B` | Expenses, destructive actions, errors |
| Lilac | `#BCA9FF` | Transfers |
| Amber | `#F5CE73` | Category accent |
| Sky | `#8FCDF5` | Category accent |
| Rose | `#F5A8C0` | Category accent |
| Champagne gold · heritage | `#E8D3A9` | Savings, goals, brand gradient, legacy accent |
| Text on lime | `#0A0A0B` | Labels on primary buttons |

Colour is never decorative: jade always means money in, coral always means money out, lilac always means
a transfer, and gold always means money kept.

### Typography

| Role | Font | Weights | Notes |
|---|---|---|---|
| Display | **Space Grotesk** | 400 / 500 / 600 / 700 | Page headings, balances, statistics, account figures, amounts |
| Body | **Inter** | 400 / 500 / 600 | Navigation, labels, notes, inputs |

- Page heading: Space Grotesk 600, 30px, `-0.028em`.
- Hero balance: Space Grotesk 600, 58px, `-0.035em`, tabular figures, small muted `₹` prefix.
- Statistics and KPI values: Space Grotesk 500, 20px, tabular figures.
- Eyebrow labels: Inter 600, 10px, `0.19em`, uppercase, faint.

### Shape, depth and motion

- Radii: `26px` hero, `20px` cards, `16px` account and icon tiles, `11px` inputs.
- One-pixel borders at 7.5% white; elevation comes from surface contrast, not heavy shadows.
- Hero has a lime-to-gold hairline along its top edge and two restrained radial washes (lime top-left, gold bottom-right).
- Transitions are 160–180ms; hover lifts cards by 2px; charts animate width/height over 400ms.

### The gold thread

1.x was champagne gold on black. 2.x keeps that identity as a second voice rather than dropping it:
the brand mark is a lime-to-gold gradient, the hero hairline fades lime into gold, the savings KPI is
rendered in gold, goal rings are gold, the Savings account glows gold, and the accent switch still offers
**Gold** (champagne) alongside **Lime** and **Jade**.

## What it does

- **Overview** — total balance, this month's income / spent / saved, account cards, six-month money-in-and-out chart, spending by category, recent transactions
- **Transactions** — search and filters, four sort orders, running net, edit, duplicate, delete with undo
- **Accounts** — one per bank, wallet or card, each with an opening balance, colour and full log
- **Categories** — custom expense and income categories with emoji and colour, each with its own log
- **Budgets** — monthly overall and per-category limits with progress, copy-forward and last-month comparison
- **Goals** — savings targets with progress rings, monthly requirement and on-track state
- **Recurring** — scheduled income and expenses, subscription totals, next 30 days
- **Insights** — plain-language findings, six-month chart, top categories, essential vs discretionary
- **Forecast** — 30, 60 and 90-day projected balance
- **Net worth** — assets, liabilities, loans, credit card outstanding and reconciliation
- **Calendar** — recurring payments, goal deadlines and reminders
- **Settings** — theme, accent, currency, locale, essential labels, backup / export / import
- **Keyboard** — `N` new transaction, `/` search, `Esc` close

Balance of an account = opening balance + income − expenses − transfers out + transfers in.

## Upgrading from Sable or WiseSpend 2.0

WiseSpend used to be Sable, and renaming an Electron app moves the folder it keeps its data in
(`%APPDATA%/Sable` on Windows, `~/Library/Application Support/Sable` on macOS). 2.0.1 and later handle it:
on the first launch, WiseSpend reads the Sable store through a throwaway profile and adopts it.

- A fresh WiseSpend profile is **replaced** with your Sable accounts, categories, transactions and accent.
- A profile that already has entries is **merged** by id, so nothing is duplicated and nothing is deleted.
- The imported store is staged as `sable-recovered.json` in the WiseSpend data folder and removed once
  the app has adopted it; a `.legacy-store-checked` marker makes the migration a one-time step.
- That marker is only written after a successful import, or when there is no Sable profile to read. If the
  old store cannot be read (Sable still running, for example), the next launch tries again.
- The 1.x champagne accent preference carries over as the **Gold** accent.
- On launch the Overview shows a one-time "Recovered from Sable" note with what was carried over.
- Your Sable installation is left untouched — uninstall it once you have checked that your numbers are there.

**From 2.0.3 to 2.1** there is nothing to do. Budgets, goals, recurring items, reminders, loans, assets
and liabilities are new lists added next to your existing data; accounts, categories, transactions and
preferences are read exactly as 2.0 wrote them.

## Download

Go to **[Releases](../../releases/latest)** and pick your file:

| Platform | File |
|---|---|
| Windows | `WiseSpend-Setup-<version>.exe` |
| Mac (Apple Silicon) | `WiseSpend-<version>-arm64.dmg` |
| Mac (Intel) | `WiseSpend-<version>-x64.dmg` |

The installers are not code-signed, so Windows and Mac show a warning the first time:

- **Windows:** "Windows protected your PC" → *More info* → *Run anyway*
- **Mac:** right-click the app → *Open* → *Open*, or in Terminal: `xattr -cr /Applications/WiseSpend.app`

## Run it yourself

Requires [Node.js](https://nodejs.org).

```
npm install
npm start
```

If Electron's installer script is blocked during `npm install`, run:

```
node node_modules/electron/install.js
npm start
```

## Tests

The money maths lives in `calc.js` and is covered by Node's built-in test runner — no extra dependencies:

```
npm test
```

18 tests cover account balances, transfers not changing the total, monthly totals, category spending,
budget progress, goal pace, recurring cadence, the forecast (including recurring payments being counted
once) and net worth. The app and the tests run the same file, so a test can never pass against a copy
that drifted from what ships.

## Build an installer

```
npm run dist:win     # Windows .exe
npm run dist:mac     # Mac .dmg (must be run on a Mac)
```

If Windows complains about symbolic links while building, turn on **Developer Mode**
(Settings → System → For developers) and retry.

## Releasing a new version

1. Change `"version"` in `package.json` (e.g. `2.2.0`) and the version in `index.html`.
2. Create a GitHub Release with tag `v2.2.0`.
3. The workflow in `.github/workflows/release.yml` builds the installers and attaches them automatically.

Repo setting needed once: **Settings → Actions → General → Workflow permissions → Read and write permissions**.

## What changed

### 2.1.0

- **Edit, duplicate and delete transactions.** The edit sheet opens filled in; duplicates keep every
  field and take today's date; deletes ask once and offer a six-second Undo.
- **Search and filters** across notes, amounts, categories and accounts, with type / account / category /
  month / date-range filters, four sort orders and a running count and net.
- **CSV export and import** and **JSON backup and restore**, both with duplicate detection, plus five
  rotating local snapshots that every save writes.
- **Budgets** — an overall monthly limit and per-category limits, with progress, over-budget states,
  copy-to-next-month and a last-month comparison.
- **Savings goals** — target, date, gold progress ring, required monthly amount, on-track state, and
  contribute / withdraw that writes a matching transaction.
- **Recurring payments and subscriptions** — five cadences, subscription totals per month and year, and
  the next 30 days of scheduled payments.
- **Insights** — WiseSpend Intelligence findings, a six-month income/spending chart, top categories and
  an essential-vs-discretionary split.
- **Forecast** — 30, 60 and 90-day projected balance from the last 90 days plus goal requirements.
  Recurring payments are counted once: they are already inside the historical average.
- **Net worth** — accounts, assets, liabilities, loans and credit card outstanding, with per-account
  reconciliation.
- **Calendar** — recurring payments, goal deadlines and personal reminders in one timeline.
- **Settings** — theme, accent, currency, symbol and locale, essential category labels, and the data tools.
- **Keyboard shortcuts** — `N`, `/` and `Esc`.
- Version is now 2.1.0 in the app, the window title, the installers and the sidebar.

### 2.0.3

- A Sable store that is locked or otherwise unreadable (for example because Sable is still running) is no longer
  written off: the import is retried on the next launch instead of being marked as checked.
- The staged `sable-recovered.json` copy is removed once the app has adopted it.

### 2.0.2

- Fixed the **Got it** button on the recovery banner, which did nothing, so the note could not be dismissed.

### 2.0.1

- The app is now **WiseSpend** in name as well as design: `com.wisespend.finance`, `WiseSpend-Setup-*.exe`,
  `WiseSpend-*.dmg`, and the repository is `innovation-workslmt/WiseSpend`.
- The version is visible in the app at the foot of the sidebar, and the window and installers report the
  same build.
- **Fixed the broken upgrade.** Sable's data folder is read on first launch and adopted or merged, so upgrading no
  longer looks like an empty app (see *Upgrading from Sable*).
- More of the original gold: the remembered currency symbol on balances, the active navigation bar, the divider
  above the sidebar settings, the current month on the money flow chart and the sheet edge all pick up champagne.

### 2.0.0

- Complete visual redesign to the WiseSpend design language: black canvas, lime accent, Space Grotesk display type, 26/20px radii, hairline borders, tabular financial figures.
- New brand mark, app icon and wordmark (lime-to-gold gradient) replacing the gold "S".
- New six-month money flow chart on the Overview, plus a savings rate chip on spending.
- Semantic colour across the app: jade income, coral expenses, lilac transfers, gold savings.
- The champagne gold of 1.x is preserved as a secondary accent and remains selectable as an app accent.
- Existing data is kept: the app reads the old `sable-v1` store and migrates it to `wisespend-v2`.

## How it is built

One `index.html` with inline CSS and vanilla JavaScript. The money maths is a separate plain-JS module
so it can be tested. Two thin shells share those files:

- **Electron** (`main.js` + `preload.js`) for Windows, macOS and Linux. Unchanged in 2.2.
- **Capacitor** (`mobile/`, `android/`) for Android.

The shared frontend never talks to a plugin or to Electron. It calls `window.WSPlatform`, which is
provided by `mobile/platform.js` on a phone and is simply absent on the desktop, where the existing
`preload.js` path still applies.

```
WiseSpend/
├── .github/workflows/release.yml
├── assets/          icon, wordmark and the screenshots above
├── calc.js          balances, budgets, goals, recurring, forecast, net worth, backup merge
├── index.html       the entire app
├── legacy-read.html blank page used to read an old Sable profile
├── main.js          Electron window + the Sable upgrade path
├── preload.js       hands the staged Sable store to the app
├── mobile/
│   ├── platform.js  the only file that touches Capacitor plugins
│   ├── mobile.js    phone shell: tab bar, sheets, settings, back button
│   ├── mobile.css   the phone layout, scoped to body.ws-mobile
│   └── fonts/       Inter + Space Grotesk, bundled (no Google Fonts request)
├── scripts/
│   ├── sync-web.js          builds www/ from the files above
│   ├── serve-www.js         serves www/ for a browser look at 390px
│   ├── android-assets.ps1   icons, adaptive icon, splash, notification icon
│   ├── make-keystore.sh     creates the release keystore outside the repo
│   └── fetch-fonts.js       one-time font downloader
├── android/         the Capacitor Android project (Gradle, icons, signing)
├── test/            node:test suites for calc.js
├── package.json     app + installer config
└── README.md
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Runs the desktop app with Electron |
| `npm test` | The `calc.js` suite (`node --test`) |
| `npm run dist:win` / `dist:mac` / `dist:linux` | Desktop installers into `dist/` |
| `npm run android:web` | Rebuilds `www/` from `index.html`, `calc.js` and `mobile/` |
| `npm run android:sync` | Rebuilds `www/` and copies it into the Android project |
| `npm run android:open` | Opens `android/` in Android Studio |
| `npm run android:debug` | Builds the debug APK |
| `npm run android:release` | Builds the signed release APK |
| `npm run android:bundle` | Builds the signed `.aab` for Google Play |
| `npm run android:assets` | Regenerates icons and splash screens from `assets/icon.png` |

## Android

### Requirements

- **JDK 21** (Gradle 8.11 and AGP 8.7 do not accept JDK 26).
- **Android SDK** with `platforms;android-35`, `build-tools;35.0.0`, `platform-tools`.
- Node 20+.

Point Gradle at the SDK either with `ANDROID_HOME` or with `android/local.properties`:

```properties
sdk.dir=C:/Users/you/Android/sdk
```

### Build an APK

```bash
npm install
npm run android:sync            # www/ + cap sync android
cd android && ./gradlew assembleDebug     # Windows: gradlew.bat assembleDebug
```

The APK lands at `android/app/build/outputs/apk/debug/app-debug.apk`. Install it with
`adb install -r android/app/build/outputs/apk/debug/app-debug.apk`, or copy it to the phone and open it
(allow "install unknown apps" for your file manager).

### Sign a release

Release signing reads `android/keystore.properties`, which is **git-ignored**, or the environment
variables `WISESPEND_KEYSTORE`, `WISESPEND_STORE_PASSWORD`, `WISESPEND_KEY_ALIAS` and
`WISESPEND_KEY_PASSWORD` in CI. Generate the key once:

```bash
bash scripts/make-keystore.sh   # writes ~/.wisespend/wisespend-release.jks + android/keystore.properties
npm run android:release         # -> android/app/build/outputs/apk/release/app-release.apk
npm run android:bundle          # -> android/app/build/outputs/bundle/release/app-release.aab
```

Back up the `.jks` file and its password: every future update to a published app must be signed with
the same key. Nothing secret is committed — `android/keystore.properties`, `*.jks` and `*.keystore`
are all in `.gitignore`.

In CI the key arrives as four repository secrets — `ANDROID_KEYSTORE_BASE64` (the `.jks`, base64),
`ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` — which the `android` job
decodes into `android/keystore.properties` before Gradle runs. The job verifies the built APK with
`apksigner` and stages it as `WiseSpend-<version>.apk`; a tag whose secret is missing stages nothing
and publishes nothing, so an unsigned APK can never reach a release. Debug APKs and `.aab` bundles
stay build artifacts only.

### Where the built files land

```
android/app/build/outputs/apk/debug/app-debug.apk
android/app/build/outputs/apk/release/app-release.apk
android/app/build/outputs/bundle/release/app-release.aab
```

`npm run dist:win` / `dist:mac` / `dist:linux` write the desktop installers to `dist/`. A release
carries exactly one APK, `WiseSpend-<version>.apk`, plus `WiseSpend-Setup-<version>.exe`,
`WiseSpend-<version>-x64.dmg` / `-arm64.dmg`, `WiseSpend-<version>.AppImage` and
`WiseSpend-<version>.deb`.

### Versioning

`versionName` comes from `package.json` (`2.2.1`), and `versionCode` is derived from it as
`major*1000 + minor*100 + patch` — so 2.2.0 is `2200`, and 2.2.3 would be `2203`. Bump `package.json`
and rebuild; nothing else needs editing.

### What is inside the APK

- `www/` — built by `scripts/sync-web.js` from the same `index.html` and `calc.js` the desktop uses,
  plus the mobile layer and the bundled fonts. The Google Fonts `<link>` is stripped and replaced with
  local files, and a CSP that allows nothing but the app's own assets.
- `com.wisespend.finance`, label **WiseSpend**, minSdk 23, targetSdk 35.
- Permissions: notifications, exact alarms (for bill reminders), biometrics, vibrate. **No INTERNET,
  no location, no contacts, no SMS, no storage-wide access.**
- Two small local plugins in `android/app/src/main/java/com/wisespend/finance/`: `AppLockPlugin`
  (delegates to `BiometricPrompt` / the system credential prompt) and `ChromePlugin` (paints the strip
  behind the transparent Android 15 system bars in the app's theme colour).
- Android 15 targets are edge-to-edge, so `android.adjustMarginsForEdgeToEdge` is `force` in
  `capacitor.config.json`: Capacitor keeps the WebView clear of the status bar and the gesture bar.

### Where the data lives

| Copy | Location | Written by |
| --- | --- | --- |
| Primary | WebView `localStorage` key `wisespend-v2` | the app, on every save |
| Device copy | `files/WiseSpend/wisespend-ledger.json` | `platform.js`, debounced after each save |
| Rolling copies | `files/WiseSpend/snapshots/*.json` (last 5) | same |
| Exports | `files/exports/` then handed to the share sheet | backup / CSV export |

Nothing is uploaded. Android auto-backup (`backup_rules.xml`, `data_extraction_rules.xml`) includes
the ledger and its copies, so a phone migration keeps the records.

### Sharing data with the desktop app

Settings → **Backups & restore** → *Export* writes a JSON backup and opens the Android share sheet.
On the desktop, Settings → *Import JSON* reads that file. The reverse works too. Imports merge — they
never replace a ledger, and records already present are skipped by id and by content.

## Roadmap

Not in 2.2, and not promised:

- Multi-currency accounts with exchange rates
- Reordering Overview cards
- iOS build from the same Capacitor project
- Widgets or quick-add shortcuts

## License

MIT
