import { Button } from '@mantine/core';
import { findingText, fmtDate } from '../lib/format.js';

// The sentence is generated from the data in view, so it changes with every filter.
export default function Headline({ data, onOpen }) {
  const { summary, services, kpis, dates } = data;
  const byName = Object.fromEntries(services.map((s) => [s.service, s]));
  const { critical, warning, overBudget, count } = summary;
  const range = `${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}`;
  const pctB = `${(data.budget * 100).toFixed(data.budget < 0.01 ? 1 : 0)}%`;
  let h; let p; let focus = null;
  const cmp = kpis.windowDays ? `last ${kpis.windowDays} days vs the ${kpis.windowDays} before` : null;

  if (critical.length) {
    const s = byName[critical[0]];
    focus = s.service;
    const burn = s.findings.find((f) => f.metric === 'burn');
    h = <><b className="crit">{s.service}</b> {burn ? `is burning its error budget ${burn.cur.toFixed(1)}× too fast` : 'needs attention'}{critical.length > 1 ? ` and ${critical.length - 1} more ${critical.length > 2 ? 'need' : 'needs'} action` : ''}.</>;
    const extra = s.findings.filter((f) => f.metric !== 'burn').slice(0, 2).map((f) => findingText(f).title);
    const rest = count - critical.length;
    const fine = rest - warning.length;
    const parts = [];
    if (warning.length) parts.push(`${warning.length} to watch`);
    if (fine > 0) parts.push(`${fine} ${warning.length ? 'steady' : fine === 1 ? 'other service is steady' : 'other services are steady'}`);
    p = `${extra.length ? `${extra.join('. ')}. ` : ''}${parts.length ? `${parts.join(', ')}.`.replace(/^./, (c) => c.toUpperCase()) : ''}`;
  } else if (warning.length) {
    focus = warning[0];
    h = <>Nothing is on fire. <b className="warn">{warning.join(', ')}</b> {warning.length > 1 ? 'are' : 'is'} worth watching.</>;
    p = `${warning.length === 1 ? findingText(byName[warning[0]].findings[0]).title + '. ' : ''}Everything else is inside its ${pctB} error budget.`;
  } else if (count === 1) {
    h = <><u><b>{services[0].service}</b> is healthy.</u></>;
    p = `Inside its ${pctB} error budget with no worsening trend over ${range}.`;
  } else {
    h = <><u>All {count} services are healthy.</u></>;
    p = `Every service is inside its ${pctB} error budget with no worsening trend.`;
  }
  let next = null;
  if (critical.length) {
    const s = byName[critical[0]];
    const e = s.findings.find((f) => f.metric === 'errorRate');
    const l = s.findings.find((f) => f.metric === 'p95');
    if (e && l) next = `Errors${e.since ? ` (since ${fmtDate(e.since)})` : ''} and latency rose together. Check recent deploys and dependencies of ${s.service} first.`;
    else if (e) next = `Errors${e.since ? ` have been elevated since ${fmtDate(e.since)}` : ' are rising'}. Look at what changed in ${s.service} around then.`;
    else if (l) next = `Latency is up while errors are not. Look for slow dependencies or load on ${s.service}.`;
    else next = `Open ${s.service} below to see its daily error bar and what changed.`;
  } else if (warning.length) next = `Open ${warning[0]} below to see how close it is to its budget.`;
  if (overBudget.length && !critical.length) p += ` ${overBudget.join(', ')} used more than its budget over this range.`;

  return (
    <section className="head in" style={{ '--i': 1 }}>
      <div>
        <div className="lbl" style={{ marginBottom: 10 }}>{range} · {count} {count === 1 ? 'service' : 'services'} · target {data.slo}% success{cmp ? ` · trend: ${cmp}` : ''}</div>
        <span className={`chip ${critical.length ? 'bad' : warning.length ? 'mid' : 'good'}`}><span className="dot" />{critical.length ? 'Action needed' : warning.length ? 'Worth watching' : 'All clear'}</span>
        <h1>{h}</h1>
        <p>{p}</p>
        {next && <div className="next"><b>Where to look</b><span>{next}</span></div>}
      </div>
      {focus && <Button size="md" onClick={() => onOpen(focus)}>Open {focus} →</Button>}
    </section>
  );
}
