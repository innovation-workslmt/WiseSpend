/**
 * TypeScript contract for WiseSpend Offline Receipt Scanner & Parser.
 *
 * The runtime parser lives in repo-root `receipt.js` (UMD). On Android,
 * `ReceiptScannerPlugin.java` captures a temporary cache image via the system
 * camera or picker, deletes the temporary file after OCR, and runs on-device
 * OCR only if an offline model is bundled at build time. Unverified receipts
 * are NEVER automatically posted.
 */
export type FieldConfidence = 'high' | 'medium' | 'low' | 'missing';

export interface ParsedReceipt {
  merchant: string;
  date: string; // YYYY-MM-DD or ''
  amount: number | null;
  tax: number | null;
  subtotal: number | null;
  currency: string | null;
  confidence: {
    merchant: FieldConfidence;
    date: FieldConfidence;
    amount: FieldConfidence;
    tax: FieldConfidence;
  };
  rawLines: string[];
}

export interface NativeScanResult {
  ok: boolean;
  cancelled?: boolean;
  ocrAvailable: boolean;
  rawText: string;
  imagePreview?: string;
  message?: string;
  error?: string;
}

declare global {
  interface Window {
    ReceiptParser?: {
      parseReceiptText: (rawText: string) => ParsedReceipt;
    };
  }
}
