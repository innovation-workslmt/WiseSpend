/**
 * TypeScript contract for WiseSpend 3.0 Subscription & Bill Manager engine (`subscriptions.js`).
 */
import type { RecurringFrequency, RecurringItem, WiseSpendStore } from './schema';

export type RenewalStatusKind = 'overdue' | 'today' | 'soon' | 'upcoming' | 'paused' | 'ended';

export interface RenewalStatus {
  status: RenewalStatusKind;
  daysUntil: number | null;
  alertWindow: number;
}

export interface SubscriptionTotals {
  subMonthly: number;
  subAnnual: number;
  billMonthly: number;
  billAnnual: number;
  incomeMonthly: number;
  incomeAnnual: number;
  activeSubs: number;
  activeBills: number;
  activeIncome: number;
  autoPostCount: number;
  pausedCount: number;
}

export interface SubscriptionAlertItem extends RenewalStatus {
  item: RecurringItem;
  monthlyEquiv: number;
}

export interface SubscriptionAlerts {
  due: SubscriptionAlertItem[];
  upcoming: SubscriptionAlertItem[];
  totalAlerts: number;
}

export interface SubscriptionScheduleSummary {
  item: RecurringItem;
  renewal: RenewalStatus;
  monthlyEquiv: number;
  annualEquiv: number;
  postedCount: number;
  skippedCount: number;
}

export interface SubscriptionHistoryEvent {
  kind: 'posted' | 'skipped';
  txId: string;
  recurringId: string;
  name: string;
  type: 'income' | 'expense';
  amount: number;
  date: string;
  accountName: string;
  sub: boolean;
}

export interface SubscriptionReport {
  today: string;
  totals: SubscriptionTotals;
  alerts: SubscriptionAlerts;
  schedules: SubscriptionScheduleSummary[];
  history: SubscriptionHistoryEvent[];
}

export interface AutoPostResult {
  postedCount: number;
  posted: Array<{ id: string; name: string; date: string; amount: number; key: string }>;
}

export interface SubscriptionsAPI {
  analyze(store: Partial<WiseSpendStore>, options?: { today?: string; alertWindowDays?: number }): SubscriptionReport;
  computeTotals(items: RecurringItem[]): SubscriptionTotals;
  getRenewalStatus(item: RecurringItem, today: string, defaultRemindDays?: number): RenewalStatus;
  getAlerts(items: RecurringItem[], allTxs: WiseSpendStore['tx'], today: string, windowDays?: number): SubscriptionAlerts;
  advanceDate(dateStr: string, freq: RecurringFrequency, interval?: number): string;
  monthlyAmount(item: RecurringItem): number;
  occurrenceKey(id: string, dueDate: string): string;
  isOccurrenceHandled(item: RecurringItem, allTxs: WiseSpendStore['tx'], dateStr?: string): boolean;
  autoPostOptInDue(store: Partial<WiseSpendStore>, today: string, uidFn?: () => string): AutoPostResult;
  extractHistory(items: RecurringItem[], allTxs: WiseSpendStore['tx'], accounts: WiseSpendStore['accounts']): SubscriptionHistoryEvent[];
}
