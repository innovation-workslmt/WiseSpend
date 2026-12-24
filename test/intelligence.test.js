const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const Intelligence = require('../intelligence.js');

const baseCats = [
  { id: 'c-food', name: 'Food', emoji: '🍜', type: 'expense', color: '#E5B967', essential: true },
  { id: 'c-shop', name: 'Shopping', emoji: '🛍️', type: 'expense', color: '#E398BA', essential: false },
  { id: 'c-util', name: 'Bills', emoji: '⚡', type: 'expense', color: '#6FB5DF', essential: true },
  { id: 'c-sal', name: 'Salary', emoji: '💼', type: 'income', color: '#55C995', essential: false }
];

const baseAccounts = [
  { id: 'a1', name: 'Main', bank: 'HDFC', type: 'savings', open: 20000, color: '#55C995' },
  { id: 'a2', name: 'Wallet', bank: 'Cash', type: 'cash', open: 5000, color: '#A7E5B5' }
];

test('Intelligence handles empty and sparse ledgers safely without NaN', () => {
  const report = Intelligence.analyze({ accounts: [], cats: [], tx: [], budgets: [], goals: [], recurring: [] }, { now: '2026-12-15' });
  assert.equal(report.methodology, 'deterministic-rules');
  assert.match(report.label, /no AI\/ML/i);
  assert.equal(report.analyzedTransactions, 0);
  assert.equal(report.monthComparison.currentExpense, 0);
  assert.equal(report.categoryTrends.length, 0);
  assert.equal(report.unusualExpenses.length, 0);
  assert.equal(report.recurringPatterns.length, 0);
  assert.equal(report.budgetRisks.length, 0);
  assert.equal(report.savingsOpportunities.length, 0);
  assert.equal(report.incomeExpenseTrend.direction, 'insufficient');
  assert.ok(!JSON.stringify(report).includes('NaN'));
});

test('Intelligence excludes transfers and computes pace-adjusted month comparison', () => {
  const tx = [
    { id: 't1', type: 'income', amount: 80000, date: '2026-11-01', acc: 'a1', cat: 'c-sal' },
    { id: 't2', type: 'expense', amount: 20000, date: '2026-11-10', acc: 'a1', cat: 'c-food' },
    { id: 't3', type: 'transfer', amount: 50000, date: '2026-12-05', acc: 'a1', to: 'a2', note: 'Move' },
    { id: 't4', type: 'income', amount: 85000, date: '2026-12-01', acc: 'a1', cat: 'c-sal' },
    { id: 't5', type: 'expense', amount: 15000, date: '2026-12-15', acc: 'a1', cat: 'c-food' }
  ];
  const report = Intelligence.analyze({ accounts: baseAccounts, cats: baseCats, tx }, { now: '2026-12-15' });
  const mc = report.monthComparison;
  assert.equal(mc.currentExpense, 15000);
  assert.equal(mc.currentIncome, 85000);
  assert.equal(mc.previousExpense, 20000);
  assert.equal(mc.elapsedDays, 15);
  assert.equal(mc.daysInMonth, 31);
  // Pace: 15000 * 31 / 15 = 31000 (vs 20000 last month = +55%)
  assert.equal(mc.projectedExpense, 31000);
  assert.equal(mc.paceDeltaVsPrev, 55);
  assert.equal(report.analyzedTransactions, 4); // transfer excluded
});

test('Intelligence detects increasing and decreasing category trends against baseline', () => {
  const tx = [
    { id: '1', type: 'expense', amount: 2000, date: '2026-09-10', acc: 'a1', cat: 'c-shop' },
    { id: '2', type: 'expense', amount: 2000, date: '2026-10-10', acc: 'a1', cat: 'c-shop' },
    { id: '3', type: 'expense', amount: 2000, date: '2026-11-10', acc: 'a1', cat: 'c-shop' },
    { id: '4', type: 'expense', amount: 3500, date: '2026-12-12', acc: 'a1', cat: 'c-shop' },
    { id: '5', type: 'expense', amount: 5000, date: '2026-11-10', acc: 'a1', cat: 'c-food' },
    { id: '6', type: 'expense', amount: 2500, date: '2026-12-12', acc: 'a1', cat: 'c-food' }
  ];
  const trends = Intelligence.analyze({ accounts: baseAccounts, cats: baseCats, tx }, { now: '2026-12-20' }).categoryTrends;
  const shop = trends.find(t => t.categoryId === 'c-shop');
  const food = trends.find(t => t.categoryId === 'c-food');
  assert.equal(shop.direction, 'up');
  assert.equal(shop.baseline, 2000);
  assert.equal(shop.delta, 1500);
  assert.equal(shop.deltaPct, 75);
  assert.equal(food.direction, 'down');
  assert.equal(food.deltaPct, -50);
});

