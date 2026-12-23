# WiseSpend — Complete History, Feature Specification & Rebuild Blueprint

> A single-source reference covering **everything built so far** (from `Sable 1.0.0` through `WiseSpend 2.2.1` and the `2026-12-23` core audit), **every feature in the app**, the **exact data schema, formulas, and design system**, and the **lessons learned** so you can rebuild or evolve a clean new version from scratch without losing anything or repeating past bugs.

*(For the original chronological engineering log covering `1.0.0`–`2.1.0`, see `HISTORY.md`.)*

---

## Contents

1. [Product Overview & Core Principles](#1-product-overview--core-principles)
2. [Complete App History (Timeline & Every Release)](#2-complete-app-history-timeline--every-release)
3. [Complete Feature Inventory (All 12 Views + Shells)](#3-complete-feature-inventory-all-12-views--shells)
4. [Data Model & Storage Specification](#4-data-model--storage-specification)
5. [Core Financial Formulas & Rules (`calc.js`)](#5-core-financial-formulas--rules-calcjs)
6. [Design System](#6-design-system)
7. [Architecture & File Map](#7-architecture--file-map)
8. [Desktop, Mobile & Android Native Capabilities](#8-desktop-mobile--android-native-capabilities)
9. [Build, Test, Signing & Release Pipeline](#9-build-test-signing--release-pipeline)
10. [Lessons Learned — Bugs Hit & Rules for the New App](#10-lessons-learned--bugs-hit--rules-for-the-new-app)
11. [Rebuild Checklist & Roadmap](#11-rebuild-checklist--roadmap)

---

## 1. Product Overview & Core Principles

**WiseSpend** (originally named **Sable**) is a **local-first, offline personal finance tracker** for:
- **Windows** (`.exe` NSIS installer)
- **macOS** (`arm64` & `x64` `.dmg`)
- **Linux** (`.AppImage` & `.deb`)
- **Android** (signed `.apk` / `.aab`, `com.wisespend.finance`, minSdk 23, targetSdk 35)

### Non-negotiable product principles
1. **No account, no backend, no cloud, no tracking, no ads.** All financial records live strictly on the user's device.
2. **Offline by design.** On Android, the app bundles fonts locally and ships **without the `INTERNET` permission** so the WebView cannot reach the network even by accident.
3. **One shared codebase.** Both the Electron desktop app and the Capacitor Android app run the exact same `index.html` and `calc.js`. Platform differences live only in thin shells (`main.js`/`preload.js` for desktop, `mobile/` + Android Java plugins for mobile).
4. **Never lose or silently overwrite user data.** Backups merge additively (never wipe existing data), every save keeps rotating snapshots, and Android mirrors the ledger to private files.
5. **Single source of truth for money math.** All calculations live in `calc.js` and are tested directly by `node --test`.

---

## 2. Complete App History (Timeline & Every Release)

| Date | Version / Tag | Key Commit(s) | What Happened |
|---|---|---|---|
| **2026-11-27** | **Sable `v1.0.0`** | `d67f5cc` | First commit: single-file offline finance tracker (`index.html`, 593 lines) inside Electron (`main.js`, 22 lines) with black + champagne gold (`#E8D3A9`) theme, Overview, Transactions, Accounts, Categories, and tag-triggered GitHub Actions releases for Windows & macOS. |
| **2026-11-27** | **Sable `v1.0.1`** | `7bde1f4`, `11be491` | Brand pass: added `assets/logo.png`, `assets/icon.png`, initial screenshots, and wired the icon into window, installer, and taskbar. |
| **2026-11-28** | **WiseSpend `v2.0.0`** | `6d76967` | Complete redesign & rename from Sable → **WiseSpend** (`com.wisespend.finance`): black `#08080A` canvas, lime `#CDEF6E` primary accent, champagne gold heritage thread, Space Grotesk + Inter typography, 6-month money flow chart, savings rate chip, per-account colors, emoji categories. **Side effect:** renaming the app moved Electron's `userData` folder, making 1.x data appear missing. |
| **2026-11-28** | **WiseSpend `v2.0.1`** | `7700818` | Built the Sable 1.x → WiseSpend 2.x migration layer (`main.js` + `preload.js` + `legacy-read.html`): copies old `Local Storage` into a throwaway partition (`persist:sable-legacy`), reads `sable-v1`, stages JSON, replaces empty profiles or merges by ID into populated ones, maps old accents (`champagne → gold`, `iris → jade`), and shows a recovery banner. Fixed premature app quit when closing the probe window (`migrating` flag). Added more gold accents. |
| **2026-11-28** | **WiseSpend `v2.0.2`** | `a8a4169` | Fixed the **Got it** button on the recovery banner (`data-dismiss-note`), which previously didn't dismiss the banner. |
| **2026-11-28** | **WiseSpend `v2.0.3`** | `d6edb57` | Hardened the migration marker (`.legacy-store-checked`) so an unreadable/locked Sable store **does not burn the one-time check** — instead it retries next launch. Added IPC acknowledgment (`legacy-store-adopted`) so `sable-recovered.json` is deleted only after confirmed adoption. |
| **2026-11-28** | **Docs** | `e4fa8c0` | Added `HISTORY.md` documenting Sable 1.x through WiseSpend 2.0.3. |
| **2026-11-28** | **WiseSpend `v2.1.0`** | `2d8978a` | Major **planning release**: extracted money math to `calc.js` with 18 unit tests (`test/calc.test.js`); added edit/duplicate/undo delete, search & multi-filter + sort, CSV/JSON export & import with 5 rotating local snapshots, Budgets, Savings Goals, Recurring & Subscriptions, Insights, 30/60/90-day Forecast, Net Worth (assets, liabilities, loans, credit card outstanding, reconciliation), Financial Calendar & Reminders, Settings, and keyboard shortcuts (`N`, `/`, `Esc`). Fixed review bugs: Budgets `warn` crash, inverted goal `onTrack` check, forecast double-counting recurring expenses, UTC forecast date shift, search input losing focus per keystroke, and Insights chart/rate fixes. |
| **2026-11-28** | **WiseSpend `v2.2.0`** | `3ae3212`, `6a31466`, `e531df2`, `bbac131` | Added the **Android app** via Capacitor 7 (`mobile/`, `android/`, `scripts/`): bottom tab bar, floating Add button, bottom-sheet forms, bundled offline `.woff2` fonts + strict CSP, no `INTERNET` permission, private file mirroring + 5 rotating snapshots, biometric/PIN app lock (`AppLockPlugin`), edge-to-edge bar theming (`ChromePlugin`), bill reminder notifications, haptics, and adaptive icons/splash screens. Added Linux `.AppImage` + `.deb` builds (added author email required for `.deb`). Updated CI to sign APKs using GitHub secrets and verify with `apksigner` before publishing (debug APK & `.aab` stay as workflow artifacts). |
| **2026-11-28** | **WiseSpend `v2.2.1`** | `504490a`, `7eecdaa` | Fixed the **Android backup round trip**: stopped base64-encoding exported `.json` backups (now writes plain UTF-8 JSON while still decoding legacy 2.2.0 base64 files), handled file picker `cancel` events, and updated `mergeStores()` to match categories by **label + type** as well as ID (remapping imported transactions/budgets so fresh installs don't duplicate default categories like "Food"). Expanded test suite to **31 tests**. All 6 release assets published cleanly on GitHub. |
| **2026-12-23** | **Local Audit & Core Fixes** *(uncommitted, post-`v2.2.1`)* | *(local working tree)* | Comprehensive repo-wide audit and core fixes across all layers: fixed `editId` leak on modal cancel/Esc, enabled switching transaction type while editing (with draft preservation), stopped `N`/`/` shortcuts from firing inside inputs, fixed UTC month rollover bugs in Budgets & Copy Budget, bounded Forecast to `<= today`, hardened numeric validation (`Number.isFinite` everywhere in `calc.js` and forms), blocked over-withdrawing from goals, added Loan delete + unified two-tap `Sure?` confirmations everywhere, cleared orphaned Undo on account deletion, hardened JSON/CSV imports (prefs sanitization, quoted headers, consistent blank-note dedupe, `type` in CSV dedupe key), allowed restoring valid account-only backups with 0 transactions, escaped HTML/colors/emojis/IDs, wired user `locale`/`currency`/`symbol` dynamically with safe fallback, excluded blank-note expenses from recurring detection, restricted `shell.openExternal` to `http:`/`https:`, fixed Android Haptics uppercase `ImpactStyle` casing, removed invalid `encoding: 'base64'` fallback, fixed snapshot timestamp display, fixed `WSPlatform.isDesktop`, removed invalid `cache` domain from `backup_rules.xml`, and fixed `ExampleInstrumentedTest` package name. Expanded test suite to **33 tests**. |

---

## 3. Complete Feature Inventory (All 12 Views + Shells)

### Navigation & Views

| # | View ID | Title | Features |
|---|---|---|---|
| 1 | `home` | **Overview** | Hero total balance across all accounts; monthly KPIs (Income, Spent, Saved, Account count); account cards (click to view account log); 6-month In vs. Out bar chart with current-month highlight; top 5 spending categories this month with "% of income" chip; recent 6 transactions with edit/duplicate/delete; mobile-only quick tiles for Budgets & primary Savings Goal. |
| 2 | `tx` | **Transactions** | Live search (notes, amounts, categories, accounts, type); filters by Type (expense/income/transfer), Account, Category, Month, Date range (`from`/`to`); sorting (Newest, Oldest, Highest, Lowest); running count & Net summary strip (excluding transfers); inline Edit (`✎`), Duplicate (`⧉`), two-tap Delete (`✕` → `Sure?`) with 6-second Undo; Export CSV, Backup JSON, Import JSON, Import CSV (on desktop). |
| 3 | `bud` | **Budgets** | Month picker; Overall monthly spending limit card; per-category expense budget cards with progress bars & warning chips (`70%+`, `90%+`, `Over`); delete budget (two-tap); list of unbudgeted expense categories with quick "Set budget"; "Copy to next month"; spending comparison vs. previous month. |
| 4 | `goals` | **Savings goals** | Create goal (name, target, target date, already saved); gold conic-gradient progress ring; saved / remaining / required monthly amount / months left / On track vs. Behind status; **Contribute** & **Withdraw** (updates goal AND writes matching expense/income transaction to chosen account; blocks withdrawing more than saved); two-tap delete. |
| 5 | `rec` | **Recurring** | Create recurring income/expense schedules (name, amount, type, frequency: daily/weekly/monthly/quarterly/yearly, start date, optional end date, account, note, subscription toggle); normalized monthly & yearly active subscription totals; upcoming payments list (next 30 days, excluding ended/past items); full schedule list with two-tap delete. |
| 6 | `insights` | **Insights** | Plain-language "WiseSpend Intelligence" findings (month-over-month spending change %, savings rate, highest spending day, largest expense category, detected repeated expenses with non-empty notes); 6-month summary bar chart; top 5 spending categories; Essential vs. Discretionary spending split bar; average daily spending & average monthly savings rate (over months with income). |
| 7 | `forecast` | **Forecast** | 30, 60, and 90-day projected total balance based on current balance, 90-day historical daily income/expense averages (excluding future-dated records), and required monthly goal savings. Recurring payments are deliberately NOT added again to avoid double-counting. |
| 8 | `acc` | **Accounts** | Grid of accounts (Cash, Savings, Current, Credit card, Other) with bank/wallet name, custom accent color, opening balance + computed live balance; create account; click card to open filtered transaction log; two-tap delete (removes account and its transactions, clears orphaned undo). |
| 9 | `nw` | **Net worth** | Net worth hero (`Assets − Liabilities`); live Accounts breakdown; Assets CRUD (add/two-tap delete); Liabilities CRUD (add/two-tap delete); Loans & EMIs (name, principal, rate %, EMI, remaining balance, add/two-tap delete); Credit card outstanding summary (auto-calculated from negative balances on `credit` accounts); per-account **Reconcile** tool (records an adjustment income/expense transaction for the difference). |
| 10 | `cal` | **Calendar** | Chronological upcoming timeline (up to 40 events from today forward) combining transactions, recurring payment dates, goal deadlines, and custom reminders; color-coded by type; Reminders section with add & two-tap delete. |
| 11 | `cat` | **Categories** | Expense & Income category groups with emoji, custom color, and transaction count; create category; click icon/Log to view category's filtered transactions; two-tap delete (clears `cat` reference on affected transactions rather than deleting them). |
| 12 | `settings` | **Settings** | Theme (`dark`/`light`); Accent (`lime`/`gold`/`jade`); Currency code, symbol, and locale (updates app-wide with safe fallback); Essential category checkboxes (feeds Insights split); Data tools (Backup JSON, Import JSON, Export CSV, Import CSV, last backup timestamp); keyboard shortcut legend. On Android, mobile layer replaces the Data card with Backups & restore, On-device copies, App Lock toggle, and Bill Reminders toggle. |

### Cross-Cutting Features
- **Transaction Modal:** Segmented Expense / Income / Transfer tabs (switchable even when editing, preserving draft values), amount, date, account (or from/to account for transfers, preventing same-account transfers), category, note (up to 200 chars).
- **Keyboard Shortcuts (desktop):** `N` new transaction, `/` focus search, `Esc` close modal, `Enter` submit active modal (skipped cleanly when typing in inputs or focused on buttons).
- **Data Portability:**
  - JSON Backup wrapped as `{ version, exportedAt, data }` (also reads bare store objects).
  - JSON Restore merges additively by ID, transaction content fingerprint, and category label+type (remapping references cleanly).
  - CSV Export with quoted fields (`Date,Type,Amount,Account,To Account,Category,Note`).
  - CSV Import supporting flexible header matching (`date`, `description/desc/narration/particulars/details`, `debit/withdrawal/dr`, `credit/deposit/cr`, `amount`), `YYYY-MM-DD` and `DD/MM/YYYY` dates, quoted CSV lines, and deduplication.
- **Data Recovery & Safety:**
  - Corrupt `localStorage` payload is preserved under `wisespend-corrupt-<timestamp>` before falling back to rotating snapshots.
  - 5 rotating local snapshots written on every save (`wisespend-backups`).
  - On Android: debounced mirror copy (`files/WiseSpend/wisespend-ledger.json`) + 5 rotating file snapshots (`files/WiseSpend/snapshots/*.json`) + Android Auto Backup rules.
  - Desktop Sable 1.x migration with non-destructive throwaway partition read and dismissable recovery banner.

---

## 4. Data Model & Storage Specification

### Storage Keys
| Key / Path | Platform | Purpose |
|---|---|---|
| `wisespend-v2` | Desktop & Android (`localStorage`) | Primary ledger JSON |
| `wisespend-backups` | Desktop & Android (`localStorage`) | Array of up to 5 `{ at, data }` snapshots (newest first) |
| `wisespend-corrupt-<iso>` | Desktop & Android (`localStorage`) | Preserved raw string if primary store fails JSON parsing |
| `sable-v1` | Legacy 1.x (`localStorage`) | Read-only migration source |
| `.legacy-store-checked` | Desktop (`userData`) | JSON marker `{ checkedAt, source, recovered }` |
| `sable-recovered.json` | Desktop (`userData`) | Temporary staged legacy JSON (deleted after IPC ack) |
| `files/WiseSpend/wisespend-ledger.json` | Android (private files) | Mirrored ledger copy |
| `files/WiseSpend/snapshots/*.json` | Android (private files) | Up to 5 rotating file snapshots |
| `files/exports/*` | Android (private files) | Temporary exported JSON/CSV before share sheet |

### Store Schema (`wisespend-v2`)
```json
{
  "accounts": [
    { "id": "a1", "name": "Cash", "bank": "Wallet", "type": "cash", "open": 0, "color": "#79E2AF" }
  ],
  "cats": [
    { "id": "c1", "name": "Food", "emoji": "🍜", "type": "expense", "color": "#F5CE73", "essential": true }
  ],
  "tx": [
    { "id": "t1", "type": "expense", "amount": 250, "date": "2026-12-20", "acc": "a1", "to": "", "cat": "c1", "note": "Lunch" }
  ],
  "prefs": {
    "theme": "dark",
    "accent": "lime",
    "currency": "INR",
    "symbol": "₹",
    "locale": "en-IN",
    "lastBackup": "2026-12-20T10:00:00.000Z",
    "importedAt": null,
    "importedCount": 0,
    "importedSeen": false,
    "androidLock": false,
    "androidReminders": false
  },
  "budgets": [
    { "id": "b1", "month": "2026-12", "cat": null, "limit": 20000 }
  ],
  "goals": [
    { "id": "g1", "name": "Emergency fund", "target": 100000, "saved": 25000, "targetDate": "2027-12-31", "color": "#E8D3A9", "createdAt": 1760000000000 }
  ],
  "recurring": [
    { "id": "r1", "name": "Music", "type": "expense", "amount": 199, "acc": "a1", "cat": "", "note": "", "freq": "monthly", "interval": 1, "startDate": "2026-12-01", "endDate": null, "nextDate": "2026-12-28", "active": true, "sub": true }
  ],
  "reminders": [
    { "id": "m1", "title": "Pay rent", "date": "2026-12-30" }
  ],
  "loans": [
    { "id": "o1", "name": "Car loan", "principal": 500000, "rate": 8.5, "emi": 12000, "remaining": 200000 }
  ],
  "assets": [
    { "id": "x1", "name": "Fixed deposit", "value": 50000 }
  ],
  "liabilities": [
    { "id": "l1", "name": "Personal debt", "value": 5000 }
  ]
}
```

### Valid Values & Merge Rules
- `account.type`: `cash | savings | current | credit | other`
- `cat.type`: `expense | income`
- `tx.type`: `expense | income | transfer` (transfer uses `to`, clears `cat`; income/expense use `cat`, clear `to`)
- `recurring.freq`: `daily | weekly | monthly | quarterly | yearly`
- `budgets`: `cat: null` means overall monthly budget; otherwise references a category `id`.
- **Backup Deduplication (`mergeStores`):**
  - Accounts & list items (`budgets`, `goals`, `recurring`, `reminders`, `loans`, `assets`, `liabilities`): matched by `id`.
  - Categories: matched by `id`, then by `name.trim().toLowerCase() + '|' + type`. Aliased IDs are remapped onto the kept category across imported transactions and list items.
  - Transactions: matched by `id` AND content fingerprint:
    `date|type|amount.toFixed(2)|acc|to|cat|note`
  - Prefs: only non-null, non-object primitive values are copied; `theme` and `accent` are re-validated.

---

## 5. Core Financial Formulas & Rules (`calc.js`)

| Function | Formula / Behavior |
|---|---|
| `num(value)` | `Number.isFinite(Number(value)) ? Number(value) : 0` |
| `balance(account, txs)` | `account.open + sum(income to acc) − sum(expense from acc) − sum(transfer from acc) + sum(transfer to acc)` |
| `totalBalance(accounts, txs)` | Sum of `balance()` across all accounts (transfers always net to `0`) |
| `monthlyTotals(txs, month)` | Filters by `date.startsWith(month)`, excludes transfers → `{ income, expense, net }` |
| `spendingByCategory(txs, month)` | Sums `expense` amounts by `cat` (`''` if uncategorized) |
| `budgetProgress(limit, spent)` | `{ pct: clamp(0..100, spent/limit*100), remaining: max(0, limit-spent), over: spent > limit }` (`0` if `limit <= 0`) |
| `goalProgress(goal, now)` | `pct` (clamped `0..100`), `remaining`, `monthsLeft` (min 1), `required = remaining / monthsLeft`, `expected = target * (elapsed / total)`, `onTrack = saved + 0.005 >= expected` |
| `recurringMonthly(item)` | `daily: ×30`, `weekly: ×52/12`, `monthly: ×1`, `quarterly: /3`, `yearly: /12`, unknown: `0` |
| `forecast({ total, avgDailyIncome, avgDailyExpense, days, goalMonthly })` | `total + (avgDailyIncome − avgDailyExpense) * days − goalMonthly * (days / 30)` *(recurring items intentionally excluded because historical daily averages already include them)* |
| `netWorth(accounts, txs, assets, liabilities, loans)` | `assets = sum(assets.value) + totalBalance`, `liabilities = sum(liabilities.value) + sum(loans.remaining)`, `net = assets − liabilities` |
| `isStore(value)` | Structural check: non-null object with array `accounts`, `cats`, and `tx` |
| `readBackup(text)` | Parses & validates JSON, sanitizes records, drops invalid rows (reporting rejected counts), rejects only if both `accounts` and `tx` are empty |
| `mergeStores(current, incoming)` | Additive idempotent merge with category-label aliasing and transaction fingerprinting |

---

## 6. Design System

### Colors & Semantics
| Token | Hex / Value | Usage |
|---|---|---|
| `--bg` | `#08080A` (dark) / `#F4F3EF` (light) | App canvas |
| `--bg-soft` | `#0B0B0E` (dark) / `#EDECE6` (light) | Recessed areas |
| `--surface` | `#101014` / `#FFFFFF` | Primary cards |
| `--surface-2` | `#15151A` / `#F7F6F1` | Inputs, hover states |
| `--surface-3` | `#1B1B21` / `#EFEEE8` | Progress tracks, active controls |
| `--line` / `--line-strong` | `rgba(255,255,255,.075)` / `.14` | Hairline borders |
| `--text` → `--faint` | `#F4F3EE` → `#D6D5CE` → `#8B8A93` → `#65646D` | Text hierarchy |
| `--lime` | `#CDEF6E` (deep `#A9CE3F`) | Default primary accent, CTA, active nav |
| `--jade` | `#79E2AF` | **Income / positive values** |
| `--coral` | `#FF8F7B` | **Expenses / destructive / errors** |
| `--lilac` | `#BCA9FF` | **Transfers** |
| `--gold` | `#E8D3A9` (deep `#C9A96A`) | **Savings / goals / heritage brand thread** |
| `--amber`, `--sky`, `--rose` | `#F5CE73`, `#8FCDF5`, `#F5A8C0` | Additional category/account palette |

- **Switchable accents:** `lime` (default), `gold`, `jade`.
- **Switchable themes:** `dark` (default), `light`.
- **Strict semantic rule:** Jade = money in, Coral = money out, Lilac = transfer, Gold = money kept.

### Typography & Geometry
- **Display & figures:** `Space Grotesk` (400/500/600/700) with `font-variant-numeric: tabular-nums`.
- **Body & labels:** `Inter` (400/500/600).
- **Radii:** Hero `26px`, Cards `20px`, Account/Icon tiles `16px`, Inputs `11px`.
- **Mobile UI:** Fixed top app bar (`54px` + safe area), 5-tab bottom bar (Overview, Transactions, Budgets, Insights, Accounts), "More" bottom sheet for the remaining 7 views, floating pill Add button, bottom-sheet modals with oversized amount input, safe-area inset handling.

---

## 7. Architecture & File Map

```text
WiseSpend/
├── index.html                    # Shared SPA (inline CSS + JS, 12 views, modals, imports)
├── calc.js                       # Pure UMD money-math + backup read/merge engine
├── test/calc.test.js             # node:test suite (33 tests, zero dependencies)
├── main.js                       # Electron main process + Sable 1.x migration + IPC
├── preload.js                    # contextBridge exposing legacy store & adopted ack
├── legacy-read.html              # Blank page used in throwaway partition to read Sable data
├── capacitor.config.json         # Capacitor 7 config (edge-to-edge, splash, status bar, keyboard)
├── package.json                  # App version (single source of truth), scripts, electron-builder
├── mobile/
│   ├── platform.js               # Only JS file touching Capacitor plugins (window.WSPlatform)
│   ├── mobile.js                 # Phone chrome, bottom tabs, More sheet, app lock, device copies
│   ├── mobile.css                # Phone-only styles scoped to body.ws-mobile
│   └── fonts/                    # Bundled Inter & Space Grotesk .woff2 + fonts.css
├── scripts/
│   ├── sync-web.js               # Builds offline www/ bundle (strips Google Fonts, adds CSP + mobile layer)
│   ├── serve-www.js              # Local HTTP server to preview www/ at phone size
│   ├── fetch-fonts.js            # One-time font downloader
│   ├── make-keystore.sh          # Generates Android signing keystore outside repo
│   ├── install-android-sdk.sh    # Installs Android SDK 35 packages
│   └── android-assets.ps1        # Generates icons, adaptive icon, splash & notification icons
├── android/                      # Capacitor Android project (Java 17/21, AGP 8.7.2, SDK 23–35)
│   ├── app/build.gradle          # Reads versionName/versionCode from package.json & signing config
│   ├── app/src/main/
│   │   ├── AndroidManifest.xml   # NO INTERNET permission; notifications, alarms, biometric, vibrate
│   │   ├── java/com/wisespend/finance/
│   │   │   ├── MainActivity.java # Registers AppLockPlugin & ChromePlugin
│   │   │   ├── AppLockPlugin.java# Delegates to BiometricPrompt / device credential prompt
│   │   │   └── ChromePlugin.java # Paints window background behind Android 15 transparent bars
│   │   └── res/xml/              # network_security_config, backup_rules, data_extraction_rules, file_paths
├── assets/                       # icon.png, logo.png, README screenshots
├── .github/workflows/release.yml # Tag-driven CI: Windows, macOS, Linux & signed Android APK
├── README.md
├── HISTORY.md
└── WISESPEND_BLUEPRINT.md        # This file
```

### Public Frontend Surface (`window.WiseSpend`)
`mobile/mobile.js` drives the shared app cleanly via:
- Properties: `version`, `titles`, `data`, `view`, `bootNote`
- Methods: `go(view)`, `render()`, `save()`, `open(html)`, `close()`, `applyPrefs()`, `addTransaction()`, `exportCSV()`, `backupJSON()`, `triggerImport(kind)`, `importJSON(text, name)`, `importCSV(text, name)`, `readBackup(text)`, `mergeStores(incoming)`, `replace(data)`, `today()`, `money(amount)`
- Custom DOM events: `wisespend:render` (`{ view }`), `wisespend:save` (`{ problem }`)

---

## 8. Desktop, Mobile & Android Native Capabilities

- **Desktop (Electron 33):**
  - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: false` (preload reads staged legacy file only).
  - External links restricted to `http:`/`https:` via `setWindowOpenHandler`.
  - App version passed to renderer via `?v=<app.getVersion()>`.
  - Production menu hidden.
- **Android (Capacitor 7):**
  - Permissions: `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_BIOMETRIC`, `VIBRATE`. **No `INTERNET`, no location, no contacts, no SMS, no broad storage access.**
  - Native plugins used: `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/keyboard`, `@capacitor/local-notifications`, `@capacitor/share`, `@capacitor/splash-screen`, `@capacitor/status-bar`, plus local `AppLockPlugin` and `ChromePlugin`.
  - Strict offline Content Security Policy injected into `www/index.html` by `scripts/sync-web.js`.
  - Android 15 edge-to-edge enabled via `adjustMarginsForEdgeToEdge: "force"` + `ChromePlugin`.
  - `android:allowBackup="true"` with custom `backup_rules.xml` & `data_extraction_rules.xml` (excludes `exports/`).

---

## 9. Build, Test, Signing & Release Pipeline

### Common Commands
```bash
npm install                   # Install dependencies
npm test                      # Run calc.js unit tests (node --test)
npm start                     # Launch Electron desktop app
npm run dist:win              # Build Windows NSIS .exe
npm run dist:mac              # Build macOS x64 + arm64 .dmg (on macOS)
npm run dist:linux            # Build Linux .AppImage + .deb

npm run android:web           # Assemble offline www/ bundle
npm run android:sync          # Build www/ + npx cap sync android
node scripts/serve-www.js     # Preview www/ locally at http://127.0.0.1:4173
cd android && ./gradlew assembleDebug     # (gradlew.bat on Windows)
```

### Versioning Formula
- `package.json` `"version"` is the single source of truth (e.g., `2.2.1`).
- Android `versionCode` = `major * 1000 + minor * 100 + patch` (e.g., `2.2.1 → 2201`).

### CI/CD (`.github/workflows/release.yml`)
Triggered by pushing any `v*` tag (or manual `workflow_dispatch`):
1. **Desktop matrix:** `windows-latest` (`.exe`), `macos-latest` (`.dmg`), `ubuntu-latest` (`.AppImage` + `.deb`) — each runs `npm install`, `npm test`, `electron-builder`, and attaches artifacts to the GitHub Release.
2. **Android job (`ubuntu-latest`, JDK 21, SDK 35):** runs `npm install`, `npm test`, `npm run android:web`, `npx cap sync android`, decodes keystore from repo secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`), builds debug APK / release APK / `.aab`, verifies signing with `apksigner`, uploads all 3 as workflow artifacts, and publishes **only a verified signed `WiseSpend-<version>.apk`** to the GitHub Release.

---

## 10. Lessons Learned — Bugs Hit & Rules for the New App

Build these rules into your new app from Day 1:

1. **Never rename `productName`/`appId` without a migration plan.** Electron derives `userData` from it.
2. **Only mark one-time migrations complete after confirmed success** (or confirmed absence of legacy data). Never burn the marker on read errors.
3. **Never write binary/base64 wrappers around JSON exports.** Always export real UTF-8 `.json` files.
4. **Never match synced/restored categories by ID alone** if default IDs are freshly generated per install — match by normalized label + type and remap foreign keys.
5. **Always parse `YYYY-MM` and `YYYY-MM-DD` in local time** (never `new Date('YYYY-MM-DD')` or `new Date('YYYY-MM-01')`, which parse as UTC and break in negative UTC offsets).
6. **Avoid double-counting recurring items in forecasts** if your forecast uses historical transaction averages that already contain them.
7. **Always reset modal edit state (`editId = null`) inside `close()`**, and don't reset `type` inside the render function when switching tabs while editing.
8. **Guard keyboard shortcuts** so they never fire when focus is inside `input`, `textarea`, `select`, or `[contenteditable]`.
9. **Validate every numeric input with `Number.isFinite()`** (not just `!isNaN()` or `> 0`, because `Infinity > 0` is `true`).
10. **Always escape all dynamic text AND attributes** (including emojis, IDs, dates, currency symbols, and hex colors) when building HTML strings — or better yet, use a component framework or DOM builder in the next version.
11. **Use exact uppercase enums for Capacitor plugins** (e.g., `Haptics.impact({ style: 'LIGHT' })`, not `'light'`).
12. **Omit `encoding` to read raw base64 in `@capacitor/filesystem`** (do not pass `encoding: 'base64'`).
13. **Check `electron-builder` requirements for Linux `.deb`** (requires an author email in `package.json`).
14. **Guard CI `if:` conditions with job-level `env:`**, not step-level `env:` (step-level env vars aren't visible to the same step's `if:`).
15. **Verify shipped release artifacts** (download & inspect `app.asar` / run `apksigner verify`) — don't rely solely on a green CI icon.

---

## 11. Rebuild Checklist & Roadmap

### If building a clean v3 / new app from scratch
- [ ] **Consider modularizing the frontend** (e.g., ES modules / Vite + TypeScript / lightweight framework) instead of one 1,700-line `index.html`, while keeping zero runtime backend & offline-first guarantees.
- [ ] **Keep a pure, tested domain module** (`calc` / `ledger` / `backup` engine) with automated tests running in CI on every push and PR (not only on release tags).
- [ ] **Use a real local DB option** (IndexedDB / SQLite) if transaction counts grow large (beyond `localStorage`'s ~5 MB cap), while preserving JSON backup import/export compatibility with the `wisespend-v2` schema above.
- [ ] **Add proper editing for everything** (accounts, categories, budgets, goals, recurring schedules, loans, assets, liabilities, reminders — currently only transactions can be edited).
- [ ] **Automate recurring transaction posting** (generate due transactions on launch with user confirmation or auto-post option).
- [ ] **Investigate Windows NSIS uninstaller hang** (reported during 2.0.1 testing) and test macOS `.dmg` on real hardware.
- [ ] **Fix dev-tooling audit debt** (update `electron-builder` when ready) and pin CI to `npm ci` + newer Node LTS.

### Existing Roadmap Ideas (not yet built)
- Multi-currency accounts with exchange rates
- Reordering Overview cards
- iOS build from the same Capacitor project
- Home-screen widgets / quick-add shortcuts
- Encrypted backup export option
- Desktop notifications for bill reminders & auto-update (`electron-updater`)
- Code signing / notarization for Windows & macOS installers
