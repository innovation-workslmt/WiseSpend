'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Calc = require('../calc.js');
const WSStorage = require('../storage.js');
const Subscriptions = require('../subscriptions.js');
const Currency = require('../currency.js');
const Wealth = require('../wealth.js');

function memStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    keys: () => Array.from(map.keys())
  };
}

test('QA Financial Accuracy: decimal precision, zero, negative, huge, NaN, and Infinity safety', () => {
  const accs = [
    { id: 'a1', name: 'Bank', open: 1000.10 },
    { id: 'a2', name: 'Cash', open: 0 }
  ];
  const txs = [
    { id: 't1', type: 'income', amount: 0.20, date: '2026-03-01', acc: 'a1', cat: 'c1', note: 'Decimal in' },
    { id: 't2', type: 'expense', amount: 0.15, date: '2026-03-02', acc: 'a1', cat: 'c2', note: 'Decimal out' },
    { id: 't3', type: 'expense', amount: 0, date: '2026-03-03', acc: 'a1', cat: 'c2', note: 'Zero' },
    { id: 't4', type: 'income', amount: NaN, date: '2026-03-04', acc: 'a1', cat: 'c1', note: 'NaN' },
    { id: 't5', type: 'expense', amount: Infinity, date: '2026-03-05', acc: 'a1', cat: 'c2', note: 'Inf' },
    { id: 't6', type: 'income', amount: -Infinity, date: '2026-03-06', acc: 'a1', cat: 'c1', note: 'NegInf' },
    { id: 't7', type: 'income', amount: 1e9, date: '2026-03-07', acc: 'a2', cat: 'c1', note: 'Large' }
  ];

  const b1 = Calc.balance(accs[0], txs);
  const b2 = Calc.balance(accs[1], txs);
  const total = Calc.totalBalance(accs, txs);
  assert.ok(Number.isFinite(b1) && Math.abs(b1 - 1000.15) < 1e-6);
  assert.ok(Number.isFinite(b2) && b2 === 1e9);
  assert.ok(Number.isFinite(total) && Math.abs(total - (1e9 + 1000.15)) < 1e-4);

  const mt = Calc.monthlyTotals(txs, '2026-03');
  assert.ok(Number.isFinite(mt.income) && Number.isFinite(mt.expense) && Number.isFinite(mt.net));
  assert.ok(Math.abs(mt.expense - 0.15) < 1e-6);

  const bpZero = Calc.budgetProgress(0, 500);
  const bpInf = Calc.budgetProgress(Infinity, NaN);
  assert.deepEqual(bpZero, { pct: 0, remaining: 0, over: false });
  assert.ok(Number.isFinite(bpInf.pct) && Number.isFinite(bpInf.remaining));

  const gpBad = Calc.goalProgress({ target: 10000, saved: 2500, targetDate: 'not-a-date', createdAt: '2026-02-31' }, new Date('2026-03-01'));
  for (const k of ['pct', 'remaining', 'monthsLeft', 'required', 'expected']) {
    assert.ok(Number.isFinite(gpBad[k]), `goalProgress.${k} must never be NaN/Infinity`);
  }

  const fc = Calc.forecast({ total: NaN, avgDailyIncome: Infinity, avgDailyExpense: -Infinity, days: 90, goalMonthly: NaN });
  assert.ok(Number.isFinite(fc) && fc === 0);

  const nw = Calc.netWorth(accs, txs, [{ value: NaN }], [{ value: Infinity }], [{ remaining: -Infinity }]);
  assert.ok(Number.isFinite(nw.assets) && Number.isFinite(nw.liabilities) && Number.isFinite(nw.net));
});

