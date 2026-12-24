# WiseSpend 3.0 — Phase 8 Release Automation Report

**Date:** 2026-12-24  
**Branch:** `feat/wisespend-3.0` (uncommitted; previous baseline tag `v2.2.2` preserved untouched)  
**Target Version:** `3.0.0` (tag: `v3.0.0`)  
**Android Package ID:** `com.wisespend.finance`  
**Android `versionCode`:** **`3000`** (strictly monotonic beyond every prior release: `v2.2.2` = `2202`, `v2.2.1` = `2201`, `v2.2.0` = `2200`, `v2.1.0` = `2100`, `v2.0.0` = `2000`, `v1.0.1` = `1001`, `v1.0.0` = `1000`)

> **Important:** No Git tag `v3.0.0` has been created or pushed, no GitHub Release has been published, and no existing tags or releases (`v1.0.0`–`v2.2.2`) were deleted or modified.

---

## 1. Version Management & Consistency

- **Single source of truth:** `package.json` → `"version": "3.0.0"`.
- **Synced lockfile:** `package-lock.json` root `version` and `packages[""].version` updated to `"3.0.0"` (`npm ci --dry-run` verified clean).
- **Web/Android fallback:** `index.html` fallback `VERSION` updated from `'3.0.0-alpha'` → `'3.0.0'`.
- **Electron runtime:** `main.js` reads `app.getVersion()` directly from `package.json`.
- **Android Gradle:** `android/app/build.gradle` reads `../../package.json` to compute `versionName = "3.0.0"` and `versionCode = 3000` (`major*1000 + minor*100 + patch`).
- **Automated guard:** Added test in `test/android-config.test.js` asserting `package.json === package-lock.json === index.html fallback` and `versionCode === 3000 > 2202`.

---

## 2. GitHub Actions Workflows

### Continuous Integration (`.github/workflows/ci.yml`)
- **Triggers:** Pull requests and pushes to `main` and `feat/**`.
- **Permissions:** Least-privilege `contents: read`.
- **Jobs:**
  1. `verify` (`ubuntu-latest`, Node 22, `npm ci`): `typecheck`, `npm test`, `build:web`, `android:web` (offline-only URL guard), `npx cap sync android`, Python XML validation across all 28 Android XML files, `npm audit --omit=dev`.
  2. `desktop-smoke` (`needs: verify`, `ubuntu-latest`, Node 22, `npm ci`): `npx electron-builder --linux --dir --publish never`.
  3. `android-debug` (`needs: verify`, `ubuntu-latest`, Node 22, **Temurin JDK 21**, Android SDK 35 / build-tools `35.0.0`): `./gradlew assembleDebug --no-daemon`, uploads `ci-android-debug` artifact (`retention-days: 7`).

### Release Automation (`.github/workflows/release.yml`)
- **Triggers:** `push.tags: ['v*']` (validated against strict semver regex `^v[0-9]+\.[0-9]+\.[0-9]+$` and checked equal to `package.json`) + `workflow_dispatch`.
  - *(Note: Caught and fixed a critical GitHub Actions glob bug during verification — `v[0-9]+.[0-9]+.[0-9]+` was regex syntax, not glob; switched to `v*` + strict bash regex gate inside `verify`.)*
