# WiseSpend 3.0 — Phase 7 QA & Regression Report

**Date:** 2026-12-24  
**Branch:** `feat/wisespend-3.0` (uncommitted; local baseline tag `v2.2.2` preserved untouched)  
**App ID:** `com.wisespend.finance`  
**Release Readiness Verdict:** **CONDITIONAL PASS (Web/Domain Release-Ready — Native Desktop & Android Hardware Gates Pending)**

> No critical financial, security, or data-loss issues remain in the verified shared domain engine, web frontend, or Android resource/configuration layer. Full public release sign-off requires completing the unverified native packaging and device-level checks listed in Section 7.

---

## 1. Bugs Found & Fixed During Phase 7 QA

| # | Severity | Area | Root Cause | Fix | Verified By |
|---|---|---|---|---|---|
| 1 | **High** | Android Home Widget (`mobile/mobile.js`) | `computeWidgetPayload()` called nonexistent `Calc.monthTotals()` and `Calc.categorySpend()`, passed wrong arity `Calc.totalBalance(data)`, and read `b.amount` instead of `b.limit`. An opted-in Android widget would have displayed `₹0`. | Updated to call `Calc.totalBalance(accounts, txs)`, `Calc.monthlyTotals(txs, ym)`, and `Calc.spendingByCategory(txs, ym)`, honoring overall (`!b.cat`) and category (`b.cat`) budgets via `b.limit`. | `test/qa-regression.test.js` cross-layer contract guard |
| 2 | **Medium** | Financial Accuracy (`calc.js`) | `Calc.goalProgress()` did not validate parsed `targetDate` / `createdAt`; invalid strings (e.g., `"not-a-date"`, `"2026-02-31"`) propagated `NaN` into `monthsLeft`, `required`, and `expected`. | Added `!isNaN(parsed.getTime())` fallback to `now` and `Number.isFinite(...)` guards on every returned numeric field. | `test/qa-regression.test.js` |
| 3 | **Low (Visual)** | Restore Preview (`index.html`) | Used undefined shorthand CSS tokens `var(--inc)` and `var(--exp)` instead of `var(--income)` and `var(--expense)`. | Replaced with `var(--income)` and `var(--expense)`. | Live Light-mode browser QA |
| 4 | **Low (Visual)** | Encrypted Backup Modal (`index.html`, `styles/app.css`) | `.banner-body b { display: block; }` forced inline `<b>exported backup file</b>` onto its own line with a stray leading `. ` on the following line. | Scoped rule to `.banner-body > b` and wrapped body prose in `<span>`. | Live Light-mode browser QA |

