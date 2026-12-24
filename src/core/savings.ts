/**
 * TypeScript contract for WiseSpend Smart Savings engine.
 *
 * The runtime implementation lives in the repo-root UMD module `savings.js`
 * so Electron desktop, Capacitor Android, and Node tests share identical logic.
 */
import type { WiseSpendStore } from './schema';

export type SavingsPriority = 'high' | 'medium' | 'low';
export type AllocationStrategy = 'deadline' | 'priority' | 'equal';

export interface MilestoneStage {
  pct: number;
  amount: number;
  reached: boolean;
}

export interface MilestonesReport {
  pct: number;
  stages?: MilestoneStage[];
  reached: number[];
  next: MilestoneStage | null;
  remainingToNext: number;
  completed: boolean;
}

export interface EmergencyFundReport {
  monthlyExpenses: number;
  months: number;
  currentSaved: number;
  monthlyContribution: number;
  recommendedTarget: number;
  gap: number;
  pctFunded: number;
  monthsCovered: number;
  monthsToGoal: number | null;
  estimatedDate: string | null;
  fullyFunded: boolean;
}

export interface GoalPrediction {
  goalId: string;
  name: string;
  remaining: number;
  requiredMonthly: number;
  monthsUntilTarget: number;
  monthlyPace: number;
  paceSource: 'completed' | 'planned' | 'history' | 'none';
  predictedMonths: number | null;
  predictedDate: string | null;
  status: 'completed' | 'ahead' | 'on-track' | 'behind' | 'overdue' | 'no-pace';
  monthlyShortfall: number;
}

export interface AllocationItem {
  goalId: string;
  name: string;
  priority: SavingsPriority;
  remaining: number;
  requiredMonthly: number;
  allocatedMonthly: number;
  pctOfPool: number;
  monthsAtPlan: number | null;
  estimatedDate: string | null;
}

export interface AllocationPlan {
  strategy: AllocationStrategy;
  monthlyPool: number;
  allocatedTotal: number;
  unallocated: number;
  items: AllocationItem[];
}

export interface ContributionEntry {
  txId: string;
  date: string;
  direction: 'in' | 'out';
  amount: number;
  goalId: string;
  goalName: string;
  accountId: string;
  accountName: string;
}

export interface ContributionHistoryReport {
  entries: ContributionEntry[];
  totalContributed: number;
  totalWithdrawn: number;
  netContributed: number;
  activeMonths: number;
  avgMonthlyContribution: number;
}

export interface SmartSavingsReport {
  totalTarget: number;
  totalSaved: number;
  combinedMilestones: MilestonesReport;
  baselines: {
    source: 'essential-categories' | 'total-expenses' | 'none';
    monthsSampled: number;
    avgEssentialExpense: number;
    avgTotalExpense: number;
    suggestedMonthlyExpense: number;
    avgMonthlySurplus: number;
  };
  emergencyFund: EmergencyFundReport;
  emergencyGoalId: string | null;
  plan: AllocationPlan;
  history: ContributionHistoryReport;
  goalReports: Array<{
    goalId: string;
    name: string;
    priority: SavingsPriority;
    milestones: MilestonesReport;
    prediction: GoalPrediction;
    observedMonthly: number;
    contributionsCount: number;
  }>;
}

export interface SmartSavingsOptions {
  now?: Date | string;
  strategy?: AllocationStrategy;
  monthlyPool?: number;
  efMonths?: number;
  efMonthlyExpense?: number;
  efCurrentSaved?: number;
}

declare global {
  interface Window {
    SmartSavings?: {
      analyze: (store: WiseSpendStore, options?: SmartSavingsOptions) => SmartSavingsReport;
    };
  }
}
