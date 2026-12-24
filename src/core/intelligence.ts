/**
 * TypeScript contract for WiseSpend Intelligence (deterministic statistical
 * analysis — explicitly NOT machine learning or AI).
 *
 * The runtime implementation lives in the repo-root UMD module `intelligence.js`
 * so Electron desktop, Capacitor Android, and Node tests all share the exact
 * same tested formulas without build divergence.
 */
import type { WiseSpendStore } from './schema';

export type InsightSeverity = 'high' | 'medium' | 'low' | 'info' | 'good';
export type InsightGroup = 'alerts' | 'trends' | 'opportunities';

export interface IntelligenceFinding {
  id: string;
  group: InsightGroup;
  severity: InsightSeverity;
  icon: string;
  title: string;
  explanation: string;
  suggestion: string;
  metric: string;
  actionView: string;
  actionLabel: string;
}

export interface MonthComparison {
  currentMonth: string;
  previousMonth: string;
  elapsedDays: number;
  daysInMonth: number;
  currentExpense: number;
  currentIncome: number;
  currentNet: number;
  previousExpense: number;
  previousIncome: number;
  prevDelta: number;
  prevDeltaPct: number | null;
  projectedExpense: number;
  paceDeltaVsPrev: number | null;
  avg3Baseline: number;
  avg3MonthsUsed: number;
  avg3Delta: number | null;
  avg3DeltaPct: number | null;
  paceDeltaVsAvg3: number | null;
}

export interface CategoryTrend {
  categoryId: string;
  name: string;
  emoji: string;
  color: string;
  essential: boolean;
  current: number;
  baseline: number;
  monthsCompared: number;
  delta: number;
  deltaPct: number | null;
  direction: 'up' | 'down' | 'flat' | 'new';
}

export interface UnusualExpense {
  txId: string;
  date: string;
  note: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  expected: number;
  ratio: number;
  method: 'category-baseline' | 'overall-median';
  reason: string;
}

export interface SpendingPatterns {
  sampleCount: number;
  peakDayOfWeek: { day: string; index: number; total: number; activeDays: number } | null;
  weekdayDailyAvg: number;
  weekendDailyAvg: number;
  weekendHigher: boolean;
  peakDayThisMonth: { date: string; amount: number } | null;
  firstHalfSpend: number;
  secondHalfSpend: number;
  avgDailyCurrent: number;
  projectedMonthEnd: number;
}

export interface RecurringPattern {
  label: string;
  normalized: string;
  occurrences: number;
  avgAmount: number;
  avgGapDays: number;
  estimatedFreq: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly' | 'irregular';
  estimatedMonthly: number;
  lastDate: string;
  categoryId: string;
  categoryName: string;
  accountId: string;
}

export interface BudgetRisk {
  budgetId: string;
  categoryId: string;
  name: string;
  limit: number;
  spent: number;
  remaining: number;
  pctUsed: number;
  projected: number;
  projectedPct: number;
  dailyAllowanceLeft: number;
  daysLeft: number;
  severity: 'over' | 'high' | 'watch' | 'safe';
}

export interface SavingsOpportunity {
  id: string;
  kind: 'subscription' | 'category-trim' | 'small-frequent' | 'goal-boost';
  title: string;
  explanation: string;
  suggestion: string;
  monthlyPotential: number;
  annualPotential: number;
  actionView: string;
}

export interface IncomeExpenseTrend {
  series: Array<{ month: string; income: number; expense: number; net: number; savingsRate: number }>;
  activeMonths: number;
  direction: 'improving' | 'stable' | 'declining' | 'insufficient';
  priorAvgNet: number;
  recentAvgNet: number;
  avgSavingsRate: number;
}

export interface IntelligenceReport {
  methodology: 'deterministic-rules';
  label: string;
  generatedForMonth: string;
  analyzedTransactions: number;
  monthComparison: MonthComparison;
  categoryTrends: CategoryTrend[];
  unusualExpenses: UnusualExpense[];
  spendingPatterns: SpendingPatterns;
  recurringPatterns: RecurringPattern[];
  budgetRisks: BudgetRisk[];
  savingsOpportunities: SavingsOpportunity[];
  incomeExpenseTrend: IncomeExpenseTrend;
  findings: IntelligenceFinding[];
}

export interface IntelligenceOptions {
  now?: Date | string;
  month?: string;
  months?: number;
  formatMoney?: (amount: number) => string;
}

declare global {
  interface Window {
    Intelligence?: {
      analyze: (store: WiseSpendStore, options?: IntelligenceOptions) => IntelligenceReport;
    };
  }
}
