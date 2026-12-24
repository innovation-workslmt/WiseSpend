/* ============================================================================
 * WiseSpend 3.0 — Subscription & Bill Manager Engine
 *
 * Pure, offline, deterministic helpers for subscription renewal tracking,
 * monthly/annual cost totals, upcoming payment alerts, skip-once handling,
 * pause/resume status, explicit opt-in auto-posting, and duplicate-posting
 * protection across wisespend-v2.
 *
 * UMD export: works as `window.Subscriptions` in Electron / Capacitor WebView
 * and `require('./subscriptions.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Subscriptions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY_MS = 86400000;

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function round2(n) {
    return Math.round(num(n) * 100) / 100;
  }

  function parseISODate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim().slice(0, 10));
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function toISODate(dt) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function diffDays(fromStr, toStr) {
    const a = parseISODate(fromStr);
    const b = parseISODate(toStr);
    if (!a || !b) return null;
    const u1 = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const u2 = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((u2 - u1) / DAY_MS);
  }

  function addMonthsClamped(y, mZero, d, months) {
    const total = mZero + months;
    const ty = y + Math.floor(total / 12);
    const tm = ((total % 12) + 12) % 12;
    const lastDay = new Date(ty, tm + 1, 0).getDate();
    return new Date(ty, tm, Math.min(d, lastDay));
  }

  function advanceDate(dateStr, freq, interval) {
    if (!parseISODate(dateStr)) return dateStr;
    const step = Math.max(1, Math.floor(num(interval) || 1));
    const [y, mo, d] = String(dateStr).slice(0, 10).split('-').map(Number);
    switch (freq) {
      case 'daily': return toISODate(new Date(y, mo - 1, d + step));
      case 'weekly': return toISODate(new Date(y, mo - 1, d + 7 * step));
      case 'monthly': return toISODate(addMonthsClamped(y, mo - 1, d, step));
      case 'quarterly': return toISODate(addMonthsClamped(y, mo - 1, d, 3 * step));
      case 'yearly': return toISODate(addMonthsClamped(y, mo - 1, d, 12 * step));
      default: return dateStr;
    }
  }

  function monthlyAmount(item) {
    const v = Math.max(0, num(item && item.amount));
    const step = Math.max(1, Math.floor(num(item && item.interval) || 1));
    switch (item && item.freq) {
      case 'daily': return round2((v * 30) / step);
      case 'weekly': return round2((v * 52) / (12 * step));
      case 'monthly': return round2(v / step);
      case 'quarterly': return round2(v / (3 * step));
      case 'yearly': return round2(v / (12 * step));
      default: return 0;
    }
  }

  function occurrenceKey(id, dueDate) {
    return `${id}|${dueDate}`;
  }

  function isEnded(item) {
    if (!item) return true;
    if (item.paused) return false;
    if (item.endDate && parseISODate(item.endDate) && parseISODate(item.nextDate) && item.nextDate > item.endDate) return true;
    return item.active === false;
  }

  function isOccurrenceHandled(item, allTxs, dateStr) {
    const key = occurrenceKey(item.id, dateStr || item.nextDate);
    const posted = Array.isArray(item.postedKeys) ? item.postedKeys : [];
    const skipped = Array.isArray(item.skippedKeys) ? item.skippedKeys : [];
    if (posted.includes(key) || skipped.includes(key)) return true;
    if (Array.isArray(allTxs) && allTxs.some(t => t && t.recurringRef === key)) return true;
    return false;
  }

  /* ------------------------------------------------ 1. Renewal Status */
  function getRenewalStatus(item, today, defaultRemindDays) {
    if (!item) return { status: 'ended', daysUntil: null, alertWindow: 3 };
    if (item.paused) return { status: 'paused', daysUntil: null, alertWindow: 0 };
    if (isEnded(item)) return { status: 'ended', daysUntil: null, alertWindow: 0 };
    const days = diffDays(today, item.nextDate);
    const alertWindow = Math.max(0, Math.min(30, Number.isFinite(Number(item.remindDays)) ? Number(item.remindDays) : (defaultRemindDays != null ? defaultRemindDays : 3)));
    if (days == null) return { status: 'ended', daysUntil: null, alertWindow };
    if (days < 0) return { status: 'overdue', daysUntil: days, alertWindow };
    if (days === 0) return { status: 'today', daysUntil: 0, alertWindow };
    if (days <= alertWindow) return { status: 'soon', daysUntil: days, alertWindow };
    return { status: 'upcoming', daysUntil: days, alertWindow };
  }

  /* ------------------------------------------------ 2. Totals Summary */
  function computeTotals(items) {
    const list = Array.isArray(items) ? items : [];
    let subMonthly = 0;
    let billMonthly = 0;
    let incomeMonthly = 0;
    let activeSubs = 0;
    let activeBills = 0;
    let activeIncome = 0;
    let autoPostCount = 0;
    let pausedCount = 0;

    for (const r of list) {
      if (!r) continue;
      if (r.paused) { pausedCount += 1; continue; }
      if (r.active === false) continue;
      if (r.endDate && parseISODate(r.endDate) && parseISODate(r.nextDate) && r.nextDate > r.endDate) continue;
      if (r.autoPost === true) autoPostCount += 1;

      const mo = monthlyAmount(r);
      if (r.type === 'income') {
        incomeMonthly += mo;
        activeIncome += 1;
      } else {
        billMonthly += mo;
        activeBills += 1;
        if (r.sub) {
          subMonthly += mo;
          activeSubs += 1;
        }
      }
    }

    subMonthly = round2(subMonthly);
    billMonthly = round2(billMonthly);
    incomeMonthly = round2(incomeMonthly);

    return {
      subMonthly,
      subAnnual: round2(subMonthly * 12),
      billMonthly,
      billAnnual: round2(billMonthly * 12),
      incomeMonthly,
      incomeAnnual: round2(incomeMonthly * 12),
      activeSubs,
      activeBills,
      activeIncome,
      autoPostCount,
      pausedCount
    };
  }

  /* ------------------------------------------------ 3. Alerts & Due Lists */
  function getAlerts(items, allTxs, today, windowDays) {
    const win = Math.max(1, Math.min(60, num(windowDays) || 7));
    const due = [];
    const upcoming = [];

    for (const r of (Array.isArray(items) ? items : [])) {
      if (!r || r.paused || r.active === false || !parseISODate(r.nextDate)) continue;
      if (r.endDate && parseISODate(r.endDate) && r.nextDate > r.endDate) continue;
      if (isOccurrenceHandled(r, allTxs, r.nextDate)) continue;
      const meta = getRenewalStatus(r, today);
      if (meta.daysUntil == null) continue;
      if (meta.daysUntil <= 0) {
        due.push({ item: r, ...meta, monthlyEquiv: monthlyAmount(r) });
      } else if (meta.daysUntil <= Math.max(win, meta.alertWindow)) {
        upcoming.push({ item: r, ...meta, monthlyEquiv: monthlyAmount(r) });
      }
    }

    due.sort((a, b) => a.daysUntil - b.daysUntil);
    upcoming.sort((a, b) => a.daysUntil - b.daysUntil);
    return { due, upcoming, totalAlerts: due.length + upcoming.length };
  }

  /* ------------------------------------------------ 4. Opt-in Auto-Posting */
  function autoPostOptInDue(store, today, uidFn) {
    const s = store || {};
    const recurring = Array.isArray(s.recurring) ? s.recurring : [];
    const txs = Array.isArray(s.tx) ? s.tx : [];
    const mkId = typeof uidFn === 'function' ? uidFn : () => 'auto-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const posted = [];

    for (const r of recurring) {
      // STRICT OPT-IN: never auto-post unless r.autoPost === true
      if (!r || r.autoPost !== true || r.paused || r.active === false) continue;
      if (!parseISODate(r.nextDate)) continue;
      if (r.nextDate > today) continue;
      if (r.endDate && parseISODate(r.endDate) && r.nextDate > r.endDate) continue;
      const amt = num(r.amount);
      if (!(amt > 0)) continue;
      if (isOccurrenceHandled(r, txs, r.nextDate)) continue;

      const key = occurrenceKey(r.id, r.nextDate);
      const postedKeys = Array.isArray(r.postedKeys) ? r.postedKeys : [];
      const newTx = {
        id: mkId(),
        type: r.type === 'income' ? 'income' : 'expense',
        amount: amt,
        date: r.nextDate,
        acc: r.acc,
        to: '',
        cat: r.cat || '',
        note: r.note || r.name || 'Recurring payment',
        createdAt: Date.now(),
        recurringRef: key
      };
      txs.push(newTx);
      r.postedKeys = [...postedKeys, key];
      const next = advanceDate(r.nextDate, r.freq, r.interval);
      if (r.endDate && parseISODate(r.endDate) && next > r.endDate) {
        r.active = false;
      } else {
        r.nextDate = next;
      }
      posted.push({ id: r.id, name: r.name || r.note || 'Recurring', date: newTx.date, amount: amt, key });
    }

    return { postedCount: posted.length, posted };
  }

  /* ------------------------------------------------ 5. History Extraction */
  function extractHistory(items, allTxs, accounts) {
    const recMap = new Map();
    (Array.isArray(items) ? items : []).forEach(r => { if (r && r.id) recMap.set(r.id, r); });
    const accMap = new Map();
    (Array.isArray(accounts) ? accounts : []).forEach(a => { if (a && a.id) accMap.set(a.id, a); });

    const events = [];
    for (const t of (Array.isArray(allTxs) ? allTxs : [])) {
      if (!t || !t.recurringRef) continue;
      const [recId, dueDate] = String(t.recurringRef).split('|');
      const r = recMap.get(recId);
      const a = accMap.get(t.acc);
      events.push({
        kind: 'posted',
        txId: t.id || '',
        recurringId: recId || '',
        name: r ? (r.name || r.note || 'Recurring') : (t.note || 'Recurring'),
        type: t.type === 'income' ? 'income' : 'expense',
        amount: round2(num(t.amount)),
        date: String(t.date || dueDate || '').slice(0, 10),
        accountName: a ? a.name : '—',
        sub: !!(r && r.sub)
      });
    }

    for (const r of (Array.isArray(items) ? items : [])) {
      const skipped = Array.isArray(r && r.skippedKeys) ? r.skippedKeys : [];
      for (const k of skipped) {
        const [, dueDate] = String(k).split('|');
        events.push({
          kind: 'skipped',
          txId: '',
          recurringId: r.id,
          name: r.name || r.note || 'Recurring',
          type: r.type === 'income' ? 'income' : 'expense',
          amount: round2(num(r.amount)),
          date: dueDate || '',
          accountName: accMap.get(r.acc)?.name || '—',
          sub: !!r.sub
        });
      }
    }

    events.sort((a, b) => b.date.localeCompare(a.date));
    return events;
  }

  /* ------------------------------------------------ Public Summary Builder */
  function analyze(store, options) {
    const opts = options || {};
    const s = store || {};
    const recurring = Array.isArray(s.recurring) ? s.recurring : [];
    const txs = Array.isArray(s.tx) ? s.tx : [];
    const accounts = Array.isArray(s.accounts) ? s.accounts : [];
    const today = opts.today || toISODate(new Date());
    const totals = computeTotals(recurring);
    const alerts = getAlerts(recurring, txs, today, opts.alertWindowDays || 7);
    const history = extractHistory(recurring, txs, accounts);

    const schedules = recurring.map(r => ({
      item: r,
      renewal: getRenewalStatus(r, today),
      monthlyEquiv: monthlyAmount(r),
      annualEquiv: round2(monthlyAmount(r) * 12),
      postedCount: Array.isArray(r.postedKeys) ? r.postedKeys.length : 0,
      skippedCount: Array.isArray(r.skippedKeys) ? r.skippedKeys.length : 0
    }));

    return { today, totals, alerts, schedules, history };
  }

  return {
    analyze,
    computeTotals,
    getRenewalStatus,
    getAlerts,
    advanceDate,
    monthlyAmount,
    occurrenceKey,
    isOccurrenceHandled,
    autoPostOptInDue,
    extractHistory
  };
});
