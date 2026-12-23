# WiseSpend 3.0 — Phase 1: Complete Repository Audit & Upgrade Plan

> **Prepared:** 2026-12-23 · **Baseline:** `WiseSpend v2.2.1` (`main` @ `7eecdaa` + 8 uncommitted bug-fix files + untracked `WISESPEND_BLUEPRINT.md`)
> **Status:** Planning deliverable only — **no source code was modified** during Phase 1, and all existing uncommitted work is preserved untouched.

---

## Executive Summary

WiseSpend `v2.2.1` is a remarkably cohesive, local-first personal finance app spanning **Windows, macOS, Linux, and Android** in **4,946 lines of handwritten source code** (excluding lockfiles, assets, and generated Gradle/Capacitor boilerplate). Its core invariants — offline-first privacy, zero Android `INTERNET` permission, single tested calculation module (`calc.js`), additive backup merges, and working 4-platform CI — are strong and worth preserving.

However, the current architecture has reached the natural ceiling of a **single 1,738-line `index.html`** backed by **`localStorage`** and **full `innerHTML` re-renders**. For **WiseSpend 3.0**, the safest high-leverage upgrade is an **incremental migration to Vite + TypeScript + modular CSS/DOM architecture** (optionally adopting a tiny view layer only where justified, **without** a risky big-bang React rewrite), paired with **IndexedDB storage (+ `wisespend-v2` automatic backward-compatible mirroring/import)**, **Electron sandbox hardening**, **real accessibility**, **expanded automated testing**, and a **refined, modern fintech UI**.

---

## Git & Working Tree Baseline (Preserved Intact)

- **Branch:** `main` (up to date with `origin/main` at `7eecdaa — Release 2.2.1 with the backup fix`)
- **Tags:** `v1.0.0`, `v1.0.1`, `v2.0.0`, `v2.0.1`, `v2.0.2`, `v2.0.3`, `v2.1.0`, `v2.2.0`, `v2.2.1`
- **Existing uncommitted changes (preserved untouched):**
  - Modified (8 files, `+287 / -167`): `calc.js`, `index.html`, `main.js`, `mobile/mobile.js`, `mobile/platform.js`, `test/calc.test.js`, `android/app/src/main/res/xml/backup_rules.xml`, `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java`
  - Untracked: `WISESPEND_BLUEPRINT.md`
- **Recommendation before Phase 2:** Review and commit these existing fixes as a clean `v2.2.2` checkpoint (or branch `feat/wisespend-3.0` from them) so 3.0 work has a clean rollback point.

---

## 1. Existing Architecture

### 1.1 High-Level Topology

```mermaid
flowchart LR
  subgraph Shared["Shared Core (Desktop + Android)"]
    HTML["index.html<br/>(1,738 lines: CSS + HTML + JS)"]
    CALC["calc.js<br/>(353 lines: UMD math + backup merge)"]
  end

  subgraph Desktop["Electron 33 Shell"]
    MAIN["main.js (166 lines)"]
    PRELOAD["preload.js (19 lines)"]
    LEG["legacy-read.html (11 lines)"]
  end

  subgraph Android["Capacitor 7 Android Shell"]
    SYNC["scripts/sync-web.js (117 lines)"]
    PLAT["mobile/platform.js (434 lines)"]
    MJS["mobile/mobile.js (550 lines)"]
    MCSS["mobile/mobile.css (425 lines)"]
    JAVA["MainActivity + AppLockPlugin + ChromePlugin"]
  end

  MAIN --> PRELOAD --> HTML
  MAIN -.-> LEG
  CALC --> HTML
  SYNC -->|"copies + regex-patches + injects CSP"| PLAT
  SYNC --> MJS
  SYNC --> MCSS
  PLAT -->|"window.WSPlatform"| MJS
  MJS -->|"window.WiseSpend + events"| HTML
  JAVA <--> PLAT
```

### 1.2 File Size & Responsibility Inventory

| Layer | File | Lines | Responsibility |
|---|---|---:|---|
| Shared UI | `index.html` | 1,738 | 447 lines CSS (`10–457`), 1,232 lines JS (`504–1736`), markup, all 12 views, all modals, CSV/JSON import/export, state, events |
| Core Logic | `calc.js` | 353 | Pure UMD module: balance, monthly totals, category spend, budget/goal progress, recurring cadence, forecast, net worth, backup read/merge |
| Desktop Shell | `main.js` | 166 | Window creation, menu removal, `shell.openExternal` guard, Sable 1.x migration & marker/IPC logic |
| Desktop Bridge | `preload.js` | 19 | Exposes `window.wisespendLegacy` and `window.wisespendLegacyAdopted` via `contextBridge` |
| Migration Aid | `legacy-read.html` | 11 | Blank HTML page loaded in throwaway `persist:sable-legacy` partition |
| Mobile Bridge | `mobile/platform.js` | 434 | Only JS file touching Capacitor plugins; mirrors saves to private files + 5 rotating snapshots |
| Mobile Shell | `mobile/mobile.js` | 550 | Top bar, 5-tab bottom bar, More sheet, floating Add button, quick tiles, app lock UI, device backup restoration |
| Mobile CSS | `mobile/mobile.css` | 425 | Phone overrides scoped to `body.ws-mobile`, safe areas, bottom sheets |
| Mobile Fonts | `mobile/fonts/*` | — | Local `Inter` (48 KB) & `Space Grotesk` (22 KB) `.woff2` + `fonts.css` |
| Tests | `test/calc.test.js` | 342 | 33 `node:test` unit tests covering `calc.js` only |
| Scripts | `scripts/*` | 449 | `sync-web.js`, `serve-www.js`, `fetch-fonts.js`, `make-keystore.sh`, `install-android-sdk.sh`, `android-assets.ps1` |
| Android Native | `android/app/src/main/java/com/wisespend/finance/*` | 211 | `MainActivity.java` (17), `AppLockPlugin.java` (147), `ChromePlugin.java` (47) |
| Android Config | `android/app/build.gradle`, `AndroidManifest.xml`, `res/xml/*` | — | `com.wisespend.finance`, minSdk 23, compile/targetSdk 35, Gradle 8.11.1, AGP 8.7.2, **no `INTERNET` permission** |
| CI/CD | `.github/workflows/release.yml` | 120 | Tag-triggered (`v*`) builds for Windows `.exe`, macOS `x64`/`arm64` `.dmg`, Linux `.AppImage`/`.deb`, signed Android `.apk` |

