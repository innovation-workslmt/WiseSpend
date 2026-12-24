/**
 * TypeScript contract for WiseSpend 3.0 Financial Reporting engine (`reports.js`).
 */
import type { WiseSpendStore } from './schema';

export type ReportTypeId =
  | 'monthly'
  | 'annual'
  | 'expense'
  | 'category'
  | 'account'
  | 'savings'
  | 'networth';

export interface ReportColumn {
  key: string;
  label: string;
  align: 'left' | 'right';
  kind?: 'money';
}

export interface ReportSummaryItem {
  label: string;
  value: string;
  raw: number | null;
  tone: '' | 'up' | 'down' | 'save';
}

export interface FinancialReport {
  type: ReportTypeId;
  title: string;
  periodLabel: string;
  from: string;
  to: string;
  currency: string;
  symbol: string;
  generatedAt: string;
  filenameBase: string;
  note: string;
  summary: ReportSummaryItem[];
  columns: ReportColumn[];
  rows: Array<Record<string, string | number>>;
  totals: Record<string, number | null>;
}

export interface BuildReportOptions {
  type?: ReportTypeId;
  month?: string; // YYYY-MM
  year?: number;
  accountId?: string;
  currency?: string;
  symbol?: string;
  now?: string;
  generatedAt?: string;
}

export interface ReportsAPI {
  REPORT_TYPES: Array<{ id: ReportTypeId; label: string }>;
  buildReport(store: Partial<WiseSpendStore>, options?: BuildReportOptions): FinancialReport;
  toCSV(report: FinancialReport): string;
  toJSON(report: FinancialReport): string;
  toPrintableHTML(report: FinancialReport): string;
}
