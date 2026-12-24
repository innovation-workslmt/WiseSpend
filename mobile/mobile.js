/* ============================================================================
 * WiseSpend 3.0 · Mobile / Android Shell
 *
 * Transforms the shared WiseSpend frontend (index.html + calc.js) into a
 * mobile-first phone experience: floating pill bottom nav, refined home vault
 * dashboard with real account chips and category spending bar, expandable
 * secondary sections, swipe-to-dismiss bottom sheets, keyboard-aware forms,
 * Android back handling, haptic feedback, and on-device backup/lock tools.
 *
 * Communicates strictly through `window.WiseSpend` and `wisespend:*` events,
 * and to native Android APIs through `window.WSPlatform`. Desktop remains
 * completely isolated from this module.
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

  /* ---------------------------------------------------------------- icons (Lucide) */
  var ICON = {
    home: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6h6v6"/></svg>',
    list: '<svg class="ic" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
    budget: '<svg class="ic" viewBox="0 0 24 24"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>',
    chart: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="m7 14 4-4 4 4 5-6"/></svg>',
    wallet: '<svg class="ic" viewBox="0 0 24 24"><path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z"/><path d="M16 14h2"/><path d="M2 10h20"/></svg>',
    target: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
    repeat: '<svg class="ic" viewBox="0 0 24 24"><path d="m17 2 4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    trend: '<svg class="ic" viewBox="0 0 24 24"><path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/></svg>',
    landmark: '<svg class="ic" viewBox="0 0 24 24"><path d="m3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2 20 7H4z"/></svg>',
    calendar: '<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    tag: '<svg class="ic" viewBox="0 0 24 24"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/></svg>',
    settings: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
    more: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/><circle cx="5" cy="12" r="1.2"/></svg>',
    sun: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-14.93 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-14.93 7.07 1.41-1.41m11.32-11.32 1.41-1.41"/></svg>',
    moon: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    plus: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    plusCircle: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/></svg>',
    swap: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M8.5 12h7m-3-3 3 3-3 3"/></svg>',
    search: '<svg class="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    chevD: '<svg class="ic" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
  };

  /* Exact 5-tab mobile navigation */
  var TABS = [
    { v: 'home', label: 'Home', aria: 'Home', icon: 'home' },
    { v: 'tx', label: 'Activity', aria: 'Transactions', icon: 'list' },
    { v: 'bud', label: 'Budgets', aria: 'Budgets', icon: 'budget' },
    { v: 'insights', label: 'Insights', aria: 'Insights', icon: 'chart' },
    { v: 'acc', label: 'Accounts', aria: 'Accounts', icon: 'wallet' }
  ];
  var MORE_PLANNING = [
    { v: 'goals', label: 'Goals', desc: 'Savings targets', icon: 'target' },
    { v: 'rec', label: 'Recurring', desc: 'Bills & subscriptions', icon: 'repeat' },
    { v: 'forecast', label: 'Forecast', desc: '90-day outlook', icon: 'trend' },
    { v: 'nw', label: 'Net worth', desc: 'Assets & loans', icon: 'landmark' },
    { v: 'cal', label: 'Calendar', desc: 'Due dates', icon: 'calendar' },
    { v: 'cat', label: 'Categories', desc: 'Labels & colors', icon: 'tag' }
  ];
  var MORE_SYSTEM = [
    { v: 'settings', label: 'Settings', desc: 'Theme, backups & lock', icon: 'settings' }
  ];

  /* Contour wave graphic for hero vault card (pure inline SVG, offline safe) */
  var CONTOUR_SVG =
    '<svg class="m-vault-wave" viewBox="0 0 320 180" fill="none" aria-hidden="true">' +
    '<path d="M120 190C155 110 195 75 265 45C295 32 320 18 335 -8" stroke="currentColor" stroke-width="1"/>' +
    '<path d="M138 196C174 118 210 86 276 58C304 45 325 32 340 6" stroke="currentColor" stroke-width="1"/>' +
    '<path d="M156 202C192 128 225 98 286 72C312 60 330 46 344 20" stroke="currentColor" stroke-width="1"/>' +
    '<path d="M174 208C210 138 240 112 296 86C318 75 335 62 348 36" stroke="currentColor" stroke-width="1"/>' +
    '<path d="M192 214C226 148 256 124 306 100C325 90 340 78 352 52" stroke="currentColor" stroke-width="1"/>' +
    '<path d="M210 220C244 158 272 136 316 114C332 106 345 92 356 68" stroke="currentColor" stroke-width="1"/>' +
    '</svg>';

  /* --------------------------------------------------------------- helpers */
  function safeColor(c) {
    var s = String(c || '');
    return /^#[0-9a-f]{3,8}$/i.test(s) ? s : '#A7E5B5';
  }

  function resolvedTheme() {
    var pref = (WS.data.prefs && WS.data.prefs.theme) || 'dark';
    if (pref === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return pref === 'light' ? 'light' : 'dark';
  }

  function dueRecurringCount() {
    if (typeof WS.dueCount === 'function') return WS.dueCount();
    var today = WS.today();
    return (WS.data.recurring || []).filter(function (r) {
      return r && r.active !== false && r.nextDate && r.nextDate <= today && (!r.endDate || r.nextDate <= r.endDate);
    }).length;
  }

  function acctBalance(a) {
    if (window.Calc && typeof window.Calc.balance === 'function') return window.Calc.balance(a, WS.data.tx || []);
    return Number(a.open) || 0;
  }

  /* --------------------------------------------------------------- chrome */
  function buildChrome() {
    var top = document.createElement('header');
    top.className = 'm-top';
    top.innerHTML =
      '<div class="m-brand"><div class="mark">W</div><div class="m-brand-txt"><b id="m-page-title">WiseSpend</b></div></div>' +
      '<div class="m-acts">' +
        '<button class="m-btn" id="m-theme" aria-label="Switch theme">' + ICON.sun + '</button>' +
        '<button class="m-btn m-btn-more" id="m-more" aria-label="More sections">' + ICON.more + '<span class="m-dot" id="m-more-dot" hidden></span></button>' +
      '</div>';
    document.body.appendChild(top);

    var tab = document.createElement('nav');
    tab.className = 'm-tab';
    tab.setAttribute('aria-label', 'Main navigation');
    tab.innerHTML = TABS.map(function (t) {
      return '<button data-mv="' + t.v + '" aria-label="' + t.aria + '">' + ICON[t.icon] + '<span>' + t.label + '</span></button>';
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
      '<div class="panel-sheet" role="dialog" aria-modal="true" aria-label="More sections">' +
        '<div class="m-drag-zone"><div class="handle"></div></div>' +
        '<div class="m-more-head"><div><h4>More</h4><p>WiseSpend 3.0 · private &amp; offline on this device</p></div></div>' +
        '<div class="m-more-label">Planning &amp; insights</div>' +
        '<div class="grid2">' + MORE_PLANNING.map(function (m) {
          return '<button data-mv="' + m.v + '" data-more-item="' + m.v + '">' +
            '<span class="m-tile-ico">' + ICON[m.icon] + '</span>' +
            '<span class="m-tile-txt"><b>' + m.label + '</b><small>' + m.desc + '</small></span>' +
            (m.v === 'rec' ? '<span class="m-tile-badge" id="m-rec-badge" hidden></span>' : '') +
          '</button>';
        }).join('') + '</div>' +
        '<div class="m-more-label">App</div>' +
        '<div class="m-more-single">' + MORE_SYSTEM.map(function (m) {
          return '<button data-mv="' + m.v + '">' +
            '<span class="m-tile-ico">' + ICON[m.icon] + '</span>' +
            '<span class="m-tile-txt"><b>' + m.label + '</b><small>' + m.desc + '</small></span>' +
          '</button>';
        }).join('') + '</div>' +
        '<button class="btn" style="width:100%;min-height:48px;margin-top:12px" data-m-close>Close</button>' +
      '</div>';
    document.body.appendChild(more);
  }

  function syncChromeState() {
    var view = WS.view;
    var titles = WS.titles || {};
    var titleEl = $('#m-page-title');
    if (titleEl) {
      titleEl.textContent = view === 'home' ? 'WiseSpend' : (titles[view] || 'WiseSpend');
    }
    var themeBtn = $('#m-theme');
    if (themeBtn) {
      var isLight = resolvedTheme() === 'light';
      themeBtn.innerHTML = isLight ? ICON.moon : ICON.sun;
      themeBtn.setAttribute('aria-label', isLight ? 'Switch to dark theme' : 'Switch to light theme');
    }
    var due = dueRecurringCount();
    var dot = $('#m-more-dot');
    if (dot) dot.hidden = !due;
    var badge = $('#m-rec-badge');
    if (badge) {
      badge.hidden = !due;
      badge.textContent = due ? String(due) : '';
    }
    $$('.m-tab button').forEach(function (b) {
      var active = b.dataset.mv === view;
      b.classList.toggle('on', active);
      b.setAttribute('aria-current', active ? 'page' : 'false');
    });
    $$('.m-more button[data-mv]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.mv === view);
    });
    document.body.classList.toggle('with-fab', view !== 'settings');
  }

  function openMore() {
    var sheet = $('#m-more-sheet');
    if (!sheet) return;
    var panel = $('.panel-sheet', sheet);
    if (panel) { panel.style.transition = ''; panel.style.transform = ''; }
    sheet.classList.add('open');
    syncBodyLock();
    P.haptic('light');
  }
  function closeMore() {
    var sheet = $('#m-more-sheet');
    if (!sheet) return;
    var panel = $('.panel-sheet', sheet);
    if (panel) { panel.style.transition = ''; panel.style.transform = ''; }
    sheet.classList.remove('open');
    syncBodyLock();
  }
  function moreOpen() {
    var sheet = $('#m-more-sheet');
    return !!sheet && sheet.classList.contains('open');
  }

  /* ------------------------------------------------- swipe-to-dismiss sheets */
  function attachSheetDrag(containerSel, surfaceSel, onDismiss) {
    var startY = 0;
    var currentY = 0;
    var dragging = false;

    document.addEventListener('touchstart', function (e) {
      if (!isMobile || e.touches.length !== 1) return;
      var container = $(containerSel);
      if (!container || !container.classList.contains('open')) return;
      var surface = $(surfaceSel, container);
      if (!surface) return;
      // Start drag only from top handle/header region or when scrolled to top
      var target = e.target;
      var inHeader = target.closest('.m-drag-zone, .handle, .sheet-head, .m-more-head');
      if (!inHeader && surface.scrollTop > 2) return;
      if (target.closest('input, select, textarea, button, a')) return;
      startY = e.touches[0].clientY;
      currentY = startY;
      dragging = true;
      surface.style.transition = 'none';
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!dragging || e.touches.length !== 1) return;
      var container = $(containerSel);
      var surface = container && $(surfaceSel, container);
      if (!surface) { dragging = false; return; }
      currentY = e.touches[0].clientY;
      var dy = currentY - startY;
      if (dy > 0) {
        surface.style.transform = 'translateY(' + dy + 'px)';
      }
    }, { passive: true });

    document.addEventListener('touchend', function () {
      if (!dragging) return;
      dragging = false;
      var container = $(containerSel);
      var surface = container && $(surfaceSel, container);
      if (!surface) return;
      var dy = currentY - startY;
      surface.style.transition = '';
      if (dy > 90) {
        surface.style.transform = '';
        P.haptic('light');
        onDismiss();
      } else {
        surface.style.transform = '';
      }
    }, { passive: true });
  }

  /* ------------------------------------------------- signature mobile Home */
  function buildMobileHome() {
    if (!isMobile || WS.view !== 'home') return;
    var root = $('#app .view-enter');
    if (!root || $('.m-home-wrap', root)) return;

    var data = WS.data;
    var accounts = data.accounts || [];
    var tx = data.tx || [];
    var m = WS.today().slice(0, 7);
    var total = window.Calc ? window.Calc.totalBalance(accounts, tx) : 0;
    var totals = window.Calc ? window.Calc.monthlyTotals(tx, m) : { income: 0, expense: 0 };
    var inc = totals.income || 0;
    var exp = totals.expense || 0;
    var net = inc - exp;
    var rate = inc > 0 ? Math.round(((inc - exp) / inc) * 100) : null;

    var spentByCat = window.Calc ? window.Calc.spendingByCategory(tx, m) : {};
    var catRows = Object.entries(spentByCat)
      .map(function (entry) {
        var c = (data.cats || []).find(function (x) { return x.id === entry[0]; });
        return {
          id: entry[0],
          name: c ? c.name : 'Other',
          emoji: c ? (c.emoji || '•') : '•',
          color: c ? safeColor(c.color) : '#8FA093',
          val: entry[1]
        };
      })
      .sort(function (a, b) { return b.val - a.val; })
      .slice(0, 5);
    var catSum = catRows.reduce(function (s, x) { return s + x.val; }, 0) || 1;

    var overallBudget = (data.budgets || []).find(function (b) { return b.month === m && !b.cat; });
    var goal = (data.goals || [])[0];
    var goalPct = goal ? Math.round(Math.min(100, (Number(goal.saved) || 0) / (Number(goal.target) || 1) * 100)) : 0;
    var budPct = overallBudget ? Math.round(Math.min(999, exp / (Number(overallBudget.limit) || 1) * 100)) : 0;

    // Extract original chart & accounts & recent sections to preserve full functionality
    var dueBanner = $('.banner.due', root);
    var acctStrip = $('.acct-strip', root);
    var splitCharts = $('.split-main', root);
    var chartSec = splitCharts ? splitCharts.previousElementSibling : null;
    var recentList = $('.open-list', root);

    var chipsHtml = accounts.slice(0, 4).map(function (a) {
      var b = acctBalance(a);
      var lbl = (a.name || a.bank || 'Acct').slice(0, 12);
      return '<button type="button" class="m-mini-card" data-log="' + esc(a.id) + '" style="--mc:' + safeColor(a.color) + '">' +
        '<span class="m-mc-dot"></span>' +
        '<span class="m-mc-name">' + esc(lbl) + '</span>' +
        '<span class="m-mc-bal tabular">' + (b < 0 ? '−' : '') + esc((data.prefs && data.prefs.symbol) || '₹') + formatShort(Math.abs(b)) + '</span>' +
      '</button>';
    }).join('');

    var dotsCount = Math.min(4, Math.max(1, accounts.length));
    var dotsHtml = accounts.length > 1
      ? '<div class="m-dots" aria-hidden="true">' + Array.from({ length: dotsCount }).map(function (_, i) {
          return '<i class="' + (i === 0 ? 'on' : '') + '"></i>';
        }).join('') + '</div>'
      : '';

    var segBarHtml = catRows.length
      ? '<div class="m-seg-bar" role="img" aria-label="Monthly spending by category">' +
          catRows.map(function (c) {
            return '<i style="width:' + Math.max(6, (c.val / catSum) * 100).toFixed(1) + '%;background:' + c.color + '"></i>';
          }).join('') +
        '</div>'
      : '<div class="m-seg-bar empty"><i></i></div>';

    var dotsClusterHtml = catRows.length
      ? '<div class="m-cat-cluster">' + catRows.slice(0, 4).map(function (c) {
          return '<span class="m-cat-orb" style="background:' + c.color + '2e;border-color:' + c.color + '66">' + esc(c.emoji) + '</span>';
        }).join('') + '</div>'
      : '<div class="m-cat-cluster"><span class="m-cat-orb empty">' + (goal ? '🎯' : '✨') + '</span></div>';

    var rightTileHtml = goal
      ? '<button class="m-bento-tile" data-mv="goals">' +
          '<div class="m-bento-title">Savings goal</div>' +
          '<div class="m-bento-val tabular save">' + WS.money(goal.saved) + '</div>' +
          '<div class="m-bento-sub">' + goalPct + '% of ' + esc(goal.name) + '</div>' +
          '<div class="m-mini-track"><i style="width:' + Math.min(100, goalPct) + '%;background:var(--savings)"></i></div>' +
        '</button>'
      : '<button class="m-bento-tile" data-mv="bud">' +
          '<div class="m-bento-title">' + (overallBudget ? 'Budget' : 'Top categories') + '</div>' +
          '<div class="m-bento-val tabular">' + (overallBudget ? budPct + '% used' : (catRows.length ? catRows.length + ' active' : 'Set limit')) + '</div>' +
          '<div class="m-bento-sub">' + (overallBudget ? 'of ' + WS.money(overallBudget.limit) : 'This month') + '</div>' +
          dotsClusterHtml +
        '</button>';

    var homeWrap = document.createElement('div');
    homeWrap.className = 'm-home-wrap';
    homeWrap.innerHTML =
      '<form class="m-search-pill" id="m-home-search" role="search">' +
        ICON.search +
        '<input type="search" id="m-home-q" placeholder="Search notes, accounts, amounts…" aria-label="Search transactions">' +
      '</form>' +
      (dueBanner ? dueBanner.outerHTML : '') +
      '<section class="m-vault">' +
        CONTOUR_SVG +
        '<div class="m-vault-inner">' +
          '<div class="m-vault-head">' +
            '<div class="m-vault-cur">' + esc((data.prefs && data.prefs.symbol) || '₹') + '</div>' +
            '<div>' +
              '<div class="m-vault-bal tabular">' + (total < 0 ? '−' : '') + formatNum(Math.abs(total)) + '</div>' +
              '<div class="m-vault-sub">Available balance · ' + accounts.length + ' account' + (accounts.length === 1 ? '' : 's') + '</div>' +
            '</div>' +
          '</div>' +
          (chipsHtml ? '<div class="m-mini-cards">' + chipsHtml + '</div>' : '') +
          '<div class="m-vault-acts">' +
            '<button type="button" class="m-pill-pri" data-m-add="expense">' + ICON.plusCircle + '<span>Add entry</span></button>' +
            '<button type="button" class="m-pill-sec" data-m-add="transfer">' + ICON.swap + '<span>Transfer</span></button>' +
          '</div>' +
        '</div>' +
      '</section>' +
      dotsHtml +
      '<button type="button" class="m-open-acct" id="m-new-acct">' + ICON.plusCircle + '<span>Open a new account</span></button>' +

      '<div class="m-sec-label">Overview</div>' +
      '<div class="m-bento">' +
        '<button class="m-bento-tile" data-mv="insights">' +
          '<div class="m-bento-title">Spendings</div>' +
          '<div class="m-bento-val tabular">' + WS.money(exp) + '</div>' +
          '<div class="m-bento-sub">spent this month</div>' +
          segBarHtml +
        '</button>' +
        rightTileHtml +
      '</div>' +

      '<div class="m-pulse">' +
        '<div class="m-pulse-item"><span>Income</span><b class="tabular up">+' + WS.money(inc) + '</b></div>' +
        '<div class="m-pulse-item"><span>Expenses</span><b class="tabular down">−' + WS.money(exp) + '</b></div>' +
        '<div class="m-pulse-item"><span>Saved</span><b class="tabular ' + (net >= 0 ? 'save' : 'down') + '">' + (net >= 0 ? '+' : '−') + WS.money(Math.abs(net)) + '</b></div>' +
        '<div class="m-pulse-item"><span>Rate</span><b class="tabular">' + (rate != null ? rate + '%' : '—') + '</b></div>' +
      '</div>' +

      '<div class="m-sec-row"><h2>Recent activity</h2><button class="link" data-v="tx">See all ›</button></div>' +
      '<div class="m-recent-host"></div>' +

      '<details class="m-expand">' +
        '<summary><span>Cash flow &amp; spending chart</span>' + ICON.chevD + '</summary>' +
        '<div class="m-expand-body m-charts-host"></div>' +
      '</details>' +

      '<details class="m-expand">' +
        '<summary><span>All accounts (' + accounts.length + ')</span>' + ICON.chevD + '</summary>' +
        '<div class="m-expand-body m-accts-host"></div>' +
      '</details>';

    var recentHost = $('.m-recent-host', homeWrap);
    if (recentList) {
      // Keep the home feed calm: at most 5 rows on mobile
      var rows = $$('.tx-row', recentList);
      rows.slice(5).forEach(function (r) { r.remove(); });
      recentHost.appendChild(recentList);
    }

    var chartsHost = $('.m-charts-host', homeWrap);
    if (chartSec) chartsHost.appendChild(chartSec);
    if (splitCharts) chartsHost.appendChild(splitCharts);

    var acctsHost = $('.m-accts-host', homeWrap);
    if (acctStrip) acctsHost.appendChild(acctStrip);

    // Keep Home header crisp and clean by replacing inner content
    root.innerHTML = '';
    root.appendChild(homeWrap);

    var searchForm = $('#m-home-search', homeWrap);
    if (searchForm) {
      searchForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = ($('#m-home-q') && $('#m-home-q').value || '').trim();
        P.haptic('light');
        if (typeof WS.searchTx === 'function') WS.searchTx(q);
        else WS.go('tx');
      });
    }
    var newAcct = $('#m-new-acct', homeWrap);
    if (newAcct) {
      newAcct.addEventListener('click', function () {
        P.haptic('light');
        if (typeof WS.newAccount === 'function') WS.newAccount();
        else WS.go('acc');
      });
    }
  }

  function formatNum(v) {
    var loc = (WS.data.prefs && WS.data.prefs.locale) || 'en-IN';
    try { return new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v); }
    catch (e) { return v.toFixed(2); }
  }

  function formatShort(v) {
    if (v >= 1e7) return (v / 1e7).toFixed(1) + 'Cr';
    if (v >= 1e5) return (v / 1e5).toFixed(1) + 'L';
    if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e4 ? 0 : 1) + 'k';
    return String(Math.round(v));
  }

  /* the transaction filters' two date fields are blank until touched, so give
     each one a caption the phone user can read */
  function labelDateFilters() {
    $$('#app .filters-row input[type=date]').forEach(function (inp) {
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
  var PREF_WIDGET_FIGURES = 'androidWidgetFigures';

  function settingOn(key) { return !!(WS.data.prefs && WS.data.prefs[key]); }
  function setSetting(key, value) { WS.data.prefs[key] = value; WS.save(); }

  function computeWidgetPayload() {
    var show = settingOn(PREF_WIDGET_FIGURES);
    if (!show) return { showFigures: false };
    var data = WS.data || {};
    var C = window.Calc;
    var fmt = typeof WS.money === 'function' ? WS.money : function (n) { return String(Math.round(Number(n) || 0)); };
    var today = typeof WS.today === 'function' ? WS.today() : new Date().toISOString().slice(0, 10);
    var ym = today.slice(0, 7);

    var accounts = Array.isArray(data.accounts) ? data.accounts : [];
    var txs = Array.isArray(data.tx) ? data.tx : [];
    var totalBal = (C && typeof C.totalBalance === 'function') ? C.totalBalance(accounts, txs) : 0;
    var monthT = (C && typeof C.monthlyTotals === 'function') ? C.monthlyTotals(txs, ym) : { income: 0, expense: 0 };
    var spentByCat = (C && typeof C.spendingByCategory === 'function') ? C.spendingByCategory(txs, ym) : {};
    var monthBudgets = Array.isArray(data.budgets) ? data.budgets.filter(function (b) { return b && b.month === ym; }) : [];
    var overallBudget = monthBudgets.find(function (b) { return !b.cat; });
    var catBudgets = monthBudgets.filter(function (b) { return !!b.cat; });
    var budgetCap = 0;
    var budgetSpent = 0;
    if (overallBudget && Number(overallBudget.limit) > 0) {
      budgetCap = Number(overallBudget.limit) || 0;
      budgetSpent = Object.keys(spentByCat).reduce(function (s, k) { return s + (Number(spentByCat[k]) || 0); }, 0);
    } else if (catBudgets.length) {
      catBudgets.forEach(function (b) {
        budgetCap += Math.max(0, Number(b.limit) || 0);
        budgetSpent += Number(spentByCat[b.cat]) || 0;
      });
    }
    var remain = budgetCap > 0 ? Math.max(0, budgetCap - budgetSpent) : 0;
    var pct = budgetCap > 0 ? Math.max(0, Math.min(100, Math.round((budgetSpent / budgetCap) * 100))) : 0;
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, '0');
    var mm = String(now.getMinutes()).padStart(2, '0');

    return {
      showFigures: true,
      balanceText: fmt(totalBal),
      monthSpendText: fmt(Number(monthT.expense) || 0),
      budgetRemainText: budgetCap > 0 ? fmt(remain) : 'No budget',
      budgetPct: pct,
      updatedAt: hh + ':' + mm
    };
  }

  var widgetTimer = null;
  function syncWidgetSummary(immediate) {
    if (!P.widget || !P.widget.update) return;
    if (widgetTimer) clearTimeout(widgetTimer);
    var run = function () {
      try { P.widget.update(computeWidgetPayload()); } catch (e) {}
    };
    if (immediate) run();
    else widgetTimer = setTimeout(run, 400);
  }

  async function toggleWidgetFigures(on) {
    setSetting(PREF_WIDGET_FIGURES, !!on);
    syncWidgetSummary(true);
    P.toast(on
      ? 'Home widget can now show your balance, monthly spend, and remaining budget.'
      : 'Home widget figures hidden and cleared from widget storage.');
    return true;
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
    if (P.setSecureScreen) P.setSecureScreen(!!on);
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
    return read.ok ? read : null;
  }

  async function restoreFromSnapshot(name, text) {
    if (!formatCounts(text)) { P.toast('That device copy is not readable. Nothing was changed.', 'error'); return; }
    WS.importJSON(text, name);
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
    var card = document.createElement('section');
    card.className = 'setting-section';
    var hp = (window.WSStorage && typeof window.WSStorage.storageHealth === 'function')
      ? window.WSStorage.storageHealth(localStorage, WS.data)
      : { primaryBytes: 0, snapBytes: 0, usagePct: 0, txCount: (WS.data && WS.data.tx ? WS.data.tx.length : 0), idbAvailable: false, recommendIndexedDB: false };
    var snaps = (window.WSStorage && typeof window.WSStorage.readSnapshots === 'function')
      ? window.WSStorage.readSnapshots(localStorage)
      : [];
    var maxSnaps = (window.WSStorage && window.WSStorage.MAX_SNAPSHOTS) || 7;
    var autoLock = Math.max(1, Number((WS.data && WS.data.prefs && WS.data.prefs.autoLockMinutes) || 5));
    card.innerHTML =
      '<h3>Backups &amp; privacy</h3>' +
      '<div class="m-data">' +
        '<div class="m-row"><div class="txt"><b>Storage health</b><span>' + (hp.primaryBytes / 1024).toFixed(1) + ' KB ledger · ' + (hp.snapBytes / 1024).toFixed(1) + ' KB snapshots (' + hp.usagePct + '% of ~5 MB) · ' + snaps.length + '/' + maxSnaps + ' verified</span></div>' +
          '<span class="pill ' + (hp.recommendIndexedDB ? 'warn' : 'up') + '" style="flex-shrink:0">' + (hp.idbAvailable ? 'IDB mirror' : 'Local-only') + '</span></div>' +
        '<div class="m-row"><div class="txt"><b>Backup file (JSON)</b><span>Full copy shared to Drive, Files or anywhere else</span></div><button class="pri" id="m-backup">Export</button></div>' +
        '<div class="m-row"><div class="txt"><b>Encrypted backup</b><span>AES-GCM-256 (PBKDF2-SHA256) passphrase-locked JSON</span></div><button data-backup-enc>Encrypt</button></div>' +
        '<div class="m-row"><div class="txt"><b>Restore from a backup file</b><span>Opens preview &amp; merges safely; auto-detects encrypted files</span></div><button id="m-restore-file">Import</button></div>' +
        '<div class="m-row"><div class="txt"><b>Snapshot history</b><span>' + snaps.length + '/' + maxSnaps + ' checksummed local snapshots on this device</span></div><button data-snap-history>View</button></div>' +
        '<div class="m-row"><div class="txt"><b>Manual snapshot</b><span>Save a verified local restore point right now</span></div><button data-snap-now>Save</button></div>' +
        '<div class="m-row"><div class="txt"><b>Transactions (CSV)</b><span>Spreadsheet-ready export &amp; import</span></div><div style="display:flex;gap:6px"><button id="m-csv">Export</button><button data-importcsv>Import</button></div></div>' +
        '<div class="m-row"><div class="txt"><b>Auto-lock inactivity</b><span>Locks via Android biometric/PIN when idle</span></div>' +
          '<select id="m-autolock" data-setting="autoLockMinutes" aria-label="Auto-lock inactivity timeout" style="width:auto;min-width:96px">' +
            [1, 5, 15].map(function (m) { return '<option value="' + m + '"' + (autoLock === m ? ' selected' : '') + '>' + m + ' min</option>'; }).join('') +
          '</select></div>' +
      '</div>' +
      '<div class="m-note">Atomic writes protect against interrupted saves. Exported encrypted backups use AES-GCM-256 separately from the unencrypted active in-app ledger. Forgotten passphrases cannot be recovered.</div>' +
      '<div class="sec" style="margin:12px 0 4px"><h2>On this device</h2></div>' +
      '<div id="m-device-copies"></div>' +
      '<div class="m-note">WiseSpend keeps up to ' + maxSnaps + ' rotating checksummed copies on this phone. Automatic OS cloud backup is disabled so unencrypted financial data never leaves this device silently.</div>' +
      '<div class="sec" style="margin:12px 0 4px"><h2>Android</h2></div>' +
      (native ? (
        '<div class="m-data">' +
        '<label class="m-switch"><span class="txt"><b>App lock</b><span>Require fingerprint, face or PIN on open (hides app-switcher preview)</span></span>' +
          '<input type="checkbox" id="m-lock"' + (settingOn(PREF_LOCK) ? ' checked' : '') + '></label>' +
        '<label class="m-switch"><span class="txt"><b>Bill reminders</b><span>Morning notification with Review &amp; Snooze actions</span></span>' +
          '<input type="checkbox" id="m-remind"' + (settingOn(PREF_REMINDERS) ? ' checked' : '') + '></label>' +
        '<label class="m-switch"><span class="txt"><b>Show figures on widget</b><span>Opt-in only — off by default so balances stay masked on your home screen</span></span>' +
          '<input type="checkbox" id="m-widget-figures"' + (settingOn(PREF_WIDGET_FIGURES) ? ' checked' : '') + '></label>' +
        '</div>'
      ) : '<div class="m-note">App lock, bill reminders, launcher shortcuts, and the privacy-gated home-screen widget are active inside the Android app. Sensitive screens are hidden in the app switcher when App lock is enabled.</div>') +
      '<div class="m-note">WiseSpend v' + esc(WS.version) + ' · Android ' + (native ? 'app' : 'web') + ' · schema v2 compatible · zero tracking</div>';
    return card;
  }

  function injectSettings() {
    if (!isMobile) return;
    var app = $('#app');
    if (!app) return;
    var dataSec = $('[data-section="data"]', app);
    var shortcutSec = $('[data-section="shortcuts"]', app);
    var tools = dataToolsCard();
    if (dataSec) {
      dataSec.replaceWith(tools);
      if (shortcutSec) shortcutSec.style.display = 'none';
    } else {
      app.appendChild(tools);
    }

    var backup = $('#m-backup', tools);
    if (backup) backup.addEventListener('click', function () { WS.backupJSON(); P.hapticSuccess(); });
    var csv = $('#m-csv', tools);
    if (csv) csv.addEventListener('click', function () { WS.exportCSV(); P.hapticSuccess(); });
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
    var wf = $('#m-widget-figures', tools);
    if (wf) wf.addEventListener('change', async function () {
      var wanted = wf.checked;
      await toggleWidgetFigures(wanted);
      P.haptic('light');
    });
    renderDeviceBackups();
  }

  /* ------------------------------------------------------ sheet enhancement */
  function enhanceSheet() {
    if (!isMobile) return;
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
      var field = wrap.closest('.f');
      if (field) {
        field.style.gridColumn = '1 / -1';
        var oldLabel = field.querySelector('label');
        if (oldLabel) oldLabel.remove();
      }
    }
    // Style Save button & amount card tone to match selected transaction type
    var activeTab = $('.seg button.on[data-t]', sheet);
    if (activeTab) {
      var t = activeTab.dataset.t;
      var amountBox = $('.m-amount-wrap', sheet);
      if (amountBox) amountBox.dataset.txType = t;
      var saveBtn = $('button[data-save="tx"]', sheet);
      if (saveBtn && saveBtn.textContent === 'Save') {
        saveBtn.textContent = t === 'income' ? 'Save income' : t === 'transfer' ? 'Save transfer' : 'Save expense';
      }
    }
  }

  function syncBodyLock() {
    var modalIsOpen = $('#modal').classList.contains('open');
    var open = modalIsOpen || moreOpen();
    document.documentElement.classList.toggle('m-locked', open);
    document.body.classList.toggle('m-locked', open);
    document.body.classList.toggle('m-sheet-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  var modalObserver = new MutationObserver(function () {
    if ($('#modal').classList.contains('open')) enhanceSheet();
    syncBodyLock();
  });

  /* ---------------------------------------------- keyboard-aware viewport */
  function setupKeyboardAwareness() {
    var root = document.documentElement;
    if (window.visualViewport) {
      var syncVV = function () {
        if (!isMobile) { root.style.setProperty('--ws-kb', '0px'); return; }
        var diff = Math.max(0, Math.round(window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop));
        var kb = diff > 90 ? diff : 0;
        root.style.setProperty('--ws-kb', kb + 'px');
        document.body.classList.toggle('m-kb-open', kb > 0);
      };
      window.visualViewport.addEventListener('resize', syncVV);
      window.visualViewport.addEventListener('scroll', syncVV);
    }
    if (P.keyboard) {
      P.keyboard.show(function (info) {
        var h = (info && info.keyboardHeight) || 0;
        if (h > 0) {
          root.style.setProperty('--ws-kb', h + 'px');
          document.body.classList.add('m-kb-open');
        }
      });
      P.keyboard.hide(function () {
        root.style.setProperty('--ws-kb', '0px');
        document.body.classList.remove('m-kb-open');
      });
    }
  }

  /* --------------------------------------------------- scroll-aware pill FAB */
  function setupScrollFab() {
    var lastY = window.scrollY || 0;
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!isMobile || ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        var y = window.scrollY || 0;
        var fab = $('#m-fab');
        if (fab) {
          if (y > 90 && y > lastY + 8) fab.classList.add('compact');
          else if (y < lastY - 8 || y <= 40) fab.classList.remove('compact');
        }
        lastY = y;
        ticking = false;
      });
    }, { passive: true });
  }

  /* ------------------------------------------------------- app lock prompt */
  var locked = false;
  var pendingShortcut = '';
  var idleTimer = null;

  function resetIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer);
    if (!settingOn(PREF_LOCK) || locked) return;
    var mins = Number((WS.data && WS.data.prefs && WS.data.prefs.autoLockMinutes) || 5);
    if (!(mins > 0 && isFinite(mins))) return;
    idleTimer = setTimeout(function () {
      if (settingOn(PREF_LOCK) && !locked) promptUnlock();
    }, mins * 60 * 1000);
  }

  function handleShortcutAction(action) {
    var a = String(action || '').trim();
    if (!a) return;
    if (locked || (settingOn(PREF_LOCK) && $('#ws-lock'))) {
      pendingShortcut = a;
      return;
    }
    closeMore();
    if (a === 'add_expense') { WS.addTransaction('expense'); P.haptic('medium'); }
    else if (a === 'add_income') { WS.addTransaction('income'); P.haptic('medium'); }
    else if (a === 'view_accounts') { WS.go('acc'); P.haptic('light'); }
    else if (a === 'scan_receipt') {
      WS.go('tx');
      setTimeout(function () {
        var btn = document.querySelector('[data-scan-receipt]');
        if (btn) btn.click();
        else WS.addTransaction('expense');
      }, 120);
    }
  }

  async function promptUnlock() {
    if (locked || !settingOn(PREF_LOCK)) return;
    locked = true;
    var overlay = document.createElement('div');
    overlay.id = 'ws-lock';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:var(--bg,#101311);text-align:center;padding:24px';
    overlay.innerHTML =
      '<div><div style="width:60px;height:60px;border-radius:18px;margin:0 auto 18px;display:grid;place-items:center;' +
      'background:linear-gradient(145deg,#A7E5B5,#E5B967);color:#0E1711;font:700 26px/1 \'Space Grotesk\',system-ui">W</div>' +
      '<div style="font-family:\'Space Grotesk\',system-ui;font-size:19px;font-weight:600;color:var(--text,#E7EFE8)">WiseSpend is locked</div>' +
      '<div style="font-size:13px;color:var(--muted,#8FA093);margin-top:6px">Unlock with your fingerprint, face or PIN</div>' +
      '<button id="ws-unlock" style="margin-top:22px;padding:13px 28px;border-radius:999px;background:var(--accent,#A7E5B5);color:var(--accent-ink,#0E1711);' +
      'font-weight:600;font-size:14px;border:0">Unlock</button></div>';
    document.body.appendChild(overlay);
    var attempt = async function () {
      var res = await P.authenticate('Your records stay on this device');
      if (res.ok) {
        overlay.remove();
        locked = false;
        resetIdleTimer();
        if (pendingShortcut) {
          var next = pendingShortcut;
          pendingShortcut = '';
          setTimeout(function () { handleShortcutAction(next); }, 80);
        }
      }
      else if (res.reason) P.toast('Could not unlock: ' + res.reason, 'error');
    };
    $('#ws-unlock', overlay).addEventListener('click', attempt);
    attempt();
  }

  /* --------------------------------------------------------------- events */
  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-mv]');
    if (nav) {
      closeMore();
      WS.go(nav.dataset.mv);
      P.haptic('light');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    var quickAdd = e.target.closest('[data-m-add]');
    if (quickAdd) {
      WS.addTransaction(quickAdd.dataset.mAdd);
      P.haptic('medium');
      return;
    }
    if (e.target.closest('#m-fab')) {
      WS.addTransaction('expense');
      P.haptic('medium');
      return;
    }
    if (e.target.closest('#m-more')) { openMore(); return; }
    if (e.target.closest('[data-m-close]')) { closeMore(); return; }
    if (e.target.closest('#m-theme')) {
      var next = resolvedTheme() === 'light' ? 'dark' : 'light';
      WS.data.prefs.theme = next;
      WS.save(); WS.applyPrefs();
      P.setThemeChrome(next);
      syncChromeState();
      P.haptic('light');
      return;
    }
    if (e.target.closest('[data-chartmode]') || e.target.closest('.seg button[data-t]')) {
      P.haptic('light');
    }
  });

  /* ------------------------------------------------------------ boot + wire */
  function wire() {
    document.addEventListener('wisespend:render', function () {
      syncChromeState();
      if (isMobile) {
        if (WS.view === 'home') buildMobileHome();
        labelDateFilters();
        if (WS.view === 'settings') injectSettings();
      }
      syncBodyLock();
    });

    document.addEventListener('wisespend:save', function (e) {
      P.mirror(JSON.stringify(WS.data));
      syncWidgetSummary(false);
      if (e.detail && e.detail.problem) {
        P.toast('Saved to the device copy, but the in-app store could not be written (' + e.detail.problem + '). Your records are safe.', 'error');
      }
    });

    document.addEventListener('change', function (e) {
      if (e.target.dataset && e.target.dataset.setting === 'theme') {
        P.setThemeChrome(resolvedTheme());
        syncChromeState();
      }
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-set-theme]')) {
        setTimeout(function () {
          P.setThemeChrome(resolvedTheme());
          syncChromeState();
        }, 0);
      }
    });

    // keep the focused field above the keyboard inside the sheet
    document.addEventListener('focusin', function (e) {
      var el = e.target;
      if (!isMobile || !el || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
      if (!el.closest('#modal')) return;
      setTimeout(function () {
        try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
      }, 260);
    });

    if (!native && narrow.addEventListener) {
      narrow.addEventListener('change', function (e) {
        isMobile = e.matches;
        document.body.classList.toggle('ws-mobile', e.matches);
        document.body.classList.toggle('ws-desktop-bundle', !e.matches);
        WS.render();
      });
    }

    // Android back: More sheet → Modal → non-Home view → Home → minimize/exit
    P.onBack(function () {
      if (moreOpen()) { closeMore(); return; }
      if ($('#modal').classList.contains('open')) { WS.close(); syncBodyLock(); return; }
      if (WS.view !== 'home') { WS.go('home'); window.scrollTo({ top: 0, behavior: 'auto' }); return; }
      if (P.minimizeApp) P.minimizeApp(); else P.exitApp();
    });

    // Privacy curtain hides financial figures in OS app-switcher when App Lock is enabled
    var curtain = null;
    function setPrivacyCurtain(show) {
      if (show && settingOn(PREF_LOCK)) {
        if (!curtain) {
          curtain = document.createElement('div');
          curtain.id = 'ws-privacy-curtain';
          curtain.style.cssText = 'position:fixed;inset:0;z-index:79;background:var(--bg,#101311);backdrop-filter:blur(20px);display:grid;place-items:center;color:var(--muted,#8FA093);font-size:13px';
          curtain.textContent = 'WiseSpend — hidden for privacy';
          document.body.appendChild(curtain);
        }
      } else if (curtain) {
        curtain.remove();
        curtain = null;
      }
    }

    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, resetIdleTimer, { passive: true });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) setPrivacyCurtain(true);
      else { setPrivacyCurtain(false); resetIdleTimer(); }
    });

    if (P.onAppState) {
      P.onAppState(function (active) {
        if (!active) { setPrivacyCurtain(true); return; }
        setPrivacyCurtain(false);
        if (settingOn(PREF_LOCK) && !locked) promptUnlock();
        else resetIdleTimer();
      });
    }

    // Handle local bill notification action buttons (Review / Snooze 1 day)
    if (P.onNotificationAction) {
      P.onNotificationAction(function (ev) {
        var actionId = (ev && ev.actionId) || 'tap';
        var extra = (ev && ev.notification && ev.notification.extra) || null;
        if (actionId === 'snooze_bill') {
          if (P.snoozeBillReminder) {
            P.snoozeBillReminder(extra).then(function (ok) {
              if (ok) P.toast('Reminder snoozed for 1 day.');
            });
          }
          return;
        }
        // 'review' or notification body tap opens Recurring view safely
        WS.go('rec');
        P.haptic('light');
      });
    }

    // Handle Android launcher shortcuts & home-screen widget quick-add button
    if (P.widget && P.widget.onShortcutAction) {
      P.widget.onShortcutAction(function (action) {
        handleShortcutAction(action);
      });
    }

    attachSheetDrag('#m-more-sheet', '.panel-sheet', closeMore);
    attachSheetDrag('#modal', '.sheet', function () { WS.close(); syncBodyLock(); });
    setupKeyboardAwareness();
    setupScrollFab();

    P.setThemeChrome(resolvedTheme());
    if (P.setSecureScreen) P.setSecureScreen(settingOn(PREF_LOCK));
    if (P.has('filesystem')) P.mirror(JSON.stringify(WS.data), true);
    syncWidgetSummary(true);
    if (WS.bootNote) setTimeout(function () { P.toast(WS.bootNote); }, 700);

    syncChromeState();
    if (isMobile) {
      if (WS.view === 'home') buildMobileHome();
      if (WS.view === 'settings') injectSettings();
      labelDateFilters();
    }
    syncBodyLock();

    if (settingOn(PREF_LOCK) && native) promptUnlock();
    resetIdleTimer();

    if (P.widget && P.widget.consumePendingAction) {
      P.widget.consumePendingAction().then(function (action) {
        if (action) handleShortcutAction(action);
      });
    }

    P.hideSplash();
    P.bootOverlay();
  }

  buildChrome();
  modalObserver.observe($('#modal'), { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
  wire();
  document.title = 'WiseSpend';
})();
