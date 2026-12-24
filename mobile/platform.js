/* ============================================================================
 * WiseSpend · platform abstraction
 *
 * Everything that differs between the Electron desktop app and the Capacitor
 * Android app lives here. The shared frontend (index.html) never talks to a
 * Capacitor plugin, never touches the filesystem and never checks the platform:
 * it calls this object, and this object decides how to do it.
 *
 * On desktop this file is not loaded at all — main.js/preload.js stay the only
 * platform-specific files there, exactly as before.
 * ==========================================================================*/
(function () {
  'use strict';

  var Cap = window.Capacitor;
  var native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  var platform = native ? Cap.getPlatform() : 'web';

  var Plugins = window.Capacitor && window.Capacitor.Plugins ? window.Capacitor.Plugins : {};
  var Filesystem = Plugins.Filesystem;
  var Share = Plugins.Share;
  var Haptics = Plugins.Haptics;
  var StatusBar = Plugins.StatusBar;
  var SplashScreen = Plugins.SplashScreen;
  var LocalNotifications = Plugins.LocalNotifications;
  var AppPlugin = Plugins.App;
  var Keyboard = Plugins.Keyboard;
  var AppLock = Plugins.AppLock;
  var ReceiptScanner = Plugins.ReceiptScanner;
  var Chrome = Plugins.Chrome;
  var WidgetBridge = Plugins.WidgetBridge;

  var DATA_KEY = 'wisespend-v2';
  var MIRROR_DIR = 'WiseSpend';
  var MIRROR_FILE = MIRROR_DIR + '/wisespend-ledger.json';
  var SNAPSHOT_DIR = MIRROR_DIR + '/snapshots';
  var MAX_DEVICE_SNAPSHOTS = 5;

  /* ---------------------------------------------------------------- helpers */
  function filesystemReady() { return !!(Filesystem && Filesystem.writeFile); }

  function unb64(data) {
    return decodeURIComponent(escape(atob(data)));
  }

  // 2.2.0 wrote every file base64-encoded, including the shared .json backup, so
  // those files are plain base64 on disk. Recognise them so a backup exported by
  // that version still restores instead of failing as unreadable JSON.
  function looksJson(text) { return /^\s*[{[]/.test(text || ''); }
  function looksBase64(text) {
    var t = (text || '').trim();
    return t.length > 0 && t.length % 4 === 0 && !looksJson(t) && /^[A-Za-z0-9+/=\r\n]+$/.test(t);
  }
  function fromFileText(text) {
    if (!text || looksJson(text) || !looksBase64(text)) return text;
    try { return unb64(text); } catch (e) { return text; }
  }

  async function writeText(path, text) {
    if (!filesystemReady()) return false;
    try {
      // UTF-8, not base64: the file is meant to be a real .json the user can
      // open, mail or restore on the desktop app.
      await Filesystem.writeFile({
        path: path,
        data: text,
        directory: 'DATA',
        encoding: 'utf8',
        recursive: true
      });
      return true;
    } catch (e) {
      console.warn('[WiseSpend] could not write ' + path, e);
      return false;
    }
  }

  async function readText(path) {
    if (!filesystemReady()) return null;
    try {
      var res = await Filesystem.readFile({ path: path, directory: 'DATA', encoding: 'utf8' });
      var text = typeof res.data === 'string' ? res.data : await new Response(res.data).text();
      return fromFileText(text);
    } catch (e) {
      // older builds stored base64, which is not valid UTF-8 JSON but still reads
      try {
        var legacy = await Filesystem.readFile({ path: path, directory: 'DATA' });
        if (typeof legacy.data === 'string') return unb64(legacy.data);
      } catch (e2) { /* nothing readable */ }
      return null;
    }
  }

  async function ensureDir(path) {
    if (!Filesystem || !Filesystem.mkdir) return;
    try { await Filesystem.mkdir({ path: path, directory: 'DATA', recursive: true }); } catch (e) { /* exists */ }
  }

  /* ------------------------------------------------------- ledger mirroring */
  // The WebView's localStorage is the source the app reads at boot. It is
  // durable across restarts and normal updates, but it is not the only copy:
  // every save is also written to the app's private files, and the last few of
  // those are kept as rotating snapshots. If localStorage is ever cleared (the
  // Android settings "clear storage" button, a WebView data wipe, a low-storage
  // purge) the ledger can still be restored from here.
  var mirrorTimer = null;
  var mirrorBusy = false;
  var mirrorPending = null;
  var lastMirrorAt = null;
  var lastMirrorError = null;

  function mirrorNow(json) {
    mirrorPending = json;
    if (mirrorBusy) return;
    mirrorBusy = true;
    Promise.resolve()
      .then(async function () {
        while (mirrorPending) {
          var payload = mirrorPending;
          mirrorPending = null;
          await ensureDir(MIRROR_DIR);
          var ok = await writeText(MIRROR_FILE, payload);
          if (ok) {
            lastMirrorAt = new Date().toISOString();
            lastMirrorError = null;
            await rotateSnapshot(payload);
          } else {
            lastMirrorError = 'Could not write the device copy of your ledger.';
          }
        }
      })
      .finally(function () { mirrorBusy = false; });
  }

  var lastSnapshotJson = null;
  async function rotateSnapshot(json) {
    // snapshot on content change only, so a burst of saves cannot push the
    // older copies out of the rotation
    if (json === lastSnapshotJson) return;
    lastSnapshotJson = json;
    var stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await ensureDir(SNAPSHOT_DIR);
    await writeText(SNAPSHOT_DIR + '/' + stamp + '.json', json);
    try {
      var listing = await Filesystem.readdir({ path: SNAPSHOT_DIR, directory: 'DATA' });
      var files = (listing.files || []).map(function (f) { return f.name; }).sort();
      while (files.length > MAX_DEVICE_SNAPSHOTS) {
        var victim = files.shift();
        try { await Filesystem.deleteFile({ path: SNAPSHOT_DIR + '/' + victim, directory: 'DATA' }); } catch (e) {}
      }
    } catch (e) { /* listing is best-effort */ }
  }

  function mirror(json, immediate) {
    if (!filesystemReady()) return;
    if (mirrorTimer) clearTimeout(mirrorTimer);
    if (immediate) { mirrorNow(json); return; }
    mirrorTimer = setTimeout(function () { mirrorNow(json); }, 800);
  }

  async function deviceSnapshots() {
    if (!filesystemReady()) return [];
    try {
      var listing = await Filesystem.readdir({ path: SNAPSHOT_DIR, directory: 'DATA' });
      var out = [];
      var files = (listing.files || []).map(function (f) { return f.name; }).filter(function (n) { return /\.json$/.test(n); }).sort().reverse();
      for (var i = 0; i < files.length; i++) {
        var text = await readText(SNAPSHOT_DIR + '/' + files[i]);
        if (!text) continue;
        out.push({ name: files[i], text: text });
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  async function deviceLedger() {
    return readText(MIRROR_FILE);
  }

  /* -------------------------------------------------------------- files out */
  async function saveFile(name, content, mime) {
    if (!filesystemReady()) return false;
    try {
      await ensureDir('exports');
      var path = 'exports/' + name;
      await writeText(path, content);
      var uri = await Filesystem.getUri({ path: path, directory: 'DATA' });
      var url = uri && uri.uri;
      if (Share && Share.share && url) {
        var shareText = /\.json$/i.test(name) ? 'WiseSpend backup' : (/\.csv$/i.test(name) ? 'WiseSpend CSV export' : 'WiseSpend report');
        await Share.share({
          title: name,
          text: shareText,
          url: url,
          dialogTitle: 'Save or share ' + name
        });
        return true;
      }
      toast('Saved to ' + path);
      return true;
    } catch (e) {
      // a cancelled share sheet is not an error the user needs to see twice
      if (String(e && e.message || e).toLowerCase().indexOf('cancel') >= 0) return true;
      toast('Could not create the file: ' + (e && e.message ? e.message : e), 'error');
      return false;
    }
  }

  /* --------------------------------------------------------------- imports */
  // Reads a backup the user picked. The file input is handled by the WebView's
  // own chooser, which is what SAF needs on Android; this helper exists for the
  // restore screen's "from device" path.
  function pickFile(accept) {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = accept || '.json,application/json';
      inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.addEventListener('change', function () {
        var file = inp.files && inp.files[0];
        inp.remove();
        if (!file) return resolve(null);
        var reader = new FileReader();
        reader.onload = function () {
          // also accepts a backup shared by 2.2.0, which saved base64
          resolve({ name: file.name, text: fromFileText(String(reader.result || '')) });
        };
        reader.onerror = function () { resolve(null); };
        reader.readAsText(file);
      });
      // backing out of the chooser fires cancel, not change
      inp.addEventListener('cancel', function () {
        inp.remove();
        resolve(null);
      });
      inp.click();
    });
  }

  /* ---------------------------------------------------------- native extras */
  async function haptic(style) {
    if (!Haptics || !Haptics.impact) return;
    var s = String(style || 'LIGHT').toUpperCase();
    if (s !== 'LIGHT' && s !== 'MEDIUM' && s !== 'HEAVY') s = 'LIGHT';
    try { await Haptics.impact({ style: s }); } catch (e) {}
  }

  async function hapticSuccess() {
    if (!Haptics || !Haptics.notification) return;
    try { await Haptics.notification({ type: 'SUCCESS' }); } catch (e) {}
  }

  function toast(message, kind) {
    var el = document.getElementById('ws-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ws-toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = 'show' + (kind ? ' ' + kind : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.className = ''; }, kind === 'error' ? 5200 : 3200);
  }

  function bootOverlay() {
    var el = document.getElementById('ws-boot');
    if (el) el.remove();
  }

  async function setThemeChrome(theme) {
    var isLight = theme === 'light';
    var bg = isLight ? '#F7F8F5' : '#101311';
    try {
      var meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', bg);
    } catch (e) {}
    // Android 15 edge-to-edge: status & gesture bar strips are transparent,
    // so paint the window background and synchronize icon polarity on both bars.
    if (Chrome && Chrome.setBackground) {
      try { await Chrome.setBackground({ color: bg, lightIcons: !isLight }); } catch (e) {}
    }
    if (!StatusBar) return;
    try {
      if (StatusBar.setStyle) await StatusBar.setStyle({ style: isLight ? 'LIGHT' : 'DARK' });
      if (StatusBar.setBackgroundColor) await StatusBar.setBackgroundColor({ color: bg });
    } catch (e) {}
  }

  async function setSecureScreen(enabled) {
    if (!Chrome || !Chrome.setSecure) return false;
    try { await Chrome.setSecure({ enabled: !!enabled }); return true; } catch (e) { return false; }
  }

  async function hideSplash() {
    if (!SplashScreen || !SplashScreen.hide) return;
    try { await SplashScreen.hide(); } catch (e) {}
  }

  /* -------------------------------------------------------- notifications */
  var REMINDER_CHANNEL = 'wisespend-reminders';
  var REMINDER_ACTION_TYPE = 'WISESPEND_BILL_ACTIONS';
  var notificationSetupDone = false;

  async function ensureNotificationSetup() {
    if (!LocalNotifications || notificationSetupDone) return;
    notificationSetupDone = true;
    try {
      if (LocalNotifications.createChannel) {
        await LocalNotifications.createChannel({
          id: REMINDER_CHANNEL,
          name: 'Bill reminders',
          description: 'Local offline alerts for upcoming recurring bills and subscriptions',
          importance: 3,
          visibility: 0, // VISIBILITY_PRIVATE hides bill amounts on lock screen
          vibration: true,
          lights: true,
          lightColor: '#A7E5B5'
        });
      }
    } catch (e) {}
    try {
      if (LocalNotifications.registerActionTypes) {
        await LocalNotifications.registerActionTypes({
          types: [{
            id: REMINDER_ACTION_TYPE,
            actions: [
              { id: 'review', title: 'Review', foreground: true },
              { id: 'snooze_bill', title: 'Snooze 1 day', foreground: false }
            ]
          }]
        });
      }
    } catch (e) {}
  }

  async function notificationPermission() {
    if (!LocalNotifications) return 'unavailable';
    try {
      var status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') { await ensureNotificationSetup(); return 'granted'; }
      status = await LocalNotifications.requestPermissions();
      if (status.display === 'granted') await ensureNotificationSetup();
      return status.display;
    } catch (e) {
      return 'denied';
    }
  }

  // Schedules a local reminder for each upcoming recurring payment (next 30 days).
  async function scheduleBillReminders(items) {
    if (!LocalNotifications) return { ok: false, reason: 'unavailable' };
    var permission = await notificationPermission();
    if (permission !== 'granted') return { ok: false, reason: 'denied' };
    await ensureNotificationSetup();
    try {
      var pending = await LocalNotifications.getPending();
      if (pending && pending.notifications && pending.notifications.length) {
        await LocalNotifications.cancel({ notifications: pending.notifications });
      }
    } catch (e) {}
    var now = Date.now();
    var limit = now + 30 * 86400000;
    var list = (items || [])
      .filter(function (r) { return r && r.nextDate && r.active !== false && !r.paused; })
      .map(function (r) {
        var at = new Date(r.nextDate + 'T09:00:00');
        return { r: r, at: at };
      })
      .filter(function (x) { return x.at.getTime() > now && x.at.getTime() <= limit; })
      .slice(0, 20);

    if (!list.length) return { ok: true, scheduled: 0 };
    try {
      await LocalNotifications.schedule({
        notifications: list.map(function (x, i) {
          var r = x.r;
          var label = r.name || r.note || 'Recurring payment';
          var title = 'Upcoming payment: ' + label;
          var body = 'Scheduled for ' + r.nextDate + '. Open WiseSpend to review it.';
          return {
            id: 4200 + i,
            title: title,
            body: body,
            schedule: { at: x.at, allowWhileIdle: true },
            smallIcon: 'ic_stat_wisespend',
            iconColor: '#A7E5B5',
            channelId: REMINDER_CHANNEL,
            actionTypeId: REMINDER_ACTION_TYPE,
            extra: { recurringId: r.id || '', nextDate: r.nextDate, title: title, body: body }
          };
        })
      });
      return { ok: true, scheduled: list.length };
    } catch (e) {
      return { ok: false, reason: String(e && e.message || e) };
    }
  }

  async function snoozeBillReminder(extra) {
    if (!LocalNotifications || !extra) return false;
    await ensureNotificationSetup();
    try {
      var id = 4600 + (Math.floor(Date.now() / 1000) % 300);
      await LocalNotifications.schedule({
        notifications: [{
          id: id,
          title: extra.title || 'Upcoming bill reminder',
          body: extra.body || 'Snoozed reminder — open WiseSpend to review.',
          schedule: { at: new Date(Date.now() + 86400000), allowWhileIdle: true },
          smallIcon: 'ic_stat_wisespend',
          iconColor: '#A7E5B5',
          channelId: REMINDER_CHANNEL,
          actionTypeId: REMINDER_ACTION_TYPE,
          extra: extra
        }]
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function onNotificationAction(handler) {
    if (!LocalNotifications || !LocalNotifications.addListener) return;
    try {
      LocalNotifications.addListener('localNotificationActionPerformed', function (ev) {
        if (typeof handler === 'function') handler(ev || {});
      });
    } catch (e) {}
  }

  async function cancelBillReminders() {
    if (!LocalNotifications) return;
    try {
      var pending = await LocalNotifications.getPending();
      if (pending && pending.notifications && pending.notifications.length) {
        await LocalNotifications.cancel({ notifications: pending.notifications });
      }
    } catch (e) {}
  }

  /* ------------------------------------------------------------- app lock */
  async function lockAvailable() {
    if (!AppLock || !AppLock.isAvailable) return false;
    try { var res = await AppLock.isAvailable(); return !!(res && res.available); } catch (e) { return false; }
  }

  async function lockCapabilities() {
    if (!AppLock || !AppLock.isAvailable) return { available: false, biometricReady: false, deviceCredentialReady: false };
    try {
      var res = await AppLock.isAvailable();
      return {
        available: !!(res && res.available),
        biometricReady: !!(res && res.biometricReady),
        deviceCredentialReady: !!(res && res.deviceCredentialReady)
      };
    } catch (e) {
      return { available: false, biometricReady: false, deviceCredentialReady: false };
    }
  }

  async function authenticate(reason) {
    if (!AppLock || !AppLock.authenticate) return { ok: false, reason: 'unavailable' };
    try {
      var res = await AppLock.authenticate({ title: 'Unlock WiseSpend', subtitle: reason || 'Your records stay on this device' });
      return { ok: !!(res && res.authenticated), reason: (res && res.reason) || '' };
    } catch (e) {
      return { ok: false, reason: String(e && e.message || e) };
    }
  }

  /* -------------------------------------------------------------- exports */
  window.WSPlatform = {
    get kind() { return native ? platform : 'web'; },
    get isNative() { return native; },
    get isAndroid() { return native && platform === 'android'; },
    get isDesktop() { return !native && window.wisespendLegacy !== undefined && /Electron/i.test(navigator.userAgent); },
    has: function (feature) {
      switch (feature) {
        case 'filesystem': return filesystemReady();
        case 'share': return !!(Share && Share.share);
        case 'notifications': return !!LocalNotifications;
        case 'applock': return !!AppLock;
        case 'haptics': return !!Haptics;
        case 'receiptscanner': return !!(ReceiptScanner && ReceiptScanner.captureReceipt);
        case 'widgets': return !!(WidgetBridge && WidgetBridge.updateWidget);
        case 'secureScreen': return !!(Chrome && Chrome.setSecure);
        default: return false;
      }
    },
    receipt: {
      isOcrAvailable: async function () {
        if (!ReceiptScanner || !ReceiptScanner.isOcrAvailable) return { available: false, offlineOnly: true };
        try { return await ReceiptScanner.isOcrAvailable(); } catch (e) { return { available: false, offlineOnly: true }; }
      },
      capture: async function () {
        if (!ReceiptScanner || !ReceiptScanner.captureReceipt) return { ok: false, ocrAvailable: false, rawText: '', error: 'Camera receipt scanner is available in the Android app.' };
        try { return await ReceiptScanner.captureReceipt(); } catch (e) { return { ok: false, ocrAvailable: false, rawText: '', error: String(e && e.message || e) }; }
      },
      pick: async function () {
        if (!ReceiptScanner || !ReceiptScanner.pickReceipt) return { ok: false, ocrAvailable: false, rawText: '', error: 'Image picker is available in the Android app.' };
        try { return await ReceiptScanner.pickReceipt(); } catch (e) { return { ok: false, ocrAvailable: false, rawText: '', error: String(e && e.message || e) }; }
      }
    },
    widget: {
      getState: async function () {
        if (!WidgetBridge || !WidgetBridge.getWidgetState) return { showFigures: false };
        try { return await WidgetBridge.getWidgetState(); } catch (e) { return { showFigures: false }; }
      },
      update: async function (payload) {
        if (!WidgetBridge || !WidgetBridge.updateWidget) return { ok: false };
        try { return await WidgetBridge.updateWidget(payload || { showFigures: false }); } catch (e) { return { ok: false }; }
      },
      consumePendingAction: async function () {
        if (!WidgetBridge || !WidgetBridge.consumePendingAction) return '';
        try { var r = await WidgetBridge.consumePendingAction(); return (r && r.action) || ''; } catch (e) { return ''; }
      },
      onShortcutAction: function (cb) {
        if (!WidgetBridge || !WidgetBridge.addListener) return;
        try {
          WidgetBridge.addListener('shortcutAction', function (ev) {
            if (typeof cb === 'function' && ev && ev.action) cb(String(ev.action));
          });
        } catch (e) {}
      }
    },
    toast: toast,
    haptic: haptic,
    hapticSuccess: hapticSuccess,
    bootOverlay: bootOverlay,
    setThemeChrome: setThemeChrome,
    setSecureScreen: setSecureScreen,
    hideSplash: hideSplash,
    saveFile: saveFile,
    pickFile: pickFile,
    mirror: mirror,
    mirrorNow: function (json) { mirror(json, true); },
    deviceLedger: deviceLedger,
    deviceSnapshots: deviceSnapshots,
    get mirrorInfo() { return { at: lastMirrorAt, error: lastMirrorError }; },
    notificationPermission: notificationPermission,
    scheduleBillReminders: scheduleBillReminders,
    snoozeBillReminder: snoozeBillReminder,
    onNotificationAction: onNotificationAction,
    cancelBillReminders: cancelBillReminders,
    lockAvailable: lockAvailable,
    lockCapabilities: lockCapabilities,
    authenticate: authenticate,
    onBack: function (handler) {
      if (AppPlugin && AppPlugin.addListener) {
        try { AppPlugin.addListener('backButton', handler); } catch (e) {}
      }
    },
    onAppState: function (handler) {
      if (!AppPlugin || !AppPlugin.addListener) return;
      try {
        AppPlugin.addListener('appStateChange', function (state) { handler(!!(state && state.isActive)); });
      } catch (e) {}
    },
    minimizeApp: function () {
      if (AppPlugin && AppPlugin.minimizeApp) { try { AppPlugin.minimizeApp(); return true; } catch (e) {} }
      return false;
    },
    exitApp: function () {
      if (AppPlugin && AppPlugin.exitApp) { try { AppPlugin.exitApp(); } catch (e) {} }
    },
    keyboard: {
      show: function (cb) {
        if (Keyboard && Keyboard.addListener) { try { Keyboard.addListener('keyboardWillShow', cb); } catch (e) {} }
      },
      hide: function (cb) {
        if (Keyboard && Keyboard.addListener) { try { Keyboard.addListener('keyboardWillHide', cb); } catch (e) {} }
      }
    },
    KEY: DATA_KEY
  };
})();
