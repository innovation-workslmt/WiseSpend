/* ============================================================================
 * WiseSpend · mobile shell
 *
 * Turns the shared WiseSpend frontend (index.html + calc.js) into a phone app:
 * bottom tab bar, floating add button, compact dashboard tiles, bottom-sheet
 * forms, Android back handling, safe areas and the on-device data tools.
 *
 * It talks to the app only through `window.WiseSpend` and the `wisespend:*`
 * events, and to the device only through `window.WSPlatform`. Nothing in the
 * shared app knows this file exists.
 * ==========================================================================*/
(function () {
  'use strict';

  var WS = window.WiseSpend;
  var P = window.WSPlatform;
  if (!WS || !P) return;

  var native = P.isNative;
  var narrow = window.matchMedia('(max-width: 820px)');
  var isMobile = native || narrow.matches;
  document.body.classList.add(isMobile ? 'ws-mobile' : 'ws-desktop-bundle');
  if (native) document.documentElement.classList.add('ws-native');

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  /* ---------------------------------------------------------------- icons */
  var ICON = {
    home: '<svg viewBox="0 0 24 24"><path d="M4 11.2 12 4l8 7.2"/><path d="M6.6 10.4V20h10.8v-9.6"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
    budget: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 2"/></svg>',
    chart: '<svg viewBox="0 0 24 24"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 16v-4M12.5 16V8M17 16v-6"/></svg>',
    wallet: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10.5h18"/><path d="M16.5 15h1.5"/></svg>',
    more: '<svg viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><path d="M12 3v1.6M12 19.4V21M4.2 4.2l1.1 1.1M18.7 18.7l1.1 1.1M3 12h1.6M19.4 12H21M4.2 19.8l1.1-1.1M18.7 5.3l1.1-1.1"/><circle cx="12" cy="12" r="3.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'
  };

  var TABS = [
    { v: 'home', label: 'Overview', icon: 'home' },
    { v: 'tx', label: 'Transactions', icon: 'list' },
    { v: 'bud', label: 'Budgets', icon: 'budget' },
    { v: 'insights', label: 'Insights', icon: 'chart' },
    { v: 'acc', label: 'Accounts', icon: 'wallet' }
  ];
  var MORE = [
    { v: 'goals', label: 'Goals', icon: '◎' },
    { v: 'rec', label: 'Recurring', icon: '⟳' },
    { v: 'forecast', label: 'Forecast', icon: '↗' },
    { v: 'nw', label: 'Net worth', icon: '◈' },
    { v: 'cal', label: 'Calendar', icon: '▤' },
    { v: 'cat', label: 'Categories', icon: '◍' },
    { v: 'settings', label: 'Settings', icon: '⚙' }
  ];

  /* --------------------------------------------------------------- chrome */
  function buildChrome() {
    var top = document.createElement('header');
    top.className = 'm-top';
    top.innerHTML =
      '<div class="m-brand"><div class="mark">W</div><b>WiseSpend</b><em>2.2</em></div>' +
      '<div class="m-acts">' +
        '<button class="m-btn" id="m-theme" aria-label="Switch theme">' + ICON.sun + '</button>' +
        '<button class="m-btn" id="m-more" aria-label="More sections">' + ICON.more + '</button>' +
      '</div>';
    document.body.appendChild(top);

    var tab = document.createElement('nav');
    tab.className = 'm-tab';
    tab.setAttribute('aria-label', 'Main navigation');
    tab.innerHTML = TABS.map(function (t) {
      return '<button data-mv="' + t.v + '" aria-label="' + t.label + '">' + ICON[t.icon] + '<span>' + t.label + '</span></button>';
    }).join('');
    document.body.appendChild(tab);

    var fab = document.createElement('button');
    fab.className = 'm-fab';
    fab.id = 'm-fab';
    fab.setAttribute('aria-label', 'Add transaction');
    fab.innerHTML = ICON.plus + '<span>Add</span>';
    document.body.appendChild(fab);

    var more = document.createElement('div');
    more.className = 'm-more';
    more.id = 'm-more-sheet';
    more.innerHTML =
      '<div class="veil" data-m-close></div>' +
      '<div class="panel" role="dialog" aria-label="More sections">' +
        '<h4>Everything else</h4>' +
        '<p>WiseSpend 2.2 · all of it stays on this phone</p>' +
        '<div class="grid2">' + MORE.map(function (m) {
          return '<button data-mv="' + m.v + '"><i>' + m.icon + '</i>' + m.label + '</button>';
        }).join('') + '</div>' +
        '<button class="m-close" data-m-close>Close</button>' +
      '</div>';
    document.body.appendChild(more);
  }

  function syncTabState() {
    var view = WS.view;
    $$('.m-tab button').forEach(function (b) { b.classList.toggle('on', b.dataset.mv === view); });
    $$('.m-more .grid2 button').forEach(function (b) { b.classList.toggle('on', b.dataset.mv === view); });
    document.body.classList.toggle('with-fab', view !== 'settings');
  }

  function openMore() {
    var sheet = $('#m-more-sheet');
    sheet.classList.add('open');
    P.haptic('light');
  }
  function closeMore() {
    var sheet = $('#m-more-sheet');
    if (sheet) sheet.classList.remove('open');
  }
  function moreOpen() {
    var sheet = $('#m-more-sheet');
    return !!sheet && sheet.classList.contains('open');
  }

  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-mv]');
    if (nav) {
      closeMore();
      WS.go(nav.dataset.mv);
      P.haptic('light');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (e.target.closest('#m-fab')) {
      WS.addTransaction();
      P.haptic('medium');
      return;
    }
    if (e.target.closest('#m-more')) { openMore(); return; }
    if (e.target.closest('[data-m-close]')) { closeMore(); return; }
    if (e.target.closest('#m-theme')) {
      var light = document.documentElement.dataset.theme === 'light';
      WS.data.prefs.theme = light ? 'dark' : 'light';
      WS.save(); WS.applyPrefs();
      P.setThemeChrome(light ? 'dark' : 'light');
      P.haptic('light');
    }
  });

  /* --------------------------------------------------- view post-processing */
  function addHomeTiles() {
    var hero = $('#app > section.hero');
    if (!hero || $('#app .m-quick')) return;
    var m = WS.today().slice(0, 7);
    var data = WS.data;
    var overall = (data.budgets || []).find(function (b) { return b.month === m && !b.cat; });
    var spent = 0;
    (data.tx || []).forEach(function (t) {
      if (t && t.type === 'expense' && String(t.date || '').slice(0, 7) === m) spent += Number(t.amount) || 0;
    });
    var budgetLine = overall ? Math.min(100, Math.round(spent / (overall.limit || 1) * 100)) + '% used' : 'No limit set';
    var goal = (data.goals || [])[0];
    var goalLine = goal
      ? Math.round(Math.min(100, (Number(goal.saved) || 0) / (Number(goal.target) || 1) * 100)) + '% of ' + esc(goal.name)
      : 'No goal yet';

    var wrap = document.createElement('div');
    wrap.className = 'm-quick';
    wrap.innerHTML =
      '<button class="budgets" data-mv="bud"><span class="qk">Budgets</span>' +
        '<span class="qv">' + (overall ? WS.money(overall.limit) : 'Set a limit') + '</span>' +
        '<span class="qm">' + budgetLine + '</span></button>' +
      '<button class="goals" data-mv="goals"><span class="qk">Savings goal</span>' +
        '<span class="qv">' + (goal ? WS.money(goal.saved) : 'Start saving') + '</span>' +
        '<span class="qm">' + goalLine + '</span></button>';
    hero.insertAdjacentElement('afterend', wrap);
  }

  /* the transaction filters' two date fields are blank until touched, so give
     each one a caption the phone user can read */
  function labelDateFilters() {
    $$('#app .filters input[type=date]').forEach(function (inp) {
      if (inp.parentElement && inp.parentElement.classList.contains('m-date')) return;
      var label = document.createElement('label');
      label.className = 'm-date';
      var caption = document.createElement('span');
      caption.textContent = inp.title || 'Date';
      label.appendChild(caption);
      inp.parentNode.insertBefore(label, inp);
      label.appendChild(inp);
    });
  }

  /* ------------------------------------------------------------ data tools */
  var PREF_LOCK = 'androidLock';
  var PREF_REMINDERS = 'androidReminders';

  function settingOn(key) { return !!(WS.data.prefs && WS.data.prefs[key]); }

  function setSetting(key, value) {
    WS.data.prefs[key] = value;
    WS.save();
  }

  async function toggleAppLock(on) {
    if (on) {
      var available = await P.lockAvailable();
      if (!available) {
        P.toast('No screen lock is set up on this device. Add a PIN, pattern or fingerprint in Android settings first.', 'error');
        return false;
      }
      var ok = await P.authenticate('Confirm it is you to switch the app lock on');
      if (!ok.ok) { P.toast('The app lock was not switched on.', 'error'); return false; }
    }
    setSetting(PREF_LOCK, !!on);
    P.toast(on ? 'App lock is on. WiseSpend will ask for your screen lock when opened.' : 'App lock is off.');
    return true;
  }

  async function toggleReminders(on) {
    if (!P.has('notifications')) { P.toast('Notifications are not available on this build.', 'error'); return false; }
    if (on) {
      var perm = await P.notificationPermission();
      if (perm !== 'granted') {
        P.toast('Notification permission was not granted. Bill reminders stay off; everything else keeps working.', 'error');
        return false;
      }
      var res = await P.scheduleBillReminders(WS.data.recurring);
      if (!res.ok) { P.toast('Could not schedule reminders: ' + res.reason, 'error'); return false; }
      setSetting(PREF_REMINDERS, true);
      P.toast(res.scheduled
        ? res.scheduled + ' bill reminder' + (res.scheduled === 1 ? '' : 's') + ' scheduled.'
        : 'Reminders are on. None of your recurring payments fall in the next 30 days.');
      return true;
    }
    await P.cancelBillReminders();
    setSetting(PREF_REMINDERS, false);
    P.toast('Bill reminders are off.');
    return true;
  }

  function formatCounts(text) {
    var read = WS.readBackup(text);
    if (!read.ok) return null;
    return read;
  }

  async function restoreFromSnapshot(name, text) {
    var read = formatCounts(text);
    if (!read) { P.toast('That device copy is not readable. Nothing was changed.', 'error'); return; }
    var ok = window.confirm('Restore the copy from ' + name + '?\n\n' +
      read.counts.tx + ' transaction(s), ' + read.counts.accounts + ' account(s), ' + read.counts.cats + ' category(ies).\n\n' +
      'This merges into what is already here. Nothing is overwritten or deleted.');
    if (!ok) return;
    var merged = WS.mergeStores(read.data);
    if (merged.added.tx + merged.added.accounts + merged.added.cats + merged.added.lists === 0) {
      P.toast('Every record in that copy is already in WiseSpend.');
      return;
    }
    WS.replace(merged.data);
    P.hapticSuccess();
    P.toast('Restored ' + merged.added.tx + ' transaction(s) and ' + merged.added.accounts + ' account(s).');
    renderDeviceBackups();
  }

  async function renderDeviceBackups() {
    var host = $('#m-device-copies');
    if (!host) return;
    if (!P.has('filesystem')) {
      host.innerHTML = '<div class="m-note">Device copies are available in the installed Android app.</div>';
      return;
    }
    host.innerHTML = '<div class="m-note">Looking for the copy kept on this device…</div>';
    var rows = [];
    var ledger = await P.deviceLedger();
    if (ledger) rows.push({ name: 'Latest device copy', text: ledger, primary: true });
    var snaps = await P.deviceSnapshots();
    snaps.forEach(function (s) {
      var raw = s.name.replace('.json', '');
      var parts = raw.split('T');
      var stamp = parts.length === 2 ? parts[0] + ' ' + parts[1].replace(/-/g, ':').slice(0, 8) : raw.slice(0, 19);
      rows.push({ name: stamp, text: s.text });
    });
    if (!rows.length) {
      host.innerHTML = '<div class="m-note">No device copy yet — it is written the first time WiseSpend saves something.</div>';
      return;
    }
    host.innerHTML = rows.map(function (r, i) {
      var read = formatCounts(r.text);
      var meta = read ? read.counts.tx + ' transactions · ' + read.counts.accounts + ' accounts' : 'unreadable';
      return '<div class="m-data m-row"><div class="txt"><b>' + esc(r.name) + '</b><span>' + meta + '</span></div>' +
        '<button class="' + (r.primary ? 'pri' : '') + '" data-restore="' + i + '">Restore</button></div>';
    }).join('');
    $$('[data-restore]', host).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var row = rows[Number(btn.dataset.restore)];
        if (row) restoreFromSnapshot(row.name, row.text);
      });
    });
  }

  function dataToolsCard() {
    var card = document.createElement('div');
    card.className = 'card';
    card.innerHTML =
      '<div class="card-head"><div><div class="t">Backups & restore</div>' +
      '<div class="s">Everything is stored on this phone. Nothing is uploaded.</div></div></div>' +
      '<div class="m-data">' +
        '<div class="m-row"><div class="txt"><b>Backup file (JSON)</b><span>Full copy of every record, shared to Drive, Files or anywhere else</span></div><button class="pri" id="m-backup">Export</button></div>' +
        '<div class="m-row"><div class="txt"><b>Restore from a backup file</b><span>Merges into this ledger; nothing is replaced</span></div><button id="m-restore-file">Import</button></div>' +
        '<div class="m-row"><div class="txt"><b>Transactions (CSV)</b><span>For a spreadsheet; import is available too</span></div><button id="m-csv">Export</button></div>' +
      '</div>' +
      '<div class="sec" style="margin:18px 2px 8px"><h2>On this device</h2></div>' +
      '<div id="m-device-copies"></div>' +
      '<div class="m-note" style="margin-top:10px">WiseSpend keeps its own rolling copies on the phone and writes them every time something is saved, so a cleared WebView store or a bad import can be undone.</div>' +
      '<div class="sec" style="margin:18px 2px 8px"><h2>Android</h2></div>' +
      (native ? (
        '<div class="m-data">' +
        '<label class="m-switch"><span class="txt"><b>App lock</b><span>Ask for your fingerprint, face or PIN when WiseSpend opens</span></span>' +
          '<input type="checkbox" id="m-lock"' + (settingOn(PREF_LOCK) ? ' checked' : '') + '></label>' +
        '<label class="m-switch"><span class="txt"><b>Bill reminders</b><span>One notification the morning of each upcoming recurring payment (next 30 days)</span></span>' +
          '<input type="checkbox" id="m-remind"' + (settingOn(PREF_REMINDERS) ? ' checked' : '') + '></label>' +
        '</div>'
      ) : '<div class="m-note">App lock and bill reminders are part of the Android build.</div>') +
      '<div class="m-note" style="margin-top:12px">' +
        '<b>Privacy:</b> no account, no sign-in, no cloud, no analytics, no advertising and no network access. ' +
        'Your records live in this app\'s private storage on this phone and only leave when you export a backup yourself.' +
      '</div>' +
      '<div class="m-note">WiseSpend v' + esc(WS.version) + ' · Android ' + (native ? 'app' : 'web') + ' · data schema 2.x</div>';
    return card;
  }

  function injectSettings() {
    var app = $('#app');
    if (!app) return;
    var cards = $$('.card', app);
    var dataCard = cards.find(function (c) {
      var t = $('.t', c);
      return t && t.textContent.trim() === 'Data';
    });
    var tools = dataToolsCard();
    if (dataCard) {
      dataCard.replaceWith(tools);
      // hide keyboard shortcut hints, meaningless on a phone
      cards.forEach(function (c) {
        var t = $('.t', c);
        if (t && /keyboard shortcuts/i.test(t.textContent)) c.style.display = 'none';
      });
    } else {
      app.appendChild(tools);
    }

    var backup = $('#m-backup', tools);
    if (backup) backup.addEventListener('click', function () {
      WS.backupJSON();
      P.hapticSuccess();
    });
    var csv = $('#m-csv', tools);
    if (csv) csv.addEventListener('click', function () {
      WS.exportCSV();
      P.hapticSuccess();
    });
    var restore = $('#m-restore-file', tools);
    if (restore) restore.addEventListener('click', async function () {
      var file = await P.pickFile('.json,application/json');
      if (!file) return;
      WS.importJSON(file.text, file.name);
    });
    var lock = $('#m-lock', tools);
    if (lock) lock.addEventListener('change', async function () {
      var wanted = lock.checked;
      lock.checked = false;
      if (await toggleAppLock(wanted)) lock.checked = wanted;
    });
    var remind = $('#m-remind', tools);
    if (remind) remind.addEventListener('change', async function () {
      var wanted = remind.checked;
      remind.checked = false;
      if (await toggleReminders(wanted)) remind.checked = wanted;
    });
    renderDeviceBackups();
  }

  /* ------------------------------------------------------ sheet enhancement */
  function enhanceSheet() {
    var sheet = $('#sheet');
    if (!sheet) return;
    var amt = $('#m-amt', sheet);
    if (amt && !amt.closest('.m-amount-wrap')) {
      var wrap = document.createElement('div');
      wrap.className = 'm-amount-wrap';
      amt.parentNode.insertBefore(wrap, amt);
      wrap.innerHTML = '<div class="m-amount-label">Amount</div>';
      var row = document.createElement('div');
      row.className = 'm-amount-row';
      var cur = document.createElement('span');
      cur.className = 'm-cur';
      cur.textContent = (WS.data.prefs && WS.data.prefs.symbol) || '₹';
      amt.setAttribute('inputmode', 'decimal');
      amt.setAttribute('autocomplete', 'off');
      row.appendChild(cur);
      row.appendChild(amt);
      wrap.appendChild(row);
      // the field's own label is replaced by the big amount row, and the amount
      // takes the full width instead of sharing the row with the date
      var field = wrap.closest('.f');
      if (field) {
        field.style.gridColumn = '1 / -1';
        var oldLabel = field.querySelector('label');
        if (oldLabel) oldLabel.remove();
      }
    }
  }

  function syncBodyLock() {
    var open = $('#modal').classList.contains('open') || moreOpen();
    document.body.classList.toggle('m-locked', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  var modalObserver = new MutationObserver(function () {
    if ($('#modal').classList.contains('open')) enhanceSheet();
    syncBodyLock();
  });

  /* ------------------------------------------------------- app lock prompt */
  var locked = false;
  async function promptUnlock() {
    if (locked || !settingOn(PREF_LOCK)) return;
    locked = true;
    var overlay = document.createElement('div');
    overlay.id = 'ws-lock';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:var(--bg,#08080A);text-align:center;padding:24px';
    overlay.innerHTML =
      '<div><div style="width:56px;height:56px;border-radius:18px;margin:0 auto 16px;display:grid;place-items:center;' +
      'background:linear-gradient(140deg,#CDEF6E,#E8D3A9);color:#0A0A0B;font:700 24px/1 \'Space Grotesk\',system-ui">W</div>' +
      '<div style="font-family:\'Space Grotesk\',system-ui;font-size:17px;color:var(--text,#F4F3EE)">WiseSpend is locked</div>' +
      '<div style="font-size:12px;color:var(--muted,#8B8A93);margin-top:6px">Unlock with your fingerprint, face or PIN</div>' +
      '<button id="ws-unlock" style="margin-top:18px;padding:12px 22px;border-radius:12px;background:#CDEF6E;color:#0A0A0B;' +
      'font-weight:600;font-size:14px">Unlock</button></div>';
    document.body.appendChild(overlay);
    var attempt = async function () {
      var res = await P.authenticate('Your records stay on this device');
      if (res.ok) {
        overlay.remove();
        locked = false;
      } else if (res.reason) {
        P.toast('Could not unlock: ' + res.reason, 'error');
      }
    };
    $('#ws-unlock', overlay).addEventListener('click', attempt);
    attempt();
  }

  /* ------------------------------------------------------------ boot + wire */
  function wire() {
    // the app's own title bar doubles as the page header on a phone
    document.addEventListener('wisespend:render', function () {
      syncTabState();
      if (WS.view === 'home') addHomeTiles();
      labelDateFilters();
      if (WS.view === 'settings') injectSettings();
      syncBodyLock();
    });

    document.addEventListener('wisespend:save', function (e) {
      P.mirror(JSON.stringify(WS.data));
      if (e.detail && e.detail.problem) {
        P.toast('Saved to the device copy, but the in-app store could not be written (' + e.detail.problem + '). Your records are safe.', 'error');
      }
    });

    document.addEventListener('change', function (e) {
      if (e.target.dataset && e.target.dataset.setting === 'theme') P.setThemeChrome(e.target.value);
    });

    // keep the focused field above the keyboard inside the sheet
    document.addEventListener('focusin', function (e) {
      var el = e.target;
      if (!isMobile || !el || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
      if (!el.closest('#modal')) return;
      setTimeout(function () {
        try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
      }, 280);
    });

    // On a phone the shell is always on. In a desktop browser it follows the
    // window, which is how the same bundle can be inspected at phone size.
    if (!native && narrow.addEventListener) {
      narrow.addEventListener('change', function (e) {
        isMobile = e.matches;
        document.body.classList.toggle('ws-mobile', e.matches);
        document.body.classList.toggle('ws-desktop-bundle', !e.matches);
        WS.render();
      });
    }

    // Android back: sheet → tab root → home
    P.onBack(function () {
      if (moreOpen()) { closeMore(); syncBodyLock(); return; }
      if ($('#modal').classList.contains('open')) { WS.close(); syncBodyLock(); return; }
      if (WS.view !== 'home') { WS.go('home'); return; }
      if (P.minimizeApp) P.minimizeApp(); else P.exitApp();
    });

    if (P.onAppState) {
      P.onAppState(function (active) {
        if (active && settingOn(PREF_LOCK) && !locked) promptUnlock();
      });
    }

    // first mirror of this session, and the theme chrome
    var theme = (WS.data.prefs && WS.data.prefs.theme) || 'dark';
    P.setThemeChrome(theme);
    if (P.has('filesystem')) P.mirror(JSON.stringify(WS.data), true);

    // a recovered ledger is worth saying out loud
    if (WS.bootNote) setTimeout(function () { P.toast(WS.bootNote); }, 700);

    syncTabState();
    if (WS.view === 'home') addHomeTiles();
    if (WS.view === 'settings') injectSettings();
    labelDateFilters();
    syncBodyLock();

    pausedControl();

    if (settingOn(PREF_LOCK) && native) promptUnlock();

    P.hideSplash();
    P.bootOverlay();
  }

  function pausedControl() {
    // Keeps a modal's scroll position sane when the keyboard closes.
    window.addEventListener('resize', function () {
      if (!$('#modal').classList.contains('open')) return;
      var active = document.activeElement;
      if (active && active.closest && active.closest('#modal')) {
        try { active.scrollIntoView({ block: 'center' }); } catch (e) {}
      }
    });
  }

  buildChrome();
  modalObserver.observe($('#modal'), { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
  wire();
  document.title = 'WiseSpend';
})();