### 1.3 Storage & Runtime Architecture
- **Primary store:** `localStorage['wisespend-v2']` (single JSON blob).
- **In-browser snapshots:** `localStorage['wisespend-backups']` (last 5 full copies).
- **Corrupt fallback:** `localStorage['wisespend-corrupt-<ISO>']` preserves unparseable raw text.
- **Android file mirror:** `files/WiseSpend/wisespend-ledger.json` + up to 5 rotating snapshots in `files/WiseSpend/snapshots/`.
- **Legacy migration:** Reads `sable-v1` from `%APPDATA%/Sable` or `sable-finance` via throwaway partition; stages `sable-recovered.json` and writes `.legacy-store-checked` only after confirmed adoption or confirmed absence.
- **Versioning:** `package.json` `"version"` (`2.2.1`) → Electron `?v=`, Android `versionName` (`2.2.1`), Android `versionCode` (`2201`).

### 1.4 Current Strengths (Keep These!)
- Zero runtime npm dependency vulnerabilities (`npm audit --omit=dev`: **0**).
- Strong offline privacy posture — Android manifest omits `INTERNET`, `usesCleartextTraffic="false"`, `network_security_config.xml` forbids cleartext, `www/` has strict CSP and **0 remote URLs**.
- Single tested `calc.js` engine with **33/33 passing tests**.
- Additive, idempotent backup restore with transaction fingerprinting and category label+type aliasing.
- Clean separation between shared frontend and platform plugins via `window.WSPlatform` and `window.WiseSpend`.
- Real CI signing verification (`apksigner verify`) preventing unsigned APKs from ever being published.

---

## 2. Existing Functionality Inventory

All items below **must** be preserved with full data and formula parity in WiseSpend 3.0.

### 2.1 The 12 Core Views
1. **Overview (`home`):** Hero total balance; monthly KPIs (Income, Spent, Saved, Account count); account cards; 6-month In vs. Out bar chart; top 5 category spending bars + `% of income` chip; recent 6 transactions; mobile quick tiles (Budgets, primary Savings Goal).
2. **Transactions (`tx`):** Live search (`note`, `amount`, `category`, `account`, `type`); filters (Type, Account, Category, Month, Date range); 4 sorts (Newest, Oldest, Highest, Lowest); running count & net strip (excluding transfers); Edit, Duplicate, two-tap Delete with 6s Undo; CSV/JSON export & import.
3. **Budgets (`bud`):** Month picker; Overall monthly limit; per-category expense limits with progress bars & status chips (`70%+`, `90%+`, `Over`); two-tap delete; unbudgeted category quick-add; Copy to next month; vs. last month comparison.
4. **Savings Goals (`goals`):** Goal CRUD (create, two-tap delete); gold conic-gradient progress ring; saved/remaining/required monthly/months left/On track vs. Behind; Contribute & Withdraw (writes matching expense/income transaction, blocks over-withdrawal).
5. **Recurring (`rec`):** Schedule CRUD (create, two-tap delete) across 5 cadences (`daily`, `weekly`, `monthly`, `quarterly`, `yearly`), optional end date, subscription flag; normalized monthly & yearly subscription totals; upcoming 30-day payments list.
6. **Insights (`insights`):** Rule-based findings (MoM spend delta, savings rate, highest spending day, largest category, detected repeated non-empty-note expenses); 6-month summary chart; top 5 categories; Essential vs. Discretionary split; average daily spend & average savings rate.
7. **Forecast (`forecast`):** 30 / 60 / 90-day projections using current balance, 90-day historical daily income/expense averages (`<= today`), and required monthly goal savings (recurring payments intentionally not double-counted).
8. **Accounts (`acc`):** Account cards (`cash`, `savings`, `current`, `credit`, `other`), bank/wallet name, custom color, opening balance + live computed balance; click to view filtered log; two-tap delete (cascades transactions, clears orphaned undo).
9. **Net Worth (`nw`):** Assets − Liabilities hero; Accounts list; Assets CRUD; Liabilities CRUD; Loans & EMIs CRUD (principal, rate %, EMI, remaining); Credit card outstanding summary; per-account Balance Reconciliation (posts adjustment transaction).
10. **Calendar (`cal`):** Upcoming 40-event timeline merging transactions, recurring dates, goal deadlines, and reminders; custom Reminders CRUD.
11. **Categories (`cat`):** Expense & Income groups with emoji, color, and transaction count; click to view filtered log; two-tap delete (clears `cat` reference on transactions without deleting them).
12. **Settings (`settings`):** Theme (`dark`/`light`), Accent (`lime`/`gold`/`jade`), Currency code/symbol/locale, Essential category toggles, Backup/Restore/CSV controls, last backup timestamp, keyboard shortcuts (desktop), On-device copies / App Lock / Bill Reminders (Android).

