/* ============================================================================
 * WiseSpend 3.0 — Offline Multi-Currency & FX Rate Engine
 *
 * Strict privacy & accounting guarantees:
 * - Zero network calls: exchange rates are ALWAYS user-entered or imported
 *   from an explicit offline JSON file (never fetched silently).
 * - NEVER adds amounts denominated in different currencies without an explicit
 *   conversion rate. Missing rates return `{ ok: false, error: 'missing_fx_rate', missing }`.
 * - Preserves original transaction currency, original amount, and FX rate.
 *
 * UMD export: works as `window.Currency` in Electron / Capacitor WebView
 * and `require('./currency.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Currency = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KNOWN = {
    INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
    USD: { code: 'USD', symbol: '$', name: 'US Dollar' },
    EUR: { code: 'EUR', symbol: '€', name: 'Euro' },
    GBP: { code: 'GBP', symbol: '£', name: 'British Pound' },
    AED: { code: 'AED', symbol: 'AED ', name: 'UAE Dirham' },
    SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
    JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
    CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
    AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
    CHF: { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc' },
    SAR: { code: 'SAR', symbol: 'SAR ', name: 'Saudi Riyal' },
    MYR: { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit' }
  };

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function normalizeCode(code) {
    const c = String(code || '').trim().toUpperCase();
    return /^[A-Z]{3}$/.test(c) ? c : '';
  }

  function symbolFor(code, customSymbol) {
    if (customSymbol && typeof customSymbol === 'string') return customSymbol;
    const c = normalizeCode(code);
    return (KNOWN[c] && KNOWN[c].symbol) || (c ? `${c} ` : '');
  }

  function formatOriginal(amount, code, customSymbol) {
    const v = Number(amount);
    if (!Number.isFinite(v)) return '';
    const c = normalizeCode(code);
    const sym = symbolFor(c, customSymbol);
    const sign = v < 0 ? '−' : '';
    const abs = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return `${sign}${sym}${abs}${c ? '' : ''}`;
  }

  function listConfigured(fxRates, baseCode) {
    const base = normalizeCode(baseCode) || 'INR';
    const seen = new Set([base]);
    const out = [{ code: base, rate: 1, symbol: symbolFor(base), name: (KNOWN[base] && KNOWN[base].name) || base, isBase: true }];
    (Array.isArray(fxRates) ? fxRates : []).forEach(item => {
      if (!item) return;
      const c = normalizeCode(item.code);
      const r = num(item.rate);
      if (!c || seen.has(c) || !(r > 0)) return;
      seen.add(c);
      out.push({
        id: item.id || `fx-${c}`,
        code: c,
        rate: r,
        symbol: symbolFor(c, item.symbol),
        name: item.name || (KNOWN[c] && KNOWN[c].name) || c,
        updatedAt: item.updatedAt || '',
        isBase: false
      });
    });
    return out;
  }

  /**
   * Returns explicit rate: value of 1 `code` expressed in `baseCode`.
   * Returns `1` if same currency, or `null` if no explicit rate is configured.
   * NEVER invents or fetches a rate.
   */
  function getRateToBase(fxRates, code, baseCode) {
    const c = normalizeCode(code);
    const base = normalizeCode(baseCode) || 'INR';
    if (!c || c === base) return 1;
    const list = Array.isArray(fxRates) ? fxRates : [];
    const hit = list.find(x => x && normalizeCode(x.code) === c && num(x.rate) > 0);
    return hit ? num(hit.rate) : null;
  }

  /**
   * Converts `amount` from `fromCode` to `toCode` via `baseCode`.
   * Refuses cleanly if any required rate is missing.
   */
  function convertAmount(amount, fromCode, toCode, fxRates, baseCode) {
    const amt = num(amount);
    if (!Number.isFinite(amt)) {
      return { ok: false, error: 'invalid_amount', message: 'Enter a finite numeric amount.' };
    }
    const base = normalizeCode(baseCode) || 'INR';
    const from = normalizeCode(fromCode) || base;
    const to = normalizeCode(toCode) || base;
    if (from === to) {
      return { ok: true, amount: round2(amt), from, to, rate: 1, base };
    }
    const fromRate = getRateToBase(fxRates, from, base);
    const toRate = getRateToBase(fxRates, to, base);
    const missing = [];
    if (fromRate == null) missing.push(from);
    if (toRate == null) missing.push(to);
    if (missing.length) {
      return {
        ok: false,
        error: 'missing_fx_rate',
        missing,
        message: `Missing exchange rate for ${missing.join(', ')}. Add it in Settings → Multi-currency before converting.`
      };
    }
    const inBase = amt * fromRate;
    const converted = inBase / toRate;
    const effectiveRate = fromRate / toRate;
    return {
      ok: true,
      amount: round2(converted),
      from,
      to,
      rate: Math.round(effectiveRate * 1e6) / 1e6,
      base
    };
  }

  /**
   * Strictly sums amounts that may carry different currencies.
   * NEVER adds mixed currencies without an explicit conversion rate.
   */
  function sumMixedAmounts(items, targetCode, fxRates, baseCode) {
    const base = normalizeCode(baseCode) || 'INR';
    const target = normalizeCode(targetCode) || base;
    const list = Array.isArray(items) ? items : [];
    const missingSet = new Set();
    const breakdown = {};
    let total = 0;

    for (const it of list) {
      if (!it) continue;
      const amt = num(it.amount);
      if (!Number.isFinite(amt)) continue;
      const cur = normalizeCode(it.currency || it.origCurrency) || base;
      const conv = convertAmount(amt, cur, target, fxRates, base);
      if (!conv.ok) {
        if (Array.isArray(conv.missing)) conv.missing.forEach(m => missingSet.add(m));
        continue;
      }
      total += conv.amount;
      breakdown[cur] = round2((breakdown[cur] || 0) + amt);
    }

    if (missingSet.size > 0) {
      const missing = Array.from(missingSet).sort();
      return {
        ok: false,
        error: 'missing_fx_rate',
        missing,
        message: `Cannot total mixed currencies without exchange rate(s) for: ${missing.join(', ')}.`
      };
    }

    return { ok: true, currency: target, total: round2(total), breakdown };
  }

  /**
   * Parses an explicitly imported offline FX JSON file.
   * Supports either:
   *   { base: "INR", updatedAt?: "2026-12-24", rates: { USD: 84.5, EUR: 91.2 } }
   * OR:
   *   [{ code: "USD", rate: 84.5, updatedAt?: "2026-12-24" }]
   */
  function parseFxImportJSON(text, expectedBase) {
    let parsed;
    try { parsed = typeof text === 'string' ? JSON.parse(text) : text; }
    catch (e) { return { ok: false, error: 'That file is not valid JSON.' }; }

    const exp = normalizeCode(expectedBase);
    let sourceBase = '';
    let updatedAt = '';
    let rawEntries = [];

    if (Array.isArray(parsed)) {
      rawEntries = parsed;
    } else if (parsed && typeof parsed === 'object' && parsed.rates && typeof parsed.rates === 'object' && !Array.isArray(parsed.rates)) {
      sourceBase = normalizeCode(parsed.base);
      updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt.slice(0, 10) : '';
      rawEntries = Object.entries(parsed.rates).map(([code, rate]) => ({ code, rate, updatedAt }));
    } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.rates)) {
      sourceBase = normalizeCode(parsed.base);
      updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt.slice(0, 10) : '';
      rawEntries = parsed.rates;
    } else {
      return { ok: false, error: 'Unsupported FX file format. Expected { base, rates: { USD: 84.5 } }.' };
    }

    if (exp && sourceBase && sourceBase !== exp) {
      return {
        ok: false,
        error: `FX file base currency is ${sourceBase}, which does not match your ledger currency (${exp}).`
      };
    }

    const rates = [];
    const seen = new Set();
    let rejected = 0;
    for (const item of rawEntries) {
      const code = normalizeCode(item && item.code);
      const rate = num(item && item.rate);
      if (!code || (exp && code === exp) || !(rate > 0) || seen.has(code)) {
        rejected += 1;
        continue;
      }
      seen.add(code);
      rates.push({
        id: `fx-${code}`,
        code,
        rate: Math.round(rate * 1e6) / 1e6,
        symbol: symbolFor(code, item.symbol),
        name: (item && item.name) || (KNOWN[code] && KNOWN[code].name) || code,
        updatedAt: (item && typeof item.updatedAt === 'string' ? item.updatedAt.slice(0, 10) : updatedAt) || ''
      });
    }

    if (!rates.length) {
      return { ok: false, error: 'No valid positive exchange rates found in that file.' };
    }

    return { ok: true, base: sourceBase || exp, rates, rejected };
  }

  function exportFxJSON(fxRates, baseCode) {
    const base = normalizeCode(baseCode) || 'INR';
    const ratesObj = {};
    (Array.isArray(fxRates) ? fxRates : []).forEach(r => {
      const c = normalizeCode(r && r.code);
      const v = num(r && r.rate);
      if (c && c !== base && v > 0) ratesObj[c] = v;
    });
    return JSON.stringify({
      app: 'WiseSpend',
      kind: 'fx-rates',
      base,
      updatedAt: new Date().toISOString().slice(0, 10),
      note: 'Manual / offline exchange rates. Values represent 1 unit of each currency expressed in base currency.',
      rates: ratesObj
    }, null, 2);
  }

  return {
    KNOWN,
    normalizeCode,
    symbolFor,
    formatOriginal,
    listConfigured,
    getRateToBase,
    convertAmount,
    sumMixedAmounts,
    parseFxImportJSON,
    exportFxJSON
  };
});
