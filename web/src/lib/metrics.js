import { mil, ms, pct, usd } from './format.js';

export const METRICS = {
  err: { label: 'Error rate', sub: 'Failed requests ÷ all requests', mode: 'line', f: (v) => pct(v), yf: (v) => `${+(v * 100).toFixed(2)}%`, at: (d) => d.errorRate },
  bud: { label: 'Budget used', sub: 'Cumulative error rate ÷ error budget. At 100% the budget is gone.', mode: 'line', ref: 1, f: (v) => `${(v * 100).toFixed(0)}%`, yf: (v) => `${(v * 100).toFixed(0)}%` },
  p95: { label: 'p95 latency', sub: 'Request-weighted average of each day’s p95', mode: 'line', f: ms, yf: (v) => `${Math.round(v)}`, at: (d) => d.p95 },
  req: { label: 'Traffic', sub: 'Requests per day, stacked by service', mode: 'stack', f: mil, yf: mil, at: (d) => d.requests },
  cost: { label: 'Spend', sub: 'Daily cost, stacked. Gaps are days with invalid cost, not $0.', mode: 'stack', f: (v) => usd(v, 2), yf: (v) => `$${Math.round(v)}`, at: (d) => d.cost },
};

export function buildSeries(services, metric, colorIndex) {
  return services.map((s) => {
    let vals;
    if (metric === 'bud') {
      let e = 0;
      let q = 0;
      vals = s.daily.map((d) => {
        if (d.requests != null) { e += d.errors; q += d.requests; }
        return q ? e / q / s.budget : null;
      });
    } else vals = s.daily.map(METRICS[metric].at);
    return { name: s.service, vals, sev: s.status, idx: colorIndex[s.service] ?? 0 };
  });
}
