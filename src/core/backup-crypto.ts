/**
 * Optional passphrase-encrypted JSON backups using Web Crypto AES-GCM-256
 * with PBKDF2-SHA256 key derivation (600,000 iterations, random 16-byte salt
 * and 12-byte IV).
 *
 * Security invariants:
 * - Zero external dependencies (uses standard Web Crypto `crypto.subtle`).
 * - Passphrases are never stored, logged, or embedded in the output.
 * - Unencrypted WiseSpend 2.x / 3.x backups continue to work seamlessly.
 * - Forgotten passphrases cannot be recovered.
 */

export const ENCRYPTED_BACKUP_FORMAT = 'wisespend-encrypted-backup';
export const ENCRYPTED_BACKUP_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  version: typeof ENCRYPTED_BACKUP_VERSION;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-GCM-256';
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64 (includes 128-bit auth tag)
  warning: string;
}

export type DecryptResult =
  | { ok: true; plaintext: string }
  | { ok: false; code: 'invalid_format' | 'empty_passphrase' | 'wrong_passphrase' | 'unsupported' | 'crypto_unavailable'; error: string };

function getSubtle(): SubtleCrypto | null {
  const c = globalThis.crypto;
  return c && c.subtle ? c.subtle : null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(out);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  subtle: SubtleCrypto,
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable
    usage
  );
}

/**
 * Returns true if the parsed object or JSON text is a WiseSpend encrypted backup envelope.
 * Never throws on invalid input — returns false so callers can fall through to plain parsing.
 */
export function isEncryptedBackup(input: unknown): boolean {
  let obj: unknown = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      return false;
    }
  }
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  return rec.format === ENCRYPTED_BACKUP_FORMAT;
}

function isValidEnvelope(obj: unknown): obj is EncryptedBackupEnvelope {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;
  return (
    r.format === ENCRYPTED_BACKUP_FORMAT &&
    r.version === ENCRYPTED_BACKUP_VERSION &&
    r.kdf === 'PBKDF2-SHA256' &&
    r.cipher === 'AES-GCM-256' &&
    typeof r.iterations === 'number' &&
    Number.isInteger(r.iterations) &&
    r.iterations >= 100_000 &&
    r.iterations <= 5_000_000 &&
    typeof r.salt === 'string' &&
    r.salt.length > 0 &&
    typeof r.iv === 'string' &&
    r.iv.length > 0 &&
    typeof r.ciphertext === 'string' &&
    r.ciphertext.length > 0
  );
}

/**
 * Encrypts a JSON backup payload with a user-supplied passphrase.
 * Each call uses a fresh cryptographically random 16-byte salt and 12-byte IV.
 */
export async function encryptBackup(
  plaintextJson: string,
  passphrase: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<EncryptedBackupEnvelope> {
  const subtle = getSubtle();
  if (!subtle) {
    throw new Error('Web Crypto encryption is unavailable in this environment.');
  }
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new Error('Enter a passphrase to encrypt this backup.');
  }
  if (!Number.isInteger(iterations) || iterations < 100_000) {
    throw new Error('PBKDF2 iteration count must be at least 100,000.');
  }

  const saltBuf = new ArrayBuffer(SALT_BYTES);
  const ivBuf = new ArrayBuffer(IV_BYTES);
  const salt = new Uint8Array(saltBuf);
  const iv = new Uint8Array(ivBuf);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(subtle, passphrase, salt, iterations, ['encrypt']);
  const encoded = new TextEncoder().encode(plaintextJson);
  const cipherBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    version: ENCRYPTED_BACKUP_VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations,
    cipher: 'AES-GCM-256',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    warning: 'Encrypted with AES-GCM-256. Forgotten passphrases cannot be recovered.',
  };
}

/**
 * Decrypts a WiseSpend encrypted backup envelope using the user's passphrase.
 * Returns structured errors for wrong passphrase, tampering, or malformed files.
 */
export async function decryptBackup(
  input: string | EncryptedBackupEnvelope,
  passphrase: string
): Promise<DecryptResult> {
  const subtle = getSubtle();
  if (!subtle) {
    return {
      ok: false,
      code: 'crypto_unavailable',
      error: 'Web Crypto decryption is unavailable in this environment.',
    };
  }
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    return {
      ok: false,
      code: 'empty_passphrase',
      error: 'Enter the passphrase used when this backup was created.',
    };
  }

  let parsed: unknown = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch {
      return {
        ok: false,
        code: 'invalid_format',
        error: 'That file is not valid JSON.',
      };
    }
  }

  if (!isValidEnvelope(parsed)) {
    const rec = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    if (rec && rec.format === ENCRYPTED_BACKUP_FORMAT && rec.version !== ENCRYPTED_BACKUP_VERSION) {
      return {
        ok: false,
        code: 'unsupported',
        error: 'This encrypted backup uses an unsupported format version.',
      };
    }
    return {
      ok: false,
      code: 'invalid_format',
      error: 'That file is not a valid WiseSpend encrypted backup.',
    };
  }

  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  try {
    salt = base64ToBytes(parsed.salt);
    iv = base64ToBytes(parsed.iv);
    ciphertext = base64ToBytes(parsed.ciphertext);
  } catch {
    return {
      ok: false,
      code: 'invalid_format',
      error: 'The encrypted backup appears corrupted (invalid encoding).',
    };
  }

  if (salt.byteLength !== SALT_BYTES || iv.byteLength !== IV_BYTES || ciphertext.byteLength < 16) {
    return {
      ok: false,
      code: 'invalid_format',
      error: 'The encrypted backup appears corrupted or truncated.',
    };
  }

  try {
    const key = await deriveAesKey(subtle, passphrase, salt, parsed.iterations, ['decrypt']);
    const plainBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return { ok: true, plaintext: new TextDecoder().decode(plainBuffer) };
  } catch {
    return {
      ok: false,
      code: 'wrong_passphrase',
      error: 'Incorrect passphrase or the encrypted backup was modified. Forgotten passphrases cannot be recovered.',
    };
  }
}
