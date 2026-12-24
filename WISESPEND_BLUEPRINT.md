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
| **2026-12-23** | **WiseSpend `v2.2.2`** *(local tag on `main`)* | `e383c34` | Baseline checkpoint before 3.0: committed all core audit fixes (`editId` leak, transaction type switching with draft preservation, shortcut suppression inside inputs, local-time month parsing, Forecast upper bound, `Number.isFinite` math, goal over-withdraw block, Loan delete + unified two-tap `Sure?` deletes, orphaned Undo clearing, JSON prefs sanitization, CSV quoted headers & blank-note dedupe, account-only backup restore, HTML/color escaping, dynamic locale/currency/symbol, blank-note recurring exclusion, Electron `http:`/`https:` link guard, Android Haptics uppercase enum, Filesystem base64 fallback, snapshot timestamp format, `isDesktop` fix, `backup_rules.xml` cleanup, `ExampleInstrumentedTest` package ID fix). **33/33 tests passing.** |
| **2026-12-23** | **Phase 2 Foundation** *(branch `feat/wisespend-3.0`, uncommitted)* | *(working tree)* | Added Vite 8.4.5 + TypeScript 7.1.2 dev toolchain (`tsconfig.json`, `tsconfig.test.json`, `vite.config.ts`) while keeping `index.html` + `calc.js` active and untouched; added pure, strictly typed `src/core/` modules (`schema.ts`, `calc-bridge.ts`, `backup-crypto.ts` for optional Web Crypto AES-GCM-256 + PBKDF2-SHA256 600k-iteration encrypted backups, `csv.ts` fixing V8 `Date('2026-02-31')` overflow rollover, `recurring.ts` for one-tap due recurring posting with duplicate-posting prevention); hardened Android backup privacy (`allowBackup="false"`, explicit `<exclude>` in `backup_rules.xml` & `data_extraction_rules.xml`); added PR/branch `.github/workflows/ci.yml`; fixed shell-safe keystore secret writing in `.github/workflows/release.yml`. **51/51 tests passing, `tsc --noEmit` 0 errors, `npm audit --omit=dev` 0 vulnerabilities.** *(On-device Android 12–15 backup/restore and full UI migration into `src/views/` are NOT done yet.)* |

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
  - `android:allowBackup="false"` with explicit `<exclude>` rules in `backup_rules.xml` & `data_extraction_rules.xml` for both cloud backup and device transfer, preventing silent exposure of unencrypted financial records. Users move data explicitly via in-app JSON backups (plain or optional AES-GCM-256 encrypted via `src/core/backup-crypto.ts`). *(Note: UI wiring for encrypted backups and one-tap recurring posting is planned for Phase 4; on-device Android 12–15 testing is still pending.)*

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

---

## 12. Verified WiseSpend 3.0 Additions (Branch `feat/wisespend-3.0`)

### Feature 1: WiseSpend Intelligence (Deterministic Statistical Engine)
- **Files:** `intelligence.js` (pure UMD engine loaded offline after `calc.js`), `src/core/intelligence.ts` (TypeScript contracts), `test/intelligence.test.js` (8 unit tests; 59/59 total suite passing).
- **Methodology:** 100% deterministic statistical rules and comparisons computed locally on-device. Explicitly labeled as *Statistical rules · Local only* (no AI, machine learning, or cloud calls).
- **Analyzers implemented:** Pace-adjusted month comparison, category momentum vs. trailing 3-month baseline, leave-one-out unusual expense detection, weekday/weekend & half-month spending patterns, unscheduled recurring payment pattern detection (with user-confirmed `Track` modal prefill), pace-adjusted budget overspending risk radar, actionable savings opportunity heuristics, and 6-month income-vs-expense trend direction.
- **Storage & Backup:** Purely read-only derived analysis over the unchanged `wisespend-v2` schema. Verified zero mutation and identical post-restore output via `Calc.readBackup()` and `Calc.mergeStores()`.