### 2.2 Cross-Cutting & Platform Features
- Income, Expense, Transfer transactions (switchable type while editing, draft preserved, same-account transfer guard).
- CSV export/import (quoted headers, debit/credit or signed amount columns, `YYYY-MM-DD` and `DD/MM/YYYY`, deduplication).
- JSON backup/restore (bare or wrapped `{ version, exportedAt, data }`, additive idempotent merge, legacy 2.2.0 base64 decode).
- 5 rotating local snapshots + Android private file mirror & 5 rotating file snapshots.
- Sable 1.x legacy migration (`main.js` + `preload.js` + `legacy-read.html`).
- Biometric / PIN / Pattern App Lock (`AppLockPlugin.java`), Bill Reminder local notifications (`@capacitor/local-notifications`), Haptics (`@capacitor/haptics`), Share sheet (`@capacitor/share`), Status Bar & Android 15 edge-to-edge theming (`ChromePlugin.java`).
- Electron desktop builds (Win `.exe`, Mac `x64`/`arm64` `.dmg`, Linux `.AppImage`/`.deb`) & Capacitor Android signed `.apk` / `.aab`.

---

## 3. Technical Debt

| Area | Debt Observed | Impact | Priority |
|---|---|---|---|
| **Monolithic frontend** | `index.html` mixes 447 lines of CSS, 1,232 lines of JS, markup, CSV parser, state, routing, and modals in one file | Hard to maintain, review, reuse components, or test UI/CSV logic | **High** |
| **Regex-based mobile bundler** | `scripts/sync-web.js` patches `index.html` with string `.replace()` calls to strip Google Fonts, inject CSP, boot loader, and mobile scripts | Brittle — any markup tweak in `index.html` can silently break Android builds | **High** |
| **Full `innerHTML` re-rendering** | 34 `render()` calls wipe and rebuild the entire `#app` DOM on every interaction | Kills scroll position, breaks focus/carets (requires manual hacks), blocks animations, lags with large ledgers | **High** |
| **`localStorage` storage engine** | 1 primary ledger + **5 full deep-cloned snapshots** in `localStorage` (~6× amplification) | Hits ~5 MB WebView quota around ~800 KB of actual data; synchronous `JSON.parse(JSON.stringify(S))` blocks the UI thread on every save | **High** |
| **Missing TypeScript / static checks** | No types, no linter (ESLint/Biome), no formatter | Schema drift and null/type bugs only caught by manual review | **Medium-High** |
| **Duplicated business logic** | `insightsView()`, `txView()`, and `mobile/mobile.js` (`addHomeTiles`) re-implement monthly totals / sums inline instead of reusing `Calc` | Risk of inconsistent figures across views | **Medium** |
| **CSS architecture** | Inline `<style>` + separate override stylesheet `mobile/mobile.css` relying on `!important`, duplicated inline styles in JS templates, no fluid/responsive token scale | Difficult to redesign cleanly; visual drift between desktop and mobile | **Medium** |
| **Incomplete CRUD** | Only **transactions** can be edited; accounts, categories, budgets, goals, recurring schedules, assets, liabilities, loans, and reminders are add/delete only | Major UX gap for a 3.0 personal finance app | **Medium** |
| **No automated recurring posting** | Recurring items never generate due transactions (even with confirmation) | Users have to re-enter bills manually every month | **Medium** |
| **Native dialog calls** | 8 `alert()`/`confirm()` calls in `index.html` + 1 in `mobile.js` | Blocks main thread, ugly unstyled OS dialogs, poor mobile UX, hard to test | **Medium** |
| **Accessibility gaps** | `0` `role=` attributes in `index.html`, `0 / 52` `<label>` elements linked via `for=`, no focus trapping in modals, no `aria-live` announcements, no `prefers-reduced-motion` in desktop CSS, low light-theme contrast on `--faint` (`#96969E` on `#FFFFFF` ≈ 2.9:1) | Fails WCAG AA keyboard, screen-reader, and contrast standards | **Medium-High** |
| **Weak test coverage** | 33 tests cover `calc.js` only; `0` tests for CSV import/date parsing, store recovery, Electron migration, UI flows, or Android (`ExampleUnitTest` is `2+2==4`) | Regressions slip into releases unnoticed | **High** |
| **CI/CD debt** | No workflow on PR or push to `main`; uses `npm install` (not `npm ci`); pins Node 20 (deprecated action warning); unpinned action tags (`@v4`); Windows-only `gradlew.bat` in `package.json` scripts | Broken builds only surface at release time; non-reproducible installs | **Medium** |
| **Android build & packaging debt** | `minifyEnabled false`, `shrinkResources false`, `lint { abortOnError false }`; `build.gradle` sets Java 17 while generated `capacitor.build.gradle` overrides to Java 21; uninvestigated Windows NSIS uninstaller hang; untested macOS `.dmg` | Larger APK, lint issues hidden, Windows uninstall bug persists | **Medium** |
| **Legacy API / minor debt** | `mobile/platform.js` uses deprecated `escape()` in `unb64()`; `uid()` uses `Math.random().toString(36).slice(2,9)`; desktop `index.html` fetches Google Fonts remotely | Deprecated APIs, collision risk on bulk imports, unnecessary external request on desktop | **Low-Medium** |

---

## 4. Potential Bugs & Security Risks

### 4.1 Security Risks

