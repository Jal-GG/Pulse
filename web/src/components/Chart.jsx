import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fmtDate } from '../lib/format.js';

const niceStep = (max) => {
  const raw = (max || 1) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};
const col = (s) => `var(--c${s.idx % 8})`;
const statusCol = (s) => (s.sev === 'critical' ? 'var(--crit)' : 'var(--warn)');

// series: [{name, vals[], sev, idx}] aligned to dates; null = gap. Drawn at real pixel width, so text never scales.
export default function Chart({ series, dates, mode = 'line', f, yf, refLine, flag = false, label = false, height, highlight = null, single = false, color = null, colorBy = 'status' }) {
  const box = useRef(null);
  const uid = useId().replace(/:/g, '');
  const [W, setW] = useState(0);
  const [hov, setHov] = useState(null);
  const [near, setNear] = useState(null);

  useLayoutEffect(() => {
    const el = box.current;
    const set = () => setW(Math.round(el.clientWidth));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const w = W || 640;
  const narrow = w < 560;
  const H = height ?? (narrow ? 236 : w < 900 ? 288 : 324);
  const n = dates.length;
  const P = { l: narrow ? 42 : 50, r: label && !narrow ? 112 : 16, t: 14, b: 28 };
  const iw = Math.max(w - P.l - P.r, 10);
  const ih = H - P.t - P.b;

  const g = useMemo(() => {
    const X = (i) => P.l + (i / Math.max(n - 1, 1)) * iw;
    let cum = null;
    let top;
    if (mode === 'stack') {
      cum = Array.from({ length: n }, (_, i) => series.reduce((t, s) => t + (s.vals[i] || 0), 0));
      top = Math.max(...cum, 0);
    } else top = Math.max(refLine || 0, ...series.flatMap((s) => s.vals.filter((v) => v != null)), 0);
    const step = niceStep(top * 1.05);
    const max = step * Math.max(1, Math.ceil((top * 1.05) / step));
    const Y = (v) => P.t + ih - (v / max) * ih;
    const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, k) => k * step);
    return { X, Y, ticks, cum };
  }, [series, mode, n, refLine, iw, ih, P.l, P.t]);
  const { X, Y, ticks, cum } = g;

  const lines = useMemo(() => series.map((s) => {
    let d = '';
    let on = false;
    s.vals.forEach((v, i) => {
      if (v == null) { on = false; return; }
      d += `${on ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`;
      on = true;
    });
    return d;
  }), [series, X, Y]);

  const stacks = useMemo(() => {
    if (mode !== 'stack') return [];
    let low = Array(n).fill(0);
    const lows = [];
    const out = series.map((s) => {
      const up = low.map((l, i) => l + (s.vals[i] || 0));
      const d = up.map((u, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(u).toFixed(1)}`).join('')
        + low.map((_, i) => `L${X(n - 1 - i).toFixed(1)} ${Y(low[n - 1 - i]).toFixed(1)}`).join('') + 'Z';
      lows.push(low);
      low = up;
      return { d, up };
    });
    return out.map((o, k) => ({ ...o, low: lows[k] }));
  }, [mode, series, n, X, Y]);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const i = Math.max(0, Math.min(n - 1, Math.round(((x - P.l) / iw) * (n - 1))));
    setHov(i);
    let best = null;
    if (mode === 'stack') {
      stacks.forEach((s, k) => { if (y <= Y(s.low[i]) && y >= Y(s.up[i])) best = series[k].name; });
    } else if (!single) {
      let bd = 30;
      series.forEach((s) => { if (s.vals[i] != null && Math.abs(Y(s.vals[i]) - y) < bd) { bd = Math.abs(Y(s.vals[i]) - y); best = s.name; } });
    }
    setNear(best);
  };
  const leave = () => { setHov(null); setNear(null); };

  const eff = highlight ?? near;
  // When many series are flagged, colouring them all red tells you nothing: fall back to per-service colours,
  // emphasise only the three highest and label only those, spacing the labels so they never overlap.
  const lastIdx = (sr) => { for (let i = sr.vals.length - 1; i >= 0; i--) if (sr.vals[i] != null) return i; return -1; };
  const flaggedAll = !single && flag && mode === 'line' ? series.map((sr, k) => ({ sr, k, i: lastIdx(sr) })).filter((c) => c.sr.sev !== 'ok' && c.i >= 0) : [];
  const top = [...flaggedAll].sort((a, b) => b.sr.vals[b.i] - a.sr.vals[a.i]).slice(0, 3);
  const emph = new Set(top.map((c) => c.sr.name));
  const byStatus = colorBy === 'status' && !single && flaggedAll.length <= 3;
  const labelled = (narrow ? top.slice(0, 1) : top).map((c) => ({ ...c, y: Y(c.sr.vals[c.i]) })).sort((a, b) => a.y - b.y);
  let prevY = -Infinity;
  labelled.forEach((c) => { c.ly = Math.max(c.y, prevY + 16); prevY = c.ly; });
  let nextY = P.t + ih + 4;
  for (let i = labelled.length - 1; i >= 0; i--) { labelled[i].ly = Math.min(labelled[i].ly, nextY); nextY = labelled[i].ly - 16; }
  const worst = top[0]?.sr.sev === 'critical' ? top[0].sr.name : null;
  const target = Math.max(1, Math.floor(iw / 72));
  const step = Math.max(1, Math.ceil(n / target));
  const order = [...series.keys()].sort((a, b) => (series[a].sev === 'ok' ? 0 : 1) - (series[b].sev === 'ok' ? 0 : 1));

  // tooltip rows: hovered series first, then biggest values
  let rows = [];
  if (hov != null) {
    rows = series.filter((s) => s.vals[hov] != null).sort((a, b) => (b.name === eff) - (a.name === eff) || b.vals[hov] - a.vals[hov]);
  }
  const shown = rows.slice(0, 5);
  const more = rows.length - shown.length;
  const hx = hov != null ? X(hov) : 0;
  const flip = hx > w * 0.58;

  return (
    <div className="ch" ref={box} style={{ height: H }}>
      {W > 0 && (
        <svg width={w} height={H} className={eff != null ? 'hi' : ''} onMouseMove={onMove} onMouseLeave={leave} role="img" aria-label="Time series chart" style={{ display: 'block', overflow: 'visible' }}>
          <defs>
            {series.map((s, k) => (
              <linearGradient key={s.name} id={`g${k}-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color || (byStatus && s.sev !== 'ok' ? statusCol(s) : col(s))} stopOpacity=".3" />
                <stop offset="1" stopColor={color || (byStatus && s.sev !== 'ok' ? statusCol(s) : col(s))} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          <g className="gridl">
            {ticks.map((v) => (
              <g key={v}>
                <line x1={P.l} x2={w - P.r} y1={Y(v)} y2={Y(v)} stroke="var(--grid)" />
                <text x={P.l - 10} y={Y(v) + 4} textAnchor="end" fill="var(--ink3)" fontSize="11" fontFamily="var(--mono)">{yf(v)}</text>
              </g>
            ))}
            {dates.map((d, i) => i % step === 0 && (
              <text key={d} x={X(i)} y={H - 8} textAnchor="middle" fill="var(--ink3)" fontSize="11">{fmtDate(d)}</text>
            ))}
          </g>
          {refLine && (
            <g className="gridl">
              <line x1={P.l} x2={w - P.r} y1={Y(refLine)} y2={Y(refLine)} stroke="var(--crit)" strokeDasharray="4 4" opacity=".7" />
              <text x={w - P.r} y={Y(refLine) - 6} textAnchor="end" fill="var(--crit)" fontSize="11" fontWeight="500">budget exhausted</text>
            </g>
          )}

          {mode === 'stack' && stacks.map((s, k) => (
            <path key={series[k].name} d={s.d} className={`ar ${eff === series[k].name ? 'on' : ''}`} style={{ '--d': `${k * 70}ms` }} fill={col(series[k])} stroke="var(--bg)" strokeWidth="1" />
          ))}

          {mode === 'line' && order.map((k, rank) => {
            const s = series[k];
            const flagged = emph.has(s.name);
            const stroke = color || (byStatus ? (flagged ? statusCol(s) : 'var(--ink3)') : col(s));
            const faint = byStatus && !flagged;
            const delay = `${(flagged ? 0.2 : 0) + rank * 0.06}s`;
            const w = single ? 2.2 : flagged ? 2.6 : faint ? 1.3 : 1.7;
            return (
              <g key={s.name}>
                {(single || worst === s.name) && <path className="fi" style={{ '--d': '1s' }} d={`${lines[k]}L${X(n - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z`} fill={`url(#g${k}-${uid})`} />}
                <path className={`ln ${faint ? 'g' : ''} ${eff === s.name ? 'on' : ''}`} style={{ '--d': delay, '--sc': col(s) }} pathLength="1" d={lines[k]} stroke={stroke} strokeOpacity={faint ? 0.5 : flagged || single ? 1 : 0.85} strokeWidth={w} />
              </g>
            );
          })}
          {flaggedAll.map((c) => {
            const stroke = byStatus ? statusCol(c.sr) : col(c.sr);
            return <circle key={c.sr.name} className="pop" style={{ '--d': '1.25s' }} cx={X(c.i)} cy={Y(c.sr.vals[c.i])} r={emph.has(c.sr.name) ? 5 : 3.5} fill={stroke} stroke="var(--bg)" strokeWidth="2.5" />;
          })}
          {labelled.map((c) => {
            const stroke = byStatus ? statusCol(c.sr) : col(c.sr);
            const x = X(c.i);
            return (
              <g key={c.sr.name} className="fi" style={{ '--d': '1.3s' }}>
                {Math.abs(c.ly - c.y) > 2 && <line x1={x + 6} y1={c.y} x2={x + 11} y2={c.ly} stroke={stroke} strokeOpacity=".6" />}
                <text x={x + 14} y={c.ly + 4} fill={stroke} fontSize="12" fontWeight="600">{c.sr.name}</text>
              </g>
            );
          })}

          <g className="cross" style={{ opacity: hov != null ? 1 : 0, transform: `translateX(${hx}px)` }}>
            <line x1="0" x2="0" y1={P.t} y2={P.t + ih} stroke="var(--ink2)" strokeOpacity=".4" strokeDasharray="3 3" />
          </g>
          {mode === 'line' && hov != null && rows.map((s) => {
            const on = s.name === eff;
            const c = color || (byStatus && s.sev !== 'ok' ? statusCol(s) : col(s));
            return <circle key={s.name} className="dotp" r={on || single ? 5 : 3.5} cx="0" cy="0" fill={c} stroke="var(--bg)" strokeWidth="2" style={{ transform: `translate(${hx}px, ${Y(s.vals[hov])}px)` }} />;
          })}
        </svg>
      )}
      <div className={`tipw ${hov != null ? 'show' : ''}`} style={{ transform: `translateX(${hx}px)` }}>
        <div className={`tip ${flip ? 'flip' : ''}`}>
          {hov != null && (
            <>
              <b>{fmtDate(dates[hov])}</b>
              {shown.map((s) => (
                <div key={s.name} className={s.name === eff ? 'em' : ''}>
                  <span><i style={{ background: color || (byStatus && s.sev !== 'ok' ? statusCol(s) : col(s)) }} />{single ? 'Value' : s.name}</span>
                  <span className="num">{f(s.vals[hov])}</span>
                </div>
              ))}
              {more > 0 && <div className="more"><span>+{more} more</span><span /></div>}
              {cum && <div className="tipsum"><span>Total</span><span className="num">{f(cum[hov])}</span></div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
