// Turns raw service-usage rows into trustworthy rows + a report of what was fixed.
// Rule: never silently guess. Fix only when unambiguous, otherwise null the field or quarantine the row.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function cleanRows(raw) {
  const issues = []; // { type, severity, message, rows: [{date, service}] }
  const note = (type, message, row, extra = {}) => {
    let issue = issues.find((i) => i.type === type);
    if (!issue) {
      issue = { type, message, count: 0, examples: [] };
      issues.push(issue);
    }
    issue.count += 1;
    if (issue.examples.length < 5) issue.examples.push({ date: row.date, service: row.service, ...extra });
  };

  // 1. normalize + validate each row
  const staged = [];
  for (const r of raw) {
    const original = String(r.service ?? '');
    const service = original.trim().toLowerCase();
    const row = {
      date: r.date,
      service,
      region: r.region ?? null,
      requests: r.requests,
      errors: r.errors,
      p95_ms: r.p95_ms,
      cost_usd: r.cost_usd,
      _renamed: original !== service,
    };
    if (!DATE_RE.test(String(row.date)) || Number.isNaN(Date.parse(row.date)) || !service) {
      note('invalid_row', 'Dropped rows with bad date or missing service', row);
      continue;
    }
    if (!isNum(row.requests) || row.requests <= 0 || !isNum(row.errors) || row.errors < 0 || row.errors > row.requests) {
      note('invalid_row', 'Dropped rows with impossible requests/errors', row);
      continue;
    }
    if (row._renamed) note('service_name_case', 'Normalized service names (case/whitespace)', row, { from: original });
    if (!isNum(row.p95_ms) || row.p95_ms <= 0) {
      if (row.p95_ms == null) note('missing_p95', 'p95 latency missing; left blank, excluded from latency averages', row);
      else note('invalid_p95', 'p95 latency invalid; left blank', row);
      row.p95_ms = null;
    }
    if (!isNum(row.cost_usd) || row.cost_usd < 0) {
      note('invalid_cost', 'Cost was negative/missing; left blank, excluded from cost totals (totals are a lower bound)', row, { value: r.cost_usd });
      row.cost_usd = null;
    }
    staged.push(row);
  }

  // 2. de-duplicate on (date, service)
  const byKey = new Map();
  const quarantined = [];
  for (const row of staged) {
    const key = `${row.date}|${row.service}`;
    const prev = byKey.get(key);
    if (!prev) { byKey.set(key, row); continue; }
    const same = ['requests', 'errors', 'p95_ms', 'cost_usd', 'region'].every((k) => prev[k] === row[k]);
    if (same) {
      note('exact_duplicate', 'Removed exact duplicate rows', row);
    } else {
      // Conflict. The renamed row is the suspect one (e.g. "Payments-API" colliding with "payments-api").
      const suspect = row._renamed && !prev._renamed ? row : prev._renamed && !row._renamed ? prev : row;
      const keep = suspect === row ? prev : row;
      byKey.set(key, keep);
      quarantined.push(suspect);
    }
  }

  let rows = [...byKey.values()].map(({ _renamed, ...rest }) => rest);
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));

  // 3. gaps: services x dates with no row
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  const services = [...new Set(rows.map((r) => r.service))].sort();
  const have = new Set(rows.map((r) => `${r.date}|${r.service}`));
  const gaps = [];
  for (const d of dates) for (const s of services) if (!have.has(`${d}|${s}`)) gaps.push({ date: d, service: s });

  // Explain quarantined rows: which service missing that day has the most similar volume?
  for (const q of quarantined) {
    const missing = gaps.filter((g) => g.date === q.date).map((g) => g.service);
    let guess = null;
    let best = Infinity;
    for (const s of missing) {
      const vols = rows.filter((r) => r.service === s).map((r) => r.requests).sort((a, b) => a - b);
      const med = vols[Math.floor(vols.length / 2)];
      const dist = Math.abs(Math.log(q.requests / med));
      if (dist < best) { best = dist; guess = s; }
    }
    note('conflicting_duplicate', 'Quarantined conflicting rows (same service+date, different numbers); not used in any metric', q, {
      likelyActuallyService: best < 0.25 ? guess : null,
    });
  }

  const gapIssue = gaps.length
    ? { type: 'missing_days', message: 'Service/day combinations with no data (shown as gaps, not zeros)', count: gaps.length, examples: gaps.slice(0, 5) }
    : null;
  if (gapIssue) issues.push(gapIssue);

  const order = ['conflicting_duplicate', 'exact_duplicate', 'service_name_case', 'invalid_cost', 'missing_p95', 'invalid_p95', 'invalid_row', 'missing_days'];
  issues.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));

  return { rows, issues, gaps, stats: { rawRows: raw.length, cleanRows: rows.length } };
}
