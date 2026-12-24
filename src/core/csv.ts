import { Account, Category, Transaction, isValidDate, finiteNumber, newId } from './schema';

export interface CSVImportResult {
  transactions: Transaction[];
  added: number;
  skipped: number;
  errors: string[];
}

export function parseCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseCSVNumber(raw: string | undefined): number {
  const cleaned = String(raw ?? '').replace(/[^0-9.\-]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Normalizes YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY (with 2- or 4-digit years) or
 * unambiguous date strings into validated calendar YYYY-MM-DD, or '' if invalid.
 */
export function normalizeCSVDate(raw: string | undefined): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return isValidDate(s) ? s : '';

  const dmy = s.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{2,4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const mo = dmy[2].padStart(2, '0');
    const y = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    const candidate = `${y}-${mo}-${d}`;
    return isValidDate(candidate) ? candidate : '';
  }

  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) {
    const candidate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return isValidDate(candidate) ? candidate : '';
  }
  return '';
}

function txCSVKey(t: { date: string; type: string; amount: number; note?: string }): string {
  return `${t.date}|${t.type}|${finiteNumber(t.amount).toFixed(2)}|${String(t.note ?? '').trim()}`;
}

export function exportTransactionsCSV(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): string {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const rows: (string | number)[][] = [
    ['Date', 'Type', 'Amount', 'Account', 'To Account', 'Category', 'Note'],
  ];
  for (const t of transactions) {
    rows.push([
      t.date,
      t.type,
      t.amount,
      accMap.get(t.acc) ?? '',
      t.to ? accMap.get(t.to) ?? '' : '',
      t.cat ? catMap.get(t.cat) ?? '' : '',
      t.note ?? '',
    ]);
  }
  return rows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

/**
 * Pure CSV import parser with quoted-header support, strict date validation,
 * type-aware deduplication, and consistent blank-note fallback handling.
 */
export function parseImportCSV(
  text: string,
  fileName: string,
  existingTransactions: Transaction[],
  defaultAccountId: string | null
): CSVImportResult {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { transactions: [], added: 0, skipped: 0, errors: ['CSV has no data rows.'] };
  }

  const header = parseCSVLine(lines[0]).map((h) => h.replace(/^"|"$/g, '').trim().toLowerCase());
  const findCol = (names: string[]): number => {
    for (const n of names) {
      const idx = header.findIndex((h) => h.includes(n));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const di = findCol(['date']);
  const desc = findCol(['description', 'desc', 'narration', 'particulars', 'details', 'note']);
  const debit = findCol(['debit', 'withdrawal', 'dr']);
  const credit = findCol(['credit', 'deposit', 'cr']);
  const amt = findCol(['amount']);

  if (di < 0) {
    return {
      transactions: [],
      added: 0,
      skipped: 0,
      errors: ['Could not find a Date column. Please include a header row.'],
    };
  }
  if (!defaultAccountId) {
    return {
      transactions: [],
      added: 0,
      skipped: 0,
      errors: ['No account to import into.'],
    };
  }

  const seen = new Set(existingTransactions.map(txCSVKey));
  const out: Transaction[] = [];
  const errors: string[] = [];
  let skipped = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length === 0) continue;

    const date = normalizeCSVDate(cols[di]);
    if (!date) {
      errors.push(`Row ${i + 1}: invalid date`);
      continue;
    }

    let amount = 0;
    let type: 'income' | 'expense' = 'expense';

    if (debit >= 0 && credit >= 0) {
      const d = parseCSVNumber(cols[debit]);
      const c = parseCSVNumber(cols[credit]);
      if (c > 0) {
        amount = c;
        type = 'income';
      } else if (d > 0) {
        amount = d;
        type = 'expense';
      } else {
        skipped++;
        continue;
      }
    } else if (amt >= 0) {
      const rawAmt = parseCSVNumber(cols[amt]);
      amount = Math.abs(rawAmt);
      type = rawAmt >= 0 ? 'income' : 'expense';
    } else {
      errors.push(`Row ${i + 1}: no amount column`);
      continue;
    }

    if (!(amount > 0 && Number.isFinite(amount))) {
      skipped++;
      continue;
    }

    const note = (desc >= 0 ? (cols[desc] ?? '').trim() : '') || `Imported from ${fileName}`;
    const key = txCSVKey({ date, type, amount, note });
    if (seen.has(key)) {
      skipped++;
      continue;
    }

    const tx: Transaction = {
      id: newId(),
      type,
      amount,
      date,
      acc: defaultAccountId,
      to: '',
      cat: '',
      note,
    };
    seen.add(key);
    out.push(tx);
  }

  return { transactions: out, added: out.length, skipped, errors };
}
