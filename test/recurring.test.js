'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeStore } = require('../.test-build/core/schema.js');
const {
  advanceRecurringDate,
  getDueRecurring,
  postDueRecurring,
} = require('../.test-build/core/recurring.js');

function baseStore(recurring) {
  return normalizeStore({
    accounts: [{ id: 'a1', name: 'Bank', bank: 'HDFC', type: 'savings', open: 10000, color: '#79E2AF' }],
    cats: [{ id: 'c1', name: 'Bills', emoji: '🧾', type: 'expense', color: '#BCA9FF' }],
    recurring,
  });
}

test('advanceRecurringDate handles all cadences and clamps month-end dates', () => {
  assert.equal(advanceRecurringDate('2026-12-23', 'daily'), '2026-12-24');
  assert.equal(advanceRecurringDate('2026-12-23', 'weekly'), '2026-12-30');
  assert.equal(advanceRecurringDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(advanceRecurringDate('2024-01-31', 'monthly'), '2024-02-29'); // leap year
  assert.equal(advanceRecurringDate('2026-01-31', 'quarterly'), '2026-04-30');
  assert.equal(advanceRecurringDate('2024-02-29', 'yearly'), '2025-02-28');
});

test('getDueRecurring returns only active, unposted, non-ended items due on or before today', () => {
  const items = [
    { id: 'r1', name: 'Rent', type: 'expense', amount: 15000, acc: 'a1', freq: 'monthly', startDate: '2026-12-01', nextDate: '2026-12-05', active: true },
    { id: 'r2', name: 'Future', type: 'expense', amount: 500, acc: 'a1', freq: 'monthly', startDate: '2026-12-01', nextDate: '2026-12-30', active: true },
    { id: 'r3', name: 'Paused', type: 'expense', amount: 500, acc: 'a1', freq: 'monthly', startDate: '2026-12-01', nextDate: '2026-12-01', active: false },
    { id: 'r4', name: 'Ended', type: 'expense', amount: 500, acc: 'a1', freq: 'monthly', startDate: '2026-11-01', endDate: '2026-11-30', nextDate: '2026-12-01', active: true },
    { id: 'r5', name: 'Already Posted', type: 'expense', amount: 200, acc: 'a1', freq: 'monthly', startDate: '2026-12-01', nextDate: '2026-12-02', active: true, postedKeys: ['r5|2026-12-02'] },
  ];
  const due = getDueRecurring(items, '2026-12-23');
  assert.deepEqual(due.map((r) => r.id), ['r1']);
});

test('postDueRecurring posts transaction once, advances nextDate, and blocks duplicate posting', () => {
  const s0 = baseStore([
    { id: 'r1', name: 'Rent', type: 'expense', amount: 15000, acc: 'a1', cat: 'c1', freq: 'monthly', startDate: '2026-12-01', nextDate: '2026-12-05', active: true },
  ]);

  const r1 = postDueRecurring(s0, 'r1', '2026-12-23');
  assert.equal(r1.ok, true);
  assert.equal(r1.store.tx.length, 1);
  assert.equal(r1.store.tx[0].amount, 15000);
  assert.equal(r1.store.tx[0].recurringRef, 'r1|2026-12-05');
  assert.equal(r1.nextDate, '2027-01-05');
  assert.equal(r1.store.recurring[0].nextDate, '2027-01-05');
  // Original store is never mutated
  assert.equal(s0.tx.length, 0);

  // Attempting to post again when nextDate is in the future fails cleanly
  const r2 = postDueRecurring(r1.store, 'r1', '2026-12-23');
  assert.equal(r2.ok, false);
  assert.equal(r2.code, 'not_due');

  // Even if nextDate is manually reset back to 2026-12-05, duplicate key prevents double posting
  const tampered = {
    ...r1.store,
    recurring: [{ ...r1.store.recurring[0], nextDate: '2026-12-05', postedKeys: [] }],
  };
  const r3 = postDueRecurring(tampered, 'r1', '2026-12-23');
  assert.equal(r3.ok, false);
  assert.equal(r3.code, 'already_posted');
  assert.equal(r3.store.tx.length, 1);
});

test('postDueRecurring deactivates a schedule after its final occurrence before endDate', () => {
  const s0 = baseStore([
    { id: 'r1', name: 'EMI', type: 'expense', amount: 5000, acc: 'a1', freq: 'monthly', startDate: '2026-12-01', endDate: '2026-12-15', nextDate: '2026-12-10', active: true },
  ]);
  const res = postDueRecurring(s0, 'r1', '2026-12-23');
  assert.equal(res.ok, true);
  assert.equal(res.nextDate, null);
  assert.equal(res.store.recurring[0].active, false);
});
