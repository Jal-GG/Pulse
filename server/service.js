// The whole "API" as plain functions: no Express, no Node-only imports. The server wraps it in HTTP,
// and the static GitHub Pages build calls it directly in the browser.
import { cleanRows } from './clean.js';
import { overview, SLO_TARGETS } from './metrics.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function createService(raw) {
  const { rows, issues, stats } = cleanRows(raw);
  const allDates = [...new Set(rows.map((r) => r.date))].sort();
  const meta = {
    minDate: allDates[0],
    maxDate: allDates[allDates.length - 1],
    sloTargets: SLO_TARGETS,
    services: [...new Map(rows.map((r) => [r.service, r.region])).entries()].map(([name, region]) => ({ name, region })),
    quality: { issues, ...stats },
  };

  // query: { services, from, to, q, slo } as strings. Returns { status, body }.
  function getOverview(query = {}) {
    const { services, from, to, q, slo } = query;
    for (const [k, v] of [['from', from], ['to', to]]) {
      if (v && !ISO.test(v)) return { status: 400, body: { error: `${k} must be YYYY-MM-DD` } };
    }
    const target = slo === undefined ? 99 : Number(slo);
    if (!(target >= 90 && target < 100)) return { status: 400, body: { error: 'slo must be between 90 and 99.99' } };

    const set = services ? new Set(String(services).split(',').filter(Boolean)) : null;
    const text = q ? String(q).trim().toLowerCase() : '';
    const dates = allDates.filter((d) => (!from || d >= from) && (!to || d <= to));
    const inRange = new Set(dates);
    const filtered = rows.filter(
      (r) => inRange.has(r.date) && (!set || set.has(r.service)) && (!text || r.service.includes(text) || (r.region ?? '').includes(text)),
    );
    return { status: 200, body: overview(filtered, { slo: target, dates }) };
  }

  return { meta, getOverview };
}
