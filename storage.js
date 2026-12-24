/* ============================================================================
 * WiseSpend 3.0 — Hardened Storage, Migrations, Atomic Writes & Snapshots
 *
 * Offline-first data reliability layer preserving 100% compatibility with
 * `wisespend-v2` JSON backups and Calc.js.
 *
 * Features:
 *   1. FNV-1a integrity checksums for backup/snapshot verification.
 *   2. Atomic localStorage writes (staging → verify → prev → commit) with
 *      interrupted-write & corrupt-data recovery (never discards corrupt raw).
 *   3. 7 rotating deduplicated local snapshots with metadata & verification.
 *   4. Versioned, non-destructive schema migrations (v0 → v1 → v2) with rollback.
 *   5. Optional async IndexedDB shadow mirror (`wisespend-idb` v2) for large
 *      ledgers approaching localStorage's ~5 MB cap (never blocks startup).
 *
 * UMD export: works as `window.WSStorage` in Electron / Capacitor WebView
 * and `require('./storage.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WSStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORE_KEY = 'wisespend-v2';
  const STAGING_KEY = 'wisespend-v2-staging';
  const PREV_KEY = 'wisespend-v2-prev';
  const SNAPSHOT_KEY = 'wisespend-backups';
  const LEGACY_KEY = 'sable-v1';
  const MAX_SNAPSHOTS = 7;
  const CURRENT_SCHEMA_VERSION = 2;
  const IDB_NAME = 'wisespend-idb';
  const IDB_VERSION = 2;

  /* ------------------------------------------------ 1. Integrity Checksum */
  function fnv1a(str) {
    const s = String(str || '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8);
  }

  function checksumObject(obj) {
    try {
      return fnv1a(JSON.stringify(obj));
    } catch (e) {
      return '';
    }
  }

  function isValidStore(value) {
    return !!value && typeof value === 'object' &&
      Array.isArray(value.accounts) &&
      Array.isArray(value.cats) &&
      Array.isArray(value.tx);
  }

  /* ------------------------------------------------ 2. Versioned Migrations */
  /**
   * Non-destructive migration pipeline from legacy/v0 → v1 → v2.
   * Keeps a deep clone before running so any exception rolls back cleanly.
   */
  function migrateStore(raw) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Cannot migrate empty or non-object store.', version: 0, migrated: false };
    }
    let snapshot;
    try {
      snapshot = JSON.parse(JSON.stringify(raw));
    } catch (e) {
      return { ok: false, error: 'Store contains non-serializable data.', version: 0, migrated: false };
    }

    const startVer = Number.isFinite(Number(snapshot.schemaVersion))
      ? Math.max(0, Math.floor(Number(snapshot.schemaVersion)))
      : (isValidStore(snapshot) ? 1 : 0);

    if (startVer > CURRENT_SCHEMA_VERSION) {
      // Newer future schema: never downgrade or strip fields!
      return { ok: true, data: snapshot, fromVersion: startVer, version: startVer, migrated: false, note: 'Newer schema preserved untouched.' };
    }

    const data = JSON.parse(JSON.stringify(snapshot));
    const steps = [];

    try {
      if (startVer < 1) {
        data.accounts = Array.isArray(data.accounts) ? data.accounts : [];
        data.cats = Array.isArray(data.cats) ? data.cats : [];
        data.tx = Array.isArray(data.tx) ? data.tx : [];
        data.prefs = (data.prefs && typeof data.prefs === 'object') ? data.prefs : {};
        steps.push('v0->v1');
      }
      if (startVer < 2) {
        ['budgets', 'goals', 'recurring', 'reminders', 'loans', 'assets', 'liabilities', 'fxRates'].forEach(k => {
          data[k] = Array.isArray(data[k]) ? data[k] : [];
        });
        data.prefs = Object.assign({ theme: 'dark', accent: 'lime', currency: 'INR', symbol: '₹', locale: 'en-IN' }, data.prefs || {});
        if (!['dark', 'light', 'system'].includes(data.prefs.theme)) data.prefs.theme = 'dark';
        data.schemaVersion = CURRENT_SCHEMA_VERSION;
        steps.push('v1->v2');
      }
      return {
        ok: true,
        data,
        fromVersion: startVer,
        version: CURRENT_SCHEMA_VERSION,
        migrated: steps.length > 0,
        steps
      };
    } catch (e) {
      // Verified rollback: return untouched snapshot
      return {
        ok: false,
        error: 'Migration failed and was rolled back cleanly: ' + String(e && e.message || e),
        rollback: snapshot,
        version: startVer,
        migrated: false
      };
    }
  }

  /* ------------------------------------------------ 3. Snapshot Helpers */
  function createSnapshotEntry(data, reason) {
    const serialized = JSON.stringify(data);
    return {
      at: new Date().toISOString(),
      reason: reason || 'auto',
      version: CURRENT_SCHEMA_VERSION,
      bytes: serialized.length,
      counts: {
        accounts: Array.isArray(data.accounts) ? data.accounts.length : 0,
        cats: Array.isArray(data.cats) ? data.cats.length : 0,
        tx: Array.isArray(data.tx) ? data.tx.length : 0
      },
      checksum: fnv1a(serialized),
      data: JSON.parse(serialized)
    };
  }

  function verifySnapshot(entry) {
    if (!entry || typeof entry !== 'object' || !isValidStore(entry.data)) {
      return { ok: false, reason: 'invalid_structure' };
    }
    if (entry.checksum) {
      const actual = checksumObject(entry.data);
      if (actual !== entry.checksum) {
        return { ok: false, reason: 'checksum_mismatch', expected: entry.checksum, actual };
      }
    }
    return {
      ok: true,
      hasChecksum: !!entry.checksum,
      counts: {
        accounts: entry.data.accounts.length,
        cats: entry.data.cats.length,
        tx: entry.data.tx.length
      }
    };
  }

  function readSnapshots(storage) {
    if (!storage) return [];
    try {
      const raw = storage.getItem(SNAPSHOT_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveSnapshot(storage, data, reason, maxCount) {
    if (!storage || !isValidStore(data)) return { ok: false, skipped: false };
    const cap = Math.max(5, Math.min(20, Math.floor(Number(maxCount) || MAX_SNAPSHOTS)));
    try {
      const entry = createSnapshotEntry(data, reason || 'auto');
      const list = readSnapshots(storage);
      // Avoid flooding snapshots when identical data is saved repeatedly
      if (list.length > 0 && list[0] && list[0].checksum === entry.checksum && reason !== 'manual') {
        return { ok: true, skipped: true, count: list.length };
      }
      list.unshift(entry);
      while (list.length > cap) list.pop();
      storage.setItem(SNAPSHOT_KEY, JSON.stringify(list));
      return { ok: true, skipped: false, count: list.length, entry };
    } catch (e) {
      // Storage quota tight: retry keeping only 5 newest snapshots
      try {
        const entry = createSnapshotEntry(data, reason || 'auto');
        const list = readSnapshots(storage).slice(0, 4);
        list.unshift(entry);
        storage.setItem(SNAPSHOT_KEY, JSON.stringify(list));
        return { ok: true, skipped: false, count: list.length, trimmed: true };
      } catch (e2) {
        return { ok: false, error: String(e2 && e2.name || e2) };
      }
    }
  }

  /* ------------------------------------------------ 4. Atomic Write & Load */
  /**
   * Two-phase commit write for localStorage:
   *   1. Serialize & stage into `wisespend-v2-staging`.
   *   2. Re-parse staging to confirm write was not truncated/corrupted.
   *   3. Preserve prior valid `wisespend-v2` into `wisespend-v2-prev`.
   *   4. Commit verified payload into `wisespend-v2` and clear staging.
   */
  function atomicWrite(storage, data, opts) {
    if (!storage) return { ok: false, error: 'Storage unavailable' };
    if (!isValidStore(data)) return { ok: false, error: 'Refusing to write invalid store structure.' };
    const o = opts || {};
    let serialized;
    try {
      serialized = JSON.stringify(data);
    } catch (e) {
      return { ok: false, error: 'Could not serialize ledger: ' + String(e && e.message || e) };
    }

    try {
      storage.setItem(STAGING_KEY, serialized);
      const check = storage.getItem(STAGING_KEY);
      if (check !== serialized) {
        throw new Error('Staged write verification mismatch');
      }
      const existing = storage.getItem(STORE_KEY);
      if (existing) {
        try {
          if (isValidStore(JSON.parse(existing))) {
            storage.setItem(PREV_KEY, existing);
          }
        } catch (ignored) {}
      }
      storage.setItem(STORE_KEY, serialized);
      try { storage.removeItem(STAGING_KEY); } catch (ignored) {}
    } catch (e) {
      return { ok: false, error: String(e && e.name || e) };
    }

    let snapResult = null;
    if (o.snapshot !== false) {
      snapResult = saveSnapshot(storage, data, o.reason || 'auto', o.maxSnapshots || MAX_SNAPSHOTS);
    }
    return { ok: true, bytes: serialized.length, checksum: fnv1a(serialized), snapshot: snapResult };
  }

  /**
   * Safe startup recovery loader:
   *   1. Try primary `wisespend-v2`.
   *   2. If corrupt/truncated, preserve raw copy safely (`wisespend-corrupt-*`).
   *   3. Try verified `wisespend-v2-staging` (interrupted write recovery).
   *   4. Try verified `wisespend-v2-prev`.
   *   5. Try newest verified snapshot from `wisespend-backups`.
   *   6. Fall back to legacy `sable-v1` if present.
   */
  function safeLoad(storage) {
    if (!storage) return { ok: false, source: 'none', data: null, note: '' };

    function tryKey(k) {
      try {
        const raw = storage.getItem(k);
        if (!raw) return { found: false, raw: null, parsed: null };
        try { return { found: true, raw, parsed: JSON.parse(raw) }; }
        catch (e) { return { found: true, raw, parsed: null, parseError: true }; }
      } catch (e) {
        return { found: false, raw: null, parsed: null };
      }
    }

    const primary = tryKey(STORE_KEY);
    if (primary.found && isValidStore(primary.parsed)) {
      const mig = migrateStore(primary.parsed);
      return {
        ok: true,
        source: 'primary',
        data: mig.ok ? mig.data : primary.parsed,
        migrated: !!(mig.ok && mig.migrated),
        note: ''
      };
    }

    // Preserve corrupt primary raw data before attempting recovery!
    if (primary.found && !isValidStore(primary.parsed)) {
      try {
        const keep = 'wisespend-corrupt-' + new Date().toISOString().replace(/[:.]/g, '-');
        if (!storage.getItem(keep)) storage.setItem(keep, primary.raw);
      } catch (e) {}
    }

    // Recover from interrupted staging write
    const staging = tryKey(STAGING_KEY);
    if (staging.found && isValidStore(staging.parsed)) {
      const mig = migrateStore(staging.parsed);
      return {
        ok: true,
        source: 'staging',
        data: mig.ok ? mig.data : staging.parsed,
        note: 'Recovered from an interrupted save automatically. Previous corrupt copy was kept safely.'
      };
    }

    // Recover from previous verified ledger
    const prev = tryKey(PREV_KEY);
    if (prev.found && isValidStore(prev.parsed)) {
      const mig = migrateStore(prev.parsed);
      return {
        ok: true,
        source: 'prev',
        data: mig.ok ? mig.data : prev.parsed,
        note: 'Recovered from your previous verified save automatically. Corrupt copy was kept safely.'
      };
    }

    // Recover from newest verified snapshot
    const snaps = readSnapshots(storage);
    for (const s of snaps) {
      const v = verifySnapshot(s);
      if (v.ok) {
        const mig = migrateStore(s.data);
        return {
          ok: true,
          source: 'snapshot',
          data: mig.ok ? mig.data : s.data,
          note: 'Recovered from verified local snapshot saved ' + new Date(s.at).toLocaleString() + '.'
        };
      }
    }

    // Legacy Sable migration fallback
    const legacy = tryKey(LEGACY_KEY);
    if (legacy.found && isValidStore(legacy.parsed)) {
      const mig = migrateStore(legacy.parsed);
      return {
        ok: true,
        source: 'legacy',
        data: mig.ok ? mig.data : legacy.parsed,
        note: 'Loaded legacy Sable ledger safely.'
      };
    }

    return {
      ok: false,
      source: primary.found ? 'corrupt' : 'empty',
      data: null,
      note: primary.found ? 'The saved ledger could not be read. A copy was kept safely on this device.' : ''
    };
  }

  /* ------------------------------------------------ 5. IndexedDB Shadow Mirror */
  function openIdb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains('ledger')) {
            db.createObjectStore('ledger', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('snapshots')) {
            db.createObjectStore('snapshots', { keyPath: 'at' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function mirrorToIndexedDB(data) {
    if (!isValidStore(data)) return { ok: false, skipped: true };
    const db = await openIdb();
    if (!db) return { ok: false, unsupported: true };
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(['ledger'], 'readwrite');
        const store = tx.objectStore('ledger');
        const serialized = JSON.stringify(data);
        store.put({
          id: STORE_KEY,
          schemaVersion: CURRENT_SCHEMA_VERSION,
          updatedAt: new Date().toISOString(),
          checksum: fnv1a(serialized),
          bytes: serialized.length,
          data
        });
        tx.oncomplete = () => { db.close(); resolve({ ok: true, bytes: serialized.length }); };
        tx.onerror = () => { db.close(); resolve({ ok: false, error: 'idb_tx_error' }); };
      } catch (e) {
        try { db.close(); } catch (ignored) {}
        resolve({ ok: false, error: String(e && e.message || e) });
      }
    });
  }

  async function readFromIndexedDB() {
    const db = await openIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(['ledger'], 'readonly');
        const req = tx.objectStore('ledger').get(STORE_KEY);
        req.onsuccess = () => { db.close(); resolve(req.result || null); };
        req.onerror = () => { db.close(); resolve(null); };
      } catch (e) {
        try { db.close(); } catch (ignored) {}
        resolve(null);
      }
    });
  }

  function storageHealth(storage, data) {
    let primaryBytes = 0;
    let snapBytes = 0;
    try { primaryBytes = (storage.getItem(STORE_KEY) || '').length; } catch (e) {}
    try { snapBytes = (storage.getItem(SNAPSHOT_KEY) || '').length; } catch (e) {}
    const totalBytes = primaryBytes + snapBytes;
    const quotaEst = 5 * 1024 * 1024;
    const pct = Math.min(100, Math.round((totalBytes / quotaEst) * 1000) / 10);
    const txCount = data && Array.isArray(data.tx) ? data.tx.length : 0;
    return {
      primaryBytes,
      snapBytes,
      totalBytes,
      quotaEstimateBytes: quotaEst,
      usagePct: pct,
      txCount,
      idbAvailable: typeof indexedDB !== 'undefined',
      recommendIndexedDB: txCount >= 2500 || pct >= 55
    };
  }

  return {
    STORE_KEY,
    STAGING_KEY,
    PREV_KEY,
    SNAPSHOT_KEY,
    MAX_SNAPSHOTS,
    CURRENT_SCHEMA_VERSION,
    fnv1a,
    checksumObject,
    isValidStore,
    migrateStore,
    createSnapshotEntry,
    verifySnapshot,
    readSnapshots,
    saveSnapshot,
    atomicWrite,
    safeLoad,
    mirrorToIndexedDB,
    readFromIndexedDB,
    storageHealth
  };
});