### Feature 2: Advanced Analytics
- **Files:** `analytics.js` (pure UMD engine loaded offline after `intelligence.js`), `src/core/analytics.ts` (TypeScript contracts), `test/analytics.test.js` (6 unit tests; 65/65 total suite passing).
- **Reports & metrics:** Weekly (Mon–Sun), Monthly, Quarterly, Annual, and validated Custom date-range reports; period-over-period comparisons against the immediately preceding equal-length range; auto-bucketed income/expense trends (daily `<= 31d`, weekly `<= 120d`, monthly `> 120d`); trailing 12-month savings rate history with interactive SVG tooltips (average, best, lowest); merchant/payee analytics with normalized note grouping and 1-click search filter; category comparisons; and per-account performance (inflows, outflows, transfers, net flow, closing balance matching `Calc.balance`).
- **UI & Compatibility:** Integrated via `Intelligence | Analytics` sub-tabs inside the **Insights** view (`index.html`, `styles/app.css`, `mobile/mobile.css`). Strictly read-only over unchanged `wisespend-v2` storage; verified zero mutation and identical post-restore output via `Calc.readBackup()` and `Calc.mergeStores()`.

### Feature 3: Smart Savings
- **Files:** `savings.js` (pure UMD engine loaded offline after `analytics.js`), `src/core/savings.ts` (TypeScript contracts), `test/savings.test.js` (7 unit tests; 72/72 total suite passing).
- **Capabilities:** Multiple savings targets with optional `priority` (`high` / `medium` / `low`, preserved verbatim by `Calc.readBackup()`), combined & per-goal `25% / 50% / 75% / 100%` milestones, interactive Emergency Fund calculator (auto-prefilled from essential categories with 3/6/9/12-month runway and user-confirmed goal creation/update), Monthly Allocation Planner (`Deadline` / `Priority` / `Equal` strategies, capped at remaining balance), Goal Completion Predictions (history vs. planner pace), and Savings Contribution History extracted directly from legacy `'Savings: <name>'` / `'Savings withdrawal: <name>'` transactions with goal filtering.
- **UI & Compatibility:** Integrated via `Goals | Emergency | Planner | History` sub-tabs inside **Savings goals** (`index.html`, `styles/app.css`, `mobile/mobile.css`). Zero breaking changes to `wisespend-v2`; verified non-mutation and backup/restore round-trip parity.

### Feature 4: Subscription and Bill Manager
- **Files:** `subscriptions.js` (pure UMD engine loaded offline after `savings.js`), `src/core/schema.ts` (optional `autoPost`, `remindDays`, `paused`, `skippedKeys` fields on `RecurringItem`), `calc.js` (optional `recurringRef` metadata preserved in `cleanTx()` during backup restore), `test/subscriptions.test.js` (5 unit tests; 77/77 total suite passing).
- **Capabilities:** Monthly & annual subscription and fixed-bill totals, scheduled income totals, renewal countdown & alert badges (`overdue`, `today`, `soon` honoring per-schedule `remindDays`), `Post all due`, `Skip once` (`skippedKeys`), `Pause / Resume` toggle, explicit **opt-in** per-schedule auto-posting (`autoPost: true` only; defaults `false`), duplicate protection across both `postedKeys` and `tx.recurringRef`, and posting/skip history.
- **UI & Compatibility:** Integrated via `Overview | Subs | All | History` sub-tabs inside **Recurring** (`index.html`). Extended `recModal()` / `saveRec()` with `Category`, `Alert days before`, and opt-in `Auto-post when due`. Verified full backup/restore preservation of `autoPost`, `remindDays`, `postedKeys`, `skippedKeys`, and `tx.recurringRef`. Verified visually on Desktop (`1280×800`) and Mobile (`390×844`) Dark mode with 0 console errors.

### Feature 5: Offline Receipt Scanner
- **Files:** `receipt.js` (pure deterministic UMD parser loaded offline after `subscriptions.js`), `src/core/receipt.ts` (TypeScript contracts), `src/core/index.ts`, `android/app/src/main/java/com/wisespend/finance/ReceiptScannerPlugin.java`, `MainActivity.java`, `AndroidManifest.xml`, `mobile/platform.js`, `package.json`, `scripts/sync-web.js`, `index.html`, `styles/app.css`, `mobile/mobile.css`, `test/receipt.test.js` (8 unit tests; 85/85 total suite passing).
- **Parser capabilities:** Extracts `merchant`, `date` (ISO, `DD MMM YYYY`, `MMM DD, YYYY`, `DD/MM/YYYY`; rejects impossible dates like `2026-02-31`), `amount` (ranks `Grand Total` / `Total Payable` / `Total` above `Subtotal`, skips change/discount/percentage lines), `tax` (sums `CGST` + `SGST` / `IGST` or reads `GST` / `VAT` / `Sales Tax`), `subtotal`, `currency`, and per-field confidence (`high` / `medium` / `low` / `missing`).
- **UI & Safety:** Accessible from `Transactions → Scan receipt` and the quick `Scan receipt` button inside `New transaction`. Displays a `100% offline` notice, currency mismatch warning, in-memory image preview (validated data URL, cleared on `close()` and never written to `localStorage` or JSON backups), editable receipt/SMS text parser (`Extract fields`), confidence badges, and mandatory manual review before clicking `Save verified transaction`. Tax is appended as an informational `[Tax: <currency><amount>]` note tag so it is never double-counted on top of `Total`. **Never auto-posts unverified transactions.**
- **Android Privacy & Build Caveat:** `AndroidManifest.xml` adds optional `CAMERA` permission with `required="false"` hardware feature and preserves **zero `INTERNET` permission**. `ReceiptScannerPlugin.java` deletes temporary `FileProvider` cache captures immediately via `cleanupPendingFile()` and invokes bundled ML Kit (`com.google.mlkit.vision.text.TextRecognition`) via **reflection** only if opted in at build time (default Gradle config omits ML Kit so transitive deps cannot introduce `INTERNET`). Because no Android SDK, Gradle, or `javac` toolchain is installed in this build environment, `ReceiptScannerPlugin.java` is source-audited only and still requires CI / Android Studio compilation and real-device testing.

