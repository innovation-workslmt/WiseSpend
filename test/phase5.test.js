const test = require('node:test');
const assert = require('node:assert/strict');
const WSStorage = require('../storage.js');
const BackupCrypto = require('../backup-crypto.js');
const Calc = require('../calc.js');

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: k => { map.delete(String(k)); }
  };
}

function makeStore(txCount = 3) {
  const accounts = [{ id: 'a1', name: 'Bank', bank: 'HDFC', type: 'savings', open: 100000, color: '#A7E5B5' }];
  const cats = [
    { id: 'c1', name: 'Food', emoji: '🍜', type: 'expense', color: '#E5B967' },
    { id: 'c2', name: 'Salary', emoji: '💼', type: 'income', color: '#55C995' }
  ];
  const tx = [];
  for (let i = 0; i < txCount; i++) {
    const m = String((i % 12) + 1).padStart(2, '0');
    const d = String((i % 28) + 1).padStart(2, '0');
    tx.push({
      id: `tx-${i}`,
      type: i % 5 === 0 ? 'income' : 'expense',
      amount: i % 5 === 0 ? 1000 : 100,
      date: `2026-${m}-${d}`,
      acc: 'a1',
      cat: i % 5 === 0 ? 'c2' : 'c1',
      note: `Item ${i}`
    });
  }
  return {
    accounts, cats, tx,
    budgets: [], goals: [], recurring: [], reminders: [], loans: [], assets: [], liabilities: [], fxRates: [],
    prefs: { theme: 'dark', accent: 'lime', currency: 'INR', symbol: '₹', locale: 'en-IN' }
  };
}

test('WSStorage migrateStore migrates v0 and v1 stores non-destructively and preserves future schemas', () => {
  const v0 = { accounts: [{ id: 'a1', name: 'Cash', open: 10 }], cats: [], tx: [] };
  const r0 = WSStorage.migrateStore(v0);
  assert.equal(r0.ok, true);
  assert.equal(r0.migrated, true);
  assert.equal(r0.version, 2);
  assert.ok(Array.isArray(r0.data.fxRates));
  assert.ok(Array.isArray(r0.data.budgets));

  const future = { schemaVersion: 99, accounts: [], cats: [], tx: [], customFutureField: 'keep-me' };
  const rf = WSStorage.migrateStore(future);
  assert.equal(rf.ok, true);
  assert.equal(rf.migrated, false);
  assert.equal(rf.data.customFutureField, 'keep-me');
});

test('WSStorage atomicWrite + safeLoad recovers interrupted writes and preserves corrupt primary raw data', () => {
  const st = memStorage();
  const s1 = makeStore(4);
  const w1 = WSStorage.atomicWrite(st, s1, { reason: 'auto' });
  assert.equal(w1.ok, true);
  assert.equal(st.getItem(WSStorage.STAGING_KEY), null);

  // Corrupt primary ledger — prev & snapshot remain intact
  st.setItem(WSStorage.STORE_KEY, '{"accounts":[');
  const rec = WSStorage.safeLoad(st);
  assert.equal(rec.ok, true);
  assert.ok(rec.source === 'prev' || rec.source === 'snapshot');
  assert.equal(rec.data.tx.length, 4);
  const corruptKeys = [...st.map.keys()].filter(k => k.startsWith('wisespend-corrupt-'));
  assert.equal(corruptKeys.length, 1, 'Corrupt raw string must be preserved safely');

  // Interrupted staging write takes precedence over older snapshot
  const s2 = makeStore(6);
  st.setItem(WSStorage.STAGING_KEY, JSON.stringify(s2));
  const recStaging = WSStorage.safeLoad(st);
  assert.equal(recStaging.ok, true);
  assert.equal(recStaging.source, 'staging');
  assert.equal(recStaging.data.tx.length, 6);
});