| Severity | Finding | Location | Remediation |
|---|---|---|---|
| **Medium** | **No CSP on desktop `index.html`** (only injected into Android `www/`). Desktop also loads remote Google Fonts (`fonts.googleapis.com`). | `index.html:7-9` | Bundle local `.woff2` fonts for **both** desktop and Android; add strict CSP in desktop build too (eliminates all network requests on desktop as well!). |
| **Medium** | **`sandbox: false` on Electron main window** (solely so `preload.js` can call `fs.readFileSync`). Probe `BrowserWindow` also omits explicit `contextIsolation: true, nodeIntegration: false, sandbox: true`. | `main.js:69-75, 137-144` | Move legacy file read to `ipcMain.handle('legacy:read')` so preload needs no `fs`, enabling `sandbox: true` on both windows. |
| **Medium** | **No `will-navigate` handler in Electron** to block navigation away from the local app origin. | `main.js:127-149` | Add `win.webContents.on('will-navigate', ...)` blocking all external navigations. |
| **Medium** | **App switcher thumbnail leaks balances when App Lock is enabled.** `MainActivity` never sets `WindowManager.LayoutParams.FLAG_SECURE` when locked. | `MainActivity.java` / `AppLockPlugin.java` | Expose `setScreenSecure(boolean)` on `ChromePlugin` (or `AppLockPlugin`) and toggle `FLAG_SECURE` when App Lock is on. |
| **Medium** | **CI keystore heredoc uses unquoted `EOF` with GitHub secrets.** Passwords containing `$`, `` ` ``, or `\` could break or execute shell substitutions during signing. | `.github/workflows/release.yml:75-80` | Pass secrets via step `env:` and write with `printf '%s=%s\n'` (or `<<'EOF'` + safe env lookup in Gradle). |
| **Low-Med** | **Unpinned third-party GitHub Actions tags** (`@v4`, `@v3`, `@v2`). | `.github/workflows/release.yml` | Pin to full commit SHAs or Dependabot-managed tags. |
| **Low-Med** | **`allowBackup="true"` uploads unencrypted financial data to Android cloud backup.** | `AndroidManifest.xml:17` | Document clearly in Settings → Privacy; consider offering optional AES-GCM encrypted backup exports (passphrase via Web Crypto API) in Phase 4. |
| **Low** | **`saveFile()` concatenates `'exports/' + name` without stripping path traversal characters.** | `mobile/platform.js:184` | Sanitize filename with `path.basename` equivalent (`replace(/[\\/]+/g, '_')`). |
| **Low** | **HTML string interpolation pattern (`innerHTML`).** Currently escaped after the 2026-12-23 fixes, but future edits can easily miss an `esc()`. | `index.html`, `mobile/mobile.js` | Enforce a safe DOM builder / template helper (or component framework) where text is escaped by default. |
| **Info (Dev-only)** | **19 `npm audit` advisories in dev tooling** (2 critical: `tar`, `cross-spawn` via `electron@33` & `electron-builder@25`). Runtime deps: **0 vulnerabilities**. | `package.json` `devDependencies` | Upgrade `electron` and `electron-builder` deliberately in Phase 2/5 and test packaged installers (never run blind `npm audit fix --force`). |

### 4.2 Potential Runtime / Functional Bugs

1. **`localStorage` quota exhaustion (5 MB ceiling):** With 5 full snapshots stored in `wisespend-backups`, power users with several years of transactions will silently hit `QuotaExceededError`. (`save()` catches it and emits `wisespend:save`, but Android only toasts and desktop shows **no warning at all**!)
2. **No Electron `requestSingleInstanceLock()`:** Launching two desktop instances concurrently can overwrite each other's `localStorage` changes and race during Sable migration.
3. **Floating-point rounding drift:** `calc.js` uses IEEE-754 floats (`0.1 + 0.2 = 0.30000000000000004`). Masked in display by `Intl.NumberFormat`, but can cause `0.00` reconciliation diffs or subtle `onTrack` / `over` boundary flips.
4. **Desktop `save()` silently swallows failures:** If `localStorage.setItem(KEY, ...)` fails on desktop, no banner or toast notifies the user (only `mobile.js` listens to `wisespend:save`).
5. **`goalProgress()` month-granularity edge case:** `monthsBetween()` ignores day-of-month, so a goal created on Jan 31 due Feb 1 counts as 1 month elapsed immediately.
6. **`importCSV()` `DD/MM/YYYY` vs `MM/DD/YYYY` ambiguity:** `normalizeDate()` assumes `DD/MM/YYYY`; a US bank CSV like `03/25/2026` produces invalid date `2026-25-03` (which isn't validated for month `1–12` or day `1–31`!).
7. **`SCHEDULE_EXACT_ALARM` on Android 12+ / 14+:** Users must grant the special "Alarms & reminders" permission; if revoked or denied, exact alarms throw `SecurityException` unless `canScheduleExactAlarms()` is checked and inexact fallback is used.
8. **App Lock re-triggers after opening Share sheet / File picker:** Returning from exporting/importing triggers `appStateChange(active=true)`, immediately locking the screen over the result toast. (Should support a short, intentional "external chooser in flight" grace window, e.g. only lock if backgrounded > 30s or toggled by user preference.)
9. **Mobile `modalObserver` redundancy:** Observes `childList: true, subtree: true` on `#modal`, firing twice whenever `enhanceSheet()` inserts amount UI.
10. **Windows NSIS uninstaller hang:** Noted in `HISTORY.md` since `v2.0.1` — `Un_A.exe` / `Un_B.exe` hang on silent uninstall, leaving files and registry entries. Needs dedicated diagnosis.
11. **macOS `.dmg` never runtime-tested on macOS hardware.**