test('QA Transfer Neutrality & Duplicate Transaction Detection across differing IDs', () => {
  const accs = [
    { id: 'a1', name: 'Checking', open: 50000 },
    { id: 'a2', name: 'Savings', open: 20000 }
  ];
  const baseTx = [
    { id: 't1', type: 'income', amount: 10000, date: '2026-04-01', acc: 'a1', cat: 'sal', note: 'Salary' },
    { id: 't2', type: 'transfer', amount: 15000, date: '2026-04-02', acc: 'a1', to: 'a2', cat: '', note: 'Move to savings' }
  ];

  assert.equal(Calc.balance(accs[0], baseTx), 45000);
  assert.equal(Calc.balance(accs[1], baseTx), 35000);
  assert.equal(Calc.totalBalance(accs, baseTx), 80000);
  assert.equal(Calc.netWorth(accs, baseTx, [], [], []).net, 80000);

  const mt = Calc.monthlyTotals(baseTx, '2026-04');
  assert.equal(mt.income, 10000);
  assert.equal(mt.expense, 0);
  assert.equal(mt.net, 10000);

  // Incoming backup has SAME transaction content under a brand-new ID
  const dupBackup = {
    accounts: [{ id: 'a1', name: 'Checking', open: 50000 }],
    cats: [{ id: 'sal', name: 'Salary', type: 'income' }],
    tx: [
      { id: 'different-id-999', type: 'transfer', amount: 15000, date: '2026-04-02', acc: 'a1', to: 'a2', cat: '', note: 'Move to savings' },
      { id: 'unique-new-1', type: 'expense', amount: 450.5, date: '2026-04-03', acc: 'a1', cat: 'sal', note: 'Coffee' }
    ]
  };
  const merged = Calc.mergeStores({ accounts: accs, cats: [{ id: 'sal', name: 'Salary', type: 'income' }], tx: baseTx }, dupBackup);
  assert.equal(merged.added.tx, 1);
  assert.equal(merged.skipped.tx, 1);
  assert.equal(merged.data.tx.length, 3);
});

test('QA Date Boundaries, Month Transitions, and Leap Years', () => {
  // Valid leap year date accepted; invalid non-leap dates rejected
  const read = Calc.readBackup({
    accounts: [{ id: 'a1', name: 'Main', open: 0 }],
    cats: [{ id: 'c1', name: 'Food', type: 'expense' }],
    tx: [
      { id: 'leap-ok', type: 'expense', amount: 100, date: '2024-02-29', acc: 'a1', cat: 'c1', note: 'Leap day' },
      { id: 'leap-bad-2026', type: 'expense', amount: 100, date: '2026-02-29', acc: 'a1', cat: 'c1', note: 'Invalid' },
      { id: 'leap-bad-2025', type: 'expense', amount: 100, date: '2025-02-29', acc: 'a1', cat: 'c1', note: 'Invalid' },
      { id: 'feb31-bad', type: 'expense', amount: 100, date: '2026-02-31', acc: 'a1', cat: 'c1', note: 'Invalid' },
      { id: 'neg-amt', type: 'expense', amount: -50, date: '2026-03-01', acc: 'a1', cat: 'c1', note: 'Negative' },
      { id: 'zero-amt', type: 'expense', amount: 0, date: '2026-03-01', acc: 'a1', cat: 'c1', note: 'Zero' }
    ]
  });
  assert.equal(read.ok, true);
  assert.equal(read.counts.tx, 1);
  assert.equal(read.rejected.tx, 5);
  assert.equal(read.data.tx[0].id, 'leap-ok');

  // Recurring month-end clamping & year rollover
  assert.equal(Subscriptions.advanceDate('2024-01-31', 'monthly', 1), '2024-02-29');
  assert.equal(Subscriptions.advanceDate('2026-01-31', 'monthly', 1), '2026-02-28');
  assert.equal(Subscriptions.advanceDate('2024-02-29', 'yearly', 1), '2025-02-28');
  assert.equal(Subscriptions.advanceDate('2026-12-31', 'daily', 1), '2027-01-01');
  assert.equal(Subscriptions.advanceDate('2026-11-30', 'quarterly', 1), '2027-02-28');
});

