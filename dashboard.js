/* ============================================================================
 * WiseSpend 3.0 — Dashboard Customization Engine
 *
 * Pure, offline, deterministic helpers for reordering/hiding dashboard
 * sections, choosing default chart ranges & analytics periods, customizing
 * visible KPIs, and selecting preferred chart styles.
 *
 * Stored safely inside `S.prefs.dashboardConfig` as a validated JSON string so
 * existing `wisespend-v2` backups, Calc.mergeStores(), and older builds stay
 * 100% backward-compatible with zero schema migration.
 *
 * UMD export: works as `window.DashboardConfig` in Electron / Capacitor WebView
 * and `require('./dashboard.js')` in Node tests.
 * ==========================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DashboardConfig = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SECTION_META = [
    { id: 'kpis', label: 'Monthly KPI strip', desc: 'Income, spent, net saved, savings rate' },
    { id: 'accounts', label: 'Accounts overview', desc: 'Balances strip for all accounts' },
    { id: 'cashflow', label: 'Cash flow chart', desc: 'Income vs. expense trend graph' },
    { id: 'spending', label: 'Top spending', desc: 'Monthly donut & category bars' },
    { id: 'activity', label: 'Recent activity & plan', desc: 'Latest transactions, budget, goal & due bill' }
  ];
  const SECTION_IDS = SECTION_META.map(s => s.id);

  const KPI_META = [
    { id: 'income', label: 'Income' },
    { id: 'expense', label: 'Spent' },
    { id: 'net', label: 'Net saved' },
    { id: 'rate', label: 'Savings rate' }
  ];
  const KPI_IDS = KPI_META.map(k => k.id);

  const VALID_MONTHS = [3, 6, 12];
  const VALID_PERIODS = ['week', 'month', 'quarter', 'year'];
  const VALID_CHARTS = ['area', 'bar'];

  function getDefaults() {
    return {
      order: SECTION_IDS.slice(),
      hidden: [],
      visibleKpis: KPI_IDS.slice(),
      chartMonths: 6,
      defaultPeriod: 'month',
      preferredChart: 'area'
    };
  }

  function normalizeConfig(raw) {
    const def = getDefaults();
    let obj = raw;
    if (typeof raw === 'string') {
      try { obj = JSON.parse(raw); } catch (e) { return def; }
    }
    if (!obj || typeof obj !== 'object') return def;

    const order = [];
    const seen = new Set();
    if (Array.isArray(obj.order)) {
      obj.order.forEach(id => {
        if (SECTION_IDS.includes(id) && !seen.has(id)) {
          seen.add(id);
          order.push(id);
        }
      });
    }
    SECTION_IDS.forEach(id => {
      if (!seen.has(id)) order.push(id);
    });

    const hidden = Array.isArray(obj.hidden)
      ? Array.from(new Set(obj.hidden.filter(id => SECTION_IDS.includes(id))))
      : [];

    const visibleKpis = Array.isArray(obj.visibleKpis)
      ? Array.from(new Set(obj.visibleKpis.filter(id => KPI_IDS.includes(id))))
      : def.visibleKpis.slice();

    const cm = Number(obj.chartMonths);
    const chartMonths = VALID_MONTHS.includes(cm) ? cm : def.chartMonths;
    const defaultPeriod = VALID_PERIODS.includes(obj.defaultPeriod) ? obj.defaultPeriod : def.defaultPeriod;
    const preferredChart = VALID_CHARTS.includes(obj.preferredChart) ? obj.preferredChart : def.preferredChart;

    return { order, hidden, visibleKpis, chartMonths, defaultPeriod, preferredChart };
  }

  function moveSection(cfg, id, direction) {
    const cur = normalizeConfig(cfg);
    const idx = cur.order.indexOf(id);
    if (idx < 0) return cur;
    const target = idx + (direction < 0 ? -1 : 1);
    if (target < 0 || target >= cur.order.length) return cur;
    const nextOrder = cur.order.slice();
    const tmp = nextOrder[idx];
    nextOrder[idx] = nextOrder[target];
    nextOrder[target] = tmp;
    return { ...cur, order: nextOrder };
  }

  function toggleSection(cfg, id) {
    const cur = normalizeConfig(cfg);
    if (!SECTION_IDS.includes(id)) return cur;
    const isHidden = cur.hidden.includes(id);
    const nextHidden = isHidden
      ? cur.hidden.filter(x => x !== id)
      : [...cur.hidden, id];
    return { ...cur, hidden: nextHidden };
  }

  function toggleKpi(cfg, id) {
    const cur = normalizeConfig(cfg);
    if (!KPI_IDS.includes(id)) return cur;
    const has = cur.visibleKpis.includes(id);
    const next = has
      ? cur.visibleKpis.filter(x => x !== id)
      : KPI_IDS.filter(k => k === id || cur.visibleKpis.includes(k));
    return { ...cur, visibleKpis: next };
  }

  function serialize(cfg) {
    return JSON.stringify(normalizeConfig(cfg));
  }

  function parse(raw) {
    return normalizeConfig(raw);
  }

  return {
    SECTION_META,
    KPI_META,
    VALID_MONTHS,
    VALID_PERIODS,
    VALID_CHARTS,
    getDefaults,
    normalizeConfig,
    moveSection,
    toggleSection,
    toggleKpi,
    serialize,
    parse
  };
});
