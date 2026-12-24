/* ============================================================================
 * WiseSpend 3.0 — Intelligence Engine (Deterministic Statistical Analysis)
 *
 * Pure, offline, rule-based financial analysis over the existing wisespend-v2
 * data model. Uses NO machine learning, NO external APIs, NO cloud calls, and
 * NEVER mutates user data. Clearly distinguishes statistical rules/comparisons
 * from predictive AI.
 *
 * UMD export: works as `window.Intelligence` in Electron / Capacitor WebView
 * and `require('./intelligence.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Intelligence = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY_MS = 86400000;
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function round2(n) {
    return Math.round(num(n) * 100) / 100;
  }

  function parseISODate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function monthKey(dt) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  }

  function dateKey(dt) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function shiftMonth(ym, delta) {
    const p = String(ym || '').split('-').map(Number);
    if (p.length !== 2 || !p[0] || p[1] < 1 || p[1] > 12) return ym;
    const dt = new Date(p[0], p[1] - 1 + delta, 1);
    return monthKey(dt);
  }

  function daysInMonth(ym) {
    const p = String(ym || '').split('-').map(Number);
    if (p.length !== 2 || !p[0] || p[1] < 1 || p[1] > 12) return 30;
    return new Date(p[0], p[1], 0).getDate();
  }

  function median(values) {
    if (!values.length) return 0;
    const s = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function mean(values) {
    if (!values.length) return 0;
    return values.reduce((a, b) => a + b, 0) / values.length;
  }

  function stdDev(values, avg) {
    if (values.length < 2) return 0;
    const m = avg == null ? mean(values) : avg;
    const variance = values.reduce((s, v) => s + Math.pow(v - m, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  function normalizeLabel(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function recurringMonthlyAmount(r) {
    const v = num(r && r.amount);
    switch (r && r.freq) {
      case 'daily': return v * 30;
      case 'weekly': return (v * 52) / 12;
      case 'monthly': return v;
      case 'quarterly': return v / 3;
      case 'yearly': return v / 12;
      default: return 0;
    }
  }

  function buildCatMap(cats) {
    const map = new Map();
    (Array.isArray(cats) ? cats : []).forEach(c => {
      if (c && c.id) map.set(c.id, c);
    });
    return map;
  }

  function catLabel(catMap, id) {
    const c = catMap.get(id);
    return c && c.name ? c.name : 'Uncategorised';
  }

  function isExpense(t) {
    return !!(t && t.type === 'expense' && num(t.amount) > 0 && parseISODate(t.date));
  }

  function isIncome(t) {
    return !!(t && t.type === 'income' && num(t.amount) > 0 && parseISODate(t.date));
  }

  function sumByMonth(txs, ym, type) {
    let total = 0;
    for (const t of txs) {
      if (!t || t.type !== type || !String(t.date || '').startsWith(ym)) continue;
      total += num(t.amount);
    }
    return round2(total);
  }

  function spendByCategoryForMonth(txs, ym) {
    const out = {};
    for (const t of txs) {
      if (!isExpense(t) || !String(t.date).startsWith(ym)) continue;
      const k = t.cat || '';
      out[k] = (out[k] || 0) + num(t.amount);
    }
    return out;
  }

  /* ------------------------------------------------ 1. Month comparison */
  function analyzeMonthComparison(txs, curMonth, elapsedDays, totalDays) {
    const prevMonth = shiftMonth(curMonth, -1);
    const prevMonths = [shiftMonth(curMonth, -1), shiftMonth(curMonth, -2), shiftMonth(curMonth, -3)];

    const curExpense = sumByMonth(txs, curMonth, 'expense');
    const curIncome = sumByMonth(txs, curMonth, 'income');
    const prevExpense = sumByMonth(txs, prevMonth, 'expense');
    const prevIncome = sumByMonth(txs, prevMonth, 'income');

    const histExp = prevMonths.map(m => sumByMonth(txs, m, 'expense')).filter(v => v > 0);
    const avg3Baseline = histExp.length ? round2(mean(histExp)) : 0;

    const paceFactor = elapsedDays > 0 ? totalDays / elapsedDays : 1;
    const projectedExpense = elapsedDays > 0 ? round2(curExpense * paceFactor) : curExpense;

    const prevDelta = round2(curExpense - prevExpense);
    const prevDeltaPct = prevExpense > 0 ? round2(((curExpense - prevExpense) / prevExpense) * 100) : null;
    const paceDeltaVsPrev = prevExpense > 0 ? round2(((projectedExpense - prevExpense) / prevExpense) * 100) : null;

    const avg3Delta = avg3Baseline > 0 ? round2(curExpense - avg3Baseline) : null;
    const avg3DeltaPct = avg3Baseline > 0 ? round2(((curExpense - avg3Baseline) / avg3Baseline) * 100) : null;
    const paceDeltaVsAvg3 = avg3Baseline > 0 ? round2(((projectedExpense - avg3Baseline) / avg3Baseline) * 100) : null;

    return {
      currentMonth: curMonth,
      previousMonth: prevMonth,
      elapsedDays,
      daysInMonth: totalDays,
      currentExpense: curExpense,
      currentIncome: curIncome,
      currentNet: round2(curIncome - curExpense),
      previousExpense: prevExpense,
      previousIncome: prevIncome,
      prevDelta,
      prevDeltaPct,
      projectedExpense,
      paceDeltaVsPrev,
      avg3Baseline,
      avg3MonthsUsed: histExp.length,
      avg3Delta,
      avg3DeltaPct,
      paceDeltaVsAvg3
    };
  }

  /* ------------------------------------------------ 2. Category trends */
  function analyzeCategoryTrends(txs, catMap, curMonth) {
    const curSpend = spendByCategoryForMonth(txs, curMonth);
    const histMonths = [shiftMonth(curMonth, -1), shiftMonth(curMonth, -2), shiftMonth(curMonth, -3)];
    const histMaps = histMonths.map(m => spendByCategoryForMonth(txs, m));

    const allCatIds = new Set(Object.keys(curSpend));
    histMaps.forEach(hm => Object.keys(hm).forEach(k => allCatIds.add(k)));

    const trends = [];
    for (const id of allCatIds) {
      const current = round2(curSpend[id] || 0);
      const histVals = histMaps.map(hm => hm[id] || 0).filter(v => v > 0);
      const baseline = histVals.length ? round2(mean(histVals)) : 0;
      const delta = round2(current - baseline);
      const deltaPct = baseline > 0 ? round2(((current - baseline) / baseline) * 100) : null;
      const c = catMap.get(id);
      let direction = 'flat';
      if (baseline === 0 && current > 0) direction = 'new';
      else if (deltaPct != null && deltaPct >= 10 && delta >= 100) direction = 'up';
      else if (deltaPct != null && deltaPct <= -10 && Math.abs(delta) >= 100) direction = 'down';

      trends.push({
        categoryId: id,
        name: catLabel(catMap, id),
        emoji: c ? (c.emoji || '•') : '•',
        color: c ? (c.color || '#8FA093') : '#8FA093',
        essential: !!(c && c.essential),
        current,
        baseline,
        monthsCompared: histVals.length,
        delta,
        deltaPct,
        direction
      });
    }

    trends.sort((a, b) => b.delta - a.delta || b.current - a.current);
    return trends;
  }

  /* ------------------------------------------------ 3. Unusual expenses */
  function analyzeUnusualExpenses(txs, catMap, now) {
    const cutoff = now.getTime() - 180 * DAY_MS;
    const recentLimit = now.getTime() - 45 * DAY_MS;

    const valid = txs.filter(t => {
      if (!isExpense(t)) return false;
      const dt = parseISODate(t.date);
      return dt && dt.getTime() >= cutoff && dt.getTime() <= now.getTime();
    });

    const byCat = new Map();
    for (const t of valid) {
      const k = t.cat || '';
      if (!byCat.has(k)) byCat.set(k, []);
      byCat.get(k).push(t);
    }

    const flaggedIds = new Set();
    const results = [];

    // Per-category statistical outlier detection (mean + 2*stdDev AND >= 1.8x median)
    for (const [catId, list] of byCat.entries()) {
      if (list.length < 4) continue;
      for (const t of list) {
        const dt = parseISODate(t.date);
        if (!dt || dt.getTime() < recentLimit) continue;
        // Leave-one-out baseline so the outlier itself does not mask itself
        const others = list.filter(x => x !== t).map(x => num(x.amount));
        if (others.length < 3) continue;
        const avg = mean(others);
        const sd = stdDev(others, avg);
        const med = median(others);
        const amt = num(t.amount);
        const threshold = Math.max(med * 1.8, avg + sd * 2, avg + 250);
        if (amt >= threshold && amt > 0) {
          flaggedIds.add(t.id);
          const ratio = med > 0 ? round2(amt / med) : round2(amt / (avg || 1));
          results.push({
            txId: t.id,
            date: t.date,
            note: String(t.note || '').trim(),
            categoryId: catId,
            categoryName: catLabel(catMap, catId),
            amount: round2(amt),
            expected: round2(med > 0 ? med : avg),
            ratio,
            method: 'category-baseline',
            reason: `${ratio.toFixed(1)}× your typical ${catLabel(catMap, catId)} spend (${round2(med > 0 ? med : avg)}).`
          });
        }
      }
    }

    // Global fallback outlier check for sparse categories (need >= 6 total expenses)
    if (valid.length >= 6) {
      for (const t of valid) {
        if (flaggedIds.has(t.id)) continue;
        const dt = parseISODate(t.date);
        if (!dt || dt.getTime() < recentLimit) continue;
        const others = valid.filter(x => x !== t).map(x => num(x.amount));
        const med = median(others);
        const amt = num(t.amount);
        if (med > 0 && amt >= Math.max(med * 3.5, med + 1000)) {
          flaggedIds.add(t.id);
          const ratio = round2(amt / med);
          results.push({
            txId: t.id,
            date: t.date,
            note: String(t.note || '').trim(),
            categoryId: t.cat || '',
            categoryName: catLabel(catMap, t.cat || ''),
            amount: round2(amt),
            expected: round2(med),
            ratio,
            method: 'overall-median',
            reason: `${ratio.toFixed(1)}× your overall median expense (${round2(med)}).`
          });
        }
      }
    }

    results.sort((a, b) => b.ratio - a.ratio || b.amount - a.amount);
    return results.slice(0, 6);
  }

  /* ------------------------------------------------ 4. Spending patterns */
  function analyzeSpendingPatterns(txs, curMonth, now, elapsedDays, totalDays) {
    const cutoff = now.getTime() - 90 * DAY_MS;
    const recent90 = txs.filter(t => {
      if (!isExpense(t)) return false;
      const dt = parseISODate(t.date);
      return dt && dt.getTime() >= cutoff && dt.getTime() <= now.getTime();
    });

    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    const weekdayDays = [new Set(), new Set(), new Set(), new Set(), new Set(), new Set(), new Set()];
    const weekdaySpendDays = new Set();
    const weekendSpendDays = new Set();
    let weekdaySum = 0;
    let weekendSum = 0;

    for (const t of recent90) {
      const dt = parseISODate(t.date);
      if (!dt) continue;
      const dow = dt.getDay();
      const amt = num(t.amount);
      weekdayTotals[dow] += amt;
      weekdayDays[dow].add(t.date);
      if (dow === 0 || dow === 6) {
        weekendSum += amt;
        weekendSpendDays.add(t.date);
      } else {
        weekdaySum += amt;
        weekdaySpendDays.add(t.date);
      }
    }

    let peakDow = null;
    let peakDowTotal = 0;
    for (let i = 0; i < 7; i++) {
      if (weekdayTotals[i] > peakDowTotal) {
        peakDowTotal = weekdayTotals[i];
        peakDow = i;
      }
    }

    const weekdayDailyAvg = weekdaySpendDays.size ? round2(weekdaySum / weekdaySpendDays.size) : 0;
    const weekendDailyAvg = weekendSpendDays.size ? round2(weekendSum / weekendSpendDays.size) : 0;

    // Current month daily peak + first-half vs second-half distribution
    const byDay = {};
    let firstHalf = 0;
    let secondHalf = 0;
    let curTotal = 0;
    for (const t of txs) {
      if (!isExpense(t) || !String(t.date).startsWith(curMonth)) continue;
      const dt = parseISODate(t.date);
      const amt = num(t.amount);
      byDay[t.date] = (byDay[t.date] || 0) + amt;
      curTotal += amt;
      if (dt && dt.getDate() <= 15) firstHalf += amt;
      else secondHalf += amt;
    }

    const topDayEntry = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0] || null;
    const avgDailyCurrent = elapsedDays > 0 ? round2(curTotal / elapsedDays) : 0;
    const projectedMonthEnd = elapsedDays > 0 ? round2(avgDailyCurrent * totalDays) : curTotal;

    return {
      sampleCount: recent90.length,
      peakDayOfWeek: peakDow != null && peakDowTotal > 0 ? { day: WEEKDAYS[peakDow], index: peakDow, total: round2(peakDowTotal), activeDays: weekdayDays[peakDow].size } : null,
      weekdayDailyAvg,
      weekendDailyAvg,
      weekendHigher: weekendDailyAvg > weekdayDailyAvg * 1.15 && weekdayDailyAvg > 0,
      peakDayThisMonth: topDayEntry ? { date: topDayEntry[0], amount: round2(topDayEntry[1]) } : null,
      firstHalfSpend: round2(firstHalf),
      secondHalfSpend: round2(secondHalf),
      avgDailyCurrent,
      projectedMonthEnd
    };
  }

  /* ------------------------------------------------ 5. Recurring patterns */
  function analyzeRecurringPatterns(txs, existingRecurring, catMap) {
    const trackedNotes = new Set(
      (Array.isArray(existingRecurring) ? existingRecurring : [])
        .filter(r => r && r.active !== false)
        .map(r => normalizeLabel(r.name || r.note || ''))
        .filter(Boolean)
    );

    const groups = new Map();
    for (const t of txs) {
      if (!isExpense(t)) continue;
      const label = normalizeLabel(t.note);
      if (!label || label.length < 2) continue;
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push({ t, dt: parseISODate(t.date), amt: num(t.amount) });
    }

    const candidates = [];
    for (const [normLabel, entries] of groups.entries()) {
      if (entries.length < 2) continue;
      if (trackedNotes.has(normLabel)) continue;

      // Sort chronologically
      entries.sort((a, b) => a.dt.getTime() - b.dt.getTime());
      const amounts = entries.map(e => e.amt);
      const medAmt = median(amounts);
      const consistent = amounts.every(a => Math.abs(a - medAmt) <= Math.max(medAmt * 0.12, 10));
      if (!consistent) continue;

      const gaps = [];
      for (let i = 1; i < entries.length; i++) {
        const diffDays = Math.round((entries[i].dt.getTime() - entries[i - 1].dt.getTime()) / DAY_MS);
        if (diffDays > 0) gaps.push(diffDays);
      }
      if (!gaps.length) continue;

      const avgGap = mean(gaps);
      let freq = null;
      let monthlyEst = 0;
      if (avgGap >= 5 && avgGap <= 9) { freq = 'weekly'; monthlyEst = (medAmt * 52) / 12; }
      else if (avgGap >= 12 && avgGap <= 17) { freq = 'biweekly'; monthlyEst = (medAmt * 26) / 12; }
      else if (avgGap >= 24 && avgGap <= 36) { freq = 'monthly'; monthlyEst = medAmt; }
      else if (avgGap >= 80 && avgGap <= 102) { freq = 'quarterly'; monthlyEst = medAmt / 3; }
      else if (avgGap >= 350 && avgGap <= 380) { freq = 'yearly'; monthlyEst = medAmt / 12; }
      else if (entries.length >= 3) { freq = 'irregular'; monthlyEst = avgGap > 0 ? medAmt * (30 / avgGap) : medAmt; }
      if (!freq) continue;

      const latest = entries[entries.length - 1];
      candidates.push({
        label: String(latest.t.note || normLabel).trim(),
        normalized: normLabel,
        occurrences: entries.length,
        avgAmount: round2(medAmt),
        avgGapDays: Math.round(avgGap),
        estimatedFreq: freq,
        estimatedMonthly: round2(monthlyEst),
        lastDate: latest.t.date,
        categoryId: latest.t.cat || '',
        categoryName: catLabel(catMap, latest.t.cat || ''),
        accountId: latest.t.acc || ''
      });
    }

    candidates.sort((a, b) => b.estimatedMonthly - a.estimatedMonthly || b.occurrences - a.occurrences);
    return candidates.slice(0, 6);
  }

  /* ------------------------------------------------ 6. Budget risks */
  function analyzeBudgetRisks(budgets, txs, catMap, curMonth, elapsedDays, totalDays) {
    const activeBudgets = (Array.isArray(budgets) ? budgets : []).filter(b => b && b.month === curMonth && num(b.limit) > 0);
    if (!activeBudgets.length) return [];

    const curSpendByCat = spendByCategoryForMonth(txs, curMonth);
    const totalSpent = sumByMonth(txs, curMonth, 'expense');
    const remainingDays = Math.max(1, totalDays - elapsedDays);
    const paceRatio = elapsedDays > 0 ? totalDays / elapsedDays : 1;

    const risks = activeBudgets.map(b => {
      const limit = round2(num(b.limit));
      const spent = round2(b.cat ? (curSpendByCat[b.cat] || 0) : totalSpent);
      const pctUsed = round2((spent / limit) * 100);
      const projected = elapsedDays > 0 ? round2(spent * paceRatio) : spent;
      const projectedPct = round2((projected / limit) * 100);
      const remaining = round2(Math.max(0, limit - spent));
      const dailyAllowanceLeft = round2(remaining / remainingDays);

      let severity = 'safe';
      if (spent > limit) severity = 'over';
      else if (projectedPct >= 110 || pctUsed >= 90) severity = 'high';
      else if (projectedPct >= 95 || pctUsed >= 75) severity = 'watch';

      return {
        budgetId: b.id,
        categoryId: b.cat || '',
        name: b.cat ? catLabel(catMap, b.cat) : 'Overall budget',
        limit,
        spent,
        remaining,
        pctUsed,
        projected,
        projectedPct,
        dailyAllowanceLeft,
        daysLeft: totalDays - elapsedDays,
        severity
      };
    });

    const rank = { over: 0, high: 1, watch: 2, safe: 3 };
    risks.sort((a, b) => rank[a.severity] - rank[b.severity] || b.projectedPct - a.projectedPct);
    return risks;
  }

  /* ------------------------------------------------ 7. Savings opportunities */
  function analyzeSavingsOpportunities(txs, catMap, recurring, goals, trends, curMonth, fmtMoney) {
    const fmt = typeof fmtMoney === 'function' ? fmtMoney : v => String(round2(v));
    const opportunities = [];

    // a) Subscriptions footprint
    const activeSubs = (Array.isArray(recurring) ? recurring : []).filter(r => r && r.sub && r.active !== false);
    const subMonthly = round2(activeSubs.reduce((s, r) => s + recurringMonthlyAmount(r), 0));
    if (activeSubs.length > 0 && subMonthly > 0) {
      opportunities.push({
        id: 'subs-audit',
        kind: 'subscription',
        title: `Review ${activeSubs.length} active subscription${activeSubs.length === 1 ? '' : 's'}`,
        explanation: `Your tracked subscriptions total ${fmt(subMonthly)}/mo (${fmt(round2(subMonthly * 12))}/yr).`,
        suggestion: 'Cancel or downgrade even one unused plan to capture steady recurring savings.',
        monthlyPotential: round2(subMonthly * 0.15),
        annualPotential: round2(subMonthly * 0.15 * 12),
        actionView: 'rec'
      });
    }

    // b) Rising discretionary categories
    const risingDisc = trends.filter(t => !t.essential && t.direction === 'up' && t.current > 0 && t.baseline > 0).slice(0, 2);
    for (const c of risingDisc) {
      const save = round2(c.current * 0.15);
      if (save >= 50) {
        opportunities.push({
          id: `trim-${c.categoryId || 'uncat'}`,
          kind: 'category-trim',
          title: `Trim ${c.name} back toward average`,
          explanation: `${c.name} is up ${Math.abs(c.deltaPct).toFixed(0)}% vs. your recent baseline (${fmt(c.current)} vs. ${fmt(c.baseline)}).`,
          suggestion: `Reducing ${c.name} by 15% frees roughly ${fmt(save)} this month.`,
          monthlyPotential: save,
          annualPotential: round2(save * 12),
          actionView: 'tx'
        });
      }
    }

    // c) Frequent small discretionary purchases in current month
    const smallByCat = new Map();
    for (const t of txs) {
      if (!isExpense(t) || !String(t.date).startsWith(curMonth)) continue;
      const c = catMap.get(t.cat || '');
      if (c && c.essential) continue;
      const amt = num(t.amount);
      if (amt > 0 && amt <= 500) {
        const k = t.cat || '';
        const prev = smallByCat.get(k) || { count: 0, total: 0 };
        prev.count += 1;
        prev.total += amt;
        smallByCat.set(k, prev);
      }
    }
    for (const [catId, stat] of smallByCat.entries()) {
      if (stat.count >= 5 && stat.total >= 1000) {
        const name = catLabel(catMap, catId);
        const save = round2(stat.total * 0.2);
        opportunities.push({
          id: `freq-${catId || 'uncat'}`,
          kind: 'small-frequent',
          title: `Watch frequent ${name} spends`,
          explanation: `${stat.count} smaller purchases in ${name} added up to ${fmt(round2(stat.total))} this month.`,
          suggestion: 'Batching purchases or setting a weekly cap can easily trim ~20%.',
          monthlyPotential: save,
          annualPotential: round2(save * 12),
          actionView: 'tx'
        });
        break;
      }
    }

    // d) Unallocated monthly surplus vs active goals
    const curInc = sumByMonth(txs, curMonth, 'income');
    const curExp = sumByMonth(txs, curMonth, 'expense');
    const surplus = round2(curInc - curExp);
    const activeGoal = (Array.isArray(goals) ? goals : []).find(g => g && num(g.target) > num(g.saved));
    if (surplus >= 500 && activeGoal) {
      const allocation = round2(surplus * 0.3);
      opportunities.push({
        id: 'goal-surplus',
        kind: 'goal-boost',
        title: `Put surplus toward ${activeGoal.name}`,
        explanation: `You currently have ${fmt(surplus)} net surplus this month while ${activeGoal.name} still needs ${fmt(round2(num(activeGoal.target) - num(activeGoal.saved)))}.`,
        suggestion: `Allocating 30% (${fmt(allocation)}) moves you noticeably ahead of pace.`,
        monthlyPotential: allocation,
        annualPotential: round2(allocation * 12),
        actionView: 'goals'
      });
    }

    return opportunities.sort((a, b) => b.monthlyPotential - a.monthlyPotential).slice(0, 5);
  }

  /* ------------------------------------------------ 8. Income vs expense trend */
  function analyzeIncomeExpenseTrend(txs, now, monthCount) {
    const count = Math.max(3, Math.min(24, monthCount || 6));
    const series = [];
    for (let i = count - 1; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = monthKey(dt);
      const income = sumByMonth(txs, ym, 'income');
      const expense = sumByMonth(txs, ym, 'expense');
      const net = round2(income - expense);
      const savingsRate = income > 0 ? round2(((income - expense) / income) * 100) : 0;
      series.push({ month: ym, income, expense, net, savingsRate });
    }

    const active = series.filter(s => s.income > 0 || s.expense > 0);
    let direction = 'insufficient';
    let recentAvgNet = 0;
    let priorAvgNet = 0;

    if (active.length >= 2) {
      const split = Math.ceil(active.length / 2);
      const prior = active.slice(0, split);
      const recent = active.slice(split);
      priorAvgNet = round2(mean(prior.map(x => x.net)));
      recentAvgNet = round2(mean(recent.map(x => x.net)));
      const diff = recentAvgNet - priorAvgNet;
      if (diff >= 250) direction = 'improving';
      else if (diff <= -250) direction = 'declining';
      else direction = 'stable';
    } else if (active.length === 1) {
      recentAvgNet = active[0].net;
    }

    const withIncome = series.filter(s => s.income > 0);
    const avgSavingsRate = withIncome.length ? round2(mean(withIncome.map(s => s.savingsRate))) : 0;

    return {
      series,
      activeMonths: active.length,
      direction,
      priorAvgNet,
      recentAvgNet,
      avgSavingsRate
    };
  }

  /* ------------------------------------------------ Executive findings */
  function buildFindings(report, fmtMoney) {
    const fmt = typeof fmtMoney === 'function' ? fmtMoney : v => String(round2(v));
    const findings = [];

    // Budget risks first (highest urgency)
    for (const r of report.budgetRisks) {
      if (r.severity === 'over') {
        findings.push({
          id: `bud-over-${r.budgetId}`,
          group: 'alerts',
          severity: 'high',
          icon: 'alert',
          title: `${r.name} exceeded`,
          explanation: `Spent ${fmt(r.spent)} of your ${fmt(r.limit)} limit (${r.pctUsed.toFixed(0)}%).`,
          suggestion: 'Pause non-essential spends in this category for the rest of the month.',
          metric: `${r.pctUsed.toFixed(0)}% used`,
          actionView: 'bud',
          actionLabel: 'Review budgets'
        });
      } else if (r.severity === 'high' || r.severity === 'watch') {
        findings.push({
          id: `bud-risk-${r.budgetId}`,
          group: 'alerts',
          severity: r.severity === 'high' ? 'medium' : 'low',
          icon: 'scale',
          title: `${r.name} pacing above limit`,
          explanation: `At your current daily rate, spending projects to ${fmt(r.projected)} (${r.projectedPct.toFixed(0)}% of ${fmt(r.limit)}).`,
          suggestion: r.daysLeft > 0 ? `Keep daily spending near ${fmt(r.dailyAllowanceLeft)} for the next ${r.daysLeft} day${r.daysLeft === 1 ? '' : 's'}.` : 'Review remaining category spending.',
          metric: `Proj. ${r.projectedPct.toFixed(0)}%`,
          actionView: 'bud',
          actionLabel: 'Adjust budget'
        });
      }
    }

    // Unusual expenses
    for (const u of report.unusualExpenses.slice(0, 2)) {
      findings.push({
        id: `anom-${u.txId}`,
        group: 'alerts',
        severity: u.ratio >= 3 ? 'high' : 'medium',
        icon: 'alert',
        title: `Unusual ${u.categoryName} expense`,
        explanation: `${fmt(u.amount)} on ${u.date}${u.note ? ` (“${u.note}”)` : ''} is ${u.ratio.toFixed(1)}× your typical ${fmt(u.expected)}.`,
        suggestion: 'Verify this entry is accurate and not a duplicate or miscategorized charge.',
        metric: `${u.ratio.toFixed(1)}× typical`,
        actionView: 'tx',
        actionLabel: 'Inspect entry'
      });
    }

    // Month comparison (pace-aware)
    const mc = report.monthComparison;
    if (mc.previousExpense > 0) {
      const usePace = mc.elapsedDays > 0 && mc.elapsedDays < Math.max(20, mc.daysInMonth - 3);
      const pct = usePace ? mc.paceDeltaVsPrev : mc.prevDeltaPct;
      if (pct != null) {
        const up = pct > 0;
        findings.push({
          id: 'month-comp',
          group: 'trends',
          severity: up && pct >= 15 ? 'medium' : 'info',
          icon: up ? 'arrowUpRight' : 'arrowDownLeft',
          title: usePace ? 'Monthly spending pace' : 'Month-over-month spending',
          explanation: usePace
            ? `Projected ${fmt(mc.projectedExpense)} this month vs. ${fmt(mc.previousExpense)} last month (${up ? '+' : '−'}${Math.abs(pct).toFixed(1)}% pace).`
            : `Spent ${fmt(mc.currentExpense)} vs. ${fmt(mc.previousExpense)} last month (${up ? '+' : '−'}${Math.abs(pct).toFixed(1)}%).`,
          suggestion: up ? 'Check your fastest-rising categories below to stay on track.' : 'Your spending pace is below last month — consider moving the difference to savings.',
          metric: `${up ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`,
          actionView: 'tx',
          actionLabel: 'View activity'
        });
      }
    }

    // Rising category highlight
    const topRise = report.categoryTrends.find(c => c.direction === 'up' && c.deltaPct != null);
    if (topRise) {
      findings.push({
        id: `cat-rise-${topRise.categoryId}`,
        group: 'trends',
        severity: topRise.deltaPct >= 30 ? 'medium' : 'info',
        icon: 'arrowUpRight',
        title: `${topRise.name} is trending up`,
        explanation: `${fmt(topRise.current)} this month compared with a ${topRise.monthsCompared}-month baseline of ${fmt(topRise.baseline)} (+${topRise.deltaPct.toFixed(0)}%).`,
        suggestion: topRise.essential ? 'If this increase is permanent, adjust its monthly budget.' : 'Consider setting a category cap if this rise was unplanned.',
        metric: `+${fmt(topRise.delta)}`,
        actionView: 'bud',
        actionLabel: 'Set cap'
      });
    }

    // Income vs expense trend
    const ie = report.incomeExpenseTrend;
    if (ie.direction === 'improving' || ie.direction === 'declining') {
      findings.push({
        id: 'ie-trend',
        group: 'trends',
        severity: ie.direction === 'declining' ? 'medium' : 'good',
        icon: 'trend',
        title: ie.direction === 'improving' ? 'Cash flow trend improving' : 'Cash flow trend tightening',
        explanation: `Recent monthly net averages ${fmt(ie.recentAvgNet)} compared with ${fmt(ie.priorAvgNet)} in the earlier period.`,
        suggestion: ie.direction === 'improving' ? 'Lock in momentum by automating a higher monthly savings target.' : 'Compare income dips and rising discretionary categories over the last 6 months.',
        metric: `${ie.avgSavingsRate.toFixed(0)}% avg rate`,
        actionView: 'forecast',
        actionLabel: 'Open forecast'
      });
    }

    // Recurring patterns detected
    if (report.recurringPatterns.length) {
      const rp = report.recurringPatterns[0];
      findings.push({
        id: `rec-pat-${rp.normalized}`,
        group: 'opportunities',
        severity: 'info',
        icon: 'repeat',
        title: `${report.recurringPatterns.length} unscheduled recurring pattern${report.recurringPatterns.length === 1 ? '' : 's'}`,
        explanation: `“${rp.label}” appears ${rp.occurrences} times around ${fmt(rp.avgAmount)} (${rp.estimatedFreq}).`,
        suggestion: 'Add recurring bills in Recurring to get upcoming payment alerts and avoid surprises.',
        metric: `~${fmt(rp.estimatedMonthly)}/mo`,
        actionView: 'rec',
        actionLabel: 'Open recurring'
      });
    }

    // Top savings opportunity
    if (report.savingsOpportunities.length) {
      const op = report.savingsOpportunities[0];
      findings.push({
        id: `opp-${op.id}`,
        group: 'opportunities',
        severity: 'good',
        icon: 'target',
        title: op.title,
        explanation: op.explanation,
        suggestion: op.suggestion,
        metric: `~${fmt(op.monthlyPotential)}/mo`,
        actionView: op.actionView,
        actionLabel: 'Review'
      });
    }

    return findings;
  }

  /* ------------------------------------------------ Public Entry Point */
  function analyze(store, options) {
    const opts = options || {};
    const s = store || {};
    const txs = Array.isArray(s.tx) ? s.tx : [];
    const cats = Array.isArray(s.cats) ? s.cats : [];
    const budgets = Array.isArray(s.budgets) ? s.budgets : [];
    const goals = Array.isArray(s.goals) ? s.goals : [];
    const recurring = Array.isArray(s.recurring) ? s.recurring : [];
    const catMap = buildCatMap(cats);

    const now = opts.now instanceof Date ? new Date(opts.now.getTime()) : (typeof opts.now === 'string' && parseISODate(opts.now) ? parseISODate(opts.now) : new Date());
    const curMonth = opts.month && /^\d{4}-\d{2}$/.test(opts.month) ? opts.month : monthKey(now);
    const totalDays = daysInMonth(curMonth);
    const isCurrentCalendarMonth = curMonth === monthKey(now);
    const elapsedDays = isCurrentCalendarMonth ? Math.max(1, Math.min(totalDays, now.getDate())) : totalDays;

    const monthComparison = analyzeMonthComparison(txs, curMonth, elapsedDays, totalDays);
    const categoryTrends = analyzeCategoryTrends(txs, catMap, curMonth);
    const unusualExpenses = analyzeUnusualExpenses(txs, catMap, now);
    const spendingPatterns = analyzeSpendingPatterns(txs, curMonth, now, elapsedDays, totalDays);
    const recurringPatterns = analyzeRecurringPatterns(txs, recurring, catMap);
    const budgetRisks = analyzeBudgetRisks(budgets, txs, catMap, curMonth, elapsedDays, totalDays);
    const savingsOpportunities = analyzeSavingsOpportunities(txs, catMap, recurring, goals, categoryTrends, curMonth, opts.formatMoney);
    const incomeExpenseTrend = analyzeIncomeExpenseTrend(txs, now, opts.months || 6);

    const report = {
      methodology: 'deterministic-rules',
      label: 'Statistical rules only (no AI/ML)',
      generatedForMonth: curMonth,
      analyzedTransactions: txs.filter(t => isExpense(t) || isIncome(t)).length,
      monthComparison,
      categoryTrends,
      unusualExpenses,
      spendingPatterns,
      recurringPatterns,
      budgetRisks,
      savingsOpportunities,
      incomeExpenseTrend
    };
    report.findings = buildFindings(report, opts.formatMoney);
    return report;
  }

  return {
    analyze,
    analyzeMonthComparison,
    analyzeCategoryTrends,
    analyzeUnusualExpenses,
    analyzeSpendingPatterns,
    analyzeRecurringPatterns,
    analyzeBudgetRisks,
    analyzeSavingsOpportunities,
    analyzeIncomeExpenseTrend
  };
});
