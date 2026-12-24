const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const Wealth = require('../wealth.js');

test('Wealth handles empty ledgers cleanly without NaN', () => {
  const rep = Wealth.analyze({ accounts: [], tx: [], assets: [], liabilities: [], loans: [] }, { now: '2026-12-24' });
  assert.equal(rep.netWorth, 0);
  assert.equal(rep.debtToAssetRatio, 0);
  assert.equal(rep.weightedAvgRate, 0);
  assert.equal(rep.debtPaidOffPct, 0);
  assert.equal(rep.valuationSource, 'manual');
  assert.equal(rep.history.series.length, 12);
});

test('Wealth computeEmi handles standard interest and zero-interest loans accurately', () => {
  assert.equal(Wealth.computeEmi(120000, 0, 12), 10000);
  // Classic 10L @ 9% for 120 months ≈ 12,667.58
  const emi = Wealth.computeEmi(1000000, 9, 120);
  assert.ok(Math.abs(emi - 12667.58) < 0.05, `Expected ~12667.58, got ${emi}`);
  assert.equal(Wealth.computeEmi(0, 10, 12), 0);
});

test('Wealth amortizeLoan calculates schedule, extra-payment savings, and guards insufficient EMI', () => {
  const loan = { id: 'l1', name: 'Home Loan', principal: 500000, rate: 10, emi: 10000, remaining: 300000 };
  const base = Wealth.amortizeLoan(loan, { now: '2026-12-24' });
  assert.equal(base.status, 'active');
  assert.equal(base.paidOff, 200000);
  assert.equal(base.paidOffPct, 40);
  assert.equal(base.schedule[base.schedule.length - 1].balance, 0);
  assert.ok(base.totalInterest > 0);

  const extra = Wealth.amortizeLoan(loan, { extraMonthly: 5000, now: '2026-12-24' });
  assert.ok(extra.monthsToPayoff < base.monthsToPayoff);
  assert.ok(extra.monthsSaved > 0);
  assert.ok(extra.interestSaved > 0);

  // Insufficient EMI guard (monthly interest on 300k @ 24% = 6000; EMI 5000 must NOT infinite-loop)
  const bad = Wealth.amortizeLoan({ id: 'l2', name: 'Bad', principal: 300000, rate: 24, emi: 5000, remaining: 300000 }, { now: '2026-12-24' });
  assert.equal(bad.status, 'insufficient-emi');
  assert.equal(bad.monthsToPayoff, null);
});

test('Wealth compareDebtStrategies shows Avalanche saves interest over Snowball', () => {
  const loans = [
    { id: 'a', name: 'High APR Card', principal: 50000, rate: 36, emi: 2500, remaining: 50000 },
    { id: 'b', name: 'Small Personal', principal: 30000, rate: 12, emi: 2000, remaining: 30000 }
  ];
  const cmp = Wealth.compareDebtStrategies(loans, 3000);
  assert.equal(cmp.avalanche.capped, false);
  assert.equal(cmp.snowball.capped, false);
  assert.ok(cmp.avalanche.totalInterest <= cmp.snowball.totalInterest);
  assert.equal(cmp.recommended, 'avalanche');
});

test('Wealth summarizeInvestments tracks cost basis gains and marks valuations manual', () => {
  const inv = Wealth.summarizeInvestments([
    { id: 'i1', name: 'Nifty 50 Index', kind: 'investment', value: 125000, costBasis: 100000, valuedAt: '2026-12-20', units: 500 },
    { id: 'i2', name: 'FD', kind: 'deposit', value: 50000, costBasis: 50000 },
    { id: 'p1', name: 'Scooter', kind: 'vehicle', value: 60000 }
  ]);
  assert.equal(inv.valuationSource, 'manual');
  assert.equal(inv.investmentCount, 2);
  assert.equal(inv.totalInvestmentValue, 175000);
  assert.equal(inv.totalAssetValue, 235000);
  assert.equal(inv.totalCostBasis, 150000);
  assert.equal(inv.totalGain, 25000);
  assert.ok(Math.abs(inv.totalGainPct - 16.67) < 0.02);
  assert.equal(inv.holdings.every(h => h.valuationSource === 'manual'), true);
});

test('Wealth matches Calc.netWorth, builds 12-month history, and preserves new fields across backup/restore', () => {
  const store = {
    accounts: [{ id: 'a1', name: 'Bank', bank: 'HDFC', type: 'savings', open: 100000, color: '#A7E5B5' }],
    cats: [{ id: 'c1', name: 'Salary', emoji: '💰', type: 'income', color: '#55C995' }],
    tx: [
      { id: 't1', type: 'income', amount: 50000, date: '2026-10-05', acc: 'a1', cat: 'c1', note: 'Oct salary' },
      { id: 't2', type: 'expense', amount: 20000, date: '2026-12-02', acc: 'a1', cat: '', note: 'Rent' }
    ],
    assets: [{ id: 'as1', name: 'Gold ETF', kind: 'gold', value: 80000, costBasis: 65000, valuedAt: '2026-12-24', valuationSource: 'manual' }],
    liabilities: [{ id: 'li1', name: 'Tax Balance', kind: 'tax', value: 10000, dueDate: '2027-03-31' }],
    loans: [{ id: 'ln1', name: 'Car Loan', principal: 200000, rate: 9.5, emi: 6000, remaining: 120000, extraMonthly: 1000 }],
    budgets: [], goals: [], recurring: [], reminders: [], prefs: { currency: 'INR', symbol: '₹' }
  };

  const before = JSON.stringify(store);
  const nwCalc = Calc.netWorth(store.accounts, store.tx, store.assets, store.liabilities, store.loans);
  const rep = Wealth.analyze(store, { now: '2026-12-24' });
  assert.equal(JSON.stringify(store), before);
  assert.equal(rep.netWorth, nwCalc.net);
  assert.equal(rep.totalAssets, nwCalc.assets);
  assert.equal(rep.totalDebt, nwCalc.liabilities);
  assert.equal(rep.history.series.length, 12);
  assert.ok(rep.history.series[11].netWorth === nwCalc.net);

  const parsed = Calc.readBackup(JSON.stringify({ app: 'WiseSpend', schema: 2, data: store }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.assets[0].kind, 'gold');
  assert.equal(parsed.data.assets[0].costBasis, 65000);
  assert.equal(parsed.data.liabilities[0].kind, 'tax');
  assert.equal(parsed.data.loans[0].extraMonthly, 1000);
});
