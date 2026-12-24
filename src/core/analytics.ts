/**
 * TypeScript contract for WiseSpend Advanced Analytics.
 *
 * The runtime implementation lives in the repo-root UMD module `analytics.js`
 * so Electron desktop, Capacitor Android, and Node tests share identical logic.
 */
import type { WiseSpendStore } from './schema';

export type AnalyticsPeriod = 'week' | 'month' | 'quarter' | 'year' | 'custom';

export interface AnalyticsRange {
  period: AnalyticsPeriod;
  label: string;
  from: string;
  to: string;
  days: number;
  previousFrom: string;
  previousTo: string;
}

export interface AnalyticsTotals {
  income: number;
  expense: number;
  transfers: number;
  net: number;
  savingsRate: number | null;
  count: number;
}

export interface MerchantStat {
  key: string;
  name: string;
  labeled: boolean;
  count: number;
  total: number;
  avg: number;
  max: number;
  sharePct: number;
  lastDate: string;
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
}

export interface CategoryComparisonRow {
  categoryId: string;
  name: string;
  emoji: string;
  color: string;
  current: number;
  previous: number;
  delta: number;
  deltaPct: number | null;
  sharePct: number;
  count: number;
}

export interface AccountPerformanceRow {
  id: string;
  name: string;
  bank: string;
  type: string;
  color: string;
  inflow: number;
  outflow: number;
  transferIn: number;
  transferOut: number;
  netFlow: number;
  closingBalance: number;
  count: number;
}

export interface TrendBucket {
  key: string;
  label: string;
  full: string;
  income: number;
  expense: number;
  net: number;
  now: boolean;
}

export interface SavingsRatePoint {
  month: string;
  label: string;
  full: string;
  income: number;
  expense: number;
  net: number;
  rate: number | null;
}

export interface AnalyticsReportOk {
  ok: true;
  range: AnalyticsRange;
  summary: AnalyticsTotals & { avgDailyExpense: number; avgDailyIncome: number };
  previous: AnalyticsTotals;
  comparison: {
    incomeDelta: number;
    incomeDeltaPct: number | null;
    expenseDelta: number;
    expenseDeltaPct: number | null;
    netDelta: number;
  };
  merchants: MerchantStat[];
  categories: CategoryComparisonRow[];
  accountPerformance: AccountPerformanceRow[];
  trend: { granularity: 'day' | 'week' | 'month'; buckets: TrendBucket[] };
  savingsRateHistory: {
    series: SavingsRatePoint[];
    avgRate: number | null;
    best: SavingsRatePoint | null;
    worst: SavingsRatePoint | null;
    activeMonths: number;
  };
}

export interface AnalyticsReportErr {
  ok: false;
  error: string;
  period: AnalyticsPeriod;
}

export type AnalyticsReport = AnalyticsReportOk | AnalyticsReportErr;

export interface AnalyticsOptions {
  period?: AnalyticsPeriod;
  now?: Date | string;
  from?: string;
  to?: string;
  rateMonths?: number;
}

declare global {
  interface Window {
    Analytics?: {
      analyze: (store: WiseSpendStore, options?: AnalyticsOptions) => AnalyticsReport;
    };
  }
}