test('WSStorage maintains 7 rotating deduplicated snapshots and detects tampering via checksum', () => {
  const st = memStorage();
  for (let i = 1; i <= 9; i++) {
    WSStorage.saveSnapshot(st, makeStore(i), 'auto', 7);
  }
  const snaps = WSStorage.readSnapshots(st);
  assert.equal(snaps.length, 7);
  assert.equal(snaps[0].counts.tx, 9);
  assert.equal(WSStorage.verifySnapshot(snaps[0]).ok, true);

  // Deduplicates identical auto save
  const dup = WSStorage.saveSnapshot(st, makeStore(9), 'auto', 7);
  assert.equal(dup.skipped, true);

  // Detects silent tampering via FNV-1a checksum
  snaps[0].data.tx[0].amount = 999999;
  const bad = WSStorage.verifySnapshot(snaps[0]);
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'checksum_mismatch');
});

test('BackupCrypto UMD round-trips AES-GCM-256 and rejects wrong password / tampering / bad format', async () => {
  const payload = JSON.stringify({ version: '3.0.0', data: makeStore(5) });
  const env = await BackupCrypto.encryptBackup(payload, 'correct-horse-battery', 100000);
  assert.equal(BackupCrypto.isEncryptedBackupEnvelope(env), true);
  assert.equal(JSON.stringify(env).includes('correct-horse-battery'), false);

  const ok = await BackupCrypto.decryptBackup(JSON.stringify(env), 'correct-horse-battery');
  assert.equal(ok.ok, true);
  assert.equal(ok.plaintext, payload);

  const wrong = await BackupCrypto.decryptBackup(env, 'wrong-password');
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'wrong_passphrase');

  const tampered = Object.assign({}, env, { ciphertext: env.ciphertext.slice(0, -4) + 'AAAA' });
  const tampRes = await BackupCrypto.decryptBackup(tampered, 'correct-horse-battery');
  assert.equal(tampRes.ok, false);

  const badFmt = await BackupCrypto.decryptBackup('{"plain":true}', 'pass');
  assert.equal(badFmt.ok, false);
  assert.equal(badFmt.code, 'invalid_format');
});

test('Large dataset (5,000 transactions): accurate Calc totals, duplicate detection, and fast processing', () => {
  const large = makeStore(5000);
  const t0 = Date.now();
  // 1000 income @ 1000 = 1,000,000; 4000 expense @ 100 = 400,000; opening 100,000 -> total 700,000
  const total = Calc.totalBalance(large.accounts, large.tx);
  assert.equal(total, 700000);

  const wrapped = JSON.stringify({ app: 'WiseSpend', schema: 2, data: large });
  const read = Calc.readBackup(wrapped);
  assert.equal(read.ok, true);
  assert.equal(read.counts.tx, 5000);

  // Additive merge detects all 5,000 duplicates cleanly
  const dupMerge = Calc.mergeStores(large, read.data);
  assert.equal(dupMerge.added.tx, 0);
  assert.equal(dupMerge.skipped.tx, 5000);

  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 4000, `Expected 5,000-tx calc + backup + dedupe merge < 4000ms, got ${elapsed}ms`);
});

test('Calc rejects malformed records cleanly during restore (NaN, Infinity, invalid date, missing id)', () => {
  const bad = {
    accounts: [{ id: 'a1', name: 'Bank', open: 100 }, { name: 'No ID' }],
    cats: [{ id: 'c1', name: 'Food', type: 'expense' }],
    tx: [
      { id: 'ok', type: 'expense', amount: 50, date: '2026-12-24', acc: 'a1', cat: 'c1' },
      { id: 'b1', type: 'expense', amount: NaN, date: '2026-12-24', acc: 'a1' },
      { id: 'b2', type: 'expense', amount: Infinity, date: '2026-12-24', acc: 'a1' },
      { id: 'b3', type: 'expense', amount: 50, date: '2026-02-31', acc: 'a1' },
      { id: 'b4', type: 'bogus', amount: 50, date: '2026-12-24', acc: 'a1' },
      { type: 'expense', amount: 50, date: '2026-12-24', acc: 'a1' }
    ]
  };
  const r = Calc.readBackup(JSON.stringify(bad));
  assert.equal(r.ok, true);
  assert.equal(r.counts.accounts, 1);
  assert.equal(r.rejected.accounts, 1);
  assert.equal(r.counts.tx, 1);
  assert.equal(r.rejected.tx, 5);
});
