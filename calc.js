(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Calc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function balance(account, transactions) {
    const txs = Array.isArray(transactions) ? transactions : [];
    const open = num(account && account.open);
    return txs.reduce(function (b, t) {
      const v = num(t && t.amount);
      if (!t) return b;
      if (t.type === 'income' && t.acc === (account && account.id)) return b + v;
      if (t.type === 'expense' && t.acc === (account && account.id)) return b - v;
      if (t.type === 'transfer') {
        if (t.acc === (account && account.id)) b -= v;
        if (t.to === (account && account.id)) b += v;
      }
      return b;
    }, open);
  }

  function totalBalance(accounts, transactions) {
    const accs = Array.isArray(accounts) ? accounts : [];
    return accs.reduce(function (s, a) {
      return s + balance(a, transactions);
    }, 0);
  }

  function monthlyTotals(transactions, month) {
    const txs = Array.isArray(transactions) ? transactions : [];
    const filtered = month ? txs.filter(function (t) { return String(t && t.date || '').startsWith(month); }) : txs;
    const income = filtered.filter(function (t) { return t && t.type === 'income'; }).reduce(function (s, t) { return s + num(t.amount); }, 0);
    const expense = filtered.filter(function (t) { return t && t.type === 'expense'; }).reduce(function (s, t) { return s + num(t.amount); }, 0);
    return { income: income, expense: expense, net: income - expense };
  }

  function spendingByCategory(transactions, month) {
    const txs = Array.isArray(transactions) ? transactions : [];
    const out = {};
    txs.forEach(function (t) {
      if (!t || t.type !== 'expense') return;
      if (month && !String(t.date || '').startsWith(month)) return;
      const key = t.cat || '';
      out[key] = (out[key] || 0) + num(t.amount);
    });
    return out;
  }

  function budgetProgress(limit, spent) {
    const l = num(limit);
    const s = num(spent);
    if (l <= 0) return { pct: 0, remaining: 0, over: false };
    const pct = Math.min(100, (s / l) * 100);
    return { pct: pct, remaining: Math.max(0, l - s), over: s > l };
  }

  function monthsBetween(from, to) {
    return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  }

  function goalProgress(goal, now) {
    const g = goal || {};
    const d = now instanceof Date && !isNaN(now.getTime()) ? now : new Date();
    const target = num(g.target);
    const saved = num(g.saved);
    const remaining = Math.max(0, target - saved);
    const parsedTarget = g.targetDate ? new Date(g.targetDate + 'T00:00') : d;
    const targetDate = !isNaN(parsedTarget.getTime()) ? parsedTarget : d;
    const monthsLeft = Math.max(1, monthsBetween(d, targetDate));
    // Share of the target that should be saved by now, measured from when the goal was set.
    const parsedStart = g.createdAt ? new Date(g.createdAt) : d;
    const start = !isNaN(parsedStart.getTime()) ? parsedStart : d;
    const total = Math.max(1, monthsBetween(start, targetDate));
    const elapsed = Math.min(total, Math.max(0, monthsBetween(start, d)));
    const expected = target * (elapsed / total);
    const pct = target > 0 ? Math.min(100, Math.max(0, (saved / target) * 100)) : 0;
    return {
      pct: Number.isFinite(pct) ? pct : 0,
      remaining: Number.isFinite(remaining) ? remaining : 0,
      monthsLeft: Number.isFinite(monthsLeft) ? monthsLeft : 1,
      required: Number.isFinite(remaining / monthsLeft) ? remaining / monthsLeft : 0,
      expected: Number.isFinite(expected) ? expected : 0,
      onTrack: saved + 0.005 >= (Number.isFinite(expected) ? expected : 0)
    };
  }

  // Amount a recurring item costs per month, whatever its own cadence.
  function recurringMonthly(item) {
    const v = num(item && item.amount);
    switch (item && item.freq) {
      case 'daily': return v * 30;
      case 'weekly': return (v * 52) / 12;
      case 'monthly': return v;
      case 'quarterly': return v / 3;
      case 'yearly': return v / 12;
      default: return 0;
    }
  }

  // Projected balance: current balance, plus the historical daily net over the
  // window, minus what savings goals call for.
  //
  // Recurring items are deliberately not added here. The daily averages are
  // built from transactions that already contain the recurring charges, so
  // adding the schedule on top would count those payments twice.
  function forecast(opts) {
    const o = opts || {};
    const days = num(o.days);
    const drift = (num(o.avgDailyIncome) - num(o.avgDailyExpense)) * days;
    const goals = num(o.goalMonthly) * (days / 30);
    return num(o.total) + drift - goals;
  }

  function netWorth(accounts, transactions, assets, liabilities, loans) {
    const totalAssets = (Array.isArray(assets) ? assets : []).reduce(function (s, a) { return s + num(a && a.value); }, 0) +
      totalBalance(accounts, transactions);
    const totalLiabilities = (Array.isArray(liabilities) ? liabilities : []).reduce(function (s, l) { return s + num(l && l.value); }, 0) +
      (Array.isArray(loans) ? loans : []).reduce(function (s, l) { return s + num(l && l.remaining); }, 0);
    return { assets: totalAssets, liabilities: totalLiabilities, net: totalAssets - totalLiabilities };
  }

  /* ----------------------------------------------------------------
     Backups
     Shared by the desktop import sheet and the Android restore screen,
     so a backup written on one platform is read the same way on the other.
     Everything here is additive: a restore never overwrites the ledger it
     is merged into, and never invents a record that fails validation.
     ---------------------------------------------------------------- */

  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var LIST_KEYS = ['budgets', 'goals', 'recurring', 'reminders', 'loans', 'assets', 'liabilities', 'fxRates'];
  var TYPES = { income: 1, expense: 1, transfer: 1 };

  function str(value, max) {
    return typeof value === 'string' ? value.slice(0, max || 200) : '';
  }

  function cleanAccount(a) {
    if (!a || typeof a !== 'object') return null;
    var id = str(a.id, 80);
    if (!id) return null;
    var out = {
      id: id,
      name: str(a.name, 60) || 'Account',
      bank: str(a.bank, 60) || 'Bank',
      type: str(a.type, 20) || 'other',
      open: num(a.open),
      color: str(a.color, 20) || '#79E2AF'
    };
    var cur = str(a.currency, 6).toUpperCase();
    if (/^[A-Z]{3}$/.test(cur)) out.currency = cur;
    return out;
  }

  function cleanCategory(c) {
    if (!c || typeof c !== 'object') return null;
    var id = str(c.id, 80);
    if (!id) return null;
    return {
      id: id,
      name: str(c.name, 60) || 'Category',
      emoji: str(c.emoji, 8) || '•',
      type: c.type === 'income' ? 'income' : 'expense',
      color: str(c.color, 20) || '#CDEF6E',
      essential: !!c.essential
    };
  }

  function isValidCalendarDate(date) {
    if (!DATE_RE.test(date)) return false;
    var parts = date.split('-');
    var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function cleanTx(t) {
    if (!t || typeof t !== 'object') return null;
    var id = str(t.id, 80);
    var type = String(t.type || '');
    var amount = num(t.amount);
    var date = str(t.date, 10);
    if (!id || !TYPES[type] || !(amount > 0) || !isValidCalendarDate(date)) return null;
    var out = {
      id: id,
      type: type,
      amount: amount,
      date: date,
      acc: str(t.acc, 80),
      to: type === 'transfer' ? str(t.to, 80) : '',
      cat: type === 'transfer' ? '' : str(t.cat, 80),
      note: str(t.note, 200)
    };
    var ref = str(t.recurringRef, 120);
    if (ref) out.recurringRef = ref;
    var origCur = str(t.origCurrency, 6).toUpperCase();
    var origAmt = num(t.origAmount);
    var fxR = num(t.fxRate);
    if (/^[A-Z]{3}$/.test(origCur) && origAmt > 0 && fxR > 0) {
      out.origCurrency = origCur;
      out.origAmount = origAmt;
      out.fxRate = fxR;
      var fxDt = str(t.fxUpdatedAt, 10);
      if (isValidCalendarDate(fxDt)) out.fxUpdatedAt = fxDt;
    }
    return out;
  }

  // A stable description of a transaction's content, used to notice the same
  // record arriving twice under two ids (a re-export, a restore on a second
  // device, the same backup imported again after a reinstall).
  function fingerprint(t) {
    return [t.date, t.type, num(t.amount).toFixed(2), str(t.acc, 80), str(t.to, 80), str(t.cat, 80), str(t.note, 200)].join('|');
  }

  // Reads a backup file's text. Returns { ok, error, data, counts, rejected }.
  // data is a fully normalised store fragment; rejected counts records that
  // failed validation (they are dropped, never added).
  function readBackup(text) {
    var parsed;
    try { parsed = typeof text === 'string' ? JSON.parse(text) : text; }
    catch (e) { return { ok: false, error: 'That file is not valid JSON.' }; }
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'That backup is empty.' };

    var source = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!Array.isArray(source.accounts) || !Array.isArray(source.tx)) {
      return { ok: false, error: 'That backup has no accounts or transactions — it is not a WiseSpend backup.' };
    }
    if (!Array.isArray(source.cats)) return { ok: false, error: 'That backup is incomplete: its categories are missing.' };

    var data = {
      accounts: [], cats: [], tx: [],
      prefs: source.prefs && typeof source.prefs === 'object' ? source.prefs : {}
    };
    var rejected = { accounts: 0, cats: 0, tx: 0 };

    source.accounts.forEach(function (a) { var c = cleanAccount(a); if (c) data.accounts.push(c); else rejected.accounts++; });
    source.cats.forEach(function (c) { var v = cleanCategory(c); if (v) data.cats.push(v); else rejected.cats++; });
    source.tx.forEach(function (t) { var v = cleanTx(t); if (v) data.tx.push(v); else rejected.tx++; });
    LIST_KEYS.forEach(function (key) {
      data[key] = Array.isArray(source[key]) ? source[key].filter(function (x) { return x && typeof x === 'object' && str(x.id, 80); }) : [];
    });

    if (!data.accounts.length && !data.tx.length) {
      return { ok: false, error: 'That backup contains no usable accounts or transactions.' };
    }

    return { ok: true, data: data, rejected: rejected, counts: {
      accounts: data.accounts.length, cats: data.cats.length, tx: data.tx.length
    } };
  }

  // Adds a validated backup to a store without touching what is already there.
  // Accounts, categories and every other list are matched by id; transactions
  // are matched by id *and* by content, so a restore cannot duplicate records.
  function mergeStores(current, incoming) {
    var base = current || {};
    var add = incoming || {};
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });
    ['accounts', 'cats', 'tx'].concat(LIST_KEYS).forEach(function (k) {
      out[k] = Array.isArray(base[k]) ? base[k].slice() : [];
    });

    var added = { accounts: 0, cats: 0, tx: 0, lists: 0 };
    var skipped = { accounts: 0, cats: 0, tx: 0, lists: 0 };

    var mergeById = function (key, items, bucket) {
      var seen = {};
      out[key].forEach(function (x) { if (x && x.id) seen[x.id] = true; });
      (items || []).forEach(function (x) {
        if (!x) return;
        if (x.id && seen[x.id]) { skipped[bucket]++; return; }
        if (x.id) seen[x.id] = true;
        out[key].push(Object.assign({}, x));
        added[bucket]++;
      });
    };

    mergeById('accounts', add.accounts, 'accounts');

    // Categories are matched by id and then by label. The default set is seeded
    // with fresh ids on every install, so a backup restored on a new phone (or a
    // second computer) would otherwise add a second "Food" and leave the restored
    // transactions pointing at the dead copy. Anything matched by label is
    // dropped and its id redirected to the category that is already here.
    var catAlias = {};
    var catIds = {};
    var catLabels = {};
    var label = function (c) {
      return c && c.name ? (String(c.name).trim().toLowerCase() + '|' + str(c.type, 20)) : '';
    };
    out.cats.forEach(function (c) {
      if (!c) return;
      if (c.id) catIds[c.id] = true;
      if (label(c)) catLabels[label(c)] = c.id;
    });
    (add.cats || []).forEach(function (c) {
      if (!c) return;
      var key = label(c);
      if ((c.id && catIds[c.id]) || (key && catLabels[key])) {
        skipped.cats++;
        if (c.id && key && catLabels[key] && catLabels[key] !== c.id) catAlias[c.id] = catLabels[key];
        return;
      }
      out.cats.push(Object.assign({}, c));
      added.cats++;
      if (c.id) catIds[c.id] = true;
      if (key && c.id) catLabels[key] = c.id;
    });

    // point restored rows at the category that is actually kept
    var remapCat = function (obj) {
      if (!obj) return obj;
      if (obj.cat && catAlias[obj.cat]) obj = Object.assign({}, obj, { cat: catAlias[obj.cat] });
      return obj;
    };

    var seenIds = {};
    var seenFp = {};
    out.tx.forEach(function (t) {
      if (!t) return;
      if (t.id) seenIds[t.id] = true;
      seenFp[fingerprint(t)] = true;
    });
    (add.tx || []).forEach(function (raw) {
      if (!raw) return;
      var t = remapCat(Object.assign({}, raw));
      var fp = fingerprint(t);
      if ((t.id && seenIds[t.id]) || seenFp[fp]) { skipped.tx++; return; }
      if (t.id) seenIds[t.id] = true;
      seenFp[fp] = true;
      out.tx.push(Object.assign({}, t));
      added.tx++;
    });

    LIST_KEYS.forEach(function (key) { mergeById(key, (add[key] || []).map(remapCat), 'lists'); });

    if (add.prefs && typeof add.prefs === 'object') {
      out.prefs = Object.assign({}, base.prefs || {});
      Object.keys(add.prefs).forEach(function (k) {
        var v = add.prefs[k];
        if (v === undefined || v === null) return;
        if (typeof v === 'object') return;
        out.prefs[k] = v;
      });
    }

    return { data: out, added: added, skipped: skipped };
  }

  // True when a parsed store is structurally usable. Used at boot to decide
  // whether the stored ledger can be opened at all or a snapshot is needed.
  function isStore(value) {
    return !!value && typeof value === 'object' &&
      Array.isArray(value.accounts) && Array.isArray(value.cats) && Array.isArray(value.tx);
  }

  return {
    balance: balance,
    totalBalance: totalBalance,
    monthlyTotals: monthlyTotals,
    spendingByCategory: spendingByCategory,
    budgetProgress: budgetProgress,
    goalProgress: goalProgress,
    recurringMonthly: recurringMonthly,
    forecast: forecast,
    netWorth: netWorth,
    isStore: isStore,
    fingerprint: fingerprint,
    readBackup: readBackup,
    mergeStores: mergeStores
  };
});