### Feature 6: Wealth & Debt Management
- **Files:** `wealth.js` (pure offline UMD engine loaded after `receipt.js`), `src/core/wealth.ts` (TypeScript contracts), `src/core/schema.ts` (optional `AssetKind`, `LiabilityKind`, `costBasis`, `units`, `valuedAt`, `valuationSource`, `rate`, `dueDate`, `tenureMonths`, `extraMonthly`), `src/core/index.ts`, `package.json`, `scripts/sync-web.js`, `index.html`, `styles/app.css`, `mobile/mobile.css`, `test/wealth.test.js` (6 unit tests; 93/93 total suite passing).
- **Capabilities:** Standard reducing-balance `computeEmi()` (handles 0% APR safely), month-by-month loan amortization schedules with `insufficient-emi` infinite-loop guard, extra monthly payment simulator (`monthsSaved` / `interestSaved`), **Avalanche vs. Snowball** strategy comparison with rolled-over EMIs, debt reduction progress bars, manual investment/asset holdings with cost basis & unrealized gain/loss, asset allocation breakdown, and 12-month Net Worth trajectory SVG chart with interactive tooltips.
- **Honesty & Compatibility:** Strictly labels all manual asset/investment valuations as **`Manual valuations only`** (never fetches live market prices), and discloses that historical net worth points use actual ledger account closing balances while manual assets/liabilities/loans show latest entered values. Matches `Calc.netWorth()` exactly and preserves all new optional fields across `Calc.readBackup()` / `Calc.mergeStores()`. Verified visually on Desktop (`1280×800`) and Mobile (`390×844`) Dark mode with 0 console errors.

### Feature 7: Financial Reporting
- **Files:** `reports.js` (pure offline UMD engine loaded after `wealth.js`), `src/core/reports.ts` (TypeScript contracts), `src/core/index.ts`, `package.json`, `scripts/sync-web.js`, `index.html`, `styles/app.css`, `mobile/mobile.css`, `test/reports.test.js` (6 unit tests; 99/99 total suite passing).
- **Reports supported (7):** Monthly financial statement, Annual summary (12 months), Expense report, Category report, Account statement (with opening, running, and closing balances), Savings report, and Net worth report.
- **Offline export formats:** Formula-injection-safe RFC-4180 **CSV** (`toCSV`), structured UTF-8 **JSON** (`toJSON`), and self-contained offline printable HTML (**PDF** via hidden iframe `print()` on desktop/web, with standalone `.html` download fallback on Capacitor Android WebView where `window.print()` may be restricted). Zero external dependencies or network calls.
- **UI & Compatibility:** Integrated as **`Insights → Reports`** (3-tab subnav: `Intelligence | Analytics | Reports`). Strictly read-only over unchanged `wisespend-v2` storage. Includes `@media print` stylesheet and 2-column responsive mobile report cards on `390×844`. Verified visually on Desktop (`1280×800`) and Mobile (`390×844`) Dark mode with 0 console errors.

