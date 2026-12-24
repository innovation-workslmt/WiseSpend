/* ============================================================================
 * WiseSpend 3.0 — Smart Savings Engine
 *
 * Pure, offline, deterministic calculations for emergency fund sizing,
 * savings milestones, monthly allocation planning, goal completion
 * predictions, and contribution history extracted safely from wisespend-v2.
 *
 * Never mutates user data and requires zero changes to the v2 storage schema.
 * UMD export: works as `window.SmartSavings` in Electron / Capacitor WebView
 * and `require('./savings.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SmartSavings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MILESTONES = [25, 50, 75, 100];
  const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };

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

  function shiftMonth(dt, delta) {
    return new Date(dt.getFullYear(), dt.getMonth() + delta, 1);
  }

  function monthsBetween(fromDt, toDt) {
    return (toDt.getFullYear() - fromDt.getFullYear()) * 12 + (toDt.getMonth() - fromDt.getMonth());
  }

  function addMonths(dt, months) {
    const m = Math.max(0, Math.ceil(months));
    return new Date(dt.getFullYear(), dt.getMonth() + m, Math.min(28, dt.getDate()));
  }

  function resolveNow(now) {
    if (now instanceof Date) return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return parseISODate(now) || new Date();
  }

  /* ------------------------------------------------ 1. Contribution History */
  function extractContributionHistory(txs, goals, accounts) {
    const list = Array.isArray(txs) ? txs : [];
    const goalList = Array.isArray(goals) ? goals : [];
    const accMap = new Map();
    (Array.isArray(accounts) ? accounts : []).forEach(a => { if (a && a.id) accMap.set(a.id, a); });

    const goalById = new Map();
    const goalByName = new Map();
    goalList.forEach(g => {
      if (!g) return;
      if (g.id) goalById.set(g.id, g);
      if (g.name) goalByName.set(String(g.name).trim().toLowerCase(), g);
    });

    const entries = [];
    for (const t of list) {
      if (!t || !(num(t.amount) > 0)) continue;
      const note = String(t.note || '').trim();
      let dir = null;
      let rawGoalName = '';

      if (/^savings withdrawal:\s*/i.test(note) && t.type === 'income') {
        dir = 'out';
        rawGoalName = note.replace(/^savings withdrawal:\s*/i, '').trim();
      } else if (/^savings:\s*/i.test(note) && t.type === 'expense') {
        dir = 'in';
        rawGoalName = note.replace(/^savings:\s*/i, '').trim();
      } else if (t.goalId && (t.type === 'expense' || t.type === 'income')) {
        dir = t.type === 'expense' ? 'in' : 'out';
        rawGoalName = note;
      } else {
        continue;
      }

      const matched = (t.goalId && goalById.get(t.goalId)) || goalByName.get(rawGoalName.toLowerCase()) || null;
      const acc = accMap.get(t.acc);
      entries.push({
        txId: t.id || '',
        date: String(t.date || '').slice(0, 10),
        direction: dir,
        amount: round2(num(t.amount)),
        goalId: matched ? matched.id : (t.goalId || ''),
        goalName: matched ? matched.name : (rawGoalName || 'Savings goal'),
        accountId: t.acc || '',
        accountName: acc ? acc.name : '—'
      });
    }

    entries.sort((a, b) => b.date.localeCompare(a.date) || String(b.txId).localeCompare(String(a.txId)));

    const totalContributed = round2(entries.filter(e => e.direction === 'in').reduce((s, e) => s + e.amount, 0));
    const totalWithdrawn = round2(entries.filter(e => e.direction === 'out').reduce((s, e) => s + e.amount, 0));
    const netContributed = round2(totalContributed - totalWithdrawn);
    const months = new Set(entries.map(e => e.date.slice(0, 7)).filter(Boolean));
    const avgMonthlyContribution = months.size ? round2(netContributed / months.size) : 0;

    const byGoal = {};
    for (const e of entries) {
      const k = e.goalId || e.goalName.toLowerCase();
      if (!byGoal[k]) byGoal[k] = { contributed: 0, withdrawn: 0, net: 0, count: 0, months: new Set() };
      const b = byGoal[k];
      b.count += 1;
      if (e.direction === 'in') b.contributed += e.amount;
      else b.withdrawn += e.amount;
      b.net = b.contributed - b.withdrawn;
      if (e.date.length >= 7) b.months.add(e.date.slice(0, 7));
    }

    const perGoalPace = {};
    Object.entries(byGoal).forEach(([k, b]) => {
      perGoalPace[k] = {
        contributed: round2(b.contributed),
        withdrawn: round2(b.withdrawn),
        net: round2(b.net),
        count: b.count,
        avgMonthly: b.months.size ? round2(b.net / b.months.size) : 0
      };
    });

    return {
      entries,
      totalContributed,
      totalWithdrawn,
      netContributed,
      activeMonths: months.size,
      avgMonthlyContribution,
      perGoalPace
    };
  }

  /* ------------------------------------------------ 2. Savings Milestones */
  function computeMilestones(saved, target) {
    const s = Math.max(0, num(saved));
    const t = Math.max(0, num(target));
    if (t <= 0) {
      return { pct: 0, reached: [], next: null, remainingToNext: 0, completed: false };
    }
    const pct = Math.min(100, round2((s / t) * 100));
    const stages = MILESTONES.map(m => ({
      pct: m,
      amount: round2((t * m) / 100),
      reached: s + 0.005 >= (t * m) / 100
    }));
    const next = stages.find(st => !st.reached) || null;
    return {
      pct,
      stages,
      reached: stages.filter(st => st.reached).map(st => st.pct),
      next,
      remainingToNext: next ? round2(Math.max(0, next.amount - s)) : 0,
      completed: s + 0.005 >= t
    };
  }

  /* ------------------------------------------------ 3. Baseline Essentials & Surplus */
  function estimateMonthlyBaselines(txs, cats, now) {
    const dtNow = resolveNow(now);
    const list = Array.isArray(txs) ? txs : [];
    const essentialIds = new Set(
      (Array.isArray(cats) ? cats : []).filter(c => c && c.type === 'expense' && c.essential).map(c => c.id)
    );

    const lookback = [
      monthKey(shiftMonth(dtNow, -1)),
      monthKey(shiftMonth(dtNow, -2)),
      monthKey(shiftMonth(dtNow, -3))
    ];
    const curMonth = monthKey(dtNow);
    const candidates = lookback.some(m => list.some(t => t && String(t.date || '').startsWith(m))) ? lookback : [curMonth];

    let essSum = 0, totalExpSum = 0, netSum = 0, activeExpMonths = 0, activeNetMonths = 0;
    for (const ym of candidates) {
      let mEss = 0, mExp = 0, mInc = 0;
      for (const t of list) {
        if (!t || !String(t.date || '').startsWith(ym)) continue;
        const amt = num(t.amount);
        if (!(amt > 0)) continue;
        if (t.type === 'expense') {
          mExp += amt;
          if (essentialIds.has(t.cat)) mEss += amt;
        } else if (t.type === 'income') {
          mInc += amt;
        }
      }
      if (mExp > 0) { essSum += mEss; totalExpSum += mExp; activeExpMonths += 1; }
      if (mInc > 0 || mExp > 0) { netSum += (mInc - mExp); activeNetMonths += 1; }
    }

    const avgEssential = activeExpMonths ? round2(essSum / activeExpMonths) : 0;
    const avgTotalExpense = activeExpMonths ? round2(totalExpSum / activeExpMonths) : 0;
    const avgMonthlySurplus = activeNetMonths ? round2(Math.max(0, netSum / activeNetMonths)) : 0;

    return {
      source: avgEssential > 0 ? 'essential-categories' : (avgTotalExpense > 0 ? 'total-expenses' : 'none'),
      monthsSampled: activeExpMonths,
      avgEssentialExpense: avgEssential,
      avgTotalExpense,
      suggestedMonthlyExpense: avgEssential > 0 ? avgEssential : avgTotalExpense,
      avgMonthlySurplus
    };
  }

  /* ------------------------------------------------ 4. Emergency Fund Calculator */
  function calculateEmergencyFund(opts) {
    const o = opts || {};
    const monthlyExpenses = Math.max(0, num(o.monthlyExpenses));
    const months = Math.max(1, Math.min(24, Math.round(num(o.months) || 6)));
    const currentSaved = Math.max(0, num(o.currentSaved));
    const monthlyContribution = Math.max(0, num(o.monthlyContribution));

    const recommendedTarget = round2(monthlyExpenses * months);
    const gap = round2(Math.max(0, recommendedTarget - currentSaved));
    const pctFunded = recommendedTarget > 0 ? Math.min(100, round2((currentSaved / recommendedTarget) * 100)) : 0;
    const monthsCovered = monthlyExpenses > 0 ? round2(currentSaved / monthlyExpenses) : 0;
    const monthsToGoal = gap <= 0 ? 0 : (monthlyContribution > 0 ? Math.ceil(gap / monthlyContribution) : null);

    let estimatedDate = null;
    if (monthsToGoal === 0) estimatedDate = dateKey(resolveNow(o.now));
    else if (monthsToGoal != null && monthsToGoal <= 600) estimatedDate = dateKey(addMonths(resolveNow(o.now), monthsToGoal));

    return {
      monthlyExpenses,
      months,
      currentSaved,
      monthlyContribution,
      recommendedTarget,
      gap,
      pctFunded,
      monthsCovered,
      monthsToGoal,
      estimatedDate,
      fullyFunded: recommendedTarget > 0 && gap === 0
    };
  }

  /* ------------------------------------------------ 5. Goal Completion Prediction */
  function predictGoalCompletion(goal, opts) {
    const o = opts || {};
    const g = goal || {};
    const nowDt = resolveNow(o.now);
    const target = Math.max(0, num(g.target));
    const saved = Math.max(0, num(g.saved));
    const remaining = round2(Math.max(0, target - saved));
    const targetDt = parseISODate(g.targetDate) || nowDt;
    const monthsUntilTarget = Math.max(1, monthsBetween(nowDt, targetDt));
    const requiredMonthly = remaining > 0 ? round2(remaining / monthsUntilTarget) : 0;
    const overdue = remaining > 0 && targetDt.getTime() < nowDt.getTime();

    if (remaining <= 0 && target > 0) {
      return {
        goalId: g.id || '',
        name: g.name || 'Goal',
        remaining: 0,
        requiredMonthly: 0,
        monthsUntilTarget,
        monthlyPace: 0,
        paceSource: 'completed',
        predictedMonths: 0,
        predictedDate: dateKey(nowDt),
        status: 'completed',
        monthlyShortfall: 0
      };
    }

    const plannedPace = Math.max(0, num(o.plannedMonthly));
    const observedPace = Math.max(0, num(o.observedMonthly));
    const monthlyPace = plannedPace > 0 ? plannedPace : observedPace;
    const paceSource = plannedPace > 0 ? 'planned' : (observedPace > 0 ? 'history' : 'none');

    if (monthlyPace <= 0) {
      return {
        goalId: g.id || '',
        name: g.name || 'Goal',
        remaining,
        requiredMonthly,
        monthsUntilTarget,
        monthlyPace: 0,
        paceSource: 'none',
        predictedMonths: null,
        predictedDate: null,
        status: overdue ? 'overdue' : 'no-pace',
        monthlyShortfall: requiredMonthly
      };
    }

    const predictedMonths = Math.ceil(remaining / monthlyPace);
    const predictedDate = predictedMonths <= 600 ? dateKey(addMonths(nowDt, predictedMonths)) : null;
    const shortfall = round2(Math.max(0, requiredMonthly - monthlyPace));

    let status = 'on-track';
    if (overdue) status = 'overdue';
    else if (monthlyPace + 0.5 >= requiredMonthly * 1.15) status = 'ahead';
    else if (monthlyPace + 0.5 >= requiredMonthly) status = 'on-track';
    else status = 'behind';

    return {
      goalId: g.id || '',
      name: g.name || 'Goal',
      remaining,
      requiredMonthly,
      monthsUntilTarget,
      monthlyPace: round2(monthlyPace),
      paceSource,
      predictedMonths,
      predictedDate,
      status,
      monthlyShortfall: shortfall
    };
  }

  /* ------------------------------------------------ 6. Monthly Allocation Planner */
  function planAllocations(goals, monthlyPool, strategy, now) {
    const pool = Math.max(0, round2(num(monthlyPool)));
    const mode = ['deadline', 'priority', 'equal'].includes(strategy) ? strategy : 'deadline';
    const nowDt = resolveNow(now);
    const active = (Array.isArray(goals) ? goals : []).filter(g => g && num(g.target) > num(g.saved));

    if (!active.length) {
      return { strategy: mode, monthlyPool: pool, allocatedTotal: 0, unallocated: pool, items: [] };
    }

    const enriched = active.map(g => {
      const target = num(g.target);
      const saved = num(g.saved);
      const remaining = round2(target - saved);
      const targetDt = parseISODate(g.targetDate) || nowDt;
      const monthsLeft = Math.max(1, monthsBetween(nowDt, targetDt));
      const required = remaining / monthsLeft;
      const priority = PRIORITY_WEIGHT[g.priority] ? g.priority : 'medium';
      return { g, remaining, monthsLeft, required, priority, weight: 1 };
    });

    if (mode === 'deadline') {
      enriched.forEach(x => { x.weight = Math.max(1, x.required); });
    } else if (mode === 'priority') {
      enriched.forEach(x => { x.weight = PRIORITY_WEIGHT[x.priority] || 2; });
    } else {
      enriched.forEach(x => { x.weight = 1; });
    }

    const weightSum = enriched.reduce((s, x) => s + x.weight, 0) || 1;
    let allocatedTotal = 0;

    const items = enriched.map(x => {
      const rawShare = pool * (x.weight / weightSum);
      const capped = round2(Math.min(x.remaining, rawShare));
      allocatedTotal += capped;
      const pctOfPool = pool > 0 ? round2((capped / pool) * 100) : 0;
      const monthsAtPlan = capped > 0 ? Math.ceil(x.remaining / capped) : null;
      return {
        goalId: x.g.id || '',
        name: x.g.name || 'Goal',
        priority: x.priority,
        remaining: x.remaining,
        requiredMonthly: round2(x.required),
        allocatedMonthly: capped,
        pctOfPool,
        monthsAtPlan,
        estimatedDate: monthsAtPlan != null && monthsAtPlan <= 600 ? dateKey(addMonths(nowDt, monthsAtPlan)) : null
      };
    });

    allocatedTotal = round2(allocatedTotal);
    const unallocated = round2(Math.max(0, pool - allocatedTotal));
    items.sort((a, b) => b.allocatedMonthly - a.allocatedMonthly || (a.monthsAtPlan == null ? Infinity : a.monthsAtPlan) - (b.monthsAtPlan == null ? Infinity : b.monthsAtPlan));

    return { strategy: mode, monthlyPool: pool, allocatedTotal, unallocated, items };
  }

  /* ------------------------------------------------ Public Summary Builder */
  function analyze(store, options) {
    const opts = options || {};
    const s = store || {};
    const goals = Array.isArray(s.goals) ? s.goals : [];
    const txs = Array.isArray(s.tx) ? s.tx : [];
    const cats = Array.isArray(s.cats) ? s.cats : [];
    const accounts = Array.isArray(s.accounts) ? s.accounts : [];
    const nowDt = resolveNow(opts.now);

    const totalTarget = round2(goals.reduce((sum, g) => sum + Math.max(0, num(g && g.target)), 0));
    const totalSaved = round2(goals.reduce((sum, g) => sum + Math.max(0, num(g && g.saved)), 0));
    const combinedMilestones = computeMilestones(totalSaved, totalTarget);
    const baselines = estimateMonthlyBaselines(txs, cats, nowDt);
    const history = extractContributionHistory(txs, goals, accounts);

    const pool = opts.monthlyPool != null && Number.isFinite(num(opts.monthlyPool))
      ? Math.max(0, num(opts.monthlyPool))
      : baselines.avgMonthlySurplus;
    const plan = planAllocations(goals, pool, opts.strategy || 'deadline', nowDt);
    const planByGoal = new Map(plan.items.map(it => [it.goalId, it]));

    const efGoal = goals.find(g => g && /emergency/i.test(String(g.name || '')));
    const emergencyMonthlyExp = opts.efMonthlyExpense != null && num(opts.efMonthlyExpense) > 0
      ? num(opts.efMonthlyExpense)
      : baselines.suggestedMonthlyExpense;
    const emergencySaved = opts.efCurrentSaved != null && num(opts.efCurrentSaved) >= 0
      ? num(opts.efCurrentSaved)
      : (efGoal ? Math.max(0, num(efGoal.saved)) : 0);
    const emergencyFund = calculateEmergencyFund({
      monthlyExpenses: emergencyMonthlyExp,
      months: opts.efMonths || 6,
      currentSaved: emergencySaved,
      monthlyContribution: pool,
      now: nowDt
    });

    const goalReports = goals.map(g => {
      const milestones = computeMilestones(g.saved, g.target);
      const paceEntry = history.perGoalPace[g.id] || history.perGoalPace[String(g.name || '').trim().toLowerCase()];
      const planned = planByGoal.get(g.id);
      const prediction = predictGoalCompletion(g, {
        now: nowDt,
        observedMonthly: paceEntry ? Math.max(0, paceEntry.avgMonthly) : 0,
        plannedMonthly: planned ? planned.allocatedMonthly : 0
      });
      return {
        goalId: g.id,
        name: g.name,
        priority: PRIORITY_WEIGHT[g.priority] ? g.priority : 'medium',
        milestones,
        prediction,
        observedMonthly: paceEntry ? paceEntry.avgMonthly : 0,
        contributionsCount: paceEntry ? paceEntry.count : 0
      };
    });

    return {
      totalTarget,
      totalSaved,
      combinedMilestones,
      baselines,
      emergencyFund,
      emergencyGoalId: efGoal ? efGoal.id : null,
      plan,
      history,
      goalReports
    };
  }

  return {
    analyze,
    extractContributionHistory,
    computeMilestones,
    estimateMonthlyBaselines,
    calculateEmergencyFund,
    predictGoalCompletion,
    planAllocations
  };
});
