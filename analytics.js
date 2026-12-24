/* ============================================================================
 * WiseSpend 3.0 — Advanced Analytics Engine
 *
 * Pure, offline, deterministic financial reporting over the existing
 * wisespend-v2 schema. Never mutates user data, never introduces cloud calls,
 * and strictly excludes transfers from income/expense totals (while tracking
 * transfers accurately inside per-account performance).
 *
 * UMD export: works as `window.Analytics` in Electron / Capacitor WebView
 * and `require('./analytics.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Analytics = api;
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

  function dateKey(dt) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function monthKey(dt) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  }

  function addDays(dt, days) {
    return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + days);
  }

  function diffDaysInclusive(startDt, endDt) {
    const utc1 = Date.UTC(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
    const utc2 = Date.UTC(endDt.getFullYear(), endDt.getMonth(), endDt.getDate());
    return Math.floor((utc2 - utc1) / DAY_MS) + 1;
  }

  function normalizeMerchant(raw) {
    const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) return '';
    return cleaned.toLowerCase().replace(/[^a-z0-9\s&'.-]/g, '').replace(/\s+/g, ' ').trim();
  }

  function shortDateLabel(dt) {
    return `${dt.getDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][dt.getMonth()]}`;
  }

  function shortMonthLabel(dt) {
    return `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][dt.getMonth()]} ${String(dt.getFullYear()).slice(2)}`;
  }

  function fullMonthLabel(dt) {
    return `${['January','February','March','April','May','June','July','August','September','October','November','December'][dt.getMonth()]} ${dt.getFullYear()}`;
  }

  /* ------------------------------------------------ 1. Date Range Resolution */
  function resolveRange(period, options) {
    const opts = options || {};
    const nowDt = opts.now instanceof Date
      ? new Date(opts.now.getFullYear(), opts.now.getMonth(), opts.now.getDate())
      : (parseISODate(opts.now) || new Date());
    const anchor = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate());
    const mode = ['week', 'month', 'quarter', 'year', 'custom'].includes(period) ? period : 'month';

    let startDt, endDt, label;
    if (mode === 'week') {
      // Monday-start calendar week containing anchor
      const dow = anchor.getDay();
      const offsetToMon = dow === 0 ? -6 : 1 - dow;
      startDt = addDays(anchor, offsetToMon);
      endDt = addDays(startDt, 6);
      label = `Week of ${shortDateLabel(startDt)}`;
    } else if (mode === 'month') {
      startDt = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      endDt = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
      label = fullMonthLabel(startDt);
    } else if (mode === 'quarter') {
      const q = Math.floor(anchor.getMonth() / 3);
      startDt = new Date(anchor.getFullYear(), q * 3, 1);
      endDt = new Date(anchor.getFullYear(), q * 3 + 3, 0);
      label = `Q${q + 1} ${anchor.getFullYear()}`;
    } else if (mode === 'year') {
      startDt = new Date(anchor.getFullYear(), 0, 1);
      endDt = new Date(anchor.getFullYear(), 11, 31);
      label = `${anchor.getFullYear()}`;
    } else {
      const f = parseISODate(opts.from);
      const t = parseISODate(opts.to);
      if (!f || !t) {
        return { ok: false, error: 'Enter valid start and end dates for a custom report.', period: 'custom' };
      }
      if (f.getTime() > t.getTime()) {
        return { ok: false, error: 'Start date cannot be after end date.', period: 'custom' };
      }
      startDt = f;
      endDt = t;
      label = `${shortDateLabel(startDt)} – ${shortDateLabel(endDt)}`;
    }

    const days = Math.max(1, diffDaysInclusive(startDt, endDt));
    const prevEndDt = addDays(startDt, -1);
    const prevStartDt = addDays(prevEndDt, -(days - 1));

    return {
      ok: true,
      period: mode,
      label,
      from: dateKey(startDt),
      to: dateKey(endDt),
      days,
      previousFrom: dateKey(prevStartDt),
      previousTo: dateKey(prevEndDt),
      startDt,
      endDt,
      prevStartDt,
      prevEndDt,
      anchorKey: dateKey(anchor)
    };
  }

  /* ------------------------------------------------ 2. Filter Helpers */
  function inRange(tx, from, to) {
    if (!tx || !tx.date) return false;
    const d = String(tx.date).slice(0, 10);
    return d >= from && d <= to && !!parseISODate(d);
  }

  function sumTotals(txs) {
    let income = 0;
    let expense = 0;
    let transfers = 0;
    let count = 0;
    for (const t of txs) {
      const amt = num(t.amount);
      if (!(amt > 0)) continue;
      count += 1;
      if (t.type === 'income') income += amt;
      else if (t.type === 'expense') expense += amt;
      else if (t.type === 'transfer') transfers += amt;
    }
    const net = income - expense;
    const savingsRate = income > 0 ? round2((net / income) * 100) : null;
    return {
      income: round2(income),
      expense: round2(expense),
      transfers: round2(transfers),
      net: round2(net),
      savingsRate,
      count
    };
  }

  function calcClosingBalance(account, allTxs, upToDate) {
    const id = account && account.id;
    let bal = num(account && account.open);
    for (const t of allTxs) {
      if (!t || !t.date || String(t.date).slice(0, 10) > upToDate) continue;
      const amt = num(t.amount);
      if (!(amt > 0)) continue;
      if (t.type === 'income' && t.acc === id) bal += amt;
      else if (t.type === 'expense' && t.acc === id) bal -= amt;
      else if (t.type === 'transfer') {
        if (t.acc === id) bal -= amt;
        if (t.to === id) bal += amt;
      }
    }
    return round2(bal);
  }

  /* ------------------------------------------------ 3. Merchant Analytics */
  function analyzeMerchants(periodTxs, catMap) {
    const map = new Map();
    let totalExpense = 0;
    for (const t of periodTxs) {
      if (t.type !== 'expense') continue;
      const amt = num(t.amount);
      if (!(amt > 0)) continue;
      totalExpense += amt;
      const rawNote = String(t.note || '').trim();
      const norm = normalizeMerchant(rawNote);
      const key = norm || `cat:${t.cat || 'uncat'}`;
      const displayName = rawNote || (catMap.get(t.cat) ? `${catMap.get(t.cat).name} (unlabeled)` : 'Unlabeled expense');
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          name: displayName,
          labeled: !!norm,
          count: 0,
          total: 0,
          max: 0,
          lastDate: '',
          catCounts: new Map()
        };
        map.set(key, entry);
      }
      entry.count += 1;
      entry.total += amt;
      if (amt > entry.max) entry.max = amt;
      const d = String(t.date).slice(0, 10);
      if (d > entry.lastDate) entry.lastDate = d;
      const ck = t.cat || '';
      entry.catCounts.set(ck, (entry.catCounts.get(ck) || 0) + amt);
    }

    const list = [];
    for (const e of map.values()) {
      let topCatId = '';
      let topCatVal = -1;
      for (const [ck, cv] of e.catCounts.entries()) {
        if (cv > topCatVal) { topCatVal = cv; topCatId = ck; }
      }
      const c = catMap.get(topCatId);
      list.push({
        key: e.key,
        name: e.name,
        labeled: e.labeled,
        count: e.count,
        total: round2(e.total),
        avg: round2(e.total / e.count),
        max: round2(e.max),
        sharePct: totalExpense > 0 ? round2((e.total / totalExpense) * 100) : 0,
        lastDate: e.lastDate,
        categoryId: topCatId,
        categoryName: c ? c.name : 'Uncategorised',
        categoryEmoji: c ? (c.emoji || '•') : '•'
      });
    }

    list.sort((a, b) => b.total - a.total || b.count - a.count);
    return list;
  }

  /* ------------------------------------------------ 4. Category Comparison */
  function analyzeCategoryComparison(periodTxs, prevTxs, catMap) {
    const cur = new Map();
    const prev = new Map();
    const curCounts = new Map();
    let totalCur = 0;

    for (const t of periodTxs) {
      if (t.type !== 'expense') continue;
      const amt = num(t.amount);
      if (!(amt > 0)) continue;
      const k = t.cat || '';
      cur.set(k, (cur.get(k) || 0) + amt);
      curCounts.set(k, (curCounts.get(k) || 0) + 1);
      totalCur += amt;
    }
    for (const t of prevTxs) {
      if (t.type !== 'expense') continue;
      const amt = num(t.amount);
      if (!(amt > 0)) continue;
      const k = t.cat || '';
      prev.set(k, (prev.get(k) || 0) + amt);
    }

    const keys = new Set([...cur.keys(), ...prev.keys()]);
    const rows = [];
    for (const k of keys) {
      const current = round2(cur.get(k) || 0);
      const previous = round2(prev.get(k) || 0);
      const delta = round2(current - previous);
      const deltaPct = previous > 0 ? round2(((current - previous) / previous) * 100) : null;
      const sharePct = totalCur > 0 ? round2((current / totalCur) * 100) : 0;
      const c = catMap.get(k);
      rows.push({
        categoryId: k,
        name: c ? c.name : 'Uncategorised',
        emoji: c ? (c.emoji || '•') : '•',
        color: c ? (c.color || '#8FA093') : '#8FA093',
        current,
        previous,
        delta,
        deltaPct,
        sharePct,
        count: curCounts.get(k) || 0
      });
    }

    rows.sort((a, b) => b.current - a.current || Math.abs(b.delta) - Math.abs(a.delta));
    return rows;
  }

  /* ------------------------------------------------ 5. Account Performance */
  function analyzeAccounts(accounts, periodTxs, allTxs, toDate) {
    const out = (Array.isArray(accounts) ? accounts : []).map(a => {
      let inflow = 0;
      let outflow = 0;
      let transferIn = 0;
      let transferOut = 0;
      let count = 0;

      for (const t of periodTxs) {
        const amt = num(t.amount);
        if (!(amt > 0)) continue;
        if (t.type === 'income' && t.acc === a.id) { inflow += amt; count += 1; }
        else if (t.type === 'expense' && t.acc === a.id) { outflow += amt; count += 1; }
        else if (t.type === 'transfer') {
          if (t.acc === a.id) { transferOut += amt; count += 1; }
          if (t.to === a.id) { transferIn += amt; count += 1; }
        }
      }

      const netFlow = (inflow + transferIn) - (outflow + transferOut);
      const closingBalance = calcClosingBalance(a, allTxs, toDate);
      return {
        id: a.id,
        name: a.name || 'Account',
        bank: a.bank || '',
        type: a.type || 'account',
        color: a.color || '#A7E5B5',
        inflow: round2(inflow),
        outflow: round2(outflow),
        transferIn: round2(transferIn),
        transferOut: round2(transferOut),
        netFlow: round2(netFlow),
        closingBalance,
        count
      };
    });

    out.sort((a, b) => b.closingBalance - a.closingBalance || b.count - a.count);
    return out;
  }

  /* ------------------------------------------------ 6. Auto-Bucketed Trend */
  function buildTrendBuckets(range, periodTxs) {
    const days = range.days;
    let granularity = 'month';
    if (days <= 31) granularity = 'day';
    else if (days <= 120) granularity = 'week';

    const buckets = [];
    const indexByKey = new Map();

    if (granularity === 'day') {
      for (let i = 0; i < days; i++) {
        const dt = addDays(range.startDt, i);
        const key = dateKey(dt);
        const step = days > 14 ? (i === 0 || i === days - 1 || i % 5 === 0) : true;
        const label = step ? (days <= 7 ? ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][dt.getDay()] : String(dt.getDate())) : '';
        indexByKey.set(key, buckets.length);
        buckets.push({ key, label, full: shortDateLabel(dt), income: 0, expense: 0, net: 0, now: key === range.anchorKey });
      }
      for (const t of periodTxs) {
        const idx = indexByKey.get(String(t.date).slice(0, 10));
        if (idx == null) continue;
        const amt = num(t.amount);
        if (t.type === 'income') buckets[idx].income += amt;
        else if (t.type === 'expense') buckets[idx].expense += amt;
      }
    } else if (granularity === 'week') {
      let cur = new Date(range.startDt.getTime());
      let wIdx = 1;
      while (cur.getTime() <= range.endDt.getTime()) {
        const wEnd = addDays(cur, 6);
        const effEnd = wEnd.getTime() <= range.endDt.getTime() ? wEnd : range.endDt;
        const startK = dateKey(cur);
        const endK = dateKey(effEnd);
        buckets.push({
          key: startK,
          endKey: endK,
          label: `W${wIdx}`,
          full: `${shortDateLabel(cur)} – ${shortDateLabel(effEnd)}`,
          income: 0,
          expense: 0,
          net: 0,
          now: range.anchorKey >= startK && range.anchorKey <= endK
        });
        cur = addDays(cur, 7);
        wIdx += 1;
      }
      for (const t of periodTxs) {
        const d = String(t.date).slice(0, 10);
        const amt = num(t.amount);
        const b = buckets.find(x => d >= x.key && d <= x.endKey);
        if (!b) continue;
        if (t.type === 'income') b.income += amt;
        else if (t.type === 'expense') b.expense += amt;
      }
    } else {
      let cur = new Date(range.startDt.getFullYear(), range.startDt.getMonth(), 1);
      const endMonth = monthKey(range.endDt);
      while (monthKey(cur) <= endMonth) {
        const key = monthKey(cur);
        indexByKey.set(key, buckets.length);
        buckets.push({
          key,
          label: shortMonthLabel(cur),
          full: fullMonthLabel(cur),
          income: 0,
          expense: 0,
          net: 0,
          now: key === range.anchorKey.slice(0, 7)
        });
        cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
      }
      for (const t of periodTxs) {
        const idx = indexByKey.get(String(t.date).slice(0, 7));
        if (idx == null) continue;
        const amt = num(t.amount);
        if (t.type === 'income') buckets[idx].income += amt;
        else if (t.type === 'expense') buckets[idx].expense += amt;
      }
    }

    for (const b of buckets) {
      b.income = round2(b.income);
      b.expense = round2(b.expense);
      b.net = round2(b.income - b.expense);
    }

    return { granularity, buckets };
  }

  /* ------------------------------------------------ 7. Savings Rate History */
  function buildSavingsRateHistory(allTxs, endDt, monthCount) {
    const count = Math.max(3, Math.min(24, monthCount || 12));
    const series = [];
    for (let i = count - 1; i >= 0; i--) {
      const dt = new Date(endDt.getFullYear(), endDt.getMonth() - i, 1);
      const ym = monthKey(dt);
      let income = 0;
      let expense = 0;
      for (const t of allTxs) {
        if (!t || !String(t.date || '').startsWith(ym)) continue;
        const amt = num(t.amount);
        if (!(amt > 0)) continue;
        if (t.type === 'income') income += amt;
        else if (t.type === 'expense') expense += amt;
      }
      const net = round2(income - expense);
      const rate = income > 0 ? round2((net / income) * 100) : null;
      series.push({
        month: ym,
        label: shortMonthLabel(dt).split(' ')[0],
        full: fullMonthLabel(dt),
        income: round2(income),
        expense: round2(expense),
        net,
        rate
      });
    }

    const validRates = series.filter(s => s.rate != null);
    const avgRate = validRates.length
      ? round2(validRates.reduce((s, x) => s + x.rate, 0) / validRates.length)
      : null;
    const best = validRates.length ? validRates.reduce((a, b) => (b.rate > a.rate ? b : a)) : null;
    const worst = validRates.length ? validRates.reduce((a, b) => (b.rate < a.rate ? b : a)) : null;

    return { series, avgRate, best, worst, activeMonths: validRates.length };
  }

  /* ------------------------------------------------ Public Entry Point */
  function analyze(store, options) {
    const opts = options || {};
    const s = store || {};
    const allTxs = Array.isArray(s.tx) ? s.tx : [];
    const accounts = Array.isArray(s.accounts) ? s.accounts : [];
    const cats = Array.isArray(s.cats) ? s.cats : [];
    const catMap = new Map();
    cats.forEach(c => { if (c && c.id) catMap.set(c.id, c); });

    const range = resolveRange(opts.period || 'month', opts);
    if (!range.ok) return { ok: false, error: range.error, period: range.period };

    const periodTxs = allTxs.filter(t => inRange(t, range.from, range.to));
    const prevTxs = allTxs.filter(t => inRange(t, range.previousFrom, range.previousTo));

    const summary = sumTotals(periodTxs);
    const previous = sumTotals(prevTxs);
    const comparison = {
      incomeDelta: round2(summary.income - previous.income),
      incomeDeltaPct: previous.income > 0 ? round2(((summary.income - previous.income) / previous.income) * 100) : null,
      expenseDelta: round2(summary.expense - previous.expense),
      expenseDeltaPct: previous.expense > 0 ? round2(((summary.expense - previous.expense) / previous.expense) * 100) : null,
      netDelta: round2(summary.net - previous.net)
    };

    const merchants = analyzeMerchants(periodTxs, catMap);
    const categories = analyzeCategoryComparison(periodTxs, prevTxs, catMap);
    const accountPerformance = analyzeAccounts(accounts, periodTxs, allTxs, range.to);
    const trend = buildTrendBuckets(range, periodTxs);
    const savingsRateHistory = buildSavingsRateHistory(allTxs, range.endDt, opts.rateMonths || 12);

    return {
      ok: true,
      range: {
        period: range.period,
        label: range.label,
        from: range.from,
        to: range.to,
        days: range.days,
        previousFrom: range.previousFrom,
        previousTo: range.previousTo
      },
      summary: {
        ...summary,
        avgDailyExpense: round2(summary.expense / range.days),
        avgDailyIncome: round2(summary.income / range.days)
      },
      previous,
      comparison,
      merchants,
      categories,
      accountPerformance,
      trend,
      savingsRateHistory
    };
  }

  return {
    analyze,
    resolveRange,
    analyzeMerchants,
    analyzeCategoryComparison,
    analyzeAccounts,
    buildTrendBuckets,
    buildSavingsRateHistory
  };
});
