/**
 * TypeScript contract for WiseSpend 3.0 offline Multi-Currency engine (`currency.js`).
 */
import type { FxRateItem } from './schema';

export interface ConfiguredCurrency {
  id?: string;
  code: string;
  rate: number;
  symbol: string;
  name: string;
  updatedAt?: string;
  isBase: boolean;
}

export type ConversionResult =
  | { ok: true; amount: number; from: string; to: string; rate: number; base: string }
  | { ok: false; error: 'invalid_amount' | 'missing_fx_rate'; missing?: string[]; message: string };

export type SumMixedResult =
  | { ok: true; currency: string; total: number; breakdown: Record<string, number> }
  | { ok: false; error: 'missing_fx_rate'; missing: string[]; message: string };

export type FxImportResult =
  | { ok: true; base: string; rates: FxRateItem[]; rejected: number }
  | { ok: false; error: string };

export interface CurrencyAPI {
  KNOWN: Record<string, { code: string; symbol: string; name: string }>;
  normalizeCode(code: string): string;
  symbolFor(code: string, customSymbol?: string): string;
  formatOriginal(amount: number, code: string, customSymbol?: string): string;
  listConfigured(fxRates: FxRateItem[] | undefined, baseCode?: string): ConfiguredCurrency[];
  getRateToBase(fxRates: FxRateItem[] | undefined, code: string, baseCode?: string): number | null;
  convertAmount(amount: number, fromCode: string, toCode: string, fxRates: FxRateItem[] | undefined, baseCode?: string): ConversionResult;
  sumMixedAmounts(items: Array<{ amount: number; currency?: string; origCurrency?: string }>, targetCode: string, fxRates: FxRateItem[] | undefined, baseCode?: string): SumMixedResult;
  parseFxImportJSON(text: string, expectedBase?: string): FxImportResult;
  exportFxJSON(fxRates: FxRateItem[] | undefined, baseCode?: string): string;
}
