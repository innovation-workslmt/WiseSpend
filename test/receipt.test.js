const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ReceiptParser = require('../receipt.js');

test('ReceiptParser handles empty input safely with missing confidence tags', () => {
  const res = ReceiptParser.parseReceiptText('');
  assert.equal(res.merchant, '');
  assert.equal(res.date, '');
  assert.equal(res.amount, null);
  assert.equal(res.tax, null);
  assert.equal(res.confidence.merchant, 'missing');
  assert.equal(res.confidence.amount, 'missing');
});

test('ReceiptParser extracts merchant, date, GST tax sum, subtotal, and Grand Total from Indian receipt', () => {
  const text = `
    THIRD WAVE COFFEE ROASTERS
    Tax Invoice #INV-8821
    GSTIN: 29ABCDE1234F1Z5
    Date: 24/12/2026
    2x Cappuccino            ₹520.00
    1x Sourdough Toast       ₹280.00
    Subtotal                 ₹800.00
    CGST @ 2.5%              ₹20.00
    SGST @ 2.5%              ₹20.00
    Grand Total              ₹840.00
    Thank you! Visit again
  `;
  const res = ReceiptParser.parseReceiptText(text);
  assert.equal(res.merchant, 'THIRD WAVE COFFEE ROASTERS');
  assert.equal(res.date, '2026-12-24');
  assert.equal(res.subtotal, 800);
  assert.equal(res.tax, 40);
  assert.equal(res.amount, 840);
  assert.equal(res.currency, 'INR');
  assert.equal(res.confidence.merchant, 'high');
  assert.equal(res.confidence.date, 'medium');
  assert.equal(res.confidence.amount, 'high');
});

test('ReceiptParser parses US/international receipts with text dates and comma totals', () => {
  const text = `
    TAX INVOICE
    Whole Foods Market
    Dec 19, 2026
    Groceries       1,200.50
    Sales Tax          96.04
    Total Payable   $1,296.54
  `;
  const res = ReceiptParser.parseReceiptText(text);
  assert.equal(res.merchant, 'Whole Foods Market');
  assert.equal(res.date, '2026-12-19');
  assert.equal(res.tax, 96.04);
  assert.equal(res.amount, 1296.54);
  assert.equal(res.currency, 'USD');
});

test('ReceiptParser rejects impossible calendar dates and skips percentages or change lines', () => {
  const text = `
    Local Bakery
    Date: 2026-02-31
    Discount 10%       50.00
    Item               450.00
    Cash Tendered      500.00
    Change Returned     50.00
  `;
  const res = ReceiptParser.parseReceiptText(text);
  assert.equal(res.date, '');
  assert.equal(res.confidence.date, 'missing');
  assert.equal(res.amount, 450);
  assert.equal(res.confidence.amount, 'low');
});

test('ReceiptParser prefers explicit Total over Subtotal and avoids double-counting tax', () => {
  const text = `
    Fresh Mart
    24 Dec 2026
    Subtotal     Rs. 1000.00
    GST          Rs. 180.00
    Round off    Rs. 0.00
    Total        Rs. 1,180.00
  `;
  const res = ReceiptParser.parseReceiptText(text);
  assert.equal(res.subtotal, 1000);
  assert.equal(res.tax, 180);
  assert.equal(res.amount, 1180);
  assert.equal(res.date, '2026-12-24');
  assert.equal(res.currency, 'INR');
});

test('Android ReceiptScannerPlugin exists, is registered, and preserves zero INTERNET permission', () => {
  const root = path.join(__dirname, '..');
  const plugin = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/wisespend/finance/ReceiptScannerPlugin.java'), 'utf8');
  const mainAct = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/wisespend/finance/MainActivity.java'), 'utf8');
  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.ok(plugin.includes('@CapacitorPlugin'));
  assert.ok(plugin.includes('cleanupPendingFile'));
  assert.ok(mainAct.includes('registerPlugin(ReceiptScannerPlugin.class)'));
  assert.ok(manifest.includes('android.permission.CAMERA'));
  assert.equal(/android\.permission\.INTERNET/.test(manifest), false);
});

