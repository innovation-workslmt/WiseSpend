/* ============================================================================
 * WiseSpend 3.0 — Offline Receipt Parser Engine
 *
 * Pure, deterministic, offline parser that extracts merchant, date, total
 * amount, tax (GST/CGST/SGST/IGST/VAT/Sales Tax), subtotal, and currency hint
 * from OCR text or pasted receipt/SMS text.
 *
 * NEVER posts transactions automatically: extracted fields are always shown
 * in a review screen with confidence tags so the user verifies before saving.
 *
 * UMD export: works as `window.ReceiptParser` in Electron / Capacitor WebView
 * and `require('./receipt.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ReceiptParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
    nov: 11, november: 11, dec: 12, december: 12
  };

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function validYMD(y, m, d) {
    if (!(y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function parseMoneyToken(raw) {
    let s = String(raw || '').trim();
    if (!s) return null;
    // Handle comma-thousands (1,249.50) vs European decimal comma (49,50)
    if (/^\d{1,3}(,\d{2,3})+(\.\d{1,2})?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (/^\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) && n > 0 && n < 1e9 ? round2(n) : null;
  }

  function extractAmountsFromLine(line) {
    const out = [];
    const re = /(?:₹|rs\.?|inr|\$|€|£)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi;
    let m;
    while ((m = re.exec(line)) !== null) {
      // Skip percentages (e.g. "18%"), phone numbers, GSTIN digits, and dates
      const after = line.slice(m.index + m[0].length, m.index + m[0].length + 2);
      if (after.startsWith('%') || /^[\/\-]\d/.test(after)) continue;
      if (m[1].replace(/[.,]/g, '').length > 9) continue;
      const val = parseMoneyToken(m[1]);
      if (val != null) out.push(val);
    }
    return out;
  }

  function detectCurrency(text) {
    if (/(?:₹|\brs\.?\b|\binr\b|\bgst\b|\bcgst\b|\bsgst\b)/i.test(text)) return 'INR';
    if (/(?:\$|\busd\b)/i.test(text)) return 'USD';
    if (/(?:€|\beur\b)/i.test(text)) return 'EUR';
    if (/(?:£|\bgbp\b)/i.test(text)) return 'GBP';
    return null;
  }

  /* ------------------------------------------------ 1. Merchant Extraction */
  const MERCHANT_SKIP_RE = /^(?:tax invoice|invoice|receipt|cash memo|bill|order|gstin|gst\s*no|cin|pan|fssai|phone|tel|mob|mobile|email|www\.|http|date|time|table|token|thank you|thanks|visit again|customer copy|original|duplicate|subtotal|sub total|total|grand total|cgst|sgst|igst|vat|round\s*off|discount|payment|cash|card|upi)\b/i;

  function extractMerchant(lines) {
    for (let i = 0; i < Math.min(lines.length, 6); i++) {
      const line = lines[i].replace(/^[*#=\-_:\s]+|[*#=\-_:\s]+$/g, '').trim();
      if (line.length < 2 || line.length > 60) continue;
      if (MERCHANT_SKIP_RE.test(line)) continue;
      if (/^\d[\d\s\-/+().:,]*$/.test(line)) continue; // numbers/phones only
      if (/\d{2}[/-]\d{2}[/-]\d{2,4}/.test(line)) continue; // date line
      if (/^\+?\d[\d\s-]{7,}$/.test(line)) continue;
      const confidence = i === 0 ? 'high' : 'medium';
      return { value: line, confidence };
    }
    return { value: '', confidence: 'missing' };
  }

  /* ------------------------------------------------ 2. Date Extraction */
  function extractDate(text) {
    // 1. YYYY-MM-DD or YYYY/MM/DD
    const iso = /\b(20\d{2}|199\d)[\/\-](\d{1,2})[\/\-](\d{1,2})\b/.exec(text);
    if (iso) {
      const v = validYMD(+iso[1], +iso[2], +iso[3]);
      if (v) return { value: v, confidence: 'high' };
    }
    // 2. DD MMM YYYY (e.g. 24 Dec 2026 or 24-Dec-26)
    const dmyText = /\b(\d{1,2})[\s\-\/\.]+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s\-\/\.,]+(\d{2,4})\b/i.exec(text);
    if (dmyText) {
      let y = +dmyText[3];
      if (y < 100) y += 2000;
      const mo = MONTHS[dmyText[2].toLowerCase()];
      const v = validYMD(y, mo, +dmyText[1]);
      if (v) return { value: v, confidence: 'high' };
    }
    // 3. MMM DD, YYYY (e.g. Dec 24, 2026)
    const mdyText = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s\-\/\.]+(\d{1,2}),?[\s\-\/\.]+(\d{2,4})\b/i.exec(text);
    if (mdyText) {
      let y = +mdyText[3];
      if (y < 100) y += 2000;
      const mo = MONTHS[mdyText[1].toLowerCase()];
      const v = validYMD(y, mo, +mdyText[2]);
      if (v) return { value: v, confidence: 'high' };
    }
    // 4. DD/MM/YYYY or DD-MM-YYYY (defaults to day-first, matching Indian/EU receipts; swaps only if second > 12)
    const dmy = /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/.exec(text);
    if (dmy) {
      let p1 = +dmy[1], p2 = +dmy[2], y = +dmy[3];
      if (y < 100) y += 2000;
      let v = null;
      if (p2 > 12 && p1 <= 12) v = validYMD(y, p1, p2);
      else v = validYMD(y, p2, p1);
      if (v) return { value: v, confidence: 'medium' };
    }
    return { value: '', confidence: 'missing' };
  }

  /* ------------------------------------------------ 3. Amount, Tax & Subtotal */
  function extractFinancials(lines) {
    let bestTotal = null;
    let totalPriority = -1;
    let totalConf = 'missing';
    let subtotal = null;
    let taxSum = 0;
    let taxSeen = false;
    let totalGst = null;
    const candidateAmounts = [];

    for (const line of lines) {
      const low = line.toLowerCase();
      // Remove percentage markers like "@ 9%" or "18%" before extracting currency amounts
      const cleaned = line.replace(/@?\s*\d+(?:\.\d+)?\s*%/g, ' ');
      const amts = extractAmountsFromLine(cleaned);
      if (!amts.length) continue;
      const lastAmt = amts[amts.length - 1];

      // Tax lines
      if (/\b(?:cgst|sgst|utgst|igst)\b/i.test(low)) {
        taxSum += lastAmt;
        taxSeen = true;
        continue;
      }
      if (/\b(?:total\s*tax|total\s*gst|gst\s*amount|gst|vat|sales\s*tax|service\s*tax|tax)\b/i.test(low) && !/\btax\s*invoice\b/i.test(low) && !/\binclusive\b/i.test(low)) {
        totalGst = lastAmt;
        taxSeen = true;
        continue;
      }

      // Subtotal lines
      if (/\b(?:sub\s*-?\s*total|taxable\s*(?:value|amount)|net\s*before\s*tax)\b/i.test(low)) {
        subtotal = lastAmt;
        continue;
      }

      // Skip tender/change/discount/savings/qty lines for Total detection
      if (/\b(?:change|balance\s*returned|discount|you\s*saved|savings|cash\s*tendered|tendered|round\s*off|tip)\b/i.test(low)) {
        continue;
      }

      // Explicit Total lines (ranked by specificity)
      if (/\b(?:grand\s*total|total\s*payable|net\s*payable|amount\s*payable|final\s*total|total\s*amount|amount\s*due|balance\s*due)\b/i.test(low)) {
        if (totalPriority < 3 || (totalPriority === 3 && lastAmt > bestTotal)) {
          bestTotal = lastAmt;
          totalPriority = 3;
          totalConf = 'high';
        }
        continue;
      }
      if (/\btotal\b/i.test(low) && !/\b(?:qty|items?|count|pieces?|units?)\b/i.test(low)) {
        if (totalPriority < 2 || (totalPriority === 2 && lastAmt > bestTotal)) {
          bestTotal = lastAmt;
          totalPriority = 2;
          totalConf = 'high';
        }
        continue;
      }
      if (/\b(?:paid|debited|spent|charged)\b/i.test(low)) {
        if (totalPriority < 1 || (totalPriority === 1 && lastAmt > bestTotal)) {
          bestTotal = lastAmt;
          totalPriority = 1;
          totalConf = 'medium';
        }
        continue;
      }

      candidateAmounts.push(lastAmt);
    }

    // Fallback: largest remaining amount when no explicit Total label matched
    if (bestTotal == null && candidateAmounts.length) {
      bestTotal = Math.max(...candidateAmounts);
      totalConf = 'low';
    }

    // Prefer itemized CGST+SGST sum when larger/complete; otherwise explicit tax line
    const tax = taxSeen ? round2(taxSum > 0 ? taxSum : totalGst) : null;
    const taxConf = tax != null ? 'medium' : 'missing';

    return {
      amount: bestTotal,
      amountConfidence: totalConf,
      tax,
      taxConfidence: taxConf,
      subtotal: subtotal != null ? round2(subtotal) : null
    };
  }

  /* ------------------------------------------------ Public Entry Point */
  function parseReceiptText(rawText) {
    const text = String(rawText || '');
    const lines = text
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    if (!lines.length) {
      return {
        merchant: '',
        date: '',
        amount: null,
        tax: null,
        subtotal: null,
        currency: null,
        confidence: { merchant: 'missing', date: 'missing', amount: 'missing', tax: 'missing' },
        rawLines: []
      };
    }

    const merch = extractMerchant(lines);
    const dt = extractDate(text);
    const fin = extractFinancials(lines);
    const currency = detectCurrency(text);

    return {
      merchant: merch.value,
      date: dt.value,
      amount: fin.amount,
      tax: fin.tax,
      subtotal: fin.subtotal,
      currency,
      confidence: {
        merchant: merch.confidence,
        date: dt.confidence,
        amount: fin.amountConfidence,
        tax: fin.taxConfidence
      },
      rawLines: lines.slice(0, 60)
    };
  }

  return {
    parseReceiptText,
    extractMerchant,
    extractDate,
    extractFinancials,
    detectCurrency
  };
});