### Feature 8: Multi-Currency (Offline FX)
- **Files:** `currency.js` (pure offline UMD engine loaded after `reports.js`), `src/core/currency.ts` (TypeScript contracts), `src/core/schema.ts` (optional `FxRateItem`, `Account.currency`, `Transaction.origCurrency` / `origAmount` / `fxRate` / `fxUpdatedAt`, `WiseSpendStore.fxRates`), `src/core/index.ts`, `calc.js` (`fxRates` in `LIST_KEYS`, optional currency metadata preserved in `cleanAccount()` / `cleanTx()`), `package.json`, `scripts/sync-web.js`, `index.html`, `styles/app.css`, `test/currency.test.js` (4 unit tests; 103/103 total suite passing).
- **Safety guarantees:** Zero network calls — exchange rates are always user-entered or explicitly imported via offline JSON (`parseFxImportJSON` / `exportFxJSON`). `convertAmount()` and `sumMixedAmounts()` **strictly refuse** to convert or sum mixed currencies when any required FX rate is missing (`ok: false, error: 'missing_fx_rate', missing: [...]`).
- **UI & Compatibility:** Added **Settings → Currency & multi-currency FX** manager (`Add rate`, `Edit`, `Delete`, `Import FX JSON`, `Export FX JSON`), optional **Account currency** in `accModal()`, optional **Currency & FX rate** conversion with live base-total preview in `txModal()` (draft FX preserved on type switch), and subtle original-currency pills (e.g. `USD 100 · @84.5`) in `txRow()`. Base ledger totals stay consistent because `Transaction.amount` stores the converted base amount while original currency metadata is preserved intact through backups and restores. Verified visually on Desktop (`1280×800`) and Mobile (`390×844`) Dark mode with 0 console errors.

### Feature 9: Dashboard Customization
- **Files:** `dashboard.js` (pure offline UMD engine loaded after `currency.js`), `src/core/dashboard.ts` (TypeScript contracts), `src/core/schema.ts` (optional `Prefs.dashboardConfig` JSON string), `src/core/index.ts`, `package.json`, `scripts/sync-web.js`, `index.html`, `styles/app.css`, `test/dashboard.test.js` (3 unit tests; 106/106 total suite passing).
- **Capabilities:** Reorder or hide all 5 Overview sections (`kpis`, `accounts`, `cashflow`, `spending`, `activity`), toggle individual KPIs (`income`, `expense`, `net`, `rate`), choose default cash flow range (`3M / 6M / 12M`), choose default Analytics period (`Week / Month / Quarter / Year`), select preferred chart style (`Curve / Bars`, synced with the Overview toggle), and reset defaults cleanly.
- **Storage & Compatibility:** Persisted as a validated JSON string inside `S.prefs.dashboardConfig`, so existing `wisespend-v2` backups and `Calc.mergeStores()` preserve customization automatically with zero schema migration. `cashflow` and `spending` stay paired side-by-side in `.split-main` whenever adjacent in `order`. Also moved `.tx-fx-pill` below `tx-sub` with `white-space: nowrap` so foreign-currency tags never truncate on desktop. Verified visually on Desktop (`1280×800`) and Mobile (`390×844`) Dark mode with 0 console errors.

---

## 13. Verified WiseSpend 3.0 Phase 5: Security, Storage & Performance

### Storage Architecture Evaluation & Hardening
- **Evaluation (`localStorage` vs. IndexedDB vs. SQLite):** Keeping synchronous `localStorage` (`wisespend-v2`) as the primary active ledger preserves instant startup, zero-regression compatibility with Electron/Capacitor and `Calc.js`, and avoids risky async startup refactors or native SQLite plugin bloat. Full primary migration to IndexedDB (web) or SQLite (Android) is intentionally deferred until ledger sizes exceed ~2,500–25,000+ transactions; **Settings → Backups & privacy** surfaces an automatic advisory banner when `txCount >= 2500` or estimated usage reaches `>= 55%` of ~5 MB.
- **Files:** `storage.js` (pure offline UMD module `window.WSStorage`), `backup-crypto.js` (pure offline UMD module `window.BackupCrypto`, byte-for-byte wire-compatible with `src/core/backup-crypto.ts`), `package.json`, `scripts/sync-web.js` (`12/12` offline engines copied to `www/`), `styles/app.css`, `mobile/mobile.js`, `index.html`, `test/phase5.test.js` (6 unit tests; **112/112** total suite passing).
- **Atomic writes & recovery:** `WSStorage.atomicWrite()` performs two-phase commit writes (`wisespend-v2-staging` → verify readback → `wisespend-v2-prev` → commit `wisespend-v2` → clear staging) and mirrors asynchronously to IndexedDB (`wisespend-idb` v2, stores `ledger` & `snapshots`) without blocking startup. `WSStorage.safeLoad()` recovers in order: primary `wisespend-v2` → preserves any corrupt raw copy under `wisespend-corrupt-*` → verified `staging` → verified `prev` → newest checksum-verified snapshot → legacy `sable-v1`.
- **Versioned migrations:** `WSStorage.migrateStore()` runs non-destructive `v0 → v1 → v2` migrations from a deep clone (rolling back cleanly on exception) and preserves newer future schema versions (`> 2`) untouched.

