# WiseSpend 3.0 — Android APK Installation Guide

**Package ID:** `com.wisespend.finance`  
**Minimum Android:** Android 6.0 (API 23) · **Target:** Android 15 (API 35)  
**Network access:** **None** (the APK does **not** request the `INTERNET` permission)

---

## 1. Before You Install (or Upgrade)

- **Upgrading from WiseSpend 2.x:** Export a safety backup first (**Settings → Backups & privacy → Backup JSON** or **Encrypted backup**) and keep it in Files / Drive. Your existing `wisespend-v2` ledger stays intact during normal updates signed with the same release key.
- **Migrating from Sable:** WiseSpend reads `sable-v1` automatically and migrates non-destructively to schema v2.
- **Switching from a debug build to a signed release build:** Android refuses to install an APK signed with a different key over an existing install. Export your JSON backup first, uninstall the old debug app, install the signed release APK, and restore via **Settings → Backups & privacy → Restore JSON**.

---

## 2. Download the Official APK & Verify Integrity

Download only from the official GitHub Releases page:

- **APK:** `WiseSpend-<version>.apk` (e.g., `WiseSpend-3.0.0.apk`)
- **Checksums:** `SHA256SUMS.txt`

### Verify the SHA-256 checksum (recommended)

**macOS / Linux:**
```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
# or inspect manually:
sha256sum WiseSpend-3.0.0.apk
```

**Windows (PowerShell):**
```powershell
Get-FileHash .\WiseSpend-3.0.0.apk -Algorithm SHA256
```

Compare the output hash with the matching line in `SHA256SUMS.txt`. Do **not** install the APK if the hashes do not match.

### Verify the APK signature (optional, Android SDK users)
```bash
apksigner verify --verbose --print-certs WiseSpend-3.0.0.apk
```

---

## 3. Install on Your Android Phone

### Method A — Directly on the phone
1. Download `WiseSpend-3.0.0.apk` from GitHub Releases in your browser.
2. Open **Files** (or tap the completed download notification).
3. Tap `WiseSpend-3.0.0.apk`.
4. If prompted, tap **Settings → Allow from this source** for your browser or file manager (you can turn this permission back off right after installing).
5. Tap **Install**, then **Open**.

### Method B — Using ADB from a computer
```bash
adb install -r WiseSpend-3.0.0.apk
```

---

## 4. Permissions Transparency

WiseSpend requests only minimal, optional device permissions:

| Permission | Purpose | Required? |
|---|---|---|
| `POST_NOTIFICATIONS` | Local bill/subscription reminder alerts (with `Review` & `Snooze 1 day` actions) | Optional |
| `SCHEDULE_EXACT_ALARM` | Delivering morning bill reminders on time | Optional |
| `USE_BIOMETRIC` | Optional App Lock via Android `BiometricPrompt` / device PIN fallback | Optional |
| `VIBRATE` | Subtle haptic feedback on taps and saves | Automatic |
| `CAMERA` | Optional camera capture for offline receipt scanning | Optional |
| **`INTERNET`** | **NOT REQUESTED** — WiseSpend cannot connect to the internet | **Absent** |

- **Android Auto Backup (`allowBackup="false"`):** Disabled intentionally so unencrypted financial records are never silently copied to OS cloud backups or device transfers. Move data explicitly using **Backup JSON** or passphrase-encrypted **Encrypted backup**.

---

## 5. Recommended First-Run Setup

1. **Theme & Currency:** Open **More → Settings → Appearance** (`Dark`, `Light`, or `System`) and **Currency & multi-currency FX**.
2. **Optional App Lock:** Open **More → Settings → Backups & privacy → Android → App lock**. Uses Android's own fingerprint, face, or screen-lock PIN (`FLAG_SECURE` hides WiseSpend previews in the app switcher). Set **Auto-lock inactivity** (`1`, `5`, or `15` min).
3. **Optional Bill Reminders:** Toggle **Bill reminders** in **Settings → Android**. Notifications stay private on the lock screen (`VISIBILITY_PRIVATE`).
4. **Home-Screen Widget (privacy-gated):** Long-press your home screen → **Widgets → WiseSpend Summary**. By default, balances are masked (`••••`) while **`+ Expense`** stays ready. To show totals, explicitly enable **Show figures on widget** in **Settings → Android** (turning it off clears cached figures immediately).
5. **Quick-Add Shortcuts:** Long-press the WiseSpend launcher icon for **Add expense**, **Scan receipt**, **Add income**, or **Accounts**.

---

## 6. Backup & Restore Tips

- **Regular backups:** Use **Backup JSON** for plain portable backups or **Encrypted backup** (`AES-GCM-256`, `PBKDF2-SHA256` 600,000 iterations) when storing backups in cloud drives or email.
- **Passphrase warning:** Encrypted backups protect the **exported file only** (the active in-app ledger remains unencrypted on device). Forgotten passphrases **cannot** be recovered.
- **Safe merge restore:** Restoring always opens a **Restore preview** modal showing Found, New to add, Duplicates skipped, and Invalid rows rejected. Existing records are never deleted or silently overwritten.
- **Local snapshots:** WiseSpend automatically keeps up to **7 rotating checksummed local snapshots** on device.

---

## 7. Troubleshooting

- **"App not installed" / signature conflict:** Uninstall any older debug-signed build first (after exporting a JSON backup), then install the signed release APK.
- **"Blocked by Play Protect" warning:** Normal for sideloaded open-source APKs distributed outside Google Play. Tap **More details → Install anyway** only after verifying the SHA-256 checksum from GitHub Releases.
- **Reminders not firing:** Ensure notifications are granted in Android **App Info → Notifications** and exclude WiseSpend from aggressive OEM battery killers.
- **No `INTERNET` needed:** If you ever inspect the APK permissions, confirm `INTERNET` is absent.
