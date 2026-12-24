/**
 * Canonical WiseSpend data schema (100% backward-compatible with wisespend-v2).
 *
 * All new fields introduced for WiseSpend 3.0 are optional so existing
 * v2.x backups restore cleanly and v3.x exports remain readable by v2.x.
 */

export type AccountType = 'cash' | 'savings' | 'current' | 'credit' | 'other';
export type CategoryType = 'expense' | 'income';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type ThemeMode = 'dark' | 'light' | 'system';
export type AccentName = 'lime' | 'gold' | 'jade';

export interface Account {
  id: string;
  name: string;
  bank: string;
  type: AccountType | string;
  open: number;
  color: string;
  currency?: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
  type: CategoryType;
  color: string;
  essential?: boolean;
  updatedAt?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  acc: string;
  to?: string;
  cat?: string;
  note?: string;
  createdAt?: number;
  updatedAt?: string;
  /**
   * Optional idempotency key (`<recurringId>|<dueDate>`) set when a
   * transaction is posted from a due recurring schedule so duplicate posting
   * is impossible even across reloads or retries.
   */
  recurringRef?: string;
  /** Original currency & explicit conversion metadata for foreign-currency entries. */
  origCurrency?: string;
  origAmount?: number;
  fxRate?: number;
  fxUpdatedAt?: string;
}

export interface FxRateItem {
  id: string;
  code: string; // 3-letter ISO code (e.g. 'USD')
  rate: number; // value of 1 `code` expressed in ledger base currency
  symbol?: string;
  name?: string;
  updatedAt?: string;
}

export interface Budget {
  id: string;
  month: string; // YYYY-MM
  cat: string | null;
  limit: number;
  updatedAt?: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  targetDate: string; // YYYY-MM-DD
  priority?: 'high' | 'medium' | 'low';
  color?: string;
  createdAt?: number;
  updatedAt?: string;
}

export interface RecurringItem {
  id: string;
  name: string;
  type: 'expense' | 'income';
  amount: number;
  acc: string;
  cat?: string;
  note?: string;
  freq: RecurringFrequency;
  interval?: number;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null;
  nextDate: string; // YYYY-MM-DD
  active?: boolean;
  sub?: boolean;
  /** Recorded occurrence keys (`<id>|<dueDate>`) that were posted. */
  postedKeys?: string[];
  /** Recorded occurrence keys (`<id>|<dueDate>`) that the user explicitly skipped. */
  skippedKeys?: string[];
  /** Explicit user opt-in to auto-post when due on app launch (defaults false). */
  autoPost?: boolean;
  /** Days before due date to trigger upcoming renewal alerts (defaults 3). */
  remindDays?: number;
  /** True when manually paused by the user (distinct from naturally ended). */
  paused?: boolean;
  updatedAt?: string;
}

export interface Reminder {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  updatedAt?: string;
}

export type AssetKind = 'investment' | 'deposit' | 'gold' | 'crypto' | 'property' | 'vehicle' | 'other';
export type LiabilityKind = 'credit_card' | 'personal' | 'tax' | 'medical' | 'other';

export interface Loan {
  id: string;
  name: string;
  principal: number;
  rate: number;
  emi: number;
  remaining: number;
  startDate?: string;
  tenureMonths?: number;
  extraMonthly?: number;
  updatedAt?: string;
}

export interface Asset {
  id: string;
  name: string;
  value: number;
  kind?: AssetKind;
  costBasis?: number;
  units?: number;
  valuedAt?: string;
  valuationSource?: 'manual';
  notes?: string;
  updatedAt?: string;
}

export interface Liability {
  id: string;
  name: string;
  value: number;
  kind?: LiabilityKind;
  rate?: number;
  dueDate?: string;
  updatedAt?: string;
}

export interface Prefs {
  theme: ThemeMode;
  accent: AccentName;
  currency: string;
  symbol: string;
  locale: string;
  lastBackup?: string;
  importedAt?: string | null;
  importedCount?: number;
  importedSeen?: boolean;
  sidebarCollapsed?: boolean;
  dashboardConfig?: string;
  androidLock?: boolean;
  androidReminders?: boolean;
  [key: string]: string | number | boolean | null | undefined;
}

export interface WiseSpendStore {
  accounts: Account[];
  cats: Category[];
  tx: Transaction[];
  prefs: Prefs;
  budgets: Budget[];
  goals: Goal[];
  recurring: RecurringItem[];
  reminders: Reminder[];
  loans: Loan[];
  assets: Asset[];
  liabilities: Liability[];
  fxRates?: FxRateItem[];
}

export const STORE_KEY = 'wisespend-v2';
export const SNAPSHOT_KEY = 'wisespend-backups';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function finiteNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

/** Validates real calendar YYYY-MM-DD dates (rejects e.g. 2026-02-31 or 2026-13-01). */
export function isValidDate(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

export function isValidMonth(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const m = MONTH_RE.exec(value);
  if (!m) return false;
  const mo = Number(m[2]);
  return mo >= 1 && mo <= 12;
}

export function todayLocalISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function newId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultPrefs(): Prefs {
  return {
    theme: 'dark',
    accent: 'lime',
    currency: 'INR',
    symbol: '₹',
    locale: 'en-IN',
  };
}

export function normalizeStore(raw: Partial<WiseSpendStore> | null | undefined): WiseSpendStore {
  const base = raw && typeof raw === 'object' ? raw : {};
  const prefs = Object.assign(defaultPrefs(), base.prefs && typeof base.prefs === 'object' ? base.prefs : {});
  if (prefs.theme !== 'light' && prefs.theme !== 'dark') prefs.theme = 'dark';
  if (prefs.accent !== 'lime' && prefs.accent !== 'gold' && prefs.accent !== 'jade') prefs.accent = 'lime';
  return {
    accounts: Array.isArray(base.accounts) ? base.accounts : [],
    cats: Array.isArray(base.cats) ? base.cats : [],
    tx: Array.isArray(base.tx) ? base.tx : [],
    prefs,
    budgets: Array.isArray(base.budgets) ? base.budgets : [],
    goals: Array.isArray(base.goals) ? base.goals : [],
    recurring: Array.isArray(base.recurring) ? base.recurring : [],
    reminders: Array.isArray(base.reminders) ? base.reminders : [],
    loans: Array.isArray(base.loans) ? base.loans : [],
    assets: Array.isArray(base.assets) ? base.assets : [],
    liabilities: Array.isArray(base.liabilities) ? base.liabilities : [],
  };
}
