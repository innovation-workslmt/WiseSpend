'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

test('AndroidManifest forbids INTERNET permission and disables silent OS auto-backup', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.equal(/android\.permission\.INTERNET/.test(manifest), false, 'Android must not request INTERNET permission');
  assert.ok(manifest.includes('android:allowBackup="false"'), 'allowBackup must be false for local-first financial privacy');
  assert.ok(manifest.includes('android:usesCleartextTraffic="false"'));
  assert.ok(manifest.includes('android.app.shortcuts'), 'Launcher shortcuts metadata must be registered');
  assert.ok(manifest.includes('.WiseSpendWidgetProvider'), 'Home-screen widget receiver must be registered');
  assert.ok(manifest.includes('android.appwidget.action.APPWIDGET_UPDATE'));
});

test('Android backup XML rules exclude all unencrypted financial data domains with valid domain names', () => {
  const validDomains = new Set(['root', 'file', 'database', 'sharedpref', 'external', 'device_root', 'device_file', 'device_database', 'device_sharedpref']);
  for (const rel of ['android/app/src/main/res/xml/backup_rules.xml', 'android/app/src/main/res/xml/data_extraction_rules.xml']) {
    const xml = read(rel);
    assert.equal(/<include\b/.test(xml), false, `${rel} must not silently include unencrypted financial data`);
    const domains = [...xml.matchAll(/domain="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(domains.length >= 4, `${rel} should explicitly exclude storage domains`);
    for (const d of domains) {
      assert.ok(validDomains.has(d), `${rel} uses invalid Android backup domain: ${d}`);
    }
  }
});

test('Android package id and instrumented test match com.wisespend.finance', () => {
  const cap = JSON.parse(read('capacitor.config.json'));
  const pkg = JSON.parse(read('package.json'));
  const gradle = read('android/app/build.gradle');
  const testJava = read('android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java');

  assert.equal(cap.appId, 'com.wisespend.finance');
  assert.equal(pkg.build.appId, 'com.wisespend.finance');
  assert.ok(gradle.includes('applicationId "com.wisespend.finance"'));
  assert.ok(testJava.includes('assertEquals("com.wisespend.finance"'));
});

test('Adaptive icons, monochrome themed layer, splash screen, and WiseSpend 3.0 palette are configured', () => {
  const bg = read('android/app/src/main/res/values/ic_launcher_background.xml');
  const fg = read('android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml');
  const mono = read('android/app/src/main/res/drawable/ic_launcher_monochrome.xml');
  const ic = read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml');
  const icRound = read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml');
  const colors = read('android/app/src/main/res/values/colors.xml');
  const cap = JSON.parse(read('capacitor.config.json'));

  assert.ok(bg.includes('#101311'));
  assert.ok(fg.includes('#A7E5B5') && fg.includes('viewportWidth="108"'));
  assert.ok(mono.includes('<vector'));
  assert.ok(ic.includes('@drawable/ic_launcher_foreground') && ic.includes('@drawable/ic_launcher_monochrome'));
  assert.ok(icRound.includes('@drawable/ic_launcher_foreground') && icRound.includes('@drawable/ic_launcher_monochrome'));
  assert.ok(colors.includes('#101311') && colors.includes('#191F1B') && colors.includes('#A7E5B5'));
  assert.equal(cap.plugins.SplashScreen.backgroundColor, '#101311');
  assert.equal(cap.plugins.LocalNotifications.iconColor, '#A7E5B5');
  assert.equal(cap.plugins.StatusBar.overlaysWebView, true);
  assert.ok(exists('android/app/src/main/res/drawable/splash_launch.xml'));
});

test('Android 15 edge-to-edge styles, DayNight theme, bar polarity, and FLAG_SECURE are configured', () => {
  const dayStyles = read('android/app/src/main/res/values/styles.xml');
  const nightStyles = read('android/app/src/main/res/values-night/styles.xml');
  const v29 = read('android/app/src/main/res/values-v29/styles.xml');
  const nightV29 = read('android/app/src/main/res/values-night-v29/styles.xml');
  const mainJava = read('android/app/src/main/java/com/wisespend/finance/MainActivity.java');
  const chromeJava = read('android/app/src/main/java/com/wisespend/finance/ChromePlugin.java');

  assert.ok(dayStyles.includes('@android:color/transparent'));
  assert.ok(nightStyles.includes('@color/wisespend_background'));
  assert.ok(v29.includes('enforceNavigationBarContrast">false'));
  assert.ok(nightV29.includes('windowLightNavigationBar">false'));
  assert.ok(mainJava.includes('EdgeToEdge.enable(this)'));
  assert.ok(mainJava.includes('registerPlugin(WidgetBridgePlugin.class)'));
  assert.ok(mainJava.includes('registerPlugin(AppLockPlugin.class)'));
  assert.ok(mainJava.includes('registerPlugin(ChromePlugin.class)'));
  assert.ok(mainJava.includes('registerPlugin(ReceiptScannerPlugin.class)'));
  assert.ok(chromeJava.includes('WindowInsetsControllerCompat'));
  assert.ok(chromeJava.includes('FLAG_SECURE'));
});

test('Privacy-gated home-screen widget defaults to hidden figures and wipes data when disabled', () => {
  const provider = read('android/app/src/main/java/com/wisespend/finance/WiseSpendWidgetProvider.java');
  const bridge = read('android/app/src/main/java/com/wisespend/finance/WidgetBridgePlugin.java');
  const layout = read('android/app/src/main/res/layout/widget_wisespend.xml');
  const info = read('android/app/src/main/res/xml/wisespend_widget_info.xml');
  const shortcuts = read('android/app/src/main/res/xml/shortcuts.xml');
  const platformJs = read('mobile/platform.js');
  const mobileJs = read('mobile/mobile.js');

  assert.ok(provider.includes('prefs.getBoolean(KEY_SHOW_FIGURES, false)'), 'Widget must default showFigures to false');
  assert.ok(provider.includes('FLAG_IMMUTABLE'), 'PendingIntent must use FLAG_IMMUTABLE for Android 12-15');
  assert.ok(provider.includes('add_expense'), 'Widget must wire quick-add expense button');
  assert.ok(bridge.includes('editor.putString(WiseSpendWidgetProvider.KEY_BALANCE, "")'), 'Disabling widget figures must wipe cached balance');
  assert.ok(layout.includes('widget_balance') && layout.includes('widget_spend') && layout.includes('widget_budget') && layout.includes('widget_add_btn'));
  assert.ok(info.includes('widgetCategory="home_screen"') && info.includes('resizeMode="horizontal|vertical"'));
  assert.ok(shortcuts.includes('add_expense') && shortcuts.includes('scan_receipt') && shortcuts.includes('add_income') && shortcuts.includes('view_accounts'));
  assert.ok(platformJs.includes('WISESPEND_BILL_ACTIONS') && platformJs.includes('snooze_bill'));
  assert.ok(mobileJs.includes('androidWidgetFigures') && mobileJs.includes('toggleWidgetFigures'));
  assert.ok(mobileJs.includes('handleShortcutAction') && mobileJs.includes('setSecureScreen'));
});

test('AppLockPlugin delegates to Android platform APIs with API 23-29 PIN fallback and zero stored secrets', () => {
  const lockJava = read('android/app/src/main/java/com/wisespend/finance/AppLockPlugin.java');
  assert.ok(lockJava.includes('BiometricPrompt'));
  assert.ok(lockJava.includes('DEVICE_CREDENTIAL'));
  assert.ok(lockJava.includes('ERROR_NEGATIVE_BUTTON'));
  assert.ok(lockJava.includes('createConfirmDeviceCredentialIntent'));
  assert.ok(lockJava.includes('rawActivity instanceof FragmentActivity'));
  assert.equal(/passwordHash|savedPin|pinCode\s*=/.test(lockJava), false);
});

test('Version single source of truth matches lockfile, fallback, and monotonic Android versionCode', () => {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const html = read('index.html');
  const gradle = read('android/app/build.gradle');
  assert.equal(lock.version, pkg.version, 'package-lock.json root version must match package.json');
  assert.equal(lock.packages[''].version, pkg.version, 'package-lock.json packages[""] version must match package.json');
  assert.ok(html.includes(`|| '${pkg.version}'`), 'index.html VERSION fallback must match package.json');
  assert.ok(gradle.includes('versionCode versionCodeFrom(pkg.version)'));
  const parts = pkg.version.split('.').map((n) => parseInt(n, 10) || 0);
  const code = parts[0] * 1000 + parts[1] * 100 + parts[2];
  assert.ok(code > 2202, `Android versionCode (${code}) must exceed previous release v2.2.2 (2202)`);
  assert.equal(code, 3000);
});
