const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const Subs = require('../subscriptions.js');

test('Subscriptions computes monthly and annual totals separating subscriptions, bills, income, and paused', () => {
  const items = [
    { id: 'r1', name: 'Netflix', type: 'expense', amount: 649, freq: 'monthly', sub: true, active: true, nextDate: '2026-12-28' },
    { id: 'r2', name: 'Domain', type: 'expense', amount: 1200, freq: 'yearly', sub: true, active: true, nextDate: '2027-06-01' },
    { id: 'r3', name: 'Rent', type: 'expense', amount: 18000, freq: 'monthly', sub: false, active: true, nextDate: '2027-01-01' },
    { id: 'r4', name: 'Salary', type: 'income', amount: 85000, freq: 'monthly', sub: false, active: true, nextDate: '2027-01-01' },
    { id: 'r5', name: 'Paused Gym', type: 'expense', amount: 1500, freq: 'monthly', sub: true, active: false, paused: true, nextDate: '2026-12-25' }
  ];
  const t = Subs.computeTotals(items);
  assert.equal(t.activeSubs, 2);
  assert.equal(t.subMonthly, 749);
  assert.equal(t.subAnnual, 8988);
  assert.equal(t.activeBills, 3);
  assert.equal(t.billMonthly, 18749);
  assert.equal(t.incomeMonthly, 85000);
  assert.equal(t.pausedCount, 1);
});

test('Subscriptions classifies renewal statuses and filters upcoming payment alerts', () => {
  const items = [
    { id: 'a', name: 'Overdue Bill', type: 'expense', amount: 500, freq: 'monthly', active: true, nextDate: '2026-12-20' },
    { id: 'b', name: 'Today Sub', type: 'expense', amount: 300, freq: 'monthly', sub: true, active: true, nextDate: '2026-12-24' },
    { id: 'c', name: 'Soon Bill', type: 'expense', amount: 900, freq: 'monthly', active: true, nextDate: '2026-12-26', remindDays: 5 },
    { id: 'd', name: 'Far Bill', type: 'expense', amount: 900, freq: 'monthly', active: true, nextDate: '2027-01-25' },
    { id: 'e', name: 'Paused Bill', type: 'expense', amount: 400, freq: 'monthly', paused: true, active: false, nextDate: '2026-12-20' }
  ];
  const alerts = Subs.getAlerts(items, [], '2026-12-24', 7);
  assert.equal(alerts.due.length, 2);
  assert.equal(alerts.due[0].item.id, 'a');
  assert.equal(alerts.due[0].status, 'overdue');
  assert.equal(alerts.due[0].daysUntil, -4);
  assert.equal(alerts.due[1].item.id, 'b');
  assert.equal(alerts.due[1].status, 'today');
  assert.equal(alerts.upcoming.length, 1);
  assert.equal(alerts.upcoming[0].item.id, 'c');
  assert.equal(alerts.upcoming[0].status, 'soon');
});

test('Subscriptions autoPostOptInDue posts ONLY explicitly opted-in due items and prevents duplicates', () => {
  const store = {
    tx: [],
    recurring: [
      { id: 'opt-in', name: 'Cloud Plan', type: 'expense', amount: 200, acc: 'a1', freq: 'monthly', active: true, autoPost: true, nextDate: '2026-12-20' },
      { id: 'manual', name: 'Rent', type: 'expense', amount: 15000, acc: 'a1', freq: 'monthly', active: true, autoPost: false, nextDate: '2026-12-20' },
      { id: 'future', name: 'Future Sub', type: 'expense', amount: 500, acc: 'a1', freq: 'monthly', active: true, autoPost: true, nextDate: '2026-12-30' },
      { id: 'paused', name: 'Paused Auto', type: 'expense', amount: 300, acc: 'a1', freq: 'monthly', active: false, paused: true, autoPost: true, nextDate: '2026-12-10' }
    ]
  };
  let seq = 1;
  const first = Subs.autoPostOptInDue(store, '2026-12-24', () => 'tx-' + (seq++));
  assert.equal(first.postedCount, 1);
  assert.equal(first.posted[0].id, 'opt-in');
  assert.equal(store.tx.length, 1);
  assert.equal(store.tx[0].recurringRef, 'opt-in|2026-12-20');
  assert.equal(store.recurring[0].nextDate, '2027-01-20');

  // Re-running must NEVER double post
  const second = Subs.autoPostOptInDue(store, '2026-12-24', () => 'tx-' + (seq++));
  assert.equal(second.postedCount, 0);
  assert.equal(store.tx.length, 1);
});

test('Subscriptions blocks duplicate posting via tx.recurringRef and skippedKeys', () => {
  const item = { id: 'dup1', name: 'Fiber', type: 'expense', amount: 999, freq: 'monthly', active: true, autoPost: true, nextDate: '2026-12-15', skippedKeys: [] };
  const store1 = { recurring: [item], tx: [{ id: 'existing', recurringRef: 'dup1|2026-12-15', amount: 999, type: 'expense', date: '2026-12-15' }] };
  assert.equal(Subs.isOccurrenceHandled(item, store1.tx, '2026-12-15'), true);
  assert.equal(Subs.autoPostOptInDue(store1, '2026-12-24').postedCount, 0);

  const skippedItem = { id: 'sk1', name: 'Coffee Club', type: 'expense', amount: 400, freq: 'monthly', active: true, autoPost: true, nextDate: '2026-12-15', skippedKeys: ['sk1|2026-12-15'] };
  assert.equal(Subs.isOccurrenceHandled(skippedItem, [], '2026-12-15'), true);
});

test('Subscriptions extracts posted and skipped history and preserves new fields across backup/restore', () => {
  const store = {
    accounts: [{ id: 'a1', name: 'HDFC', bank: 'HDFC', type: 'savings', open: 10000 }],
    cats: [{ id: 'c1', name: 'Bills', emoji: '⚡', type: 'expense', color: '#6FB5DF' }],
    recurring: [
      { id: 'r1', name: 'Fiber', type: 'expense', amount: 999, acc: 'a1', freq: 'monthly', sub: true, autoPost: true, remindDays: 5, active: true, nextDate: '2027-01-01', postedKeys: ['r1|2026-12-01'], skippedKeys: ['r1|2026-11-01'] }
    ],
    tx: [
      { id: 't1', type: 'expense', amount: 999, date: '2026-12-01', acc: 'a1', cat: 'c1', note: 'Fiber', recurringRef: 'r1|2026-12-01' }
    ],
    budgets: [], goals: [], assets: [], liabilities: [], loans: [], reminders: [], prefs: {}
  };
  const hist = Subs.extractHistory(store.recurring, store.tx, store.accounts);
  assert.equal(hist.length, 2);
  assert.equal(hist[0].kind, 'posted');
  assert.equal(hist[1].kind, 'skipped');

  const parsed = Calc.readBackup(JSON.stringify({ app: 'WiseSpend', schema: 2, data: store }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.recurring[0].autoPost, true);
  assert.equal(parsed.data.recurring[0].remindDays, 5);
  assert.equal(parsed.data.tx[0].recurringRef, 'r1|2026-12-01');
  assert.deepEqual(parsed.data.recurring[0].skippedKeys, ['r1|2026-11-01']);
  assert.deepEqual(parsed.data.recurring[0].postedKeys, ['r1|2026-12-01']);
});
