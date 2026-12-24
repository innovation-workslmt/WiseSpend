<p align="center">
  <img src="assets/logo.png" alt="WiseSpend — minimalist offline-first personal finance tracker" width="680">
</p>

<p align="center">
  A privacy-first, offline-first personal finance manager for income, expenses, transfers, budgets, savings, subscriptions, wealth, and reports.<br>
  Windows, macOS, Linux, and Android (`com.wisespend.finance`).<br>
  <b>No account. No cloud. No ads. No tracking. Zero Android <code>INTERNET</code> permission.</b>
</p>

<p align="center">
  <sub><b>Version 3.0.0</b> (Android <code>versionCode 3000</code>) · previously released as <b>Sable</b></sub>
</p>

---

## Overview

**WiseSpend 3.0** pairs a single shared, tested financial engine (`calc.js` + 11 pure offline engines) with two tailored native shells:

- **Desktop (Electron):** Dedicated sidebar navigation, multi-column analytics, advanced paginated transaction table, keyboard shortcuts, and desktop installers (`.exe`, `.dmg` arm64/x64, `.AppImage`, `.deb`).
- **Android (Capacitor):** Mobile-first 5-tab navigation, floating quick-add button, bottom sheets, adaptive + Material You monochrome icons, Android 15 edge-to-edge rendering, `BiometricPrompt` + PIN fallback, `FLAG_SECURE`, local bill reminders with actions, launcher shortcuts, offline receipt scanner, and a **privacy-gated home-screen widget**.

Your data never leaves your device unless you explicitly export a backup or share a report.

---

## Download

