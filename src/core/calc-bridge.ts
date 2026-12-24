/**
 * Typed bridge to the existing tested `calc.js` engine.
 *
 * Keeps `calc.js` as the single source of truth for all financial formulas
 * during WiseSpend 3.0 migration — zero duplicated math.
 */

import type {
  Account,
  Asset,
  Liability,
  Loan,
  Transaction,
  WiseSpendStore,
} from './schema';

export interface MonthlyTotals {
  income: number;
  expense: number;
  net: number;
}

export interface BudgetProgress {
  pct: number;
  remaining: number;
  over: boolean;
}

export interface GoalProgress {
  pct: number;
  remaining: number;
  monthsLeft: number;
  required: number;
  expected: number;
  onTrack: boolean;
}

export interface ForecastOpts {
  total?: number;
  avgDailyIncome?: number;
  avgDailyExpense?: number;
  days?: number;
  goalMonthly?: number;
}

export interface NetWorthSummary {
  assets: number;
  liabilities: number;
  net: number;
}

export interface ReadBackupResult {
  ok: boolean;
  error?: string;
  data?: Partial<WiseSpendStore>;
  counts?: { accounts: number; cats: number; tx: number };
  rejected?: { accounts: number; cats: number; tx: number };
}

export interface MergeStoresResult {
  data: WiseSpendStore;
  added: { accounts: number; cats: number; tx: number; lists: number };
  skipped: { accounts: number; cats: number; tx: number; lists: number };
}

export interface CalcAPI {
  balance(account: Account | null | undefined, transactions: Transaction[]): number;
  totalBalance(accounts: Account[], transactions: Transaction[]): number;
  monthlyTotals(transactions: Transaction[], month?: string): MonthlyTotals;
  spendingByCategory(transactions: Transaction[], month?: string): Record<string, number>;
  budgetProgress(limit: number, spent: number): BudgetProgress;
  goalProgress(goal: { target?: number; saved?: number; targetDate?: string; createdAt?: number }, now?: Date): GoalProgress;
  recurringMonthly(item: { amount?: number; freq?: string } | null | undefined): number;
  forecast(opts?: ForecastOpts): number;
  netWorth(accounts: Account[], transactions: Transaction[], assets: Asset[], liabilities: Liability[], loans: Loan[]): NetWorthSummary;
  isStore(value: unknown): value is WiseSpendStore;
  fingerprint(tx: Transaction): string;
  readBackup(text: string | object): ReadBackupResult;
  mergeStores(current: WiseSpendStore, incoming: Partial<WiseSpendStore>): MergeStoresResult;
}

export function getCalc(): CalcAPI {
  const api = (globalThis as { Calc?: CalcAPI }).Calc;
  if (!api) {
    throw new Error('WiseSpend Calc engine (calc.js) is not loaded.');
  }
  return api;
}