test('QA Data Safety: Sable legacy migration, old v1 backup import, and corrupt storage recovery', () => {
  // 1. Sable legacy migration (sable-v1 -> wisespend schema v2)
  const sableStore = {
    accounts: [{ id: 'sa1', name: 'Sable Main', bank: 'Bank', type: 'bank', open: 12345 }],
    cats: [{ id: 'sc1', name: 'Groceries', emoji: '🛒', type: 'expense', color: '#55C995' }],
    tx: [{ id: 'st1', type: 'expense', amount: 345, date: '2024-11-10', acc: 'sa1', cat: 'sc1', note: 'Market' }]
  };
  const s1 = memStorage({ 'sable-v1': JSON.stringify(sableStore) });
  const loadedLegacy = WSStorage.safeLoad(s1);
  assert.equal(loadedLegacy.ok, true);
  assert.equal(loadedLegacy.source, 'legacy');
  assert.equal(loadedLegacy.data.schemaVersion, 2);
  assert.equal(loadedLegacy.data.tx[0].id, 'st1');
  assert.ok(Array.isArray(loadedLegacy.data.fxRates) && Array.isArray(loadedLegacy.data.budgets));

  // 2. Old v1 JSON backup without Phase 4 lists restores cleanly
  const oldBackup = Calc.readBackup(JSON.stringify(sableStore));
  assert.equal(oldBackup.ok, true);
  assert.equal(oldBackup.counts.accounts, 1);
  assert.equal(oldBackup.counts.tx, 1);

  // 3. Corrupt primary preserved + recovery from snapshot
  const s2 = memStorage({ 'wisespend-v2': '{truncated-json' });
  const snap = WSStorage.createSnapshotEntry(sableStore, 'auto');
  s2.setItem(WSStorage.SNAPSHOT_KEY, JSON.stringify([snap]));
  const recovered = WSStorage.safeLoad(s2);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.source, 'snapshot');
  assert.equal(recovered.data.tx[0].amount, 345);
  assert.ok(s2.keys().some((k) => k.startsWith('wisespend-corrupt-')));
});

test('QA Multi-currency & Wealth zero-NaN invariants', () => {
  const mixed = [
    { amount: 100, currency: 'USD' },
    { amount: 500, currency: 'INR' }
  ];
  const refused = Currency.sumMixedAmounts(mixed, 'INR', []);
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'missing_fx_rate');

  const ok = Currency.sumMixedAmounts(mixed, 'INR', [{ code: 'USD', rate: 84 }]);
  assert.equal(ok.ok, true);
  assert.equal(ok.total, 8900);

  const zeroApr = Wealth.computeEmi(12000, 0, 12);
  assert.equal(zeroApr, 1000);
  const badEmi = Wealth.amortizeLoan({ id: 'l1', name: 'Bad', remaining: 100000, rate: 24, emi: 100 });
  assert.equal(badEmi.status, 'insufficient-emi');
  assert.ok(Number.isFinite(badEmi.totalInterest));
});

test('QA Cross-layer regression guard: mobile.js uses valid Calc signatures and budget limit field', () => {
  const mobileSrc = fs.readFileSync(path.join(__dirname, '..', 'mobile', 'mobile.js'), 'utf8');
  assert.equal(/C\.monthTotals\b|Calc\.monthTotals\b/.test(mobileSrc), false, 'mobile.js must call Calc.monthlyTotals, not monthTotals');
  assert.equal(/C\.categorySpend\b|Calc\.categorySpend\b/.test(mobileSrc), false, 'mobile.js must call Calc.spendingByCategory, not categorySpend');
  assert.equal(/C\.totalBalance\(data\)/.test(mobileSrc), false, 'mobile.js must pass (accounts, txs) to Calc.totalBalance');
  assert.ok(mobileSrc.includes('overallBudget.limit') && mobileSrc.includes('b.limit'), 'Widget budget calculation must use budget.limit');
});