- **Permissions:** Top-level `contents: read`; `contents: write` granted **only** to the `publish` job.
- **Jobs:**
  1. `verify`: `npm ci`, checks `package.json` === `package-lock.json` === tag version, checks `versionCode > 2202`, checks `applicationId "com.wisespend.finance"`, runs `typecheck`, `npm test`, `build:web`, `android:web`, and XML validation.
  2. `desktop` (`needs: verify`, `fail-fast: false`):
     - `windows-latest` → `--win` → `WiseSpend-Setup-${version}.exe` (NSIS)
     - `macos-latest` → `--mac` → `WiseSpend-${version}-arm64.dmg` & `WiseSpend-${version}-x64.dmg`
     - `ubuntu-latest` → `--linux` → `WiseSpend-${version}.AppImage` & `WiseSpend-${version}.deb`
  3. `android` (`needs: verify`, **Temurin JDK 21**, Android SDK `platforms;android-35 build-tools;35.0.0 platform-tools`):
     - Runs `npm ci`, `npm run android:web`, `npx cap sync android`.
     - Decodes keystore from secrets into `$RUNNER_TEMP/wisespend-release.jks` + `android/keystore.properties` (only if `ANDROID_KEYSTORE_BASE64` is set; fails loudly if any of the 4 secrets is missing while `ANDROID_KEYSTORE_BASE64` is set).
     - Builds `./gradlew assembleDebug assembleRelease bundleRelease --no-daemon`.
     - **Verifies signatures:** `apksigner verify --verbose --print-certs` on `app-release.apk` AND `jarsigner -verify -strict` on `app-release.aab`.
     - **Cleans up** decoded keystore material in an `if: always()` step.
     - Uploads `app-debug.apk` as workflow artifact `wisespend-android-debug` (never attached to GitHub Release).
     - Stages `WiseSpend-${version}.apk` and `WiseSpend-${version}.aab` **only** when signed and verified.
  4. `publish` (`needs: [verify, desktop, android]`, `if: startsWith(github.ref, 'refs/tags/v')`):
     - Refuses to overwrite an existing release (`gh release view "$TAG"` guard).
     - Verifies **all 7 expected release artifacts** are present (`exe`, 2 `dmg`, `AppImage`, `deb`, signed `apk`, signed `aab`).
     - Generates **`SHA256SUMS.txt`** covering every artifact.
     - Publishes GitHub Release via `softprops/action-gh-release@v2` with auto-generated release notes.

*(Previous working release pipeline remains intact in Git history on tag `v2.2.2`.)*

---

## 3. Android Signing Secrets Checklist

Configure these four repository secrets under **GitHub → Settings → Secrets and variables → Actions** before tagging `v3.0.0`:

| Secret Name | Value | Notes |
| --- | --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64 of `wisespend-release.jks` | Generate with `base64 -w 0 wisespend-release.jks` |
| `ANDROID_STORE_PASSWORD` | Keystore password | Never commit |
| `ANDROID_KEY_ALIAS` | Signing key alias | Same key required for all future updates |
| `ANDROID_KEY_PASSWORD` | Key password | Never commit |

Local repository audit confirmed **zero** `.jks`, `.keystore`, or `android/keystore.properties` files exist in the working tree.

---

## 4. Expected Release Artifact Locations

| Platform | Local Build Path | GitHub Release Asset Name |
| --- | --- | --- |
| Windows NSIS | `dist/WiseSpend-Setup-3.0.0.exe` | `WiseSpend-Setup-3.0.0.exe` |
| macOS Apple Silicon | `dist/WiseSpend-3.0.0-arm64.dmg` | `WiseSpend-3.0.0-arm64.dmg` |
| macOS Intel | `dist/WiseSpend-3.0.0-x64.dmg` | `WiseSpend-3.0.0-x64.dmg` |
| Linux AppImage | `dist/WiseSpend-3.0.0.AppImage` | `WiseSpend-3.0.0.AppImage` |
| Linux Debian/Ubuntu | `dist/WiseSpend-3.0.0.deb` | `WiseSpend-3.0.0.deb` |
| Android Signed APK | `android/app/build/outputs/apk/release/app-release.apk` | `WiseSpend-3.0.0.apk` |
| Android Signed AAB | `android/app/build/outputs/bundle/release/app-release.aab` | `WiseSpend-3.0.0.aab` |
| Android Debug APK | `android/app/build/outputs/apk/debug/app-debug.apk` | *Workflow artifact only (`wisespend-android-debug`)* |
| Checksums | generated in `publish` job | `SHA256SUMS.txt` |