---

## 5. Proposed Architecture (WiseSpend 3.0)

### 5.1 Evaluating Vite, TypeScript & Component Frameworks

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **A. Keep single `index.html` vanilla JS** | Zero tooling | Unmaintainable past ~2k lines; brittle `sync-web.js` regex patching; hard to test UI; no type safety | ❌ Reject |
| **B. Plain ES modules (no bundler)** | Zero build step | Chromium `file://` blocks ES module imports (CORS); still no TS check or CSS bundling | ❌ Reject |
| **C. Full rewrite to React / Next.js / Redux** | Huge ecosystem | Massive rewrite risk; larger APK & slower cold start; easy to break `wisespend-v2` parity & mobile CSS; Next.js is wrong for offline desktop/APK | ❌ Reject for 3.0 |
| **D. Vite + TypeScript + Modular Vanilla/DOM (+ Optional Preact in v3.1)** | Fast static build into `dist-web/` consumed identically by Electron **and** Capacitor; eliminates `sync-web.js` regex hacking; compile-time type safety across schema, `calc`, and platform bridge; tiny bundle (~30–50 kB); **incremental**, zero big-bang risk | Small dev-only toolchain (`vite`, `typescript`, `vitest`) — zero runtime dependencies added to shipped app | ✅ **RECOMMENDED** |

> **Why this is the safest fintech choice:** We extract and type the pure core first (`src/core/`), keep the exact `wisespend-v2` schema and all 33+ tests passing continuously, and refactor one view/CSS module at a time. The app stays runnable and releasable after every single phase.

### 5.2 Target Directory Structure

```text
WiseSpend/
├── src/
│   ├── core/                     # Pure TS, zero DOM/browser deps (100% unit-testable)
│   │   ├── schema.ts             # Canonical types, defaults, runtime validators (v2 compatible)
│   │   ├── money.ts              # Safe finite math & round2 / integer-minor-unit helpers
│   │   ├── calc.ts               # All financial formulas (replaces calc.js, preserves API)
│   │   ├── backup.ts             # readBackup, mergeStores, fingerprint, legacy base64 decoder
│   │   ├── csv.ts                # parseCSVLine, normalizeDate (validated!), exportCSV, importCSV
│   │   └── migrations.ts         # Versioned schema upgrades (sable-v1 -> v2 -> future v3)
│   ├── storage/                  # Persistence adapters (local-first, zero cloud)
│   │   ├── store.ts              # Reactive store with batched async persistence & error events
│   │   ├── indexeddb.ts          # Primary scalable storage (50MB+ quota, async non-blocking)
│   │   └── legacy-localstorage.ts# Automatic read/mirror adapter for wisespend-v2
│   ├── platform/                 # Clean typed abstraction over Desktop / Android / Web
│   │   ├── types.ts              # PlatformAdapter interface
│   │   ├── web.ts                # Browser/dev fallback
│   │   ├── electron.ts           # Desktop IPC bridge (sandboxed preload)
│   │   └── capacitor.ts          # Android plugins (migrated from mobile/platform.js)
│   ├── styles/                   # Tokenized CSS architecture (no !important soup)
│   │   ├── tokens.css            # Colors, typography, spacing, radii, themes, accents
│   │   ├── base.css              # Reset, focus rings, reduced-motion, utilities
│   │   ├── components.css        # Cards, buttons, inputs, modals, bottom sheets, chips, toasts
│   │   ├── charts.css            # Accessible responsive bar/ring/sparkline charts
│   │   └── layout.css            # Desktop rail + fluid tablet + mobile bottom-tab shells
│   ├── ui/                       # Reusable accessible UI primitives
│   │   ├── dom.ts                # Safe element builder (XSS-proof by construction)
│   │   ├── modal.ts              # Accessible dialog (role, focus trap, Esc, scroll lock)
│   │   ├── toast.ts              # Non-blocking toast + undo banner (replaces alert/confirm)
│   │   ├── confirm.ts            # Accessible inline confirm sheet
│   │   ├── charts.ts             # Reusable SVG/CSS cash-flow, category & ring charts
│   │   └── format.ts             # Safe locale/currency/date formatters
│   ├── views/                    # One focused module per view (all 12 preserved)
│   │   ├── overview.ts
│   │   ├── transactions.ts
│   │   ├── budgets.ts
│   │   ├── goals.ts
│   │   ├── recurring.ts
│   │   ├── insights.ts
│   │   ├── forecast.ts
│   │   ├── accounts.ts
│   │   ├── networth.ts
│   │   ├── calendar.ts
│   │   ├── categories.ts
│   │   └── settings.ts
│   ├── fonts/                    # Bundled Inter & Space Grotesk .woff2 (desktop + Android!)
│   └── main.ts                   # App bootstrap, router, keyboard shortcut manager
├── index.html                    # Clean Vite entry HTML (strict CSP, zero inline JS/CSS)
├── vite.config.ts                # Builds static dist-web/ (base: './' for file:// & Capacitor)
├── tsconfig.json
├── electron/ (or root main.js)   # Hardened Electron main + sandboxed preload + Sable migration
├── android/                      # Preserved Capacitor 7 project (com.wisespend.finance)
└── tests/
    ├── core/                     # calc, money, backup, csv, migrations
    ├── storage/                  # IndexedDB + wisespend-v2 migration & snapshot tests
    ├── electron/                 # Migration & IPC integration tests
    └── e2e/                      # Playwright smoke tests across desktop & 390px mobile viewports
```

