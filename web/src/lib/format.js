export const pct = (v, d = 2) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`);
export const ms = (v) => (v == null ? '–' : `${Math.round(v).toLocaleString('en-US')} ms`);
export const usd = (v, d = 0) => (v == null ? '–' : `$${v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`);
export const mil = (v) => (v == null ? '–' : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : `${Math.round(v)}`);
export const fmtDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
export const change = (cur, prev) => (cur == null || !prev ? null : (cur - prev) / prev);
export const signed = (c) => (c == null ? '–' : `${c >= 0 ? '▲' : '▼'} ${Math.abs(c * 100).toFixed(0)}%`);

// Findings arrive from the API as structured data. Text is built here, so it always matches the current filters.
export function findingText(f) {
  switch (f.metric) {
    case 'burn':
      return { title: `Burning error budget ${f.cur.toFixed(1)}× too fast`, detail: `${pct(f.errorRate)} errors recently against a ${pct(f.budget, 1)} budget.` };
    case 'errorRate':
      return {
        title: `Error rate ${pct(f.prev)} → ${pct(f.cur)} (${(f.cur / f.prev).toFixed(1)}×)`,
        detail: f.since ? `Elevated since ${fmtDate(f.since)}.` : 'Rising versus the prior period.',
      };
    case 'p95':
      return { title: `p95 latency ${ms(f.prev)} → ${ms(f.cur)}`, detail: `${signed(f.change)} versus the prior period.` };
    case 'costPer1k':
      return { title: `Cost per 1k requests ${usd(f.prev, 3)} → ${usd(f.cur, 3)}`, detail: 'Spend is rising faster than traffic.' };
    default:
      return { title: f.metric, detail: '' };
  }
}