### Backups, Verification & Optional Encryption
- **Snapshots:** Upgraded from 5 to **7 rotating deduplicated local snapshots** (`WSStorage.MAX_SNAPSHOTS = 7`) tagged with timestamp, reason (`auto` / `manual` / `restore`), byte size, transaction count, and FNV-1a integrity checksum (with quota fallback trimming to 5 newest snapshots). **Snapshot history** modal displays `Verified` / `Corrupt` badges and lets users save manual snapshots on demand.
- **Safe restore preview:** Replaced native `confirm()` in `importJSON()` with a dedicated **Restore preview** modal backed by a dry-run of `Calc.mergeStores()`. Shows exact counts for Found, New to add, Duplicates skipped, and Invalid rows rejected (summing `{ accounts, cats, tx }`), plus checksum / AES-GCM verification badges. Strictly additive merge — never silently overwrites or deletes existing records.
- **Encrypted backups (Web Crypto):** Optional passphrase-encrypted JSON export (`wisespend-encrypted-backup` v1, **PBKDF2-SHA256** at 600,000 iterations with random 16-byte salt, **AES-GCM-256** with random 12-byte IV and 128-bit auth tag). `importJSON()` auto-detects encrypted envelopes and prompts for decryption before opening the merge preview. Never hardcodes keys or stores passphrases.
- **Disclosure:** Exported encrypted backups protect the **exported file only**; the active in-app ledger on device remains unencrypted unless full database encryption is implemented separately. Forgotten passphrases cannot be recovered.

### App Lock, Privacy & Performance
- **Platform authentication:** Android `AppLockPlugin.java` delegates 100% to Android `BiometricPrompt` + `DEVICE_CREDENTIAL` (API 30+) and `KeyguardManager` fallback (older Android). No custom biometric verification, stored PINs, or stored passwords exist.
- **Inactivity auto-lock & privacy curtain:** Added configurable `Prefs.autoLockMinutes` (`1 / 5 / 15` min, default `5`) in `Settings → Backups & privacy` and wired an idle timer plus `#ws-privacy-curtain` blur overlay on `visibilitychange` / `appStateChange(false)` inside `mobile/mobile.js`.
- **Performance:** `txView()` uses `O(1)` `Map` lookups (`accMap`, `catMap`), a single-pass income/expense filter loop, and pagination (`txPageLimit = 50` with `Show 50 more` / `Show all` controls, reset automatically on filter/search changes). Verified in `test/phase5.test.js` with **5,000 transactions** (exact `Calc.totalBalance`, `readBackup`, and duplicate detection `added: 0, skipped: 5000` completed in ~61 ms in Node).
- **Privacy & Verification Caveats:** Android `AndroidManifest.xml` preserves **zero `INTERNET` permission**, `android:allowBackup="false"`, and `applicationId "com.wisespend.finance"`. Zero remote URLs in `www/`.

---

## 14. Verified WiseSpend 3.0 Phase 6: Android Native Experience

### Brand, Splash, Edge-to-Edge & System Bars
- **Adaptive & themed icons:** Updated `res/values/ic_launcher_background.xml` to `#101311`, replaced the default Android robot head in `res/drawable-v24/ic_launcher_foreground.xml` with a crisp geometric WiseSpend 3.0 **W** vector inside the 66dp safe zone, added `res/drawable/ic_launcher_monochrome.xml` for Android 13+ Material You themed icons, and updated both `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml`. *(Legacy `mipmap-*/ic_launcher*.png` remain as API 23–25 fallbacks.)*
- **Splash screen & palette:** Aligned `res/values/colors.xml` and `capacitor.config.json` to WiseSpend 3.0 tokens (`#101311` canvas, `#191F1B` surface, `#A7E5B5` mint accent, `#F7F8F5` light canvas, `#267B50` light accent). Added `res/drawable/splash_launch.xml` for API 23–30 launch consistency matching `Theme.SplashScreen` (`core-splashscreen`) on API 31+.
- **Android 15 edge-to-edge & system bars:** Added `values-night/styles.xml`, `values-v29/styles.xml`, and `values-night-v29/styles.xml` with transparent bars and `enforceStatusBarContrast=false` / `enforceNavigationBarContrast=false`. Enabled `EdgeToEdge.enable(this)` in `MainActivity.java`. Upgraded `ChromePlugin.java` to synchronize status **and** navigation bar icon polarity via `WindowInsetsControllerCompat` and added native `FLAG_SECURE` toggling (`setSecure`) tied to **App Lock**.

