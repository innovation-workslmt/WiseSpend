const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const DashboardConfig = require('../dashboard.js');

test('DashboardConfig returns sane defaults and normalizes invalid or partial inputs', () => {
  const def = DashboardConfig.getDefaults();
  assert.deepEqual(def.order, ['kpis', 'accounts', 'cashflow', 'spending', 'activity']);
  assert.deepEqual(def.hidden, []);
  assert.deepEqual(def.visibleKpis, ['income', 'expense', 'net', 'rate']);
  assert.equal(def.chartMonths, 6);
  assert.equal(def.defaultPeriod, 'month');
  assert.equal(def.preferredChart, 'area');

  const norm = DashboardConfig.normalizeConfig({
    order: ['activity', 'bogus', 'activity', 'accounts'],
    hidden: ['spending', 'unknown'],
    visibleKpis: ['income', 'fake'],
    chartMonths: 99,
    defaultPeriod: 'decade',
    preferredChart: 'pie3d'
  });
  assert.deepEqual(norm.order, ['activity', 'accounts', 'kpis', 'cashflow', 'spending']);
  assert.deepEqual(norm.hidden, ['spending']);
  assert.deepEqual(norm.visibleKpis, ['income']);
  assert.equal(norm.chartMonths, 6);
  assert.equal(norm.defaultPeriod, 'month');
  assert.equal(norm.preferredChart, 'area');

  assert.deepEqual(DashboardConfig.normalizeConfig('{bad json'), def);
});

test('DashboardConfig moveSection respects boundaries and toggleSection / toggleKpi work immutably', () => {
  const def = DashboardConfig.getDefaults();
  assert.deepEqual(DashboardConfig.moveSection(def, 'kpis', -1).order, def.order);
  assert.deepEqual(DashboardConfig.moveSection(def, 'activity', 1).order, def.order);

  const moved = DashboardConfig.moveSection(def, 'accounts', -1);
  assert.equal(moved.order[0], 'accounts');
  assert.equal(moved.order[1], 'kpis');
  assert.equal(def.order[0], 'kpis'); // immutable

  const hidden = DashboardConfig.toggleSection(moved, 'spending');
  assert.deepEqual(hidden.hidden, ['spending']);
  assert.deepEqual(DashboardConfig.toggleSection(hidden, 'spending').hidden, []);

  const kpis = DashboardConfig.toggleKpi(def, 'rate');
  assert.deepEqual(kpis.visibleKpis, ['income', 'expense', 'net']);
  assert.deepEqual(DashboardConfig.toggleKpi(kpis, 'rate').visibleKpis, ['income', 'expense', 'net', 'rate']);
});

test('DashboardConfig serializes cleanly and survives Calc.readBackup and Calc.mergeStores inside prefs', () => {
  const cfg = {
    order: ['accounts', 'kpis', 'spending', 'cashflow', 'activity'],
    hidden: ['accounts'],
    visibleKpis: ['income', 'net'],
    chartMonths: 12,
    defaultPeriod: 'quarter',
    preferredChart: 'bar'
  };
  const serialized = DashboardConfig.serialize(cfg);
  const store = {
    accounts: [{ id: 'a1', name: 'Bank', bank: 'HDFC', type: 'savings', open: 1000, color: '#A7E5B5' }],
    cats: [{ id: 'c1', name: 'Food', emoji: '🍜', type: 'expense', color: '#E5B967' }],
    tx: [],
    budgets: [], goals: [], recurring: [], reminders: [], loans: [], assets: [], liabilities: [],
    prefs: { currency: 'INR', symbol: '₹', dashboardConfig: serialized }
  };

  const parsed = Calc.readBackup(JSON.stringify({ app: 'WiseSpend', schema: 2, data: store }));
  assert.equal(parsed.ok, true);
  assert.equal(typeof parsed.data.prefs.dashboardConfig, 'string');

  const merged = Calc.mergeStores(
    { accounts: [], cats: [], tx: [], budgets: [], goals: [], recurring: [], reminders: [], loans: [], assets: [], liabilities: [], prefs: {} },
    parsed.data
  );
  const restored = DashboardConfig.parse(merged.data.prefs.dashboardConfig);
  assert.deepEqual(restored, cfg);
});