test('index.html wires Receipt Review UI, offline notice, preview cleanup, and zero auto-post', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('<script src="receipt.js"></script>'));
  const scanButtons = html.match(/data-scan-receipt/g) || [];
  assert.ok(scanButtons.length >= 2, 'Expected Scan receipt button in Transactions toolbar and New transaction modal');
  assert.ok(html.includes('function receiptModal('));
  assert.ok(html.includes('function parseReceiptFromTextarea('));
  assert.ok(html.includes('function saveReceiptTx('));
  assert.ok(html.includes('Save verified transaction'));
  assert.ok(html.includes('Review required before saving'));
  // Ensures preview data URL is cleared in close() and never stored in S / backups
  const closeMatch = html.match(/const close = \(\) => \{[\s\S]*?\n\};/);
  assert.ok(closeMatch && closeMatch[0].includes("receiptPreview = '';"), 'close() must clear receiptPreview');
  assert.equal(/S\.[a-zA-Z0-9_.]*receiptPreview/.test(html), false, 'receiptPreview must never be stored in S');
  // Click handler wires all receipt modal actions
  for (const key of ["'scanReceipt' in d", "'scanCamera' in d", "'scanPick' in d", "'rcParse' in d", "'rcClearImg' in d", "'rcSave' in d"]) {
    assert.ok(html.includes(key), `Missing delegated click handler for ${key}`);
  }
});

test('saveReceiptTx validates fields and tags tax without double-counting total', () => {
  const vm = require('node:vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const fnMatch = html.match(/function saveReceiptTx\(\) \{[\s\S]*?\n\}/);
  assert.ok(fnMatch, 'saveReceiptTx() not found in index.html');

  const fields = {
    '#rc-amt': { value: '840' },
    '#rc-tax': { value: '40' },
    '#rc-date': { value: '2026-12-24' },
    '#rc-acc': { value: 'acc1' },
    '#rc-cat': { value: 'cat1' },
    '#rc-merch': { value: 'Third Wave Coffee' },
    '#err': { textContent: '' }
  };
  let saved = 0, closed = 0, rendered = 0, toasted = '';
  const ctx = {
    $: sel => fields[sel] || null,
    S: { accounts: [{ id: 'acc1' }], tx: [] },
    CUR: () => '₹',
    uid: () => 'tx-test-1',
    isValidCalDate: d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d !== '2026-02-31',
    save: () => { saved++; },
    close: () => { closed++; },
    render: () => { rendered++; },
    toast: msg => { toasted = msg; },
    window: {}
  };
  vm.createContext(ctx);
  vm.runInContext(fnMatch[0], ctx);

  // Invalid date blocks save
  fields['#rc-date'].value = '2026-02-31';
  ctx.saveReceiptTx();
  assert.equal(ctx.S.tx.length, 0);
  assert.match(fields['#err'].textContent, /valid receipt date/i);

  // Negative tax blocks save
  fields['#rc-date'].value = '2026-12-24';
  fields['#rc-tax'].value = '-5';
  ctx.saveReceiptTx();
  assert.equal(ctx.S.tx.length, 0);
  assert.match(fields['#err'].textContent, /Tax must be 0 or greater/i);

  // Valid verified receipt saves exact Total (840, NOT 880) with informational tax tag
  fields['#rc-tax'].value = '40';
  ctx.saveReceiptTx();
  assert.equal(saved, 1);
  assert.equal(closed, 1);
  assert.equal(rendered, 1);
  assert.equal(toasted, 'Verified receipt saved');
  assert.equal(ctx.S.tx.length, 1);
  assert.equal(ctx.S.tx[0].type, 'expense');
  assert.equal(ctx.S.tx[0].amount, 840);
  assert.equal(ctx.S.tx[0].note, 'Third Wave Coffee [Tax: ₹40]');
});