> **Note:** Both `electron-builder` and `capacitor.config.json` (`webDir: "dist-web"`) consume the exact same compiled `dist-web/` folder. No more regex HTML rewriting!

### 5.3 Performance Improvements
- **Targeted DOM updates & keyed lists** (stop nuking `#app.innerHTML` on every keystroke or button click — keeps scroll position and focus natively).
- **Pagination / windowing** on Transactions view (render 50–100 rows with "Show more" / virtual scroll) so 10,000+ transactions stay instant on budget Android phones.
- **Async debounced IndexedDB writes** (eliminates synchronous `JSON.parse(JSON.stringify(S))` stalls on main thread).
- **Memoized selectors** for balances, monthly totals, and forecast calculations so navigating tabs doesn't recompute everything unnecessarily.
- **Android R8/ProGuard evaluation** (test `minifyEnabled true` with Capacitor keep rules to shrink APK size cleanly).

---

## 6. Proposed UI Redesign (WiseSpend 3.0)

**Goal:** Elevate WiseSpend from "great minimalist 2.0 dashboard" to a **flagship, calm, precision fintech experience** — honoring the recognizable **black + lime + champagne gold heritage thread** while sharpening clarity, hierarchy, usability, and accessibility.

### 6.1 Visual Direction
- **Identity kept:** Obsidian canvas (`#08080A`), refined layered surfaces with softer hairline borders, lime (`#CDEF6E`) primary accent, champagne gold (`#E8D3A9`) savings/brand thread, **strict semantic colors** (jade = income, coral = expense, lilac = transfer, gold = saved).
- **Refined typography & contrast:**
  - Fix light-theme contrast so **every** text token meets WCAG AA (`>= 4.5:1` for body/faint text, darker `--faint` and sharper lime/gold ink on light surfaces).
  - Consistent tabular numerals across every KPI, row, axis label, and summary strip.
- **Motion & polish:**
  - Subtle, purposeful transitions (`160–220ms` cubic-bezier) wrapped in `@media (prefers-reduced-motion: reduce)`.
  - Consistent empty states with one clear call-to-action button (no dead ends).
  - Non-blocking toast bar with inline **Undo** (replacing all native browser `alert()` / `confirm()` popups).

### 6.2 Key UX Upgrades Across Desktop & Mobile
- **Unified Responsive Shell:**
  - Desktop (`>= 1024px`): Collapsible/grouped sidebar (**Money**: Overview, Transactions, Accounts · **Plan**: Budgets, Goals, Recurring, Forecast · **Track**: Insights, Net Worth, Calendar, Categories · **System**: Settings) + quick command/search trigger.
  - Tablet (`768–1023px`): Clean icon rail / 2-column grid (replaces cramped horizontal-scrolling top nav!).
  - Phone (`< 768px`): Refined 5-tab bottom bar + More sheet + centered/pill quick Add button with crisp thumb-zone ergonomics.
- **Overview 3.0:**
  - Interactive hover/tap tooltips on the 6-month Cash Flow chart (exact income, expense, net per month).
  - Month selector / quick summary pill ("vs. last month" trend indicator).
  - Actionable mini cards: Budget pace bar, Top Savings Goal ring, Upcoming Bills (next 7 days).
- **Transactions 3.0:**
  - Grouped by date headers ("Today", "Yesterday", "20 Dec 2026") with daily net totals.
  - Clear active-filter pills with one-tap "Clear filters".
  - Inline slide-out/sheet detail editor with clean **Duplicate** and **Delete → Undo toast**.
- **Full Editing Everywhere:** Edit modals for Accounts, Categories, Budgets, Goals, Recurring items, Assets, Liabilities, Loans, and Reminders — not just Transactions.
- **Recurring 3.0:** "Due now — Post transaction?" banner so scheduled bills can be posted in one tap (or skipped/snoozed), advancing `nextDate` automatically.
- **Settings 3.0:** Grouped sections (Appearance, Currency & Region, Privacy & Lock, Backups & Safety, Shortcuts/About), storage health indicator (bytes used, last snapshot time, last backup date), and inline data-warning banner if a save ever fails.
- **Accessibility 3.0:** Proper `<label for>`, `role="dialog"` + `aria-modal="true"` + focus trap + return-focus on close, `aria-current="page"`, `aria-live="polite"` status/toast region, full keyboard navigation, `>= 44×44px` touch targets on mobile.

---

## 7. Implementation Phases

Each phase is **independently shippable, testable, and reversible**.

