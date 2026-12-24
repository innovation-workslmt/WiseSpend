const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const Analytics = require('../analytics.js');

const cats = [
  { id: 'c-food', name: 'Food', emoji: '🍜', type: 'expense', color: '#E5B967' },
  { id: 'c-shop', name: 'Shopping', emoji: '🛍️', type: 'expense', color: '#E398BA' },
  { id: 'c-sal', name: 'Salary', emoji: '💼', type: 'income', color: '#55C995' }
];

const accounts = [
  { id: 'a1', name: 'Main', bank: 'HDFC', type: 'savings', open: 10000, color: '#55C995' },
  { id: 'a2', name: 'Cash', bank: 'Wallet', type: 'cash', open: 2000, color: '#A7E5B5' }
];

test('Analytics handles empty ledgers cleanly without NaN', () => {
  const report = Analytics.analyze({ accounts: [], cats: [], tx: [] }, { period: 'month', now: '2026-12-23' });
  assert.equal(report.ok, true);
  assert.equal(report.summary.income, 0);
  assert.equal(report.summary.expense, 0);
  assert.equal(report.summary.savingsRate, null);
  assert.equal(report.merchants.length, 0);
  assert.equal(report.categories.length, 0);
  assert.equal(report.savingsRateHistory.avgRate, null);
  assert.ok(!JSON.stringify(report).includes('NaN'));
});

test('Analytics resolves week, month, quarter, year, and validates custom ranges', () => {
  const wk = Analytics.resolveRange('week', { now: '2026-12-23' }); // Wed
  assert.equal(wk.from, '2026-12-21'); // Monday
  assert.equal(wk.to, '2026-12-27'); // Sunday
  assert.equal(wk.days, 7);
  assert.equal(wk.previousFrom, '2026-12-14');
  assert.equal(wk.previousTo, '2026-12-20');

  const mo = Analytics.resolveRange('month', { now: '2026-12-23' });
  assert.equal(mo.from, '2026-12-01');
  assert.equal(mo.to, '2026-12-31');
  assert.equal(mo.days, 31);

  const qt = Analytics.resolveRange('quarter', { now: '2026-12-23' });
  assert.equal(qt.label, 'Q4 2026');
  assert.equal(qt.from, '2026-10-01');
  assert.equal(qt.to, '2026-12-31');

  const yr = Analytics.resolveRange('year', { now: '2026-12-23' });
  assert.equal(yr.from, '2026-01-01');
  assert.equal(yr.to, '2026-12-31');
  assert.equal(yr.days, 365);

  const badOrder = Analytics.analyze({ accounts, cats, tx: [] }, { period: 'custom', from: '2026-12-20', to: '2026-12-01' });
  assert.equal(badOrder.ok, false);

  const badDate = Analytics.analyze({ accounts, cats, tx: [] }, { period: 'custom', from: '2026-02-31', to: '2026-03-10' });
  assert.equal(badDate.ok, false);
});

test('Analytics computes merchant stats, category comparisons, and excludes transfers from totals', () => {
  const tx = [
    // Previous equal period (Nov 1-30 for 31d? Note prev of Dec 1-31 is Oct 31-Nov 30)
    { id: 'p1', type: 'expense', amount: 1000, date: '2026-11-10', acc: 'a1', cat: 'c-food', note: 'Swiggy' },
    // Current month (Dec 2026)
    { id: 't1', type: 'income', amount: 60000, date: '2026-12-01', acc: 'a1', cat: 'c-sal', note: 'Salary' },
    { id: 't2', type: 'expense', amount: 800, date: '2026-12-05', acc: 'a1', cat: 'c-food', note: 'Swiggy' },
    { id: 't3', type: 'expense', amount: 1200, date: '2026-12-12', acc: 'a1', cat: 'c-food', note: 'swiggy ' },
    { id: 't4', type: 'expense', amount: 3000, date: '2026-12-14', acc: 'a2', cat: 'c-shop', note: '' },
    { id: 't5', type: 'transfer', amount: 5000, date: '2026-12-15', acc: 'a1', to: 'a2', note: 'ATM' }
  ];

  const report = Analytics.analyze({ accounts, cats, tx }, { period: 'month', now: '2026-12-23' });
  assert.equal(report.summary.income, 60000);
  assert.equal(report.summary.expense, 5000); // transfer excluded
  assert.equal(report.summary.transfers, 5000);
  assert.equal(report.summary.net, 55000);
  assert.equal(report.summary.savingsRate, 91.67);

  // Merchant normalization combines "Swiggy" and "swiggy "
  const swiggy = report.merchants.find(m => m.key === 'swiggy');
  assert.equal(swiggy.count, 2);
  assert.equal(swiggy.total, 2000);
  assert.equal(swiggy.avg, 1000);
  assert.equal(swiggy.sharePct, 40);

  // Unlabeled row falls back gracefully to category label
  const unlab = report.merchants.find(m => !m.labeled);
  assert.equal(unlab.total, 3000);
  assert.match(unlab.name, /Shopping/);

  // Category comparison vs previous period
  const food = report.categories.find(c => c.categoryId === 'c-food');
  assert.equal(food.current, 2000);
  assert.equal(food.previous, 1000);
  assert.equal(food.deltaPct, 100);
  assert.equal(food.sharePct, 40);

  // Account performance includes transfers and exact closing balances matching Calc.balance
  const main = report.accountPerformance.find(a => a.id === 'a1');
  const cash = report.accountPerformance.find(a => a.id === 'a2');
  assert.equal(main.inflow, 60000);
  assert.equal(main.outflow, 2000);
  assert.equal(main.transferOut, 5000);
  assert.equal(main.closingBalance, Calc.balance(accounts[0], tx));
  assert.equal(cash.transferIn, 5000);
  assert.equal(cash.outflow, 3000);
  assert.equal(cash.closingBalance, Calc.balance(accounts[1], tx));
});

