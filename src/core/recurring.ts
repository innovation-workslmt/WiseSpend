import {
  RecurringFrequency,
  RecurringItem,
  Transaction,
  WiseSpendStore,
  finiteNumber,
  isValidDate,
  newId,
} from './schema';

export type PostRecurringResult =
  | { ok: true; store: WiseSpendStore; postedTx: Transaction; nextDate: string | null }
  | { ok: false; code: 'not_found' | 'inactive' | 'not_due' | 'already_posted' | 'invalid'; error: string; store: WiseSpendStore };

export function occurrenceKey(recurringId: string, dueDate: string): string {
  return `${recurringId}|${dueDate}`;
}

function addMonthsClamped(y: number, mZeroBased: number, d: number, months: number): Date {
  const targetTotal = mZeroBased + months;
  const targetYear = y + Math.floor(targetTotal / 12);
  const targetMonth = ((targetTotal % 12) + 12) % 12;
  const lastDayOfTarget = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(d, lastDayOfTarget));
}

function toISODate(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Advances a YYYY-MM-DD date in local time according to frequency and interval,
 * clamping month-end dates (e.g. Jan 31 + 1 month -> Feb 28 / Feb 29 on leap years).
 */
export function advanceRecurringDate(
  dateStr: string,
  freq: RecurringFrequency,
  interval: number = 1
): string {
  if (!isValidDate(dateStr)) return dateStr;
  const step = Math.max(1, Math.floor(finiteNumber(interval, 1)));
  const [y, mo, d] = dateStr.split('-').map(Number);

  switch (freq) {
    case 'daily':
      return toISODate(new Date(y, mo - 1, d + step));
    case 'weekly':
      return toISODate(new Date(y, mo - 1, d + 7 * step));
    case 'monthly':
      return toISODate(addMonthsClamped(y, mo - 1, d, step));
    case 'quarterly':
      return toISODate(addMonthsClamped(y, mo - 1, d, 3 * step));
    case 'yearly':
      return toISODate(addMonthsClamped(y, mo - 1, d, 12 * step));
    default:
      return dateStr;
  }
}

/**
 * Returns active recurring schedules whose next due date is on or before `today`
 * and not past their optional end date, sorted earliest-due first.
 */
export function getDueRecurring(items: RecurringItem[], today: string): RecurringItem[] {
  return (Array.isArray(items) ? items : [])
    .filter((r) => {
      if (!r || r.active === false) return false;
      if (!isValidDate(r.nextDate)) return false;
      if (r.nextDate > today) return false;
      if (r.endDate && isValidDate(r.endDate) && r.nextDate > r.endDate) return false;
      const keys = Array.isArray(r.postedKeys) ? r.postedKeys : [];
      if (keys.includes(occurrenceKey(r.id, r.nextDate))) return false;
      return true;
    })
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
}

/**
 * Pure one-tap posting of a due recurring occurrence with strict duplicate
 * prevention (checks both `recurring.postedKeys` and existing `tx.recurringRef`).
 * Never mutates the input store.
 */
export function postDueRecurring(
  store: WiseSpendStore,
  recurringId: string,
  today: string
): PostRecurringResult {
  const idx = store.recurring.findIndex((r) => r.id === recurringId);
  if (idx < 0) {
    return { ok: false, code: 'not_found', error: 'Recurring schedule not found.', store };
  }
  const item = store.recurring[idx];
  if (item.active === false) {
    return { ok: false, code: 'inactive', error: 'This recurring schedule is paused or ended.', store };
  }
  if (!isValidDate(item.nextDate)) {
    return { ok: false, code: 'invalid', error: 'This schedule has an invalid due date.', store };
  }
  if (item.nextDate > today) {
    return { ok: false, code: 'not_due', error: 'This payment is not due yet.', store };
  }
  if (item.endDate && isValidDate(item.endDate) && item.nextDate > item.endDate) {
    return { ok: false, code: 'inactive', error: 'This recurring schedule has already ended.', store };
  }
  const amount = finiteNumber(item.amount);
  if (!(amount > 0)) {
    return { ok: false, code: 'invalid', error: 'Recurring amount must be greater than 0.', store };
  }

  const key = occurrenceKey(item.id, item.nextDate);
  const postedKeys = Array.isArray(item.postedKeys) ? item.postedKeys : [];
  const txExists = store.tx.some((t) => t && t.recurringRef === key);
  if (postedKeys.includes(key) || txExists) {
    return {
      ok: false,
      code: 'already_posted',
      error: 'This occurrence has already been posted.',
      store,
    };
  }

  const postedTx: Transaction = {
    id: newId(),
    type: item.type === 'income' ? 'income' : 'expense',
    amount,
    date: item.nextDate,
    acc: item.acc,
    to: '',
    cat: item.cat ?? '',
    note: item.note || item.name || 'Recurring payment',
    createdAt: Date.now(),
    recurringRef: key,
  };

  const nextCandidate = advanceRecurringDate(item.nextDate, item.freq, item.interval ?? 1);
  const ended = !!(item.endDate && isValidDate(item.endDate) && nextCandidate > item.endDate);
  const updatedItem: RecurringItem = {
    ...item,
    postedKeys: [...postedKeys, key],
    nextDate: ended ? item.nextDate : nextCandidate,
    active: !ended,
    updatedAt: new Date().toISOString(),
  };

  const nextRecurring = store.recurring.slice();
  nextRecurring[idx] = updatedItem;

  return {
    ok: true,
    postedTx,
    nextDate: ended ? null : nextCandidate,
    store: {
      ...store,
      tx: [...store.tx, postedTx],
      recurring: nextRecurring,
    },
  };
}
