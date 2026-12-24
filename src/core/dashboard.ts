/**
 * TypeScript contract for WiseSpend 3.0 Dashboard Customization engine (`dashboard.js`).
 */

export type DashboardSectionId = 'kpis' | 'accounts' | 'cashflow' | 'spending' | 'activity';
export type DashboardKpiId = 'income' | 'expense' | 'net' | 'rate';
export type DashboardChartMode = 'area' | 'bar';
export type DashboardPeriod = 'week' | 'month' | 'quarter' | 'year';

export interface DashboardPreferences {
  order: DashboardSectionId[];
  hidden: DashboardSectionId[];
  visibleKpis: DashboardKpiId[];
  chartMonths: 3 | 6 | 12;
  defaultPeriod: DashboardPeriod;
  preferredChart: DashboardChartMode;
}

export interface DashboardConfigAPI {
  SECTION_META: Array<{ id: DashboardSectionId; label: string; desc: string }>;
  KPI_META: Array<{ id: DashboardKpiId; label: string }>;
  VALID_MONTHS: number[];
  VALID_PERIODS: DashboardPeriod[];
  VALID_CHARTS: DashboardChartMode[];
  getDefaults(): DashboardPreferences;
  normalizeConfig(raw: unknown): DashboardPreferences;
  moveSection(cfg: unknown, id: DashboardSectionId, direction: -1 | 1): DashboardPreferences;
  toggleSection(cfg: unknown, id: DashboardSectionId): DashboardPreferences;
  toggleKpi(cfg: unknown, id: DashboardKpiId): DashboardPreferences;
  serialize(cfg: unknown): string;
  parse(raw: unknown): DashboardPreferences;
}