| Phase | Goal | Key Deliverables | Risk |
|---|---|---|---|
| **Phase 0: Baseline Checkpoint** | Lock in current `v2.2.1` + uncommitted fixes | Review & commit the 8 modified files (+ `WISESPEND_BLUEPRINT.md`), optionally tag `v2.2.2` | Very low |
| **Phase 1: Audit & Plan** *(done)* | Understand everything & design 3.0 | This `WISESPEND_3_UPGRADE_PLAN.md` | None |
| **Phase 2: Tooling, Core Extraction & CI** | Introduce Vite + TypeScript + Vitest/node:test + ESLint without changing UI/behavior | `src/core/*` (`schema`, `money`, `calc`, `backup`, `csv`, `migrations`), Vite builds `dist-web/`, PR CI workflow (`npm ci`, typecheck, lint, test, web build), replace regex `sync-web.js` | Low |
| **Phase 3: Platform Hardening & Storage Upgrade** | Scalable storage + security hardening | IndexedDB primary store with automatic `wisespend-v2` import & seamless legacy backup compatibility; Electron `sandbox: true` + `will-navigate` + `requestSingleInstanceLock()` + desktop CSP + bundled desktop fonts; Android `FLAG_SECURE` when locked + `TextDecoder` + exact-alarm permission check + safe CI secret writing | Medium |
| **Phase 4: Design System & Modular UI Redesign** | Implement WiseSpend 3.0 UI across all 12 views | `src/styles/*`, `src/ui/*` (safe DOM helper, accessible modal/toast/confirm/charts), migrate all 12 views cleanly with full Edit CRUD, date-grouped Transactions with pagination, due recurring posting, WCAG AA contrast & keyboard/ARIA support | Medium |
| **Phase 5: Native Polish & Verification** | Mobile UX polish, packaging fixes, full E2E suite | Playwright E2E tests (desktop + 390px mobile), Electron migration integration test, Android unit tests + optional R8/ProGuard verification, diagnose Windows NSIS uninstaller hang, macOS `.dmg` smoke test, update `electron`/`electron-builder` | Low-Med |
| **Phase 6: WiseSpend 3.0 Release** | Ship safely | `v3.0.0-beta.1` pre-release → upgrade test from real `v2.2.1` data on desktop & Android → publish `v3.0.0` (Windows, macOS, Linux, signed Android APK) | Low |

---

## 8. Files That Will Need Modifications

### Keep / Preserve (minimal or targeted edits)
- `android/app/src/main/AndroidManifest.xml` — preserve `com.wisespend.finance` and **no `INTERNET` permission**; keep existing permissions (only review `SCHEDULE_EXACT_ALARM` guidance).
- `android/app/src/main/java/com/wisespend/finance/MainActivity.java` — keep plugin registrations; optional `FLAG_SECURE` hook.
- `android/app/src/main/java/com/wisespend/finance/AppLockPlugin.java` — add optional screen-secure helper or coordinate with `ChromePlugin`.
- `android/app/src/main/java/com/wisespend/finance/ChromePlugin.java` — add `setSecure({ enabled })` method.
- `android/app/src/main/res/xml/backup_rules.xml`, `data_extraction_rules.xml`, `file_paths.xml`, `network_security_config.xml` — keep offline/backup guarantees.
- `android/app/build.gradle` — align Java source/target compatibility (17 vs 21), keep `package.json` version derivation, evaluate `minifyEnabled`/`lint` carefully.
- `legacy-read.html` — preserve verbatim for Sable 1.x migration.

