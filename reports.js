/* ============================================================================
 * WiseSpend 3.0 — Financial Reporting Engine
 *
 * Pure, offline, deterministic report generator covering:
 *   1. Monthly financial statement
 *   2. Annual summary (12-month breakdown)
 *   3. Expense report
 *   4. Category report
 *   5. Account statement (with opening/closing & running balance)
 *   6. Savings report
 *   7. Net worth report
 *
 * Export helpers (zero network calls, zero external dependencies):
 *   - toCSV(report)          RFC-4180 CSV with formula-injection protection
 *   - toJSON(report)         Structured UTF-8 JSON report envelope
 *   - toPrintableHTML(report) Clean print/PDF-ready offline HTML statement
 *
 * UMD export: works as `window.Reports` in Electron / Capacitor WebView
 * and `require('./reports.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Reports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const REPORT_TYPES = [
    { id: 'monthly', label: 'Monthly statement' },
    { id: 'annual', label: 'Annual summary' },
    { id: 'expense', label: 'Expense report' },
    { id: 'category', label: 'Category report' },
    { id: 'account', label: 'Account statement' },
    { id: 'savings', label: 'Savings report' },
    { id: 'networth', label: 'Net worth report' }
  ];

  const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function round2(n) {
    return Math.round(num(n) * 100) / 100;
  }

  function parseISODate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim().slice(0, 10));
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function parseMonth(ym) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(ym || '').trim().slice(0, 7));
    if (!m) return null;
    const y = +m[1], mo = +m[2];
    if (mo < 1 || mo > 12) return null;
    return { y, mo };
  }

  function dateKey(dt) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function monthRange(ym) {
    const p = parseMonth(ym) || { y: new Date().getFullYear(), mo: new Date().getMonth() + 1 };
    const start = new Date(p.y, p.mo - 1, 1);
    const end = new Date(p.y, p.mo, 0);
    return {
      month: `${p.y}-${String(p.mo).padStart(2, '0')}`,
      from: dateKey(start),
      to: dateKey(end),
      label: `${MONTHS_FULL[p.mo - 1]} ${p.y}`
    };
  }

  function escHTML(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function makeMaps(store) {
    const accMap = new Map();
    const catMap = new Map();
    (Array.isArray(store.accounts) ? store.accounts : []).forEach(a => { if (a && a.id) accMap.set(a.id, a); });
    (Array.isArray(store.cats) ? store.cats : []).forEach(c => { if (c && c.id) catMap.set(c.id, c); });
    return { accMap, catMap };
  }

  function fmtVal(n, symbol) {
    const v = round2(n);
    const sign = v < 0 ? '−' : '';
    const abs = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return `${sign}${symbol}${abs}`;
  }

  function inPeriod(tx, from, to) {
    if (!tx || !parseISODate(tx.date)) return false;
    const d = String(tx.date).slice(0, 10);
    return d >= from && d <= to;
  }

  function summarizeFlow(txs) {
    let income = 0, expense = 0, transfers = 0;
    for (const t of txs) {
      const a = num(t && t.amount);
      if (!(a > 0)) continue;
      if (t.type === 'income') income += a;
      else if (t.type === 'expense') expense += a;
      else if (t.type === 'transfer') transfers += a;
    }
    const net = round2(income - expense);
    const savingsRate = income > 0 ? round2((net / income) * 100) : null;
    return {
      income: round2(income),
      expense: round2(expense),
      transfers: round2(transfers),
      net,
      savingsRate,
      count: txs.length
    };
  }

  /* ------------------------------------------------ Report Builders */
  function buildMonthlyStatement(store, opts, sym, cur, genAt) {
    const mr = monthRange(opts.month);
    const { accMap, catMap } = makeMaps(store);
    const txs = (Array.isArray(store.tx) ? store.tx : [])
      .filter(t => inPeriod(t, mr.from, mr.to))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const tot = summarizeFlow(txs);

    return {
      type: 'monthly',
      title: `Monthly Financial Statement — ${mr.label}`,
      periodLabel: mr.label,
      from: mr.from,
      to: mr.to,
      currency: cur,
      symbol: sym,
      generatedAt: genAt,
      filenameBase: `wisespend-monthly-${mr.month}`,
      note: 'Transfers are listed for completeness and excluded from income and expense totals.',
      summary: [
        { label: 'Income', value: fmtVal(tot.income, sym), raw: tot.income, tone: 'up' },
        { label: 'Expenses', value: fmtVal(tot.expense, sym), raw: tot.expense, tone: 'down' },
        { label: 'Net cash flow', value: fmtVal(tot.net, sym), raw: tot.net, tone: tot.net >= 0 ? 'up' : 'down' },
        { label: 'Savings rate', value: tot.savingsRate != null ? `${tot.savingsRate.toFixed(1)}%` : '—', raw: tot.savingsRate, tone: 'save' }
      ],
      columns: [
        { key: 'date', label: 'Date', align: 'left' },
        { key: 'type', label: 'Type', align: 'left' },
        { key: 'category', label: 'Category', align: 'left' },
        { key: 'account', label: 'Account', align: 'left' },
        { key: 'note', label: 'Note', align: 'left' },
        { key: 'amount', label: 'Amount', align: 'right', kind: 'money' }
      ],
      rows: txs.map(t => ({
        date: String(t.date).slice(0, 10),
        type: t.type,
        category: t.type === 'transfer' ? 'Transfer' : ((catMap.get(t.cat) && catMap.get(t.cat).name) || 'Uncategorised'),
        account: t.type === 'transfer'
          ? `${(accMap.get(t.acc) && accMap.get(t.acc).name) || '—'} → ${(accMap.get(t.to) && accMap.get(t.to).name) || '—'}`
          : ((accMap.get(t.acc) && accMap.get(t.acc).name) || '—'),
        note: String(t.note || ''),
        amount: t.type === 'expense' ? -round2(num(t.amount)) : round2(num(t.amount))
      })),
      totals: tot
    };
  }

  function buildAnnualSummary(store, opts, sym, cur, genAt) {
    const year = Math.max(1990, Math.min(2100, Math.floor(num(opts.year) || new Date().getFullYear())));
    const allTxs = Array.isArray(store.tx) ? store.tx : [];
    const rows = [];
    let yInc = 0, yExp = 0, yTr = 0, yCnt = 0;

    for (let m = 1; m <= 12; m++) {
      const ym = `${year}-${String(m).padStart(2, '0')}`;
      const mTxs = allTxs.filter(t => t && String(t.date || '').startsWith(ym) && parseISODate(t.date));
      const f = summarizeFlow(mTxs);
      yInc += f.income; yExp += f.expense; yTr += f.transfers; yCnt += f.count;
      rows.push({
        month: `${MONTHS_SHORT[m - 1]} ${year}`,
        count: f.count,
        income: f.income,
        expense: f.expense,
        net: f.net,
        savingsRate: f.savingsRate != null ? `${f.savingsRate.toFixed(1)}%` : '—'
      });
    }

    const net = round2(yInc - yExp);
    const rate = yInc > 0 ? round2((net / yInc) * 100) : null;
    return {
      type: 'annual',
      title: `Annual Financial Summary — ${year}`,
      periodLabel: String(year),
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      currency: cur,
      symbol: sym,
      generatedAt: genAt,
      filenameBase: `wisespend-annual-${year}`,
      note: 'Transfers are excluded from monthly and annual income/expense totals.',
      summary: [
        { label: 'Annual income', value: fmtVal(yInc, sym), raw: round2(yInc), tone: 'up' },
        { label: 'Annual expenses', value: fmtVal(yExp, sym), raw: round2(yExp), tone: 'down' },
        { label: 'Annual net', value: fmtVal(net, sym), raw: net, tone: net >= 0 ? 'up' : 'down' },
        { label: 'Avg savings rate', value: rate != null ? `${rate.toFixed(1)}%` : '—', raw: rate, tone: 'save' }
      ],
      columns: [
        { key: 'month', label: 'Month', align: 'left' },
        { key: 'count', label: 'Entries', align: 'right' },
        { key: 'income', label: 'Income', align: 'right', kind: 'money' },
        { key: 'expense', label: 'Expense', align: 'right', kind: 'money' },
        { key: 'net', label: 'Net', align: 'right', kind: 'money' },
        { key: 'savingsRate', label: 'Savings rate', align: 'right' }
      ],
      rows,
      totals: { income: round2(yInc), expense: round2(yExp), transfers: round2(yTr), net, savingsRate: rate, count: yCnt }
    };
  }

  function buildExpenseReport(store, opts, sym, cur, genAt) {
    const mr = monthRange(opts.month);
    const { accMap, catMap } = makeMaps(store);
    const txs = (Array.isArray(store.tx) ? store.tx : [])
      .filter(t => t && t.type === 'expense' && inPeriod(t, mr.from, mr.to) && num(t.amount) > 0)
      .sort((a, b) => num(b.amount) - num(a.amount));
    const total = round2(txs.reduce((s, t) => s + num(t.amount), 0));
    const avg = txs.length ? round2(total / txs.length) : 0;
    const largest = txs.length ? round2(num(txs[0].amount)) : 0;

    return {
      type: 'expense',
      title: `Expense Report — ${mr.label}`,
      periodLabel: mr.label,
      from: mr.from,
      to: mr.to,
      currency: cur,
      symbol: sym,
      generatedAt: genAt,
      filenameBase: `wisespend-expenses-${mr.month}`,
      note: 'Sorted highest to lowest expense. Transfers excluded.',
      summary: [
        { label: 'Total spent', value: fmtVal(total, sym), raw: total, tone: 'down' },
        { label: 'Expenses', value: String(txs.length), raw: txs.length, tone: '' },
        { label: 'Average expense', value: fmtVal(avg, sym), raw: avg, tone: '' },
        { label: 'Largest expense', value: fmtVal(largest, sym), raw: largest, tone: 'down' }
      ],
      columns: [
        { key: 'date', label: 'Date', align: 'left' },
        { key: 'category', label: 'Category', align: 'left' },
        { key: 'account', label: 'Account', align: 'left' },
        { key: 'note', label: 'Description', align: 'left' },
        { key: 'amount', label: 'Amount', align: 'right', kind: 'money' }
      ],
      rows: txs.map(t => ({
        date: String(t.date).slice(0, 10),
        category: (catMap.get(t.cat) && catMap.get(t.cat).name) || 'Uncategorised',
        account: (accMap.get(t.acc) && accMap.get(t.acc).name) || '—',
        note: String(t.note || ''),
        amount: round2(num(t.amount))
      })),
      totals: { expense: total, count: txs.length, avg, largest }
    };
  }

  function buildCategoryReport(store, opts, sym, cur, genAt) {
    const mr = monthRange(opts.month);
    const { catMap } = makeMaps(store);
    const txs = (Array.isArray(store.tx) ? store.tx : [])
      .filter(t => t && t.type === 'expense' && inPeriod(t, mr.from, mr.to) && num(t.amount) > 0);
    const groups = new Map();
    let total = 0;

    for (const t of txs) {
      const amt = num(t.amount);
      total += amt;
      const k = t.cat || '';
      const curG = groups.get(k) || { categoryId: k, amount: 0, count: 0 };
      curG.amount += amt;
      curG.count += 1;
      groups.set(k, curG);
    }

    const rows = Array.from(groups.values())
      .map(g => {
        const c = catMap.get(g.categoryId);
        return {
          category: c ? c.name : 'Uncategorised',
          kind: c && c.essential ? 'Essential' : 'Discretionary',
          count: g.count,
          amount: round2(g.amount),
          sharePct: total > 0 ? `${round2((g.amount / total) * 100).toFixed(1)}%` : '0.0%'
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const essentialTotal = round2(rows.filter(r => r.kind === 'Essential').reduce((s, r) => s + r.amount, 0));
    return {
      type: 'category',
      title: `Category Spending Report — ${mr.label}`,
      periodLabel: mr.label,
      from: mr.from,
      to: mr.to,
      currency: cur,
      symbol: sym,
      generatedAt: genAt,
      filenameBase: `wisespend-categories-${mr.month}`,
      note: 'Expense categories only; essential split reflects categories marked essential in Categories.',
      summary: [
        { label: 'Total spent', value: fmtVal(total, sym), raw: round2(total), tone: 'down' },
        { label: 'Categories active', value: String(rows.length), raw: rows.length, tone: '' },
        { label: 'Essential spend', value: fmtVal(essentialTotal, sym), raw: essentialTotal, tone: '' },
        { label: 'Top category', value: rows.length ? rows[0].category : '—', raw: rows.length ? rows[0].amount : 0, tone: '' }
      ],
      columns: [
        { key: 'category', label: 'Category', align: 'left' },
        { key: 'kind', label: 'Type', align: 'left' },
        { key: 'count', label: 'Items', align: 'right' },
        { key: 'amount', label: 'Spent', align: 'right', kind: 'money' },
        { key: 'sharePct', label: 'Share', align: 'right' }
      ],
      rows,
      totals: { expense: round2(total), essentialTotal, categoryCount: rows.length }
    };
  }

  function buildAccountStatement(store, opts, sym, cur, genAt) {
    const accounts = Array.isArray(store.accounts) ? store.accounts : [];
    const target = accounts.find(a => a && a.id === opts.accountId) || accounts[0] || null;
    const mr = monthRange(opts.month);
    const { accMap, catMap } = makeMaps(store);

    if (!target) {
      return {
        type: 'account',
        title: 'Account Statement',
        periodLabel: mr.label,
        from: mr.from,
        to: mr.to,
        currency: cur,
        symbol: sym,
        generatedAt: genAt,
        filenameBase: `wisespend-account-${mr.month}`,
        note: 'No accounts found.',
        summary: [],
        columns: [],
        rows: [],
        totals: { opening: 0, closing: 0, inflow: 0, outflow: 0 }
      };
    }

    const allTxs = (Array.isArray(store.tx) ? store.tx : [])
      .filter(t => t && parseISODate(t.date) && (t.acc === target.id || (t.type === 'transfer' && t.to === target.id)))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id || '').localeCompare(String(b.id || '')));

    let opening = num(target.open);
    const periodTxs = [];
    for (const t of allTxs) {
      const d = String(t.date).slice(0, 10);
      const amt = num(t.amount);
      if (d < mr.from) {
        if (t.type === 'income' && t.acc === target.id) opening += amt;
        else if (t.type === 'expense' && t.acc === target.id) opening -= amt;
        else if (t.type === 'transfer') {
          if (t.acc === target.id) opening -= amt;
          if (t.to === target.id) opening += amt;
        }
      } else if (d <= mr.to) {
        periodTxs.push(t);
      }
    }

    let running = opening;
    let inflow = 0, outflow = 0;
    const rows = periodTxs.map(t => {
      const amt = num(t.amount);
      let delta = 0;
      let desc = String(t.note || '');
      if (t.type === 'income' && t.acc === target.id) { delta = amt; inflow += amt; desc = desc || ((catMap.get(t.cat) && catMap.get(t.cat).name) || 'Income'); }
      else if (t.type === 'expense' && t.acc === target.id) { delta = -amt; outflow += amt; desc = desc || ((catMap.get(t.cat) && catMap.get(t.cat).name) || 'Expense'); }
      else if (t.type === 'transfer') {
        if (t.acc === target.id) { delta = -amt; outflow += amt; desc = desc || `Transfer to ${(accMap.get(t.to) && accMap.get(t.to).name) || 'account'}`; }
        if (t.to === target.id) { delta = amt; inflow += amt; desc = desc || `Transfer from ${(accMap.get(t.acc) && accMap.get(t.acc).name) || 'account'}`; }
      }
      running += delta;
      return {
        date: String(t.date).slice(0, 10),
        type: t.type,
        description: desc,
        debit: delta < 0 ? round2(-delta) : 0,
        credit: delta > 0 ? round2(delta) : 0,
        balance: round2(running)
      };
    });

    const slug = String(target.name || 'account').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'account';
    return {
      type: 'account',
      title: `Account Statement — ${target.name} (${mr.label})`,
      periodLabel: mr.label,
      from: mr.from,
      to: mr.to,
      currency: cur,
      symbol: sym,
      generatedAt: genAt,
      filenameBase: `wisespend-statement-${slug}-${mr.month}`,
      note: `${target.bank || 'Account'} · ${target.type || 'account'}. Running balance includes transfers into and out of this account.`,
      summary: [
        { label: 'Opening balance', value: fmtVal(opening, sym), raw: round2(opening), tone: '' },
        { label: 'Total inflow', value: fmtVal(inflow, sym), raw: round2(inflow), tone: 'up' },
        { label: 'Total outflow', value: fmtVal(outflow, sym), raw: round2(outflow), tone: 'down' },
        { label: 'Closing balance', value: fmtVal(running, sym), raw: round2(running), tone: running >= 0 ? 'up' : 'down' }
      ],
      columns: [
        { key: 'date', label: 'Date', align: 'left' },
        { key: 'type', label: 'Type', align: 'left' },
        { key: 'description', label: 'Description', align: 'left' },
        { key: 'debit', label: 'Debit', align: 'right', kind: 'money' },
        { key: 'credit', label: 'Credit', align: 'right', kind: 'money' },
        { key: 'balance', label: 'Running balance', align: 'right', kind: 'money' }
      ],
      rows,
      totals: { opening: round2(opening), inflow: round2(inflow), outflow: round2(outflow), closing: round2(running), count: rows.length }
    };
  }

  function buildSavingsReport(store, opts, sym, cur, genAt) {
    const goals = Array.isArray(store.goals) ? store.goals : [];
    const totalTarget = round2(goals.reduce((s, g) => s + Math.max(0, num(g && g.target)), 0));
    const totalSaved = round2(goals.reduce((s, g) => s + Math.max(0, num(g && g.saved)), 0));
    const remaining = round2(Math.max(0, totalTarget - totalSaved));
    const pct = totalTarget > 0 ? round2(Math.min(100, (totalSaved / totalTarget) * 100)) : 0;

    return {
      type: 'savings',
      title: 'Savings Goals Report',
      periodLabel: `As of ${String(opts.now || dateKey(new Date())).slice(0, 10)}`,
      from: '',
      to: String(opts.now || dateKey(new Date())).slice(0, 10),
      currency: cur,
      symbol: sym,
      generatedAt: genAt,
      filenameBase: `wisespend-savings-${String(opts.now || dateKey(new Date())).slice(0, 10)}`,
      note: 'Shows progress across all tracked savings targets.',
      summary: [
        { label: 'Total saved', value: fmtVal(totalSaved, sym), raw: totalSaved, tone: 'save' },
        { label: 'Combined target', value: fmtVal(totalTarget, sym), raw: totalTarget, tone: '' },
        { label: 'Remaining', value: fmtVal(remaining, sym), raw: remaining, tone: '' },
        { label: 'Completion', value: `${pct.toFixed(1)}%`, raw: pct, tone: pct >= 100 ? 'up' : 'save' }
      ],
      columns: [
        { key: 'name', label: 'Goal', align: 'left' },
        { key: 'priority', label: 'Priority', align: 'left' },
        { key: 'targetDate', label: 'Target date', align: 'left' },
        { key: 'saved', label: 'Saved', align: 'right', kind: 'money' },
        { key: 'target', label: 'Target', align: 'right', kind: 'money' },
        { key: 'pct', label: 'Progress', align: 'right' }
      ],
      rows: goals.map(g => {
        const tgt = Math.max(0, num(g.target));
        const svd = Math.max(0, num(g.saved));
        return {
          name: String(g.name || 'Goal'),
          priority: String(g.priority || 'medium'),
          targetDate: String(g.targetDate || '—'),
          saved: round2(svd),
          target: round2(tgt),
          pct: tgt > 0 ? `${Math.min(100, round2((svd / tgt) * 100)).toFixed(1)}%` : '0.0%'
        };
      }),
      totals: { totalSaved, totalTarget, remaining, pct, count: goals.length }
    };
  }

  function buildNetWorthReport(store, opts, sym, cur, genAt) {
    const accounts = Array.isArray(store.accounts) ? store.accounts : [];
    const txs = Array.isArray(store.tx) ? store.tx : [];
    const assets = Array.isArray(store.assets) ? store.assets : [];
    const liabilities = Array.isArray(store.liabilities) ? store.liabilities : [];
    const loans = Array.isArray(store.loans) ? store.loans : [];

    const rows = [];
    let totAssets = 0, totDebt = 0;

    accounts.forEach(a => {
      let b = num(a.open);
      for (const t of txs) {
        if (!t) continue;
        const v = num(t.amount);
        if (t.type === 'income' && t.acc === a.id) b += v;
        else if (t.type === 'expense' && t.acc === a.id) b -= v;
        else if (t.type === 'transfer') {
          if (t.acc === a.id) b -= v;
          if (t.to === a.id) b += v;
        }
      }
      totAssets += b;
      rows.push({ item: a.name || 'Account', group: 'Account', source: 'Ledger', value: round2(b) });
    });

    assets.forEach(a => {
      const v = num(a.value);
      totAssets += v;
      rows.push({ item: a.name || 'Asset', group: a.kind || 'Asset', source: 'Manual', value: round2(v) });
    });

    liabilities.forEach(l => {
      const v = num(l.value);
      totDebt += v;
      rows.push({ item: l.name || 'Liability', group: l.kind || 'Liability', source: 'Manual', value: -round2(v) });
    });

    loans.forEach(l => {
      const v = num(l.remaining);
      totDebt += v;
      rows.push({ item: l.name || 'Loan', group: 'Loan', source: 'Manual', value: -round2(v) });
    });

    const net = round2(totAssets - totDebt);
    const asOf = String(opts.now || dateKey(new Date())).slice(0, 10);
    return {
      type: 'networth',
      title: `Net Worth Report — ${asOf}`,
      periodLabel: `As of ${asOf}`,
      from: '',
      to: asOf,
      currency: cur,
      symbol: sym,
      generatedAt: genAt,
      filenameBase: `wisespend-networth-${asOf}`,
      note: 'Manual assets, liabilities, and loans reflect manually entered valuations (not live market prices).',
      summary: [
        { label: 'Total assets', value: fmtVal(totAssets, sym), raw: round2(totAssets), tone: 'up' },
        { label: 'Total liabilities & loans', value: fmtVal(totDebt, sym), raw: round2(totDebt), tone: 'down' },
        { label: 'Net worth', value: fmtVal(net, sym), raw: net, tone: net >= 0 ? 'up' : 'down' },
        { label: 'Line items', value: String(rows.length), raw: rows.length, tone: '' }
      ],
      columns: [
        { key: 'item', label: 'Item', align: 'left' },
        { key: 'group', label: 'Category', align: 'left' },
        { key: 'source', label: 'Source', align: 'left' },
        { key: 'value', label: 'Value', align: 'right', kind: 'money' }
      ],
      rows,
      totals: { assets: round2(totAssets), liabilities: round2(totDebt), net }
    };
  }

  /* ------------------------------------------------ Public Entry Point */
  function buildReport(store, options) {
    const opts = options || {};
    const s = store || {};
    const prefs = s.prefs && typeof s.prefs === 'object' ? s.prefs : {};
    const cur = opts.currency || prefs.currency || 'INR';
    const sym = opts.symbol || prefs.symbol || '₹';
    const genAt = opts.generatedAt || new Date().toISOString();
    const type = REPORT_TYPES.some(r => r.id === opts.type) ? opts.type : 'monthly';

    switch (type) {
      case 'annual': return buildAnnualSummary(s, opts, sym, cur, genAt);
      case 'expense': return buildExpenseReport(s, opts, sym, cur, genAt);
      case 'category': return buildCategoryReport(s, opts, sym, cur, genAt);
      case 'account': return buildAccountStatement(s, opts, sym, cur, genAt);
      case 'savings': return buildSavingsReport(s, opts, sym, cur, genAt);
      case 'networth': return buildNetWorthReport(s, opts, sym, cur, genAt);
      case 'monthly':
      default: return buildMonthlyStatement(s, opts, sym, cur, genAt);
    }
  }

  /* ------------------------------------------------ Offline Exporters */
  function csvCell(val) {
    let str = val == null ? '' : String(val);
    // Guard spreadsheet formula injection while keeping valid negative numbers intact
    if (/^[=@\t\r]/.test(str) || (/^[+-]/.test(str) && !/^[+-]?\d+(?:\.\d+)?$/.test(str))) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  function toCSV(report) {
    const r = report || { title: 'WiseSpend Report', columns: [], rows: [] };
    const header = (r.columns || []).map(c => csvCell(c.label)).join(',');
    const lines = (r.rows || []).map(row => (r.columns || []).map(c => csvCell(row[c.key])).join(','));
    return [header, ...lines].join('\n');
  }

  function toJSON(report) {
    const r = report || {};
    return JSON.stringify({
      app: 'WiseSpend',
      schema: 2,
      reportType: r.type || 'monthly',
      title: r.title || 'WiseSpend Report',
      periodLabel: r.periodLabel || '',
      from: r.from || '',
      to: r.to || '',
      currency: r.currency || 'INR',
      generatedAt: r.generatedAt || new Date().toISOString(),
      note: r.note || '',
      summary: r.summary || [],
      totals: r.totals || {},
      columns: r.columns || [],
      rows: r.rows || []
    }, null, 2);
  }

  function toPrintableHTML(report) {
    const r = report || { title: 'WiseSpend Report', summary: [], columns: [], rows: [] };
    const sym = r.symbol || '₹';
    const summaryCards = (r.summary || []).map(s =>
      `<div class="sum-card"><div class="sum-lbl">${escHTML(s.label)}</div><div class="sum-val">${escHTML(s.value)}</div></div>`
    ).join('');
    const thead = `<tr>${(r.columns || []).map(c => `<th class="${c.align === 'right' ? 'r' : ''}">${escHTML(c.label)}</th>`).join('')}</tr>`;
    const tbody = (r.rows || []).length
      ? (r.rows || []).map(row => `<tr>${(r.columns || []).map(c => {
          const raw = row[c.key];
          const text = c.kind === 'money' ? fmtVal(raw, sym) : String(raw == null ? '' : raw);
          return `<td class="${c.align === 'right' ? 'r' : ''}">${escHTML(text)}</td>`;
        }).join('')}</tr>`).join('')
      : `<tr><td colspan="${Math.max(1, (r.columns || []).length)}" class="empty">No entries recorded for this period.</td></tr>`;

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escHTML(r.title)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1d2620; margin: 0; padding: 24px; background: #fff; font-size: 12px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #267b50; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 20px; color: #16201a; }
  .meta { color: #55635a; font-size: 11px; text-align: right; }
  .sum-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
  .sum-card { border: 1px solid #d7e0da; border-radius: 8px; padding: 10px 12px; background: #f7faf8; }
  .sum-lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #5b6a60; }
  .sum-val { font-size: 15px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
  .note { font-size: 11px; color: #56645b; margin: 0 0 14px; padding: 8px 10px; background: #f4f7f5; border-left: 3px solid #267b50; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #4e5d53; border-bottom: 1px solid #cfd9d2; padding: 8px 6px; }
  td { border-bottom: 1px solid #e6ece8; padding: 7px 6px; }
  .r { text-align: right; }
  .empty { text-align: center; color: #728077; padding: 18px; }
  .foot { margin-top: 20px; font-size: 10px; color: #728077; text-align: center; }
</style>
</head>
<body>
  <div class="head">
    <div><h1>${escHTML(r.title)}</h1><div style="color:#4e5d53;margin-top:4px">WiseSpend Offline Financial Report · ${escHTML(r.currency || 'INR')}</div></div>
    <div class="meta">Period: ${escHTML(r.periodLabel || '—')}<br>Generated: ${escHTML(String(r.generatedAt || '').slice(0, 10))}</div>
  </div>
  <div class="sum-grid">${summaryCards}</div>
  ${r.note ? `<p class="note">${escHTML(r.note)}</p>` : ''}
  <table><thead>${thead}</thead><tbody>${tbody}</tbody></table>
  <div class="foot">Generated 100% offline by WiseSpend. Keep exported financial statements stored securely.</div>
</body>
</html>`;
  }

  return {
    REPORT_TYPES,
    buildReport,
    toCSV,
    toJSON,
    toPrintableHTML
  };
});
