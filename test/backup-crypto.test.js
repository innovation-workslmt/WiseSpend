'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../calc.js');
const {
  ENCRYPTED_BACKUP_FORMAT,
  PBKDF2_ITERATIONS,
  encryptBackup,
  decryptBackup,
  isEncryptedBackup,
} = require('../.test-build/core/backup-crypto.js');

const samplePayload = JSON.stringify({
  version: '3.0.0',
  exportedAt: '2026-12-23T12:00:00.000Z',
  data: {
    accounts: [{ id: 'a1', name: 'Bank', bank: 'HDFC', type: 'savings', open: 1000, color: '#79E2AF' }],
    cats: [{ id: 'c1', name: 'Food', emoji: '🍜', type: 'expense', color: '#F5CE73' }],
    tx: [{ id: 't1', type: 'expense', amount: 250, date: '2026-12-20', acc: 'a1', cat: 'c1', note: 'Lunch' }],
  },
});

test('encryptBackup uses AES-GCM-256 + PBKDF2-SHA256 with >=600k default iterations and hides plaintext/passphrase', async () => {
  const pass = 'correct-horse-battery-staple!';
  const env = await encryptBackup(samplePayload, pass);
  assert.equal(env.format, ENCRYPTED_BACKUP_FORMAT);
  assert.equal(env.cipher, 'AES-GCM-256');
  assert.equal(env.kdf, 'PBKDF2-SHA256');
  assert.ok(env.iterations >= PBKDF2_ITERATIONS);
  assert.match(env.warning, /cannot be recovered/i);

  const serialized = JSON.stringify(env);
  assert.equal(serialized.includes(pass), false, 'passphrase must never appear in backup');
  assert.equal(serialized.includes('Lunch'), false, 'plaintext must never appear in ciphertext');
  assert.equal(serialized.includes('HDFC'), false, 'account metadata must be encrypted');
  assert.equal(isEncryptedBackup(serialized), true);

  const dec = await decryptBackup(serialized, pass);
  assert.equal(dec.ok, true);
  assert.equal(dec.plaintext, samplePayload);

  // Round-trip directly into calc.js readBackup()
  const parsed = Calc.readBackup(dec.plaintext);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.counts.accounts, 1);
  assert.equal(parsed.counts.tx, 1);
});

test('encryptBackup generates fresh random salt and IV on every export', async () => {
  const pass = 'same-passphrase';
  const a = await encryptBackup(samplePayload, pass, 100_000);
  const b = await encryptBackup(samplePayload, pass, 100_000);
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ciphertext, b.ciphertext);
});

test('decryptBackup rejects wrong passphrase cleanly', async () => {
  const env = await encryptBackup(samplePayload, 'right-pass', 100_000);
  const dec = await decryptBackup(JSON.stringify(env), 'wrong-pass');
  assert.equal(dec.ok, false);
  assert.equal(dec.code, 'wrong_passphrase');
  assert.match(dec.error, /cannot be recovered/i);
});

test('decryptBackup detects tampered ciphertext, IV, or salt', async () => {
  const env = await encryptBackup(samplePayload, 'right-pass', 100_000);
  const flipFirstByte = (b64) => {
    const buf = Buffer.from(b64, 'base64');
    buf[0] ^= 0xff;
    return buf.toString('base64');
  };

  for (const field of ['ciphertext', 'iv', 'salt']) {
    const tampered = Object.assign({}, env, { [field]: flipFirstByte(env[field]) });
    const dec = await decryptBackup(JSON.stringify(tampered), 'right-pass');
    assert.equal(dec.ok, false, `tampering ${field} must fail decryption`);
    assert.equal(dec.code, 'wrong_passphrase');
  }
});

test('decryptBackup rejects empty passphrases, corrupted JSON, and unsupported versions', async () => {
  const env = await encryptBackup(samplePayload, 'right-pass', 100_000);
  assert.equal((await decryptBackup(env, '')).code, 'empty_passphrase');
  assert.equal((await decryptBackup('{not json', 'pass')).code, 'invalid_format');
  assert.equal((await decryptBackup(JSON.stringify({ hello: 'world' }), 'pass')).code, 'invalid_format');
  assert.equal(
    (await decryptBackup(JSON.stringify(Object.assign({}, env, { version: 99 })), 'pass')).code,
    'unsupported'
  );
  await assert.rejects(() => encryptBackup(samplePayload, ''), /passphrase/i);
});

test('isEncryptedBackup returns false for unencrypted v2.x backups so legacy restore keeps working', () => {
  assert.equal(isEncryptedBackup(samplePayload), false);
  assert.equal(isEncryptedBackup('not-json'), false);
  assert.equal(isEncryptedBackup('[]'), false);
  assert.equal(isEncryptedBackup(null), false);
});
