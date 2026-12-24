'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseCSVLine,
  normalizeCSVDate,
  exportTransactionsCSV,
  parseImportCSV,
} = require('../.test-build/core/csv.js');

test('parseCSVLine handles quoted fields and escaped double quotes', () => {
  assert.deepEqual(
    parseCSVLine('"Date","Description, Full","Amount"'),
    ['Date', 'Description, Full', 'Amount']
  );
  assert.deepEqual(
    parseCSVLine('2026-12-01,"Coffee ""Large"", Cafe",120.50'),
    ['2026-12-01', 'Coffee "Large", Cafe', '120.50']
  );
});

test('normalizeCSVDate accepts valid dates and rejects impossible calendar dates', () => {
  assert.equal(normalizeCSVDate('2026-12-23'), '2026-12-23');
  assert.equal(normalizeCSVDate('05/03/2026'), '2026-03-05');
  assert.equal(normalizeCSVDate('29/02/2024'), '2024-02-29'); // leap year
  assert.equal(normalizeCSVDate('29/02/2026'), ''); // non-leap year
  assert.equal(normalizeCSVDate('2026-25-03'), ''); // invalid month
  assert.equal(normalizeCSVDate('2026-02-31'), ''); // impossible day
  assert.equal(normalizeCSVDate('not a date'), '');
});

test('parseImportCSV parses quoted headers, distinguishes income vs expense, and dedupes blank notes', () => {
  const csv = [
    '"Date","Description","Amount"',
    '2026-12-10,,500',
    '2026-12-10,,-500',
    '2026-12-11,"Groceries, weekly",-1200.75',
  ].join('\n');

  const first = parseImportCSV(csv, 'bank.csv', [], 'a1');
  assert.equal(first.added, 3);
  assert.equal(first.skipped, 0);
  assert.equal(first.errors.length, 0);
  assert.equal(first.transactions[0].type, 'income');
  assert.equal(first.transactions[1].type, 'expense');
  assert.equal(first.transactions[2].note, 'Groceries, weekly');

  // Re-importing the exact same CSV adds zero duplicates
  const second = parseImportCSV(csv, 'bank.csv', first.transactions, 'a1');
  assert.equal(second.added, 0);
  assert.equal(second.skipped, 3);
});

test('parseImportCSV supports debit/credit columns and rejects missing date or account', () => {
  const csv = [
    'Date,Narration,Withdrawal,Deposit',
    '15/12/2026,Rent,15000,0',
    '16/12/2026,Salary,0,60000',
    '17/12/2026,Empty,0,0',
    '31/02/2026,Bad date,100,0',
  ].join('\n');

  const res = parseImportCSV(csv, 'stmt.csv', [], 'a1');
  assert.equal(res.added, 2);
  assert.equal(res.skipped, 1);
  assert.equal(res.errors.length, 1);
  assert.equal(res.transactions[0].type, 'expense');
  assert.equal(res.transactions[1].type, 'income');

  assert.match(parseImportCSV('Foo,Bar\n1,2', 'x.csv', [], 'a1').errors[0], /Date column/);
  assert.match(parseImportCSV('Date,Amount\n2026-12-01,10', 'x.csv', [], null).errors[0], /No account/);
});

test('exportTransactionsCSV quotes values and escapes embedded quotes', () => {
  const out = exportTransactionsCSV(
    [{ id: 't1', type: 'expense', amount: 99, date: '2026-12-01', acc: 'a1', cat: 'c1', note: 'Tea "Masala"' }],
    [{ id: 'a1', name: 'Cash', bank: 'Wallet', type: 'cash', open: 0, color: '#79E2AF' }],
    [{ id: 'c1', name: 'Food', emoji: '🍜', type: 'expense', color: '#F5CE73' }]
  );
  assert.ok(out.includes('"Tea ""Masala"""'));
  assert.ok(out.includes('"Cash"'));
  assert.ok(out.includes('"Food"'));
});