### Modify / Refactor
- `package.json` — add Vite, TypeScript, lint scripts; add cross-platform Android build scripts; upgrade `electron` / `electron-builder` cautiously in Phase 5.
- `capacitor.config.json` — change `webDir` from `"www"` to `"dist-web"` (once Vite replaces `sync-web.js`).
- `main.js` & `preload.js` — enable `sandbox: true` via IPC legacy read, add `will-navigate` guard, add `requestSingleInstanceLock()`, add explicit `webPreferences` on probe window.
- `scripts/sync-web.js` — simplify (or retire in favor of Vite's `dist-web/` build + `vite-plugin` CSP/asset copy).
- `.github/workflows/release.yml` — add PR/push-to-`main` CI workflow (`ci.yml`), switch to `npm ci`, upgrade Node LTS (22), fix quoted secret handling in keystore step, pin action SHAs.
- `README.md`, `HISTORY.md` — update build docs, screenshots, and 3.0 changelog once shipped.

### Replace / Split (gradually, never deleting until parity passes!)
- `index.html` → slim Vite entry HTML + `src/styles/*` + `src/ui/*` + `src/views/*` + `src/main.ts`
- `calc.js` → `src/core/calc.ts` (keep UMD/legacy compatibility export if needed during transition)
- `mobile/platform.js` → `src/platform/capacitor.ts` (replace `escape()` with `TextDecoder`, sanitize export filenames)
- `mobile/mobile.js` + `mobile/mobile.css` → absorbed cleanly into unified responsive `src/styles/layout.css` + `src/ui/*` shell (no more DOM-patching hacks or `!important` overrides!)
- `test/calc.test.js` → expanded into `tests/core/*`, `tests/storage/*`, `tests/electron/*`, `tests/e2e/*`

---

## 9. Migration & Compatibility Strategy

### Zero Data Loss Guarantees

```mermaid
flowchart TD
  BOOT["App Boot (WiseSpend 3.0)"] --> LEG{"Sable 1.x profile?<br/>(Electron, no marker)"}
  LEG -- "yes" --> READ_S["Read via throwaway partition<br/>(never writes to Sable)"] --> MERGE_S["Adopt / merge by id"]
  LEG -- "no" --> IDB{"IndexedDB ledger<br/>exists?"}
  MERGE_S --> IDB
  IDB -- "yes" --> OPEN["Open WiseSpend 3.0 store"]
  IDB -- "no" --> V2{"localStorage['wisespend-v2']<br/>or Android mirror exists?"}
  V2 -- "yes" --> COPY["Validate + snapshot raw JSON<br/>Copy into IndexedDB<br/>(KEEP wisespend-v2 untouched!)"] --> OPEN
  V2 -- "no" --> SNAPS{"wisespend-backups<br/>readable?"}
  SNAPS -- "yes" --> REC["Recover newest valid snapshot<br/>+ show recovery banner"] --> OPEN
  SNAPS -- "no" --> SEED["Seed fresh ledger"] --> OPEN
```

### Concrete Rules
1. **Schema stays 100% backward-compatible with `wisespend-v2`:** Add optional fields only (e.g., `schemaVersion: 2 | 3`, optional `updatedAt`, optional `tx.status`). Never rename or remove existing keys (`accounts`, `cats`, `tx`, `prefs`, `budgets`, `goals`, `recurring`, `reminders`, `loans`, `assets`, `liabilities`).
2. **Keep `wisespend-v2` untouched during upgrade:** When migrating from `localStorage` to IndexedDB, preserve the original `wisespend-v2` key as a read-only safety copy until the user explicitly opts out (or at least across the 3.0 cycle), and keep a JSON backup export button prominent.
3. **100% cross-version backup compatibility:**
   - WiseSpend 3.0 **must** import bare stores, wrapped `2.x` backups, and legacy `2.2.0` base64 `.json` backups.
   - WiseSpend 3.0 exports clean UTF-8 `.json` readable by `2.2.x` as well (no destructive schema breaks).
4. **Atomic, fault-tolerant saves:** Track `lastSaveError`; if any IndexedDB or Android mirror write fails, surface a visible inline warning banner immediately (never fail silently).
5. **Android app upgrade continuity:** Keep `applicationId "com.wisespend.finance"`, same signing keystore, and monotonically increasing `versionCode` (`3.0.0 → 3000`) so installing 3.0 updates cleanly **over** 2.2.x without uninstalling or wiping app data.
6. **Electron upgrade continuity:** Keep `productName: "WiseSpend"` and `appId: "com.wisespend.finance"` so `userData` does NOT move again!

---

## 10. Testing Strategy

| Layer | Tool | What Must Be Tested |
|---|---|---|
| **Core financial math** | `node --test` / Vitest | All 33 existing `calc.test.js` tests + rounding/precision edge cases (`.1 + .2`, large INR amounts, negative balances, leap years, DST/negative-UTC dates, month boundaries) |
| **CSV & Date engine** | Vitest | Quoted headers/fields, escaped quotes, `YYYY-MM-DD`, `DD/MM/YYYY`, invalid dates (`2026-25-03`), debit/credit vs. signed amount, blank notes dedupe, income vs. expense collision prevention, missing account error |
| **Backup & Migrations** | Vitest | Bare store, wrapped `2.x`, legacy `2.2.0` base64, invalid JSON, partial objects, `Infinity`/`NaN` rejection, account-only backup, idempotent double-restore, category alias remapping across tx/budgets/recurring, `wisespend-v2` → IndexedDB upgrade leaving `wisespend-v2` intact |
| **UI & Accessibility** | Playwright (desktop `1280×880` + mobile `390×844`) | Boot from empty + seeded `wisespend-v2`; create/edit/switch-type/duplicate/delete/undo transactions; search typing (`n`/`/` don't hijack); filter/sort; Budgets create/copy/delete; Goals contribute/withdraw/over-withdraw block; Recurring create/post/delete; Net Worth CRUD + reconcile; Settings theme/accent/locale switch (including invalid locale); zero console errors; keyboard modal focus trap & Escape; axe-core accessibility audit |
| **Electron Desktop** | Playwright / CDP harness | Sable 1.x locked-retry-adopt-ack 3-launch test; `sandbox: true` preload bridge works; `will-navigate` blocks external URLs; `requestSingleInstanceLock()`; packaged `app.asar` smoke check |
| **Android Native** | JUnit + Instrumented + Manual APK check | Fix & expand `ExampleUnitTest` (versionCode logic, filename sanitization); `ExampleInstrumentedTest` asserts `com.wisespend.finance`; verify **no `INTERNET` permission** in merged manifest (`aapt2 dump permissions`); `apksigner verify` in CI; manual install upgrade test **over** `v2.2.1` APK on real device (confirming data, App Lock, `FLAG_SECURE`, notifications, haptics, share/restore round trip) |

### Release Gate Checklist (Every 3.0 Release)
- [ ] `npm run typecheck` — 0 errors
- [ ] `npm run lint` — 0 errors
- [ ] `npm test` — 100% pass (core + storage + CSV + migrations)
- [ ] `npm run test:e2e` — 100% pass (desktop + 390px mobile)
- [ ] `npm audit --omit=dev` — 0 vulnerabilities
- [ ] Zero remote URLs in `dist-web/` and desktop bundle
- [ ] Merged Android manifest contains **no `android.permission.INTERNET`**
- [ ] `apksigner verify` passes on release APK
- [ ] Upgrade smoke test verified from a real `v2.2.1` backup (desktop + Android)

---

## Key Open Decisions (For Approval Before Phase 2)

1. **Commit baseline first?** Confirm whether to commit the existing 8 uncommitted bug-fix files (+ `WISESPEND_BLUEPRINT.md`) as a `v2.2.2` checkpoint before creating the `3.0` branch.
2. **Frontend stack preference:** Confirm proceeding with **Vite + TypeScript + modular DOM/CSS** (recommended) vs. adding **Preact (~4 kB)** for declarative templating.
3. **UI scope:** Confirm whether `3.0` should include **full editing for all entities** (accounts, categories, budgets, goals, recurring, loans, assets, liabilities, reminders) and **confirmed posting of due recurring transactions**.
4. **Encrypted backups:** Confirm whether optional passphrase-encrypted JSON backups (Web Crypto AES-GCM) should be in `3.0` or deferred to `3.1`.
5. **Android `allowBackup`:** Confirm keeping Android Auto Backup enabled (convenient for phone replacement) vs. adding a Privacy toggle/opt-out.