test('Analytics auto-buckets trends by day, week, or month based on range span', () => {
  const tx = [{ id: '1', type: 'income', amount: 10000, date: '2026-12-22', acc: 'a1', cat: 'c-sal' }];
  const wk = Analytics.analyze({ accounts, cats, tx }, { period: 'week', now: '2026-12-23' });
  const qt = Analytics.analyze({ accounts, cats, tx }, { period: 'quarter', now: '2026-12-23' });
  const yr = Analytics.analyze({ accounts, cats, tx }, { period: 'year', now: '2026-12-23' });

  assert.equal(wk.trend.granularity, 'day');
  assert.equal(wk.trend.buckets.length, 7);

  assert.equal(qt.trend.granularity, 'week');
  assert.ok(qt.trend.buckets.length >= 13 && qt.trend.buckets.length <= 14);

  assert.equal(yr.trend.granularity, 'month');
  assert.equal(yr.trend.buckets.length, 12);
});

test('Analytics computes 12-month savings rate history with best and worst months', () => {
  const tx = [
    { id: '1', type: 'income', amount: 10000, date: '2026-10-01', acc: 'a1', cat: 'c-sal' },
    { id: '2', type: 'expense', amount: 2000, date: '2026-10-02', acc: 'a1', cat: 'c-food' }, // 80%
    { id: '3', type: 'income', amount: 10000, date: '2026-11-01', acc: 'a1', cat: 'c-sal' },
    { id: '4', type: 'expense', amount: 8000, date: '2026-11-02', acc: 'a1', cat: 'c-food' }, // 20%
    { id: '5', type: 'income', amount: 10000, date: '2026-12-01', acc: 'a1', cat: 'c-sal' },
    { id: '6', type: 'expense', amount: 5000, date: '2026-12-02', acc: 'a1', cat: 'c-food' }  // 50%
  ];
  const hist = Analytics.analyze({ accounts, cats, tx }, { period: 'month', now: '2026-12-23' }).savingsRateHistory;
  assert.equal(hist.series.length, 12);
  assert.equal(hist.activeMonths, 3);
  assert.equal(hist.avgRate, 50);
  assert.equal(hist.best.month, '2026-10');
  assert.equal(hist.best.rate, 80);
  assert.equal(hist.worst.month, '2026-11');
  assert.equal(hist.worst.rate, 20);
});

test('Analytics does not mutate store and matches after backup/restore round-trip', () => {
  const store = {
    accounts, cats,
    tx: [
      { id: 't1', type: 'income', amount: 50000, date: '2026-12-01', acc: 'a1', cat: 'c-sal', note: 'Employer' },
      { id: 't2', type: 'expense', amount: 3500, date: '2026-12-04', acc: 'a1', cat: 'c-food', note: 'Supermarket' }
    ],
    budgets: [], goals: [], recurring: [], assets: [], liabilities: [], loans: [], reminders: [],
    prefs: { theme: 'dark', currency: 'INR', symbol: '₹', locale: 'en-IN' }
  };
  const before = JSON.stringify(store);
  const r1 = Analytics.analyze(store, { period: 'year', now: '2026-12-23' });
  assert.equal(JSON.stringify(store), before);

  const wrapped = JSON.stringify({ app: 'WiseSpend', schema: 2, exportedAt: '2026-12-23T00:00:00Z', data: store });
  const parsed = Calc.readBackup(wrapped);
  assert.equal(parsed.ok, true);
  const merged = Calc.mergeStores(
    { accounts: [], cats: [], tx: [], budgets: [], goals: [], recurring: [], assets: [], liabilities: [], loans: [], reminders: [], prefs: {} },
    parsed.data
  );
  const r2 = Analytics.analyze(merged.data, { period: 'year', now: '2026-12-23' });
  assert.deepEqual(r2.summary, r1.summary);
  assert.deepEqual(r2.merchants, r1.merchants);
  assert.deepEqual(r2.accountPerformance, r1.accountPerformance);
});
