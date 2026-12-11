import { useEffect, useRef, useState } from 'react';
import { change, mil, ms, pct, signed, usd } from '../lib/format.js';
import { METRICS } from '../lib/metrics.js';

function useTween(value) {
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (value == null) { setV(value); return undefined; }
    const a = from.current ?? 0;
    const t0 = performance.now();
    let raf;
    const tick = (t) => {
      const p = Math.min((t - t0) / 700, 1);
      const e = 1 - (1 - p) ** 3;
      setV(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return v;
}

function Spark({ vals, tone }) {
  const v = vals.filter((x) => x != null);
  if (v.length < 2) return <svg className="spark" />;
  const W = 160; const H = 28; const mx = Math.max(...v); const mn = Math.min(...v);
  const X = (i) => (i / (vals.length - 1)) * W;
  const Y = (x) => H - 3 - ((x - mn) / (mx - mn || 1)) * (H - 8);
  const segs = []; let cur = [];
  vals.forEach((x, i) => { if (x == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([X(i), Y(x)]); });
  if (cur.length) segs.push(cur);
  const line = (sg) => sg.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {segs.map((sg, i) => (
        <g key={i}>
          <path className="fi" style={{ '--d': '.5s' }} d={`${line(sg)}L${sg[sg.length - 1][0]} ${H}L${sg[0][0]} ${H}Z`} fill={tone} fillOpacity=".12" />
          <path className="ln" style={{ '--d': '.1s' }} pathLength="1" d={line(sg)} fill="none" stroke={tone} strokeWidth="1.7" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </svg>
  );
}

function Tab({ k, on, onClick, label, value, fmt, sub, subTone, spark, sparkTone }) {
  const shown = useTween(value);
  return (
    <button className={`tab ${on ? 'on' : ''}`} onClick={onClick} role="tab" aria-selected={on}>
      <span className="lbl">{label}</span>
      <span className="v num">{shown == null ? '–' : fmt(shown)}</span>
      <small className={subTone}>{sub}</small>
      {spark && <Spark vals={spark} tone={sparkTone} />}
    </button>
  );
}

export default function KpiStrip({ data, metric, setMetric }) {
  const { kpis, daily, summary } = data;
  const { total, recent, prior, windowDays, days } = kpis;
  const vs = windowDays ? `vs prior ${windowDays}d` : '';
  const d = (cur, prev, bad = true) => {
    const c = change(cur, prev);
    return { text: c == null ? 'no comparison' : `${signed(c)} ${vs}`, tone: c == null ? 'fl' : bad ? (c > 0.05 ? 'up' : c < -0.05 ? 'dn' : 'fl') : 'fl' };
  };
  const e = d(recent?.errorRate, prior?.errorRate);
  const l = d(recent?.p95, prior?.p95);
  const t = d(recent?.requests, prior?.requests, false);
  const c = d(recent?.cost, prior?.cost);
  const over = summary.overBudget;
  const perDay = total.requests / Math.max(days, 1);
  const spark = (key) => daily.map((x) => x[key === 'errorRate' ? 'errorRate' : key]);

  return (
    <section className="strip card in" style={{ '--i': 2 }} role="tablist" aria-label="Metric">
      <Tab k="err" on={metric === 'err'} onClick={() => setMetric('err')} label="Error rate" value={total.errorRate} fmt={(v) => pct(v)} sub={e.text} subTone={e.tone} spark={spark('errorRate')} sparkTone={e.tone === 'up' ? 'var(--crit)' : 'var(--acc)'} />
      <Tab k="bud" on={metric === 'bud'} onClick={() => setMetric('bud')} label="Budget used" value={over.length} fmt={(v) => `${Math.round(v)} over`} sub={over.length ? over.join(', ') : 'all inside budget'} subTone={over.length ? 'up' : 'dn'} />
      <Tab k="p95" on={metric === 'p95'} onClick={() => setMetric('p95')} label="p95 latency" value={total.p95} fmt={ms} sub={l.text} subTone={l.tone} spark={spark('p95')} sparkTone={l.tone === 'up' ? 'var(--crit)' : 'var(--acc)'} />
      <Tab k="req" on={metric === 'req'} onClick={() => setMetric('req')} label="Traffic" value={perDay} fmt={(v) => `${mil(v)}/day`} sub={t.text} subTone="fl" spark={spark('requests')} sparkTone="var(--acc)" />
      <Tab k="cost" on={metric === 'cost'} onClick={() => setMetric('cost')} label="Spend" value={total.cost} fmt={(v) => usd(v)} sub={`${c.text}${total.costPer1k ? ` · ${usd(total.costPer1k, 3)}/1k` : ''}`} subTone={c.tone} spark={spark('cost')} sparkTone={c.tone === 'up' ? 'var(--crit)' : 'var(--acc)'} />
    </section>
  );
}
