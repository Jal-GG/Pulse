// Pure aggregation + trend detection over clean rows. No I/O, so it is easy to test.

export const sum = (xs) => xs.reduce((a, b) => a + b, 0);

export function aggregate(rows) {
  const requests = sum(rows.map((r) => r.requests));
  const errors = sum(rows.map((r) => r.errors));
  const lat = rows.filter((r) => r.p95_ms != null);
  const latReq = sum(lat.map((r) => r.requests));
  const costRows = rows.filter((r) => r.cost_usd != null);
  const cost = sum(costRows.map((r) => r.cost_usd));
  const costReq = sum(costRows.map((r) => r.requests));
  return {
    requests,
    errors,
    errorRate: requests ? errors / requests : null,
    // Request-weighted mean of daily p95: an approximation, a true p95 can't be rebuilt from daily p95s.
    p95: latReq ? sum(lat.map((r) => r.p95_ms * r.requests)) / latReq : null,
    cost,
    costPer1k: costReq ? (cost / costReq) * 1000 : null,
    costMissingDays: rows.length - costRows.length,
  };
}

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Compare the last N days of the selected range with the N before. N = 7 normally: a full week cancels the
// weekday/weekend traffic swing. Shorter ranges split in half. Fewer than 4 days: no comparison.
export function windows(rows) {
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  if (dates.length < 4) return null;
  const end = dates[dates.length - 1];
  const span = dates.length < 14 ? Math.floor(dates.length / 2) : 7;
  const curFrom = addDays(end, -(span - 1));
  const prevFrom = addDays(curFrom, -span);
  return {
    span,
    cur: rows.filter((r) => r.date >= curFrom),
    prev: rows.filter((r) => r.date >= prevFrom && r.date < curFrom),
    curFrom,
    prevFrom,
    end,
  };
}

const rel = (cur, prev) => (prev ? (cur - prev) / prev : null);

export function detectTrends(service, rows) {
  const w = windows(rows);
  if (!w || !w.prev.length || !w.cur.length) return [];
  const cur = aggregate(w.cur);
  const prev = aggregate(w.prev);
  const out = [];

  if (cur.errorRate != null && prev.errorRate != null) {
    const abs = cur.errorRate - prev.errorRate;
    const change = rel(cur.errorRate, prev.errorRate);
    if (change >= 0.5 && abs >= 0.005) {
      const daily = [...w.cur, ...w.prev].sort((a, b) => a.date.localeCompare(b.date));
      let since = null; // walk back from the end while the daily rate stays above 1.5x the baseline
      for (let i = daily.length - 1; i >= 0; i--) {
        if (daily[i].errors / daily[i].requests > prev.errorRate * 1.5) since = daily[i].date;
        else break;
      }
      out.push({
        metric: 'errorRate',
        severity: cur.errorRate >= 0.02 || change >= 1 ? 'critical' : 'warning',
        prev: prev.errorRate,
        cur: cur.errorRate,
        change,
        since,
      });
    }
  }
  if (cur.p95 != null && prev.p95 != null) {
    const change = rel(cur.p95, prev.p95);
    if (change >= 0.3 && cur.p95 - prev.p95 >= 50) {
      out.push({ metric: 'p95', severity: change >= 1 ? 'critical' : 'warning', prev: prev.p95, cur: cur.p95, change });
    }
  }
  if (cur.costPer1k != null && prev.costPer1k != null) {
    const change = rel(cur.costPer1k, prev.costPer1k);
    if (change >= 0.25) out.push({ metric: 'costPer1k', severity: 'warning', prev: prev.costPer1k, cur: cur.costPer1k, change });
  }
  return out;
}

export const SLO_TARGETS = [99, 99.5, 99.9];
export const errorBudget = (slo) => 1 - slo / 100;

// Burn rate: how many times faster than "sustainable" the error budget is being spent.
// 1.0 = exactly on budget, 2.0 = budget gone in half the period.
export function analyseService(name, own, dates, slo) {
  const budget = errorBudget(slo);
  const byDate = new Map(own.map((r) => [r.date, r]));
  const daily = dates.map((date) => {
    const r = byDate.get(date);
    return r
      ? { date, requests: r.requests, errors: r.errors, errorRate: r.errors / r.requests, p95: r.p95_ms, cost: r.cost_usd }
      : { date, requests: null, errors: null, errorRate: null, p95: null, cost: null }; // a gap, never a zero
  });
  const w = windows(own);
  const total = aggregate(own);
  const recent = w ? aggregate(w.cur) : null;
  const prior = w ? aggregate(w.prev) : null;
  const findings = detectTrends(name, own);

  const burn = Math.round(((recent?.errorRate ?? total.errorRate) / budget) * 1e6) / 1e6; // rounded: 1-0.99 is not exactly 0.01
  if (burn >= 1) findings.unshift({ metric: 'burn', severity: burn >= 2 ? 'critical' : 'warning', cur: burn, errorRate: recent?.errorRate ?? total.errorRate, budget });

  const status = findings.some((f) => f.severity === 'critical') ? 'critical' : findings.length ? 'warning' : 'ok';
  return {
    service: name,
    region: own[own.length - 1]?.region ?? null,
    ...total,
    recent,
    prior,
    budget,
    budgetUsed: total.errorRate == null ? null : Math.round((total.errorRate / budget) * 1e6) / 1e6,
    burn,
    status,
    findings,
    daily,
  };
}

export function overview(rows, { slo = 99, dates } = {}) {
  const allDates = dates ?? [...new Set(rows.map((r) => r.date))].sort();
  const names = [...new Set(rows.map((r) => r.service))].sort();
  const rank = { critical: 0, warning: 1, ok: 2 };
  const services = names
    .map((n) => analyseService(n, rows.filter((r) => r.service === n), allDates, slo))
    .sort((a, b) => rank[a.status] - rank[b.status] || b.burn - a.burn);

  const w = windows(rows);
  const daily = allDates.map((date) => ({ date, ...aggregate(rows.filter((r) => r.date === date)) }));
  const names_ = (pred) => services.filter(pred).map((s) => s.service);

  return {
    slo,
    budget: errorBudget(slo),
    dates: allDates,
    kpis: {
      total: aggregate(rows),
      recent: w ? aggregate(w.cur) : null,
      prior: w ? aggregate(w.prev) : null,
      windowDays: w?.span ?? 0,
      windowFrom: w?.curFrom ?? null,
      windowTo: w?.end ?? null,
      days: allDates.length,
    },
    summary: {
      count: services.length,
      critical: names_((s) => s.status === 'critical'),
      warning: names_((s) => s.status === 'warning'),
      overBudget: names_((s) => s.budgetUsed >= 1),
    },
    services,
    daily,
  };
}
