/* ============================================================================
 * WiseSpend 3.0 — Wealth & Debt Management Engine
 *
 * Pure, offline, deterministic calculations for asset/investment tracking,
 * liabilities, reducing-balance loan EMI schedules, extra-payment payoff
 * comparisons (Avalanche vs. Snowball), debt reduction progress, and
 * 12-month net worth history.
 *
 * Privacy & honesty guarantee:
 * - Zero network calls; all valuations are manually entered by the user and
 *   explicitly marked as `manual` (never presented as live market prices).
 * - Preserves full backward compatibility with wisespend-v2.
 *
 * UMD export: works as `window.Wealth` in Electron / Capacitor WebView
 * and `require('./wealth.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Wealth = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const INVESTMENT_KINDS = new Set(['investment', 'deposit', 'gold', 'crypto']);
  const ASSET_KIND_LABELS = {
    investment: 'Investment',
    deposit: 'Fixed deposit',
    gold: 'Gold / bullion',
    crypto: 'Crypto',
    property: 'Property',
    vehicle: 'Vehicle',
    other: 'Other asset'
  };
  const LIAB_KIND_LABELS = {
    credit_card: 'Credit card',
    personal: 'Personal debt',
    tax: 'Tax due',
    medical: 'Medical',
    other: 'Other liability'
  };
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

  function addMonthsClamped(dt, months) {
    const total = dt.getMonth() + months;
    const ty = dt.getFullYear() + Math.floor(total / 12);
    const tm = ((total % 12) + 12) % 12;
    const lastDay = new Date(ty, tm + 1, 0).getDate();
    return new Date(ty, tm, Math.min(dt.getDate(), lastDay));
  }

  function resolveNow(now) {
    if (now instanceof Date) return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return parseISODate(now) || new Date();
  }

  /* ------------------------------------------------ 1. Standard EMI Formula */
  function computeEmi(principal, annualRatePct, tenureMonths) {
    const P = Math.max(0, num(principal));
    const n = Math.floor(num(tenureMonths));
    const r = Math.max(0, num(annualRatePct)) / 100 / 12;
    if (P <= 0 || n <= 0) return 0;
    if (r === 0) return round2(P / n);
    const factor = Math.pow(1 + r, n);
    return round2((P * r * factor) / (factor - 1));
  }

  /* ------------------------------------------------ 2. Loan Amortization */
  function amortizeLoan(loan, options) {
    const opts = options || {};
    const l = loan || {};
    const principal = Math.max(0, num(l.principal));
    const remaining = Math.max(0, num(l.remaining != null ? l.remaining : principal));
    const annualRate = Math.max(0, num(l.rate));
    const monthlyRate = annualRate / 100 / 12;
    const baseEmi = Math.max(0, num(l.emi)) || (l.tenureMonths ? computeEmi(remaining, annualRate, l.tenureMonths) : 0);
    const extraMonthly = Math.max(0, num(opts.extraMonthly != null ? opts.extraMonthly : l.extraMonthly));
    const maxMonths = Math.max(12, Math.min(600, Math.floor(num(opts.maxMonths) || 600)));
    const startDt = resolveNow(opts.now || l.startDate);

    const paidOff = round2(Math.max(0, principal - remaining));
    const paidOffPct = principal > 0 ? Math.min(100, round2((paidOff / principal) * 100)) : (remaining <= 0 ? 100 : 0);

    if (remaining <= 0.005) {
      return {
        id: l.id || '',
        name: l.name || 'Loan',
        principal: round2(principal),
        remaining: 0,
        rate: annualRate,
        emi: round2(baseEmi),
        extraMonthly: round2(extraMonthly),
        effectivePayment: round2(baseEmi + extraMonthly),
        paidOff,
        paidOffPct: 100,
        status: 'paid-off',
        monthsToPayoff: 0,
        payoffDate: dateKey(startDt),
        totalInterest: 0,
        totalPayment: 0,
        baselineMonths: 0,
        baselineInterest: 0,
        monthsSaved: 0,
        interestSaved: 0,
        schedule: []
      };
    }

    function simulate(payment) {
      if (!(payment > 0)) return { status: 'no-emi', months: null, totalInterest: 0, totalPayment: 0, schedule: [] };
      const firstInterest = remaining * monthlyRate;
      if (payment <= firstInterest + 0.0001 && monthlyRate > 0) {
        return { status: 'insufficient-emi', months: null, totalInterest: 0, totalPayment: 0, schedule: [] };
      }
      let bal = remaining;
      let totalInterest = 0;
      let totalPayment = 0;
      const schedule = [];
      let m = 0;
      while (bal > 0.005 && m < maxMonths) {
        m += 1;
        const interest = bal * monthlyRate;
        let principalPaid = payment - interest;
        let actualPayment = payment;
        if (principalPaid >= bal) {
          principalPaid = bal;
          actualPayment = bal + interest;
          bal = 0;
        } else {
          bal -= principalPaid;
        }
        totalInterest += interest;
        totalPayment += actualPayment;
        schedule.push({
          month: m,
          date: dateKey(addMonthsClamped(startDt, m)),
          payment: round2(actualPayment),
          principalPaid: round2(principalPaid),
          interestPaid: round2(interest),
          balance: round2(bal),
          cumulativeInterest: round2(totalInterest)
        });
      }
      if (bal > 0.005) {
        return { status: 'exceeds-cap', months: maxMonths, totalInterest: round2(totalInterest), totalPayment: round2(totalPayment), schedule };
      }
      return { status: 'active', months: m, totalInterest: round2(totalInterest), totalPayment: round2(totalPayment), schedule };
    }

    const baseline = simulate(baseEmi);
    const current = simulate(baseEmi + extraMonthly);

    const monthsSaved = (baseline.months != null && current.months != null && baseline.status === 'active' && current.status === 'active')
      ? Math.max(0, baseline.months - current.months)
      : 0;
    const interestSaved = (baseline.status === 'active' && current.status === 'active')
      ? round2(Math.max(0, baseline.totalInterest - current.totalInterest))
      : 0;

    return {
      id: l.id || '',
      name: l.name || 'Loan',
      principal: round2(principal),
      remaining: round2(remaining),
      rate: annualRate,
      emi: round2(baseEmi),
      extraMonthly: round2(extraMonthly),
      effectivePayment: round2(baseEmi + extraMonthly),
      paidOff,
      paidOffPct,
      status: current.status,
      monthsToPayoff: current.months,
      payoffDate: (current.months != null && current.status === 'active') ? dateKey(addMonthsClamped(startDt, current.months)) : null,
      totalInterest: current.totalInterest,
      totalPayment: current.totalPayment,
      baselineMonths: baseline.months,
      baselineInterest: baseline.totalInterest,
      monthsSaved,
      interestSaved,
      schedule: current.schedule
    };
  }

  /* ------------------------------------------------ 3. Payoff Strategies */
  function simulateStrategy(loans, extraMonthlyPool, mode) {
    const active = (Array.isArray(loans) ? loans : [])
      .filter(l => l && num(l.remaining) > 0.005 && num(l.emi) > 0)
      .map(l => ({
        id: l.id || '',
        name: l.name || 'Loan',
        balance: Math.max(0, num(l.remaining)),
        monthlyRate: Math.max(0, num(l.rate)) / 100 / 12,
        rate: Math.max(0, num(l.rate)),
        emi: Math.max(0, num(l.emi))
      }));

    if (!active.length) return { strategy: mode, months: 0, totalInterest: 0, order: [], capped: false };

    const extra = Math.max(0, num(extraMonthlyPool));
    const maxMonths = 600;
    const payoffOrder = [];
    let totalInterest = 0;
    let m = 0;

    while (active.some(a => a.balance > 0.005) && m < maxMonths) {
      m += 1;
      // 1. Accrue monthly interest
      for (const a of active) {
        if (a.balance <= 0.005) continue;
        const interest = a.balance * a.monthlyRate;
        a.balance += interest;
        totalInterest += interest;
      }

      // 2. Pay minimum EMI on each active loan; freed EMIs roll into extra snowball pool
      let pool = extra;
      for (const a of active) {
        if (a.balance <= 0.005) {
          pool += a.emi;
          continue;
        }
        const pay = Math.min(a.balance, a.emi);
        a.balance -= pay;
        if (a.balance <= 0.005) {
          a.balance = 0;
          pool += Math.max(0, a.emi - pay);
          if (!payoffOrder.includes(a.name)) payoffOrder.push(a.name);
        }
      }

      // 3. Direct rolled-over + extra pool by strategy priority
      const targets = active
        .filter(a => a.balance > 0.005)
        .sort((a, b) => mode === 'avalanche'
          ? (b.rate - a.rate || a.balance - b.balance)
          : (a.balance - b.balance || b.rate - a.rate));

      for (const t of targets) {
        if (pool <= 0.005) break;
        const pay = Math.min(t.balance, pool);
        t.balance -= pay;
        pool -= pay;
        if (t.balance <= 0.005) {
          t.balance = 0;
          if (!payoffOrder.includes(t.name)) payoffOrder.push(t.name);
        }
      }
    }

    const capped = active.some(a => a.balance > 0.005);
    return {
      strategy: mode,
      months: m,
      totalInterest: round2(totalInterest),
      order: payoffOrder,
      capped
    };
  }

  function compareDebtStrategies(loans, extraMonthlyPool) {
    const avalanche = simulateStrategy(loans, extraMonthlyPool, 'avalanche');
    const snowball = simulateStrategy(loans, extraMonthlyPool, 'snowball');
    const interestAdvantage = round2(snowball.totalInterest - avalanche.totalInterest);
    return {
      extraMonthlyPool: round2(Math.max(0, num(extraMonthlyPool))),
      avalanche,
      snowball,
      recommended: interestAdvantage >= 1 ? 'avalanche' : (snowball.months < avalanche.months ? 'snowball' : 'avalanche'),
      avalancheSavings: round2(Math.max(0, interestAdvantage))
    };
  }

  /* ------------------------------------------------ 4. Investments & Assets */
  function summarizeInvestments(assets) {
    const list = Array.isArray(assets) ? assets : [];
    const holdings = list.map(a => {
      const value = Math.max(0, num(a && a.value));
      const kind = ASSET_KIND_LABELS[a && a.kind] ? a.kind : 'other';
      const isInvestment = INVESTMENT_KINDS.has(kind);
      const costBasisRaw = num(a && a.costBasis);
      const hasCostBasis = costBasisRaw > 0;
      const costBasis = hasCostBasis ? round2(costBasisRaw) : null;
      const gain = hasCostBasis ? round2(value - costBasisRaw) : null;
      const gainPct = hasCostBasis ? round2(((value - costBasisRaw) / costBasisRaw) * 100) : null;
      return {
        id: (a && a.id) || '',
        name: (a && a.name) || 'Asset',
        kind,
        kindLabel: ASSET_KIND_LABELS[kind],
        isInvestment,
        value: round2(value),
        costBasis,
        gain,
        gainPct,
        units: a && num(a.units) > 0 ? num(a.units) : null,
        valuedAt: (a && typeof a.valuedAt === 'string' && parseISODate(a.valuedAt)) ? a.valuedAt : '',
        notes: (a && typeof a.notes === 'string') ? a.notes : '',
        valuationSource: 'manual'
      };
    });

    const investmentItems = holdings.filter(h => h.isInvestment);
    const totalAssetValue = round2(holdings.reduce((s, h) => s + h.value, 0));
    const totalInvestmentValue = round2(investmentItems.reduce((s, h) => s + h.value, 0));
    const withBasis = holdings.filter(h => h.costBasis != null);
    const totalCostBasis = round2(withBasis.reduce((s, h) => s + h.costBasis, 0));
    const totalValueWithBasis = round2(withBasis.reduce((s, h) => s + h.value, 0));
    const totalGain = withBasis.length ? round2(totalValueWithBasis - totalCostBasis) : null;
    const totalGainPct = (withBasis.length && totalCostBasis > 0) ? round2((totalGain / totalCostBasis) * 100) : null;

    holdings.sort((a, b) => b.value - a.value);

    return {
      holdings,
      investmentCount: investmentItems.length,
      totalAssetValue,
      totalInvestmentValue,
      totalCostBasis: withBasis.length ? totalCostBasis : null,
      totalGain,
      totalGainPct,
      valuationSource: 'manual'
    };
  }

  /* ------------------------------------------------ 5. Net Worth History */
  function buildNetWorthHistory(store, monthsCount, now) {
    const s = store || {};
    const accounts = Array.isArray(s.accounts) ? s.accounts : [];
    const txs = Array.isArray(s.tx) ? s.tx : [];
    const assets = Array.isArray(s.assets) ? s.assets : [];
    const liabilities = Array.isArray(s.liabilities) ? s.liabilities : [];
    const loans = Array.isArray(s.loans) ? s.loans : [];

    const count = Math.max(3, Math.min(24, Math.floor(num(monthsCount) || 12)));
    const anchor = resolveNow(now);
    const manualAssets = assets.reduce((sum, a) => sum + num(a && a.value), 0);
    const manualDebt = liabilities.reduce((sum, l) => sum + num(l && l.value), 0) +
      loans.reduce((sum, l) => sum + num(l && l.remaining), 0);
    const openingTotal = accounts.reduce((sum, a) => sum + num(a && a.open), 0);
    const accIds = new Set(accounts.map(a => a && a.id).filter(Boolean));

    const series = [];
    for (let i = count - 1; i >= 0; i--) {
      const monthEnd = new Date(anchor.getFullYear(), anchor.getMonth() - i + 1, 0);
      const endKey = dateKey(monthEnd);
      const ym = monthKey(monthEnd);

      let liquid = openingTotal;
      for (const t of txs) {
        if (!t || !t.date || String(t.date).slice(0, 10) > endKey) continue;
        const amt = num(t.amount);
        if (!(amt > 0)) continue;
        if (t.type === 'income' && accIds.has(t.acc)) liquid += amt;
        else if (t.type === 'expense' && accIds.has(t.acc)) liquid -= amt;
        else if (t.type === 'transfer') {
          if (accIds.has(t.acc)) liquid -= amt;
          if (accIds.has(t.to)) liquid += amt;
        }
      }

      const totAssets = round2(liquid + manualAssets);
      const totDebt = round2(manualDebt);
      series.push({
        month: ym,
        label: MONTHS_SHORT[monthEnd.getMonth()],
        full: `${MONTHS_SHORT[monthEnd.getMonth()]} ${monthEnd.getFullYear()}`,
        liquidBalance: round2(liquid),
        manualAssets: round2(manualAssets),
        totalAssets: totAssets,
        totalDebt: totDebt,
        netWorth: round2(totAssets - totDebt)
      });
    }

    const first = series[0];
    const last = series[series.length - 1];
    const changeAmount = (first && last) ? round2(last.netWorth - first.netWorth) : 0;
    const changePct = (first && last && Math.abs(first.netWorth) > 0.01)
      ? round2((changeAmount / Math.abs(first.netWorth)) * 100)
      : null;

    return {
      series,
      changeAmount,
      changePct,
      manualValuationNote: 'Historical trend tracks actual ledger account balances; manual assets, liabilities, and loans reflect latest entered values.'
    };
  }

  /* ------------------------------------------------ Public Summary Builder */
  function analyze(store, options) {
    const opts = options || {};
    const s = store || {};
    const accounts = Array.isArray(s.accounts) ? s.accounts : [];
    const txs = Array.isArray(s.tx) ? s.tx : [];
    const assets = Array.isArray(s.assets) ? s.assets : [];
    const liabilities = Array.isArray(s.liabilities) ? s.liabilities : [];
    const loans = Array.isArray(s.loans) ? s.loans : [];
    const extraMonthly = Math.max(0, num(opts.extraMonthly));
    const nowDt = resolveNow(opts.now);

    const liquidAssets = round2(accounts.reduce((sum, a) => {
      let b = num(a && a.open);
      for (const t of txs) {
        if (!t) continue;
        const amt = num(t.amount);
        if (t.type === 'income' && t.acc === a.id) b += amt;
        else if (t.type === 'expense' && t.acc === a.id) b -= amt;
        else if (t.type === 'transfer') {
          if (t.acc === a.id) b -= amt;
          if (t.to === a.id) b += amt;
        }
      }
      return sum + b;
    }, 0));

    const investments = summarizeInvestments(assets);
    const manualLiabilities = round2(liabilities.reduce((sum, l) => sum + num(l && l.value), 0));
    const loanRemaining = round2(loans.reduce((sum, l) => sum + num(l && l.remaining), 0));
    const totalAssets = round2(liquidAssets + investments.totalAssetValue);
    const totalDebt = round2(manualLiabilities + loanRemaining);
    const netWorth = round2(totalAssets - totalDebt);
    const debtToAssetRatio = totalAssets > 0 ? round2((Math.max(0, totalDebt) / totalAssets) * 100) : (totalDebt > 0 ? 100 : 0);

    const loanSchedules = loans.map(l => amortizeLoan(l, { extraMonthly, now: nowDt }));
    const totalMonthlyEmi = round2(loans.reduce((sum, l) => sum + Math.max(0, num(l && l.emi)), 0));
    const totalRemainingInterest = round2(loanSchedules.reduce((sum, ls) => sum + ls.totalInterest, 0));
    const totalLoanPrincipal = round2(loans.reduce((sum, l) => sum + Math.max(0, num(l && l.principal)), 0));
    const totalLoanPaidOff = round2(loanSchedules.reduce((sum, ls) => sum + ls.paidOff, 0));
    const debtPaidOffPct = totalLoanPrincipal > 0 ? Math.min(100, round2((totalLoanPaidOff / totalLoanPrincipal) * 100)) : 0;

    const weightedAvgRate = loanRemaining > 0
      ? round2(loans.reduce((sum, l) => sum + Math.max(0, num(l && l.remaining)) * Math.max(0, num(l && l.rate)), 0) / loanRemaining)
      : 0;

    const debtStrategies = compareDebtStrategies(loans, extraMonthly);
    const history = buildNetWorthHistory(s, opts.historyMonths || 12, nowDt);

    const breakdownMap = new Map();
    if (liquidAssets > 0) breakdownMap.set('cash', { key: 'cash', label: 'Bank & cash accounts', value: round2(liquidAssets), source: 'ledger' });
    for (const h of investments.holdings) {
      if (h.value <= 0) continue;
      const cur = breakdownMap.get(h.kind) || { key: h.kind, label: h.kindLabel, value: 0, source: 'manual' };
      cur.value = round2(cur.value + h.value);
      breakdownMap.set(h.kind, cur);
    }
    const positiveTotal = Math.max(0, Array.from(breakdownMap.values()).reduce((s2, x) => s2 + x.value, 0));
    const assetBreakdown = Array.from(breakdownMap.values())
      .map(x => ({ ...x, sharePct: positiveTotal > 0 ? round2((x.value / positiveTotal) * 100) : 0 }))
      .sort((a, b) => b.value - a.value);

    return {
      netWorth,
      totalAssets,
      liquidAssets,
      manualAssetsTotal: investments.totalAssetValue,
      totalDebt,
      manualLiabilities,
      loanRemaining,
      debtToAssetRatio,
      totalMonthlyEmi,
      totalRemainingInterest,
      totalLoanPrincipal,
      totalLoanPaidOff,
      debtPaidOffPct,
      weightedAvgRate,
      extraMonthly: round2(extraMonthly),
      loanSchedules,
      debtStrategies,
      investments,
      assetBreakdown,
      history,
      valuationSource: 'manual'
    };
  }

  return {
    ASSET_KIND_LABELS,
    LIAB_KIND_LABELS,
    computeEmi,
    amortizeLoan,
    compareDebtStrategies,
    summarizeInvestments,
    buildNetWorthHistory,
    analyze
  };
});