### Auth, Notifications, Share & Shortcuts
- **Biometric / PIN fallback (`AppLockPlugin.java`):** Delegates 100% to Android `BiometricPrompt` + `DEVICE_CREDENTIAL` (API 30+) and `KeyguardManager` (API 23–29). Added `biometricReady` / `deviceCredentialReady` capability reporting, safe `FragmentActivity` type guard, and seamless PIN fallback on `ERROR_NEGATIVE_BUTTON` (zero stored PINs/passwords).
- **Local bill notifications (`mobile/platform.js`, `mobile/mobile.js`):** Configured private channel `wisespend-reminders` (`VISIBILITY_PRIVATE`), action type `WISESPEND_BILL_ACTIONS` (**`Review`** opening Recurring, **`Snooze 1 day`** rescheduling +24h locally), paused-schedule filtering, and `localNotificationActionPerformed` listener.
- **Native share sheet (`mobile/platform.js`):** Saves exports inside private `DATA/exports/` and shares via `FileProvider` with accurate file-type descriptions (`WiseSpend backup` / `WiseSpend CSV export` / `WiseSpend report`).
- **Quick-add launcher shortcuts (`res/xml/shortcuts.xml`, `MainActivity.java`, `mobile/mobile.js`):** Added static shortcuts for **Add expense**, **Scan receipt**, **Add income**, and **Accounts** (`ws_action` intent extra cleared after forwarding so rotation never replays actions). Actions invoked while App Lock is engaged are deferred until successful unlock.

### Privacy-Gated Home-Screen Widget
- **Files:** `WiseSpendWidgetProvider.java`, `WidgetBridgePlugin.java`, `res/layout/widget_wisespend.xml`, `res/xml/wisespend_widget_info.xml`, `res/drawable/widget_*.xml`, `AndroidManifest.xml`, `mobile/platform.js`, `mobile/mobile.js`.
- **Privacy by default:** Uses private `MODE_PRIVATE` `SharedPreferences` (`wisespend_widget_prefs`, excluded from OS backup/device-transfer rules). Defaults to **`showFigures = false`**, showing masked **`••••`** placeholders and `"Balances hidden · Enable in Settings → Android"` while keeping the **`+ Expense`** quick-add pill active. Toggling **`Show figures on widget`** off immediately wipes all cached balance/spending/budget strings from `SharedPreferences`.
- **Metrics when opted in:** Total balance, monthly spending, remaining budget with progress bar, last updated time, and quick-add expense button (resizable `4×2` `RemoteViews`, `PendingIntent.FLAG_IMMUTABLE`).

### Verification Results & Honest Caveats
- **Verified checks:**
  - `28/28` Android XML files parsed cleanly (`xml.etree.ElementTree`).
  - `aapt2 compile --dir android/app/src/main/res` (`build-tools 35.0.0`) exited **`0`** (every icon, splash, layout, style, shortcut, and widget resource compiled cleanly).
  - `node --check` passed on `mobile/platform.js` & `mobile/mobile.js`; `npm run typecheck`, `npm run build:web`, `npm run android:web` (`No remote URLs are referenced by the bundle.`), and `npx cap sync android` (`0.269s`, all 8 plugins) all succeeded.
  - **`116/116` unit & config tests passing** (expanded `test/android-config.test.js` with 4 new Phase 6 suites).
  - Preserved `com.wisespend.finance`, **zero `INTERNET` permission**, `android:allowBackup="false"`, and `android:usesCleartextTraffic="false"`.
- **Build & device caveats:**
  - `bash ./gradlew assembleDebug --no-daemon` was attempted using the installed Android SDK 34/35/36 & OpenJDK 21 toolchain, but failed during dependency resolution with **HTTP `429 Too Many Requests`** from `repo.maven.apache.org` while fetching AGP `8.7.2` transitive artifacts. Full APK assembly and Java compilation therefore remain unverified here and should be run in CI or Android Studio once Maven Central throttling clears.
  - No Android emulator or physical device is attached to this VM, so visual inspection across multiple Android screen sizes/API levels (23–35), widget resizing, launcher shortcuts, biometrics, camera OCR, and notification actions still require real-device/emulator testing.