Official builds are published via GitHub Actions on **[Releases](https://github.com/innovation-workslmt/WiseSpend/releases/latest)** with `SHA256SUMS.txt`:

| Platform | Artifact | Notes |
| --- | --- | --- |
| **Android** | `WiseSpend-<version>.apk` | Signed APK (`apksigner`-verified). See [Android Install Guide](docs/ANDROID_INSTALL_GUIDE.md). |
| **Android (Bundle)** | `WiseSpend-<version>.aab` | Signed Android App Bundle for store/bundle distribution. |
| **Windows** | `WiseSpend-Setup-<version>.exe` | NSIS installer. |
| **macOS (Apple Silicon)** | `WiseSpend-<version>-arm64.dmg` | Unsigned `.dmg` (right-click → *Open* or `xattr -cr`). |
| **macOS (Intel)** | `WiseSpend-<version>-x64.dmg` | Unsigned `.dmg`. |
| **Linux** | `WiseSpend-<version>.AppImage` & `WiseSpend-<version>.deb` | Universal AppImage and Debian/Ubuntu package. |
| **Checksums** | `SHA256SUMS.txt` | SHA-256 digests for every release artifact. |

> Debug Android APKs (`app-debug.apk`) are uploaded only as workflow artifacts for testing and are never attached to public GitHub Releases.

---

## Screenshots

*(Existing screenshots below are from the 2.x desktop release; fresh 3.0 screenshots will be added after release packaging.)*

| Overview | Transactions | Budgets |
| :---: | :---: | :---: |
| <img src="assets/screenshot-overview.png" width="280" alt="Overview"> | <img src="assets/screenshot-transactions.png" width="280" alt="Transactions"> | <img src="assets/screenshot-budgets.png" width="280" alt="Budgets"> |

| Savings Goals | Insights | Net Worth |
| :---: | :---: | :---: |
| <img src="assets/screenshot-goals.png" width="280" alt="Savings Goals"> | <img src="assets/screenshot-insights.png" width="280" alt="Insights"> | <img src="assets/screenshot-networth.png" width="280" alt="Net Worth"> |

---

## Features (All 12 Views + WiseSpend 3.0 Modules)

### Core 12 Views
- **Overview:** Balance, monthly income/expense/savings, account cards, 6-month cash flow chart, spending breakdown, recent activity, and **Dashboard Customization** (reorder/hide widgets, toggle KPIs, default ranges & chart style).
- **Transactions:** Full CRUD + duplicate + 6-second Undo delete, instant search, multi-filter bar, sorting, running net (transfers excluded), `O(1)` lookup & 50-row pagination, **Offline Receipt Scanner**, and original foreign-currency pills.
- **Budgets:** Overall and per-category monthly limits, progress bars, over-budget states, copy-to-next-month, and last-month delta.
- **Savings Goals:** Multi-target **Smart Savings** with priorities, `25/50/75/100%` milestones, **Emergency Fund** calculator, **Monthly Allocation Planner** (Deadline/Priority/Equal), completion predictions, and contribution/withdrawal history.
- **Recurring:** **Subscription & Bill Manager** across 5 cadences, monthly/annual totals, renewal countdown alerts, `Post all due`, `Skip once`, `Pause / Resume`, opt-in auto-post, duplicate protection, and posting history.
- **Insights:** 3 tabs — **Intelligence** (deterministic local statistical insights, anomalies, spending patterns, budget risk radar — explicitly not AI/cloud), **Analytics** (Weekly/Monthly/Quarterly/Annual/Custom reports, merchant analytics, category comparisons, account performance, 12-month savings rate), and **Reports** (7 exportable report types: formula-safe CSV, JSON, offline printable HTML/PDF).
- **Forecast:** 30/60/90-day balance projections using historical daily drift minus goal requirements (recurring payments counted once).
- **Accounts:** Banks, wallets, savings, and credit cards with opening balances, optional currency metadata, reconciliation, and per-account logs.
- **Net Worth:** **Wealth & Debt Management** with manual asset/investment holdings (cost basis & unrealized gain/loss, clearly marked *manual valuations only*), liabilities, loan EMI calculator, amortization schedules, extra-payment simulator, **Avalanche vs. Snowball** comparison, and 12-month trajectory chart.
- **Calendar:** Upcoming recurring payments, goal deadlines, and custom reminders.
- **Categories:** Custom expense/income categories with emoji, color, and essential flag for Insights.
- **Settings:** Dark / Light / System themes, accent colors, **Currency & multi-currency FX** (strict offline rates — refuses mixed-currency sums when rates are missing), **Dashboard layout**, **Auto-lock inactivity**, **Storage health**, **Encrypted backup**, **Snapshot history**, **CSV import/export**, and Android controls.

### Keyboard Shortcuts (Desktop)
`N` New transaction · `/` Search · `Esc` Close modal/menu · `T` Toggle Dark/Light · `[` / `]` Previous/Next month · `Alt+1–5` Core views

---

## Design System (WiseSpend 3.0)

| Theme | Canvas | Surface | Primary Accent | Primary Text |
| --- | --- | --- | --- | --- |
| **Premium Dark** | `#101311` | `#191F1B` | `#A7E5B5` | `#E7EFE8` |
| **Premium Light** | `#F7F8F5` | `#FFFFFF` | `#267B50` | `#202923` |

Semantic tokens: Income `#55C995` · Expense `#F17E78` · Transfer `#9C91F5` · Savings `#E5B967`  
Typography (bundled locally, zero CDN calls): **Inter** (UI & body) + **Space Grotesk** (headings & tabular figures).

---

## Backup, Restore & Encrypted Backups

- **Atomic writes & recovery:** Two-phase `localStorage` commits (`wisespend-v2-staging` → verify → `wisespend-v2-prev` → `wisespend-v2`) plus a non-blocking async **IndexedDB shadow mirror** (`wisespend-idb` v2). Corrupt primary data is preserved under `wisespend-corrupt-*` while automatically recovering from staging, previous save, verified snapshots, or legacy `sable-v1`.
- **7 rotating local snapshots:** Deduplicated and checksummed with FNV-1a. View, verify, or save snapshots anytime under **Settings → Backups & privacy → Snapshot history**.
- **Safe Restore Preview:** Importing JSON (plain or encrypted) or restoring a snapshot opens a **Restore preview** modal showing Found, New to add, Duplicates skipped, and Invalid rows rejected. Restores are strictly **additive merges** — existing records are never deleted or silently overwritten.
- **Optional Encrypted JSON Backups:** Export passphrase-protected backups using Web Crypto **AES-GCM-256** + **PBKDF2-SHA256** (600,000 iterations, random 16-byte salt & 12-byte IV).
  - *Important:* Encryption protects the **exported JSON file only**; the active in-app ledger remains unencrypted on device unless full database encryption is added separately. WiseSpend never stores passphrases or embeds hardcoded keys. Forgotten passphrases **cannot** be recovered.
- **Cross-platform transfers:** Export JSON on Android (via native share sheet) and restore on desktop, or vice versa.
- **CSV import/export:** Formula-injection-safe RFC-4180 CSV with duplicate detection.
- **Upgrading from Sable (`sable-v1`) or WiseSpend 2.x:** Handled automatically and non-destructively on first launch.

---

## Privacy & Security

- **100% Offline-First:** Zero mandatory account, zero cloud sync, zero analytics, zero ads, zero telemetry.
- **Zero Android `INTERNET` permission:** Verified by automated tests against `AndroidManifest.xml`. WiseSpend cannot open network connections on Android.
- **Android Auto Backup disabled (`allowBackup="false"`):** Both `backup_rules.xml` and `data_extraction_rules.xml` are exclude-only (`sharedpref`, `database`, `file`, `root`, `external`), so unencrypted financial data never enters OS cloud backups or silent device transfers.
- **Platform authentication only:** Optional App Lock delegates to Android `BiometricPrompt` + `DEVICE_CREDENTIAL` (API 30+) and `KeyguardManager` PIN/pattern fallback (API 23–29). Enables native `FLAG_SECURE` + app-switcher privacy curtain.
- **Privacy-gated home-screen widget:** Defaults to **hidden** (`••••`) until you explicitly enable **Show figures on widget** in **Settings → Android**. Turning it off immediately wipes cached figures from `wisespend_widget_prefs`.
- **Offline receipt scanning:** Temporary camera captures are deleted immediately and images are never saved to `localStorage` or backups. Mandatory manual review prevents unverified auto-posting.

---

## Installation

### Android
See the full **[Android APK Installation Guide](docs/ANDROID_INSTALL_GUIDE.md)** for download verification (`SHA256SUMS.txt` / `apksigner`), permissions, App Lock, widget privacy, and troubleshooting.

### Desktop
Download the installer for your OS from **[Releases](https://github.com/innovation-workslmt/WiseSpend/releases/latest)**:
- **Windows:** Run `WiseSpend-Setup-<version>.exe` (*SmartScreen* → *More info* → *Run anyway* for unsigned builds).
- **macOS:** Open `WiseSpend-<version>-arm64.dmg` (Apple Silicon) or `-x64.dmg` (Intel), drag to Applications, and run `xattr -cr /Applications/WiseSpend.app` if Gatekeeper warns on unsigned builds.
- **Linux:** `chmod +x WiseSpend-<version>.AppImage && ./WiseSpend-<version>.AppImage`, or install the `.deb` via `sudo dpkg -i WiseSpend-<version>.deb`.

---

## Supported Platforms

| Platform | Support | Packaging |
| --- | --- | --- |
| Windows 10/11 | Desktop (Electron 33) | NSIS `.exe` |
| macOS (arm64 / x64) | Desktop (Electron 33) | `.dmg` |
| Linux (x64) | Desktop (Electron 33) | `.AppImage`, `.deb` |
| Android 6.0–15 (API 23–35) | Mobile (Capacitor 7) | Signed `.apk` & `.aab` |

---

## Development, Testing & Release Automation

### Local Commands
```bash
npm ci                     # reproducible install
npm start                  # run Electron desktop app
npm run typecheck          # tsc --noEmit
npm test                   # 122+ unit, financial, security & QA regression tests
npm run build:web          # Vite web build -> dist-web/
npm run android:web        # builds www/ (12 offline engines, zero remote URLs)
npm run android:sync       # android:web + cap sync android
npm run dist:win           # Windows NSIS installer -> dist/
npm run dist:mac           # macOS arm64 + x64 DMG -> dist/
npm run dist:linux         # Linux AppImage + deb -> dist/
```

### Android Requirements & Signing
- **JDK 21** (Temurin recommended), **Android SDK** (`platforms;android-35`, `build-tools;35.0.0`, `platform-tools`), **Node 22**.
- Generate a local release keystore outside the repo with `bash scripts/make-keystore.sh` (creates git-ignored `android/keystore.properties`).
- **GitHub Actions secrets** (configured in *Settings → Secrets and variables → Actions*):
  - `ANDROID_KEYSTORE_BASE64` — base64-encoded `.jks` keystore
  - `ANDROID_STORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- **Never commit keystores or passwords.**

### Release Process
1. Bump `"version"` in `package.json` (single source of truth; run `npm install --package-lock-only` or update `package-lock.json` root version and `index.html` fallback). Android `versionName` reads it directly and `versionCode` computes `major*1000 + minor*100 + patch` (`3.0.0` → `3000`).
2. Confirm CI (`.github/workflows/ci.yml`) is green on `main`.
3. Create and push tag `v3.0.0`:
   ```bash
   git tag -a v3.0.0 -m "WiseSpend 3.0.0"
   git push origin v3.0.0
   ```
4. `.github/workflows/release.yml` runs the `verify` gate, builds Windows/macOS/Linux installers + Android Debug/Release APK/AAB, verifies APK (`apksigner`) and AAB (`jarsigner`), cleans up keystore material, generates `SHA256SUMS.txt`, refuses to overwrite existing releases, and publishes the GitHub Release.

---

## Release Information & Reports

- [WISESPEND_3_QA_REPORT.md](WISESPEND_3_QA_REPORT.md) — Phase 7 regression testing, live QA, and open hardware gates
- [WISESPEND_3_RELEASE_REPORT.md](WISESPEND_3_RELEASE_REPORT.md) — Phase 8 release automation, signing verification, and publish checklist
- [WISESPEND_BLUEPRINT.md](WISESPEND_BLUEPRINT.md) — Architecture and verified feature ledger
- [docs/ANDROID_INSTALL_GUIDE.md](docs/ANDROID_INSTALL_GUIDE.md) — End-user Android APK installation guide

## License

MIT