test('Intelligence flags unusual expenses using leave-one-out category baseline', () => {
  const tx = [
    { id: 'f1', type: 'expense', amount: 300, date: '2026-10-02', acc: 'a1', cat: 'c-food', note: 'Lunch' },
    { id: 'f2', type: 'expense', amount: 320, date: '2026-10-18', acc: 'a1', cat: 'c-food', note: 'Dinner' },
    { id: 'f3', type: 'expense', amount: 290, date: '2026-11-05', acc: 'a1', cat: 'c-food', note: 'Cafe' },
    { id: 'f4', type: 'expense', amount: 310, date: '2026-11-22', acc: 'a1', cat: 'c-food', note: 'Meals' },
    { id: 'f5', type: 'expense', amount: 2800, date: '2026-12-18', acc: 'a1', cat: 'c-food', note: 'Catering' }
  ];
  const report = Intelligence.analyze({ accounts: baseAccounts, cats: baseCats, tx }, { now: '2026-12-23' });
  assert.equal(report.unusualExpenses.length, 1);
  assert.equal(report.unusualExpenses[0].txId, 'f5');
  assert.equal(report.unusualExpenses[0].method, 'category-baseline');
  assert.ok(report.unusualExpenses[0].ratio >= 8);
});

test('Intelligence detects unscheduled recurring payment patterns and ignores already tracked ones', () => {
  const tx = [
    { id: 'r1', type: 'expense', amount: 999, date: '2026-10-05', acc: 'a1', cat: 'c-util', note: 'Cloud Storage' },
    { id: 'r2', type: 'expense', amount: 999, date: '2026-11-05', acc: 'a1', cat: 'c-util', note: 'Cloud Storage' },
    { id: 'r3', type: 'expense', amount: 999, date: '2026-12-05', acc: 'a1', cat: 'c-util', note: 'Cloud Storage' },
    { id: 'x1', type: 'expense', amount: 500, date: '2026-10-01', acc: 'a1', cat: 'c-util', note: 'Fiber Net' },
    { id: 'x2', type: 'expense', amount: 500, date: '2026-11-01', acc: 'a1', cat: 'c-util', note: 'Fiber Net' },
    { id: 'x3', type: 'expense', amount: 500, date: '2026-12-01', acc: 'a1', cat: 'c-util', note: 'Fiber Net' }
  ];
  const recurring = [
    { id: 'rec1', name: 'Fiber Net', amount: 500, freq: 'monthly', active: true, nextDate: '2027-01-01' }
  ];
  const patterns = Intelligence.analyze({ accounts: baseAccounts, cats: baseCats, tx, recurring }, { now: '2026-12-23' }).recurringPatterns;
  assert.equal(patterns.length, 1);
  assert.equal(patterns[0].label, 'Cloud Storage');
  assert.equal(patterns[0].estimatedFreq, 'monthly');
  assert.equal(patterns[0].estimatedMonthly, 999);
});

test('Intelligence evaluates weekday vs weekend patterns and half-month split', () => {
  const tx = [
    // Dec 5 2026 = Saturday, Dec 6 2026 = Sunday, Dec 8 2026 = Tuesday, Dec 20 2026 = Sunday
    { id: 'p1', type: 'expense', amount: 2000, date: '2026-12-05', acc: 'a1', cat: 'c-shop' },
    { id: 'p2', type: 'expense', amount: 1800, date: '2026-12-06', acc: 'a1', cat: 'c-shop' },
    { id: 'p3', type: 'expense', amount: 500, date: '2026-12-08', acc: 'a1', cat: 'c-food' },
    { id: 'p4', type: 'expense', amount: 2200, date: '2026-12-20', acc: 'a1', cat: 'c-shop' }
  ];
  const pat = Intelligence.analyze({ accounts: baseAccounts, cats: baseCats, tx }, { now: '2026-12-23' }).spendingPatterns;
  assert.equal(pat.weekendHigher, true);
  assert.equal(pat.weekdayDailyAvg, 500);
  assert.equal(pat.weekendDailyAvg, 2000);
  assert.equal(pat.firstHalfSpend, 4300);
  assert.equal(pat.secondHalfSpend, 2200);
  assert.equal(pat.peakDayThisMonth.date, '2026-12-20');
});

