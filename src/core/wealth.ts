/**
 * TypeScript contract for WiseSpend 3.0 Wealth & Debt Management engine (`wealth.js`).
 */
import type { AssetKind, LiabilityKind, Loan, WiseSpendStore } from './schema';

export interface AmortizationRow {
  month: number;
  date: string;
  payment: number;
  principalPaid: number;
  interestPaid: number;
  balance: number;
  cumulativeInterest: number;
}

export type LoanStatus = 'active' | 'paid-off' | 'no-emi' | 'insufficient-emi' | 'exceeds-cap';

export interface LoanAmortization {
  id: string;
  name: string;
  principal: number;
  remaining: number;
  rate: number;
  emi: number;
  extraMonthly: number;
  effectivePayment: number;
  paidOff: number;
  paidOffPct: number;
  status: LoanStatus;
  monthsToPayoff: number | null;
  payoffDate: string | null;
  totalInterest: number;
  totalPayment: number;
  baselineMonths: number | null;
  baselineInterest: number;
  monthsSaved: number;
  interestSaved: number;
  schedule: AmortizationRow[];
}

export interface DebtStrategyOutcome {
  strategy: 'avalanche' | 'snowball';
  months: number;
  totalInterest: number;
  order: string[];
  capped: boolean;
}

export interface DebtStrategyComparison {
  extraMonthlyPool: number;
  avalanche: DebtStrategyOutcome;
  snowball: DebtStrategyOutcome;
  recommended: 'avalanche' | 'snowball';
  avalancheSavings: number;
}

export interface InvestmentHolding {
  id: string;
  name: string;
  kind: AssetKind;
  kindLabel: string;
  isInvestment: boolean;
  value: number;
  costBasis: number | null;
  gain: number | null;
  gainPct: number | null;
  units: number | null;
  valuedAt: string;
  notes: string;
  valuationSource: 'manual';
}

export interface InvestmentsSummary {
  holdings: InvestmentHolding[];
  investmentCount: number;
  totalAssetValue: number;
  totalInvestmentValue: number;
  totalCostBasis: number | null;
  totalGain: number | null;
  totalGainPct: number | null;
  valuationSource: 'manual';
}

export interface NetWorthHistoryPoint {
  month: string;
  label: string;
  full: string;
  liquidBalance: number;
  manualAssets: number;
  totalAssets: number;
  totalDebt: number;
  netWorth: number;
}

export interface NetWorthHistory {
  series: NetWorthHistoryPoint[];
  changeAmount: number;
  changePct: number | null;
  manualValuationNote: string;
}

export interface AssetBreakdownSlice {
  key: string;
  label: string;
  value: number;
  source: 'ledger' | 'manual';
  sharePct: number;
}

export interface WealthReport {
  netWorth: number;
  totalAssets: number;
  liquidAssets: number;
  manualAssetsTotal: number;
  totalDebt: number;
  manualLiabilities: number;
  loanRemaining: number;
  debtToAssetRatio: number;
  totalMonthlyEmi: number;
  totalRemainingInterest: number;
  totalLoanPrincipal: number;
  totalLoanPaidOff: number;
  debtPaidOffPct: number;
  weightedAvgRate: number;
  extraMonthly: number;
  loanSchedules: LoanAmortization[];
  debtStrategies: DebtStrategyComparison;
  investments: InvestmentsSummary;
  assetBreakdown: AssetBreakdownSlice[];
  history: NetWorthHistory;
  valuationSource: 'manual';
}

export interface WealthAPI {
  ASSET_KIND_LABELS: Record<AssetKind, string>;
  LIAB_KIND_LABELS: Record<LiabilityKind, string>;
  computeEmi(principal: number, annualRatePct: number, tenureMonths: number): number;
  amortizeLoan(loan: Loan, options?: { extraMonthly?: number; now?: string | Date; maxMonths?: number }): LoanAmortization;
  compareDebtStrategies(loans: Loan[], extraMonthlyPool?: number): DebtStrategyComparison;
  summarizeInvestments(assets: WiseSpendStore['assets']): InvestmentsSummary;
  buildNetWorthHistory(store: Partial<WiseSpendStore>, monthsCount?: number, now?: string | Date): NetWorthHistory;
  analyze(store: Partial<WiseSpendStore>, options?: { extraMonthly?: number; historyMonths?: number; now?: string | Date }): WealthReport;
}