---

## 5. Local Verification Results (Phase 8)

| Check | Result |
| --- | --- |
| Workflow YAML validation (`.github/workflows/ci.yml`, `release.yml`) | **PASS** (Ruby `YAML.load_file`) |
| `npm ci --dry-run` | **PASS** (`up to date in 1s`) |
| `npm run typecheck` | **PASS** |
| `npm test` | **PASS (`123 / 123` tests, `~1.44s`)** |
| `npm run build:web` | **PASS** (`dist-web/` built in `600ms`) |
| `npm run android:web` | **PASS** (`No remote URLs are referenced by the bundle.`) |
| `npx cap sync android` | **PASS** (`0.313s`, 8 plugins synced) |
| Secrets / keystore file hygiene scan | **PASS (`NO_KEYSTORE_FILES_IN_REPO`)** |
| Existing Git tags preserved | **PASS** (`v1.0.0` through `v2.2.2` intact) |

---

## 6. Documentation Delivered

- [README.md](README.md) — Updated for WiseSpend `3.0.0` (overview, screenshots, 12 views + 3.0 features, design tokens, backup/encryption guide, corrected privacy statement reflecting `allowBackup="false"` and zero `INTERNET` permission, downloads, supported platforms, and release instructions).
- [docs/ANDROID_INSTALL_GUIDE.md](docs/ANDROID_INSTALL_GUIDE.md) — Step-by-step sideload installation, SHA-256 & `apksigner` verification, permissions table, privacy-gated widget & App Lock setup, backup/restore tips, and troubleshooting.
- [WISESPEND_3_RELEASE_REPORT.md](WISESPEND_3_RELEASE_REPORT.md) — This report.

---

## 7. Honest Caveats & Pending Pre-Release Actions

1. **Signing verification not executed locally:** No release keystore (`.jks`) is present in this VM (by design), so `apksigner` / `jarsigner` verification will execute in GitHub Actions once the 4 secrets are configured.
2. **Full Gradle / multi-OS installers not run locally:** Windows/macOS installers require their respective OS runners, and local Gradle previously hit HTTP `429 Too Many Requests` from `repo.maven.apache.org`. Both will execute automatically on GitHub-hosted runners when triggered.
3. **Desktop code signing:** Windows/macOS installers currently build with `CSC_IDENTITY_AUTO_DISCOVERY: false` (unsigned), documented in `README.md`.
4. **Screenshots:** `assets/screenshot-*.png` are preserved from the 2.x release; refresh them with 3.0 captures after release packaging if desired.
5. **Working tree uncommitted:** All WiseSpend 3.0 Phase 2–8 changes remain uncommitted on branch `feat/wisespend-3.0`.

---

## 8. Step-by-Step Instructions to Publish `v3.0.0`

1. Review and commit your changes on `feat/wisespend-3.0`, open a PR to `main`, and verify `.github/workflows/ci.yml` (`verify`, `desktop-smoke`, `android-debug`) turns **green**.
2. Confirm all 4 Android signing secrets exist in **Settings → Secrets and variables → Actions** and back up your `.jks` keystore safely offline.
3. Merge the PR into `main` and optionally run **Actions → Build and release → Run workflow** (`workflow_dispatch`) to dry-run all desktop and signed Android builds + `apksigner` verification before creating a tag.
4. Smoke-test the downloaded `wisespend-android-debug` / signed APK on a real Android device (API 23–35) and desktop installers on Windows/macOS/Linux (including `SHA256SUMS.txt` match).
5. Once verified, tag and push `v3.0.0`:
   ```bash
   git checkout main && git pull origin main
   git tag -a v3.0.0 -m "WiseSpend 3.0.0"
   git push origin v3.0.0
   ```
6. Confirm the `publish` job creates the GitHub Release **`WiseSpend v3.0.0`** with all 7 platform artifacts + `SHA256SUMS.txt`.
