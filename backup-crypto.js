/* ============================================================================
 * WiseSpend 3.0 — Browser/UMD Encrypted Backup Module (AES-GCM-256)
 *
 * Byte-for-byte wire-compatible with `src/core/backup-crypto.ts`:
 *   - Format: `wisespend-encrypted-backup` v1
 *   - KDF: PBKDF2-SHA256, 600,000 iterations, random 16-byte salt
 *   - Cipher: AES-GCM-256, random 12-byte IV, 128-bit auth tag
 *   - Zero external dependencies (standard Web Crypto `crypto.subtle`)
 *   - NEVER hardcodes keys or stores passphrases.
 *
 * UMD export: works as `window.BackupCrypto` in Electron / Capacitor WebView
 * and `require('./backup-crypto.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.BackupCrypto = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ENCRYPTED_BACKUP_FORMAT = 'wisespend-encrypted-backup';
  const ENCRYPTED_BACKUP_VERSION = 1;
  const PBKDF2_ITERATIONS = 600000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;

  function getSubtle() {
    const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    return c && c.subtle ? c.subtle : null;
  }

  function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function base64ToBytes(b64) {
    const binary = atob(b64);
    const out = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(out);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function deriveAesKey(subtle, passphrase, salt, iterations, usage) {
    const encoder = new TextEncoder();
    const keyMaterial = await subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      usage
    );
  }

  function isEncryptedBackupEnvelope(value) {
    let obj = value;
    if (typeof value === 'string') {
      try { obj = JSON.parse(value); } catch (e) { return false; }
    }
    if (!obj || typeof obj !== 'object') return false;
    return (
      obj.format === ENCRYPTED_BACKUP_FORMAT &&
      typeof obj.version === 'number' &&
      obj.kdf === 'PBKDF2-SHA256' &&
      typeof obj.iterations === 'number' &&
      obj.cipher === 'AES-GCM-256' &&
      typeof obj.salt === 'string' &&
      typeof obj.iv === 'string' &&
      typeof obj.ciphertext === 'string'
    );
  }

  async function encryptBackup(plaintext, passphrase, iterations) {
    const subtle = getSubtle();
    if (!subtle) {
      throw new Error('Web Crypto is unavailable in this environment.');
    }
    if (typeof passphrase !== 'string' || passphrase.length === 0) {
      throw new Error('Enter a passphrase to encrypt this backup.');
    }
    const iters = iterations == null ? PBKDF2_ITERATIONS : Math.floor(Number(iterations));
    if (!Number.isFinite(iters) || iters < 100000) {
      throw new Error('PBKDF2 iteration count must be at least 100,000.');
    }
    const salt = new Uint8Array(new ArrayBuffer(SALT_BYTES));
    const iv = new Uint8Array(new ArrayBuffer(IV_BYTES));
    globalThis.crypto.getRandomValues(salt);
    globalThis.crypto.getRandomValues(iv);

    const key = await deriveAesKey(subtle, passphrase, salt, iters, ['encrypt']);
    const encoded = new TextEncoder().encode(typeof plaintext === 'string' ? plaintext : JSON.stringify(plaintext));
    const cipherBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

    return {
      format: ENCRYPTED_BACKUP_FORMAT,
      version: ENCRYPTED_BACKUP_VERSION,
      kdf: 'PBKDF2-SHA256',
      iterations: iters,
      cipher: 'AES-GCM-256',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
      warning: 'Encrypted with AES-GCM-256. Exported file is encrypted separately from the in-app ledger. Forgotten passphrases cannot be recovered.'
    };
  }

  async function decryptBackup(input, passphrase) {
    const subtle = getSubtle();
    if (!subtle) {
      return { ok: false, code: 'crypto_unavailable', error: 'Web Crypto is unavailable in this environment.' };
    }
    if (typeof passphrase !== 'string' || passphrase.length === 0) {
      return { ok: false, code: 'empty_passphrase', error: 'Enter the passphrase used when this backup was created.' };
    }
    let parsed = input;
    if (typeof input === 'string') {
      try { parsed = JSON.parse(input); }
      catch (e) { return { ok: false, code: 'invalid_format', error: 'That file is not valid JSON.' }; }
    }
    if (!isEncryptedBackupEnvelope(parsed)) {
      return { ok: false, code: 'invalid_format', error: 'That file is not a valid WiseSpend encrypted backup.' };
    }
    if (parsed.version !== ENCRYPTED_BACKUP_VERSION) {
      return { ok: false, code: 'unsupported', error: `Unsupported encrypted backup version (${parsed.version}).` };
    }
    if (!Number.isFinite(parsed.iterations) || parsed.iterations < 100000 || parsed.iterations > 5000000) {
      return { ok: false, code: 'unsupported', error: 'Encrypted backup KDF parameters are out of supported range.' };
    }
    let salt, iv, ciphertext;
    try {
      salt = base64ToBytes(parsed.salt);
      iv = base64ToBytes(parsed.iv);
      ciphertext = base64ToBytes(parsed.ciphertext);
    } catch (e) {
      return { ok: false, code: 'invalid_format', error: 'Encrypted backup data is corrupted (invalid encoding).' };
    }
    if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < 16) {
      return { ok: false, code: 'invalid_format', error: 'Encrypted backup data is corrupted or truncated.' };
    }
    try {
      const key = await deriveAesKey(subtle, passphrase, salt, parsed.iterations, ['decrypt']);
      const plainBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
      return { ok: true, plaintext: new TextDecoder().decode(plainBuffer) };
    } catch (e) {
      return {
        ok: false,
        code: 'wrong_passphrase',
        error: 'Incorrect passphrase or the encrypted backup was modified. Forgotten passphrases cannot be recovered.'
      };
    }
  }

  return {
    ENCRYPTED_BACKUP_FORMAT,
    ENCRYPTED_BACKUP_VERSION,
    PBKDF2_ITERATIONS,
    isEncryptedBackupEnvelope,
    encryptBackup,
    decryptBackup
  };
});