*(Note: During test authoring, one assertion in `test/qa-regression.test.js` initially checked `badEmi.insufficientEmi === true` instead of `wealth.js`'s real return contract `badEmi.status === 'insufficient-emi'`. The test assertion was corrected; `wealth.js` itself was accurate.)*

---

## 2. Automated Test Suite Results

Command: `npm test` (`tsc -p tsconfig.test.json` + Node.js native test runner)  
**Result:** **`122 / 122` PASS (`0` failed, `0` skipped, duration `~1.48s`)**

| Test File | Coverage Focus | Status |
|---|---|---|
| `test/calc.test.js` | Account balances, totals, budgets, goals, recurring, forecast, net worth, backups | PASS |
| `test/qa-regression.test.js` | Decimal precision, `NaN`/`Infinity`/zero/negative/`1e9`, leap years (`2024-02-29` vs `2026-02-29`), month-end clamping, transfer neutrality, cross-ID duplicates, `sable-v1` legacy migration, corrupt storage recovery, FX refusal, widget `Calc` contract | PASS (6/6) |
| `test/phase5.test.js` | Versioned `v0/v1 -> v2` migrations, atomic two-phase writes & interrupted `staging` recovery, 7 deduplicated snapshots + FNV-1a tamper check, `BackupCrypto` UMD round-trip, 5,000-tx perf benchmark (`~61 ms`), malformed record rejection | PASS (6/6) |
| `test/backup-crypto.test.js` | Web Crypto `AES-GCM-256` / `PBKDF2-SHA256` (600,000 iters) TS contract | PASS |
| `test/android-config.test.js` | Zero `INTERNET`, `allowBackup="false"`, exclude-only XML backup rules, `com.wisespend.finance`, adaptive + monochrome icons, splash, edge-to-edge styles, `ChromePlugin` (`FLAG_SECURE`, bar polarity), `AppLockPlugin`, shortcuts, notifications, privacy-gated widget | PASS (7/7) |
| `test/intelligence.test.js` | Deterministic statistical rules, anomalies, pace-adjusted risk radar | PASS |
| `test/analytics.test.js` | Weekly/Monthly/Quarterly/Annual/Custom reports, trends, savings rate | PASS |
| `test/savings.test.js` | Smart Savings milestones, emergency fund, allocation planner, history | PASS |
| `test/subscriptions.test.js` | Recurring totals, renewal alerts, opt-in auto-post, duplicate guards | PASS |
| `test/receipt.test.js` | Offline receipt OCR parser, tax tag safety, Android plugin & UI wiring | PASS |
| `test/wealth.test.js` | EMI formulas, amortization, insufficient-EMI guard, Avalanche vs Snowball | PASS |
| `test/reports.test.js` | All 7 financial reports, formula-safe CSV, JSON, printable HTML | PASS |
| `test/currency.test.js` | Offline FX conversions, missing-rate refusal, backup preservation | PASS |
| `test/dashboard.test.js` | Overview section ordering, visibility, KPI/range/chart persistence | PASS |
| `test/csv.test.js` | CSV parsing & export integrity | PASS |
| `test/recurring.test.js` | Recurring advancement & posting | PASS |

---

## 3. Build, Syntax & Privacy Verification

| Check | Result | Notes |
|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | Exit `0` |
| `npm run build:web` (`vite build`) | **PASS** | Built `dist-web/` in `~373 ms` (expected harmless Vite notices for CJS `vite.config.ts` and unbundled `<script src="*.js">`) |
| `npm run android:web` (`scripts/sync-web.js`) | **PASS** | `12/12` offline engines copied to `www/`; `No remote URLs are referenced by the bundle.` |
| `npx cap sync android` | **PASS** | `0.174 s`, all 8 Capacitor Android plugins synced |
| `node --check` (runtime JS) | **PASS** | `main.js`, `preload.js`, `calc.js`, `storage.js`, `backup-crypto.js`, `mobile/platform.js`, `mobile/mobile.js` |
| Inline `<script>` syntax in `index.html` | **PASS** | `INLINE_JS_OK bytes=246281` |
| Android XML well-formedness | **PASS** | `28/28` XML files parsed cleanly |
| `aapt2 compile --dir android/app/src/main/res` (`build-tools 35.0.0`) | **PASS** | Exit `0` (all adaptive icons, monochrome layer, splash, Day/Night/v29 styles, shortcuts, widget layouts) |
| Android `INTERNET` permission | **ABSENT** | Verified in `AndroidManifest.xml` |
| Android `allowBackup` / `usesCleartextTraffic` | **`false` / `false`** | Verified in `AndroidManifest.xml` + exclude-only `backup_rules.xml` & `data_extraction_rules.xml` |
| Package ID consistency | **`com.wisespend.finance`** | Verified across `package.json`, `capacitor.config.json`, `android/app/build.gradle`, `ExampleInstrumentedTest.java` |

---

## 4. Live Functional & Visual QA (Browser)

Preview server: `http://127.0.0.1:4173` serving freshly built `www/`  
**Console errors:** **`0`**  
**Bad strings (`NaN`, `Infinity`, `[object Object]`, `undefined`):** **`0`**  
**Horizontal overflow:** **`0px`** across **`1280×800`**, **`390×844`**, and **`360×640`**

### Desktop `1280×800` — All 12 Views + Sub-Tabs (Dark & Light Themes)
- **Overview (`home`)** — PASS (Dark & Light)
- **Transactions (`tx`)** — PASS (Search `"Cloud Server"` narrowed `21 → 1 item · Out −₹8,450`; `Reset all` restored `21 items`)
- **Budgets (`bud`)** — PASS
- **Savings Goals (`goals`)** — PASS (`Goals`, `Emergency`, `Planner`, `History`)
- **Recurring (`rec`)** — PASS (`Overview`, `Subs`, `All`, `History`)
- **Insights (`insights`)** — PASS (`Intelligence`, `Analytics`, `Reports`; Dark & Light)
- **Forecast (`forecast`)** — PASS
- **Accounts (`acc`)** — PASS
- **Net Worth (`nw`)** — PASS (`Overview`, `Debt & EMI`, `Investments`, `History`)
- **Calendar (`cal`)** — PASS
- **Categories (`cat`)** — PASS
- **Settings (`settings`)** — PASS (`Appearance`, `Currency & multi-currency FX`, `Essential categories`, `Backups & privacy`; Dark & Light)
- **Restore Preview Modal (Light mode)** — PASS (`New records to add` green via `--income`, `Invalid rows rejected: 0`, `Merge & restore` disabled when already synced)
- **Encrypted JSON Backup Modal (Light mode)** — PASS (inline `exported backup file.` wraps cleanly)

### Interactive CRUD Smoke Test (`1280×800`)
- **Baseline:** `21 items`, `Out −₹1,59,889`, Overview balance `₹4,21,911`
- **Create** expense `123.45` (`QA-SMOKE-TEST`): `22 items`, `Out −₹1,60,012` — **PASS**
- **Edit** to `200.00` (`QA-SMOKE-EDITED`) + **Duplicate**: `23 items`, `Out −₹1,60,289` (`+₹400` delta) — **PASS**
- **Delete Duplicate**: armed `Sure?` confirmation → `22 items`, `Out −₹1,60,089` (`−₹200` delta), `Undo delete` toast shown — **PASS**
- **Delete + Undo**: `21 items` → clicked `Undo` → restored `22 items` (`Transaction restored` toast) — **PASS**
- **Final Cleanup**: permanently deleted synthetic row → back to `21 items`, Overview balance `₹4,21,911` — **PASS**

### Mobile Viewports (Dark Mode)
- **`390×844`:** Overview, Transactions, Insights, Net worth, Settings → Backups & privacy — **PASS** (`0px` overflow, full Phase 5 parity including `IDB mirror` pill & Auto-lock selector)
- **`360×640` (small Android phone):** Overview, Transactions, Settings — **PASS** (`0px` overflow, 5-tab floating bottom nav `344px` wide fits cleanly with no overlap). *(Minor expected behavior: horizontal account-chip strip clips `HDFC Savings ₹5.1L` at its right scroll edge.)*

---

## 5. Data Safety & Migration Matrix

| Scenario | Verified Mechanism | Result |
|---|---|---|
| Upgrade from legacy Sable (`sable-v1`) | `WSStorage.safeLoad()` loads `sable-v1` and migrates non-destructively to `schemaVersion: 2` | **PASS** |
| Import old v1 JSON backup (missing Phase 4 lists) | `Calc.readBackup()` + `Calc.mergeStores()` initializes empty arrays & keeps all valid records | **PASS** |
| Corrupted primary `localStorage` | Raw bytes preserved as `wisespend-corrupt-*`; automatic fallback to `staging` → `prev` → verified snapshot → `sable-v1` | **PASS** |
| Interrupted write during save | Two-phase commit (`wisespend-v2-staging` readback verify → `prev` → commit `wisespend-v2`) recovers intact staged copy | **PASS** |
| Duplicate transactions under new IDs | `Calc.fingerprint()` deduplicates identical date/type/amount/account/to/cat/note entries on merge | **PASS** |
| Large ledger (5,000 transactions) | Exact `Calc.totalBalance`, `readBackup`, `mergeStores` (`added: 0, skipped: 5000`) in `~61 ms`; UI paginated at 50 rows/page | **PASS** |
| Encrypted backup tamper / wrong passphrase | Web Crypto `AES-GCM-256` auth-tag verification rejects bad passphrase or modified ciphertext | **PASS** |

---

## 6. Platform Testing Matrix

| Platform | Tested Here? | Status |
|---|---|---|
| **Web / Linux Chromium (`1280×800`, `390×844`, `360×640`)** | **Yes** | **PASS** (`0` errors, `0px` overflow, Dark & Light) |
| **Linux Desktop (Electron)** | Syntax only (`main.js`, `preload.js`) | **PARTIAL** — packaged AppImage/deb runtime test not executed |
| **Windows (Electron NSIS)** | No (Linux VM) | **NOT TESTED** — build/install/uninstall check required on Windows |
| **macOS (Electron DMG)** | No (Linux VM) | **NOT TESTED** — build/signing/notarization check required on macOS |
| **Android (Capacitor `com.wisespend.finance`)** | Config + XML + `aapt2 compile` + `cap sync` | **PARTIAL** — Gradle APK build & real-device tests pending (see Section 7) |

---

## 7. Remaining Open Items Before Public Release

1. **Android Gradle APK assembly (`bash ./gradlew assembleDebug` / `assembleRelease`):** Previously hit **HTTP `429 Too Many Requests`** from `repo.maven.apache.org` fetching AGP `8.7.2` transitive dependencies. Run in CI or Android Studio once Maven Central throttling clears, and verify all 6 Java classes compile cleanly under Java 17 / SDK 35.
2. **Real Android device / emulator verification (API 23–35):** Test `BiometricPrompt` + API 23–29 PIN fallback, `FLAG_SECURE` app-switcher blanking, `WISESPEND_BILL_ACTIONS` (`Review` / `Snooze 1 day`), privacy-gated widget rendering/resizing/wipe-on-disable, static launcher shortcuts, camera OCR plugin, and edge-to-edge gesture insets on physical screens.
3. **Desktop installers:** Run and smoke-test Windows NSIS (including uninstaller), macOS `.dmg` (code-signing/notarization), and Linux AppImage/deb builds on target hardware.
4. **Known architectural caveats (documented, non-blocking):**
   - Encrypted backups (`AES-GCM-256`) encrypt **exported JSON files only**; the active on-device ledger remains unencrypted unless full DB encryption is implemented separately.
   - Synchronous `localStorage` + atomic writes + async IndexedDB shadow mirror remains the active storage design; primary IndexedDB/SQLite migration is deferred until ledgers approach ~2,500–25,000+ transactions.
   - Legacy API 23–25 `mipmap-*/ic_launcher*.png` fallback bitmaps still use previous PNG assets (adaptive vector icons for API 26–35 and Material You monochrome icons for API 33+ are updated to WiseSpend 3.0).
   - Vite emits harmless notices for CJS `vite.config.ts` and unbundled classic `<script src="*.js">` offline engine tags.
   - All Phase 2–7 changes remain **uncommitted** on branch `feat/wisespend-3.0`.
