const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const Currency = require('../currency.js');

const rates = [
  { id: 'fx-USD', code: 'USD', rate: 84.5, updatedAt: '2026-12-24' },
  { id: 'fx-EUR', code: 'EUR', rate: 91.2, updatedAt: '2026-12-24' }
];

test('Currency handles same-currency conversion and explicit FX conversions including cross rates', () => {
  const same = Currency.convertAmount(500, 'INR', 'INR', [], 'INR');
  assert.equal(same.ok, true);
  assert.equal(same.amount, 500);
  assert.equal(same.rate, 1);

  const usdToInr = Currency.convertAmount(100, 'USD', 'INR', rates, 'INR');
  assert.equal(usdToInr.ok, true);
  assert.equal(usdToInr.amount, 8450);

  // Cross rate EUR -> USD via base INR
  const eurToUsd = Currency.convertAmount(100, 'EUR', 'USD', rates, 'INR');
  assert.equal(eurToUsd.ok, true);
  assert.ok(Math.abs(eurToUsd.amount - 107.93) < 0.05);
});

test('Currency strictly refuses to convert or sum mixed currencies when an FX rate is missing', () => {
  const conv = Currency.convertAmount(1000, 'JPY', 'INR', rates, 'INR');
  assert.equal(conv.ok, false);
  assert.equal(conv.error, 'missing_fx_rate');
  assert.deepEqual(conv.missing, ['JPY']);

  const mixedBad = Currency.sumMixedAmounts([
    { amount: 1000, currency: 'INR' },
    { amount: 10, currency: 'USD' },
    { amount: 500, currency: 'JPY' }
  ], 'INR', rates, 'INR');
  assert.equal(mixedBad.ok, false);
  assert.equal(mixedBad.error, 'missing_fx_rate');
  assert.deepEqual(mixedBad.missing, ['JPY']);

  const mixedOk = Currency.sumMixedAmounts([
    { amount: 1000, currency: 'INR' },
    { amount: 10, currency: 'USD' }
  ], 'INR', rates, 'INR');
  assert.equal(mixedOk.ok, true);
  assert.equal(mixedOk.total, 1845);
});

test('Currency parseFxImportJSON supports map and array formats and rejects invalid entries', () => {
  const mapRes = Currency.parseFxImportJSON(JSON.stringify({
    base: 'INR',
    updatedAt: '2026-12-24',
    rates: { USD: 84.5, BAD: -5, ZERO: 0, EUR: 92, INR: 1 }
  }), 'INR');
  assert.equal(mapRes.ok, true);
  assert.equal(mapRes.rates.length, 2); // USD & EUR only (skips base INR, negative, zero)
  assert.equal(mapRes.rejected, 3);

  const mismatch = Currency.parseFxImportJSON(JSON.stringify({ base: 'USD', rates: { INR: 0.012 } }), 'INR');
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.error, /does not match/i);

  const badJson = Currency.parseFxImportJSON('{oops', 'INR');
  assert.equal(badJson.ok, false);

  const arrRes = Currency.parseFxImportJSON(JSON.stringify([
    { code: 'GBP', rate: 106.5 },
    { code: 'CAD', rate: 'Infinity' }
  ]), 'INR');
  assert.equal(arrRes.ok, true);
  assert.equal(arrRes.rates.length, 1);
  assert.equal(arrRes.rates[0].code, 'GBP');
});

test('Currency metadata survives full wisespend-v2 Calc.readBackup and Calc.mergeStores round-trip', () => {
  const store = {
    accounts: [{ id: 'a1', name: 'USD Card', bank: 'Bank', type: 'credit', open: 0, color: '#A7E5B5', currency: 'USD' }],
    cats: [{ id: 'c1', name: 'Software', emoji: '💻', type: 'expense', color: '#9C91F5' }],
    tx: [{
      id: 't1', type: 'expense', amount: 8450, date: '2026-12-24', acc: 'a1', cat: 'c1', note: 'Cloud hosting',
      origCurrency: 'USD', origAmount: 100, fxRate: 84.5, fxUpdatedAt: '2026-12-24'
    }],
    fxRates: rates,
    budgets: [], goals: [], recurring: [], reminders: [], loans: [], assets: [], liabilities: [],
    prefs: { currency: 'INR', symbol: '₹' }
  };

  const parsed = Calc.readBackup(JSON.stringify({ app: 'WiseSpend', schema: 2, data: store }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.accounts[0].currency, 'USD');
  assert.equal(parsed.data.tx[0].origCurrency, 'USD');
  assert.equal(parsed.data.tx[0].origAmount, 100);
  assert.equal(parsed.data.tx[0].fxRate, 84.5);
  assert.equal(parsed.data.fxRates.length, 2);

  const merged = Calc.mergeStores({ accounts: [], cats: [], tx: [], budgets: [], goals: [], recurring: [], reminders: [], loans: [], assets: [], liabilities: [], fxRates: [], prefs: {} }, parsed.data);
  assert.equal(merged.data.tx[0].origCurrency, 'USD');
  assert.equal(merged.data.fxRates.length, 2);
});
