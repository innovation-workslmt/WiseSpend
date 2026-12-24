const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const SmartSavings = require('../savings.js');

const cats = [
  { id: 'c-rent', name: 'Rent', type: 'expense', essential: true },
  { id: 'c-food', name: 'Food', type: 'expense', essential: true },
  { id: 'c-ent', name: 'Entertainment', type: 'expense', essential: false },
  { id: 'c-sal', name: 'Salary', type: 'income', essential: false }
];

const accounts = [
  { id: 'a1', name: 'Main', bank: 'HDFC', type: 'savings', open: 20000 }
];

test('SmartSavings handles empty ledgers cleanly without NaN', () => {
  const report = SmartSavings.analyze({ accounts: [], cats: [], tx: [], goals: [] }, { now: '2026-12-23' });
  assert.equal(report.totalTarget, 0);
  assert.equal(report.totalSaved, 0);
  assert.equal(report.combinedMilestones.completed, false);
  assert.equal(report.history.entries.length, 0);
  assert.equal(report.plan.items.length, 0);
  assert.ok(!JSON.stringify(report).includes('NaN'));
});

test('SmartSavings computes 25/50/75/100 milestones accurately', () => {
  const m = SmartSavings.computeMilestones(55000, 100000);
  assert.equal(m.pct, 55);
  assert.deepEqual(m.reached, [25, 50]);
  assert.equal(m.next.pct, 75);
  assert.equal(m.next.amount, 75000);
  assert.equal(m.remainingToNext, 20000);
  assert.equal(m.completed, false);

  const done = SmartSavings.computeMilestones(100000, 100000);
  assert.equal(done.completed, true);
  assert.equal(done.next, null);
  assert.deepEqual(done.reached, [25, 50, 75, 100]);
});

test('SmartSavings extracts legacy savings contributions and withdrawals accurately', () => {
  const goals = [
    { id: 'g1', name: 'Emergency Fund', target: 120000, saved: 25000, targetDate: '2027-12-01' }
  ];
  const tx = [
    { id: 't1', type: 'expense', amount: 15000, date: '2026-10-05', acc: 'a1', note: 'Savings: Emergency Fund' },
    { id: 't2', type: 'expense', amount: 15000, date: '2026-11-05', acc: 'a1', note: 'Savings: Emergency Fund' },
    { id: 't3', type: 'income', amount: 5000, date: '2026-11-20', acc: 'a1', note: 'Savings withdrawal: Emergency Fund' },
    { id: 't4', type: 'expense', amount: 900, date: '2026-11-25', acc: 'a1', note: 'Coffee' }
  ];
  const hist = SmartSavings.extractContributionHistory(tx, goals, accounts);
  assert.equal(hist.entries.length, 3);
  assert.equal(hist.totalContributed, 30000);
  assert.equal(hist.totalWithdrawn, 5000);
  assert.equal(hist.netContributed, 25000);
  assert.equal(hist.activeMonths, 2);
  assert.equal(hist.avgMonthlyContribution, 12500);
  assert.equal(hist.perGoalPace.g1.net, 25000);
});

test('SmartSavings estimates essential baseline and calculates emergency fund runway', () => {
  const tx = [
    { id: '1', type: 'income', amount: 80000, date: '2026-10-01', acc: 'a1', cat: 'c-sal' },
    { id: '2', type: 'expense', amount: 20000, date: '2026-10-02', acc: 'a1', cat: 'c-rent' },
    { id: '3', type: 'expense', amount: 10000, date: '2026-10-05', acc: 'a1', cat: 'c-food' },
    { id: '4', type: 'expense', amount: 5000, date: '2026-10-10', acc: 'a1', cat: 'c-ent' },
    { id: '5', type: 'income', amount: 80000, date: '2026-11-01', acc: 'a1', cat: 'c-sal' },
    { id: '6', type: 'expense', amount: 20000, date: '2026-11-02', acc: 'a1', cat: 'c-rent' },
    { id: '7', type: 'expense', amount: 10000, date: '2026-11-05', acc: 'a1', cat: 'c-food' }
  ];
  const base = SmartSavings.estimateMonthlyBaselines(tx, cats, '2026-12-23');
  assert.equal(base.source, 'essential-categories');
  assert.equal(base.avgEssentialExpense, 30000);

  const ef = SmartSavings.calculateEmergencyFund({
    monthlyExpenses: 30000,
    months: 6,
    currentSaved: 60000,
    monthlyContribution: 20000,
    now: '2026-12-23'
  });
  assert.equal(ef.recommendedTarget, 180000);
  assert.equal(ef.gap, 120000);
  assert.equal(ef.monthsCovered, 2);
  assert.equal(ef.monthsToGoal, 6);
  assert.equal(ef.pctFunded, 33.33);
});

