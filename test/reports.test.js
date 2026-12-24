const test = require('node:test');
const assert = require('node:assert/strict');
const Reports = require('../reports.js');

const sampleStore = {
  accounts: [
    { id: 'a1', name: 'HDFC Savings', bank: 'HDFC', type: 'savings', open: 50000, color: '#A7E5B5' },
    { id: 'a2', name: 'Cash Wallet', bank: 'Wallet', type: 'cash', open: 5000, color: '#E5B967' }
  ],
  cats: [
    { id: 'c_sal', name: 'Salary', emoji: '💼', type: 'income', color: '#55C995' },
    { id: 'c_rent', name: 'Rent', emoji: '🏠', type: 'expense', color: '#F17E78', essential: true },
    { id: 'c_food', name: 'Food', emoji: '🍜', type: 'expense', color: '#E5B967', essential: false }
  ],
  tx: [
    { id: 't0', type: 'income', amount: 10000, date: '2026-11-10', acc: 'a1', cat: 'c_sal', note: 'Nov bonus' },
    { id: 't1', type: 'income', amount: 80000, date: '2026-12-01', acc: 'a1', cat: 'c_sal', note: 'Dec salary' },
    { id: 't2', type: 'expense', amount: 25000, date: '2026-12-02', acc: 'a1', cat: 'c_rent', note: 'December rent' },
    { id: 't3', type: 'transfer', amount: 5000, date: '2026-12-03', acc: 'a1', to: 'a2', note: 'ATM withdrawal' },
    { id: 't4', type: 'expense', amount: 1200, date: '2026-12-04', acc: 'a2', cat: 'c_food', note: '=SUM(A1:A2) "Cafe"' }
  ],
  goals: [
    { id: 'g1', name: 'Emergency Fund', target: 100000, saved: 40000, targetDate: '2027-06-01', priority: 'high' }
  ],
  assets: [{ id: 'as1', name: 'Index Fund', kind: 'investment', value: 50000 }],
  liabilities: [{ id: 'l1', name: 'Tax Due', kind: 'tax', value: 5000 }],
  loans: [{ id: 'ln1', name: 'Loan', principal: 100000, rate: 9, emi: 5000, remaining: 20000 }],
  prefs: { currency: 'INR', symbol: '₹' }
};

test('Reports builds monthly statement excluding transfers from income/expense totals', () => {
  const before = JSON.stringify(sampleStore);
  const rep = Reports.buildReport(sampleStore, { type: 'monthly', month: '2026-12', now: '2026-12-24' });
  assert.equal(JSON.stringify(sampleStore), before);
  assert.equal(rep.totals.income, 80000);
  assert.equal(rep.totals.expense, 26200);
  assert.equal(rep.totals.transfers, 5000);
  assert.equal(rep.totals.net, 53800);
  assert.equal(rep.rows.length, 4);
});

test('Reports builds annual summary, expense report, and category report accurately', () => {
  const ann = Reports.buildReport(sampleStore, { type: 'annual', year: 2026 });
  assert.equal(ann.rows.length, 12);
  assert.equal(ann.totals.income, 90000);
  assert.equal(ann.totals.expense, 26200);

  const exp = Reports.buildReport(sampleStore, { type: 'expense', month: '2026-12' });
  assert.equal(exp.rows.length, 2);
  assert.equal(exp.rows[0].amount, 25000); // sorted highest first

  const cat = Reports.buildReport(sampleStore, { type: 'category', month: '2026-12' });
  assert.equal(cat.rows.length, 2);
  assert.equal(cat.totals.essentialTotal, 25000);
  assert.equal(cat.rows[0].category, 'Rent');
});

test('Reports builds account statement with accurate opening, running, and closing balances', () => {
  const stmt = Reports.buildReport(sampleStore, { type: 'account', accountId: 'a1', month: '2026-12' });
  assert.equal(stmt.totals.opening, 60000); // 50k open + 10k Nov bonus
  assert.equal(stmt.totals.inflow, 80000);
  assert.equal(stmt.totals.outflow, 30000); // 25k rent + 5k transfer out
  assert.equal(stmt.totals.closing, 110000);
  assert.equal(stmt.rows[stmt.rows.length - 1].balance, 110000);
});

test('Reports builds savings and net worth reports with manual valuation disclosure', () => {
  const sav = Reports.buildReport(sampleStore, { type: 'savings', now: '2026-12-24' });
  assert.equal(sav.totals.totalSaved, 40000);
  assert.equal(sav.totals.totalTarget, 100000);
  assert.equal(sav.totals.pct, 40);

  const nw = Reports.buildReport(sampleStore, { type: 'networth', now: '2026-12-24' });
  // Liquid = 110k (a1) + 8.8k (a2: 5k + 5k - 1.2k) = 118.8k; + 50k asset = 168.8k; debt = 25k -> net 143.8k
  assert.equal(nw.totals.assets, 168800);
  assert.equal(nw.totals.liabilities, 25000);
  assert.equal(nw.totals.net, 143800);
  assert.match(nw.note, /manually entered/i);
});

test('Reports exports safe RFC-4180 CSV, structured JSON, and offline printable HTML', () => {
  const rep = Reports.buildReport(sampleStore, { type: 'monthly', month: '2026-12', generatedAt: '2026-12-24T00:00:00Z' });
  const csv = Reports.toCSV(rep);
  assert.ok(csv.includes('"\'=SUM(A1:A2) ""Cafe"""'), 'Must neutralize spreadsheet formulas and escape quotes');
  assert.ok(csv.includes('"-25000"'), 'Must preserve numeric negative amounts unprefixed');

  const json = JSON.parse(Reports.toJSON(rep));
  assert.equal(json.app, 'WiseSpend');
  assert.equal(json.reportType, 'monthly');
  assert.equal(json.rows.length, 4);

  const html = Reports.toPrintableHTML(rep);
  assert.ok(html.includes('Monthly Financial Statement'));
  assert.ok(html.includes('@page'));
  assert.equal(/https?:\/\//.test(html), false, 'Printable HTML must stay 100% offline');
});

test('Reports handles empty ledger cleanly across all 7 report types', () => {
  const empty = { accounts: [], cats: [], tx: [], goals: [], assets: [], liabilities: [], loans: [], prefs: {} };
  for (const rt of Reports.REPORT_TYPES) {
    const rep = Reports.buildReport(empty, { type: rt.id, month: '2026-12', year: 2026, now: '2026-12-24' });
    assert.equal(rep.type, rt.id);
    assert.ok(Array.isArray(rep.rows));
    assert.ok(Reports.toCSV(rep).length >= 0);
    assert.ok(Reports.toJSON(rep).length > 0);
    assert.ok(Reports.toPrintableHTML(rep).includes('<!doctype html>'));
  }
});