test('Intelligence identifies budget overspending risks, savings opportunities, and cash-flow trend', () => {
  const tx = [
    { id: 'i1', type: 'income', amount: 50000, date: '2026-09-01', acc: 'a1', cat: 'c-sal' },
    { id: 'e1', type: 'expense', amount: 40000, date: '2026-09-10', acc: 'a1', cat: 'c-food' },
    { id: 'i2', type: 'income', amount: 55000, date: '2026-10-01', acc: 'a1', cat: 'c-sal' },
    { id: 'e2', type: 'expense', amount: 30000, date: '2026-10-10', acc: 'a1', cat: 'c-food' },
    { id: 'i3', type: 'income', amount: 60000, date: '2026-11-01', acc: 'a1', cat: 'c-sal' },
    { id: 'e3', type: 'expense', amount: 22000, date: '2026-11-10', acc: 'a1', cat: 'c-food' },
    { id: 'i4', type: 'income', amount: 65000, date: '2026-12-01', acc: 'a1', cat: 'c-sal' },
    { id: 'e4', type: 'expense', amount: 18000, date: '2026-12-10', acc: 'a1', cat: 'c-food' },
    { id: 's1', type: 'expense', amount: 12000, date: '2026-12-11', acc: 'a1', cat: 'c-shop' }
  ];
  const budgets = [
    { id: 'b1', cat: '', month: '2026-12', limit: 35000 },
    { id: 'b2', cat: 'c-shop', month: '2026-12', limit: 10000 }
  ];
  const goals = [{ id: 'g1', name: 'Emergency Fund', target: 100000, saved: 20000, targetDate: '2027-12-01' }];
  const recurring = [{ id: 'sub1', name: 'Streaming', amount: 1000, freq: 'monthly', sub: true, active: true, nextDate: '2027-01-01' }];

  const report = Intelligence.analyze({ accounts: baseAccounts, cats: baseCats, tx, budgets, goals, recurring }, { now: '2026-12-15' });

  const shopRisk = report.budgetRisks.find(r => r.budgetId === 'b2');
  const overallRisk = report.budgetRisks.find(r => r.budgetId === 'b1');
  assert.equal(shopRisk.severity, 'over');
  assert.equal(overallRisk.severity, 'high'); // 30000/15 * 31 = 62000 projected > 35000
  assert.equal(report.incomeExpenseTrend.direction, 'improving');
  assert.ok(report.savingsOpportunities.some(o => o.kind === 'subscription'));
  assert.ok(report.savingsOpportunities.some(o => o.kind === 'goal-boost'));
  assert.ok(report.findings.some(f => f.group === 'alerts' && f.severity === 'high'));
  assert.ok(report.findings.some(f => f.group === 'opportunities'));
});

test('Intelligence does not mutate store and preserves full wisespend-v2 backup/restore compatibility', () => {
  const store = {
    accounts: baseAccounts,
    cats: baseCats,
    tx: [
      { id: 't1', type: 'income', amount: 50000, date: '2026-12-01', acc: 'a1', cat: 'c-sal', note: 'Salary' },
      { id: 't2', type: 'expense', amount: 4000, date: '2026-12-03', acc: 'a1', cat: 'c-food', note: 'Groceries' }
    ],
    budgets: [{ id: 'b1', cat: '', month: '2026-12', limit: 25000 }],
    goals: [{ id: 'g1', name: 'Trip', target: 50000, saved: 5000, targetDate: '2027-06-01' }],
    recurring: [{ id: 'r1', name: 'Rent', amount: 15000, freq: 'monthly', active: true, sub: false, nextDate: '2027-01-01' }],
    assets: [],
    liabilities: [],
    loans: [],
    reminders: [],
    prefs: { theme: 'dark', currency: 'INR', symbol: '₹', locale: 'en-IN' }
  };
  const before = JSON.stringify(store);
  Intelligence.analyze(store, { now: '2026-12-23' });
  const after = JSON.stringify(store);
  assert.equal(after, before);

  // Confirm backup round-trip and restore preserve identical intelligence output
  const wrapped = JSON.stringify({ app: 'WiseSpend', schema: 2, exportedAt: '2026-12-23T00:00:00Z', data: store });
  const parsed = Calc.readBackup(wrapped);
  assert.equal(parsed.ok, true);
  const merged = Calc.mergeStores({ accounts: [], cats: [], tx: [], budgets: [], goals: [], recurring: [], assets: [], liabilities: [], loans: [], reminders: [], prefs: {} }, parsed.data);
  const r1 = Intelligence.analyze(store, { now: '2026-12-23' });
  const r2 = Intelligence.analyze(merged.data, { now: '2026-12-23' });
  assert.deepEqual(r2.monthComparison, r1.monthComparison);
  assert.deepEqual(r2.budgetRisks, r1.budgetRisks);
});