test('SmartSavings allocation planner supports deadline, priority, and equal strategies and caps at remaining', () => {
  const goals = [
    { id: 'g1', name: 'Urgent', target: 10000, saved: 9000, targetDate: '2027-01-23', priority: 'high' }, // rem 1000
    { id: 'g2', name: 'Trip', target: 60000, saved: 10000, targetDate: '2027-12-23', priority: 'low' }    // rem 50000
  ];
  const eq = SmartSavings.planAllocations(goals, 10000, 'equal', '2026-12-23');
  const g1Eq = eq.items.find(i => i.goalId === 'g1');
  assert.equal(g1Eq.allocatedMonthly, 1000); // capped at remaining 1000!
  assert.equal(eq.unallocated, 4000);

  const pr = SmartSavings.planAllocations(goals, 10000, 'priority', '2026-12-23');
  const g2Pr = pr.items.find(i => i.goalId === 'g2');
  assert.equal(g2Pr.allocatedMonthly, 2500); // weight 1/(3+1) = 25%

  const dl = SmartSavings.planAllocations(goals, 10000, 'deadline', '2026-12-23');
  assert.equal(dl.strategy, 'deadline');
  assert.ok(dl.allocatedTotal <= 10000);
});

test('SmartSavings predicts completion dates and statuses accurately', () => {
  const ahead = SmartSavings.predictGoalCompletion(
    { id: 'g1', name: 'Laptop', target: 100000, saved: 40000, targetDate: '2027-12-23' },
    { now: '2026-12-23', plannedMonthly: 10000 }
  );
  assert.equal(ahead.status, 'ahead');
  assert.equal(ahead.predictedMonths, 6);
  assert.equal(ahead.paceSource, 'planned');

  const behind = SmartSavings.predictGoalCompletion(
    { id: 'g2', name: 'House', target: 120000, saved: 0, targetDate: '2027-12-23' },
    { now: '2026-12-23', observedMonthly: 4000 }
  );
  assert.equal(behind.status, 'behind');
  assert.equal(behind.monthlyShortfall, 6000);

  const completed = SmartSavings.predictGoalCompletion(
    { id: 'g3', name: 'Phone', target: 50000, saved: 50000, targetDate: '2027-05-01' },
    { now: '2026-12-23' }
  );
  assert.equal(completed.status, 'completed');
});

test('SmartSavings does not mutate store and preserves goal priority across backup/restore', () => {
  const store = {
    accounts,
    cats,
    tx: [{ id: 't1', type: 'expense', amount: 5000, date: '2026-12-01', acc: 'a1', note: 'Savings: Emergency' }],
    goals: [{ id: 'g1', name: 'Emergency', target: 100000, saved: 25000, targetDate: '2027-12-01', priority: 'high' }],
    budgets: [], recurring: [], assets: [], liabilities: [], loans: [], reminders: [],
    prefs: { theme: 'dark', currency: 'INR', symbol: '₹', locale: 'en-IN' }
  };
  const before = JSON.stringify(store);
  const r1 = SmartSavings.analyze(store, { now: '2026-12-23', monthlyPool: 10000 });
  assert.equal(JSON.stringify(store), before);

  const wrapped = JSON.stringify({ app: 'WiseSpend', schema: 2, exportedAt: '2026-12-23T00:00:00Z', data: store });
  const parsed = Calc.readBackup(wrapped);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.goals[0].priority, 'high');
  const merged = Calc.mergeStores(
    { accounts: [], cats: [], tx: [], budgets: [], goals: [], recurring: [], assets: [], liabilities: [], loans: [], reminders: [], prefs: {} },
    parsed.data
  );
  const r2 = SmartSavings.analyze(merged.data, { now: '2026-12-23', monthlyPool: 10000 });
  assert.deepEqual(r2.goalReports, r1.goalReports);
});

test('SmartSavings planAllocations sorts finite monthsAtPlan ahead of null without coercion', () => {
  const plan = SmartSavings.planAllocations([
    { id: 'g1', name: 'Tiny pool zero', target: 100000, saved: 0, targetDate: '2035-01-01', priority: 'low' },
    { id: 'g2', name: 'Soon goal', target: 1000, saved: 0, targetDate: '2027-01-01', priority: 'high' }
  ], 0, 'priority', '2026-12-23');
  assert.equal(plan.items.length, 2);
  assert.equal(plan.items[0].allocatedMonthly, 0);
  assert.equal(plan.items[0].monthsAtPlan, null);
  assert.equal(plan.items[1].monthsAtPlan, null);
});
