// Legend that is also a control: click toggles a service on or off, hover isolates it.
export default function ServiceChips({ services, colorIndex, hidden, setHidden, setHover, colorBy = 'service', showStatus = true }) {
  const many = services.filter((x) => x.status !== 'ok').length > 3;
  const toggle = (n) => setHidden((h) => { const x = new Set(h); x.has(n) ? x.delete(n) : x.add(n); return x; });
  return (
    <div className="chips" role="group" aria-label="Services on chart">
      {services.map((s) => (
        <button key={s.service} className={`sc ${hidden.has(s.service) ? 'off' : ''}`} onClick={() => toggle(s.service)} onMouseEnter={() => setHover(s.service)} onMouseLeave={() => setHover(null)} aria-pressed={!hidden.has(s.service)}>
          <i style={{ background: colorBy === 'status' && s.status !== 'ok' ? (s.status === 'critical' ? 'var(--crit)' : 'var(--warn)') : colorBy === 'status' ? 'var(--ink3)' : `var(--c${colorIndex[s.service] % 8})` }} /><span>{s.service}</span>
          {showStatus && s.status !== 'ok' && (many
            ? <em className={`sdot ${s.status}`} title={s.status === 'critical' ? 'Critical' : 'Watch'} />
            : <small className={s.status}>{s.status === 'critical' ? 'critical' : 'watch'}</small>)}
        </button>
      ))}
      {hidden.size > 0 && <button className="reset" onClick={() => setHidden(new Set())}>Show all</button>}
    </div>
  );
}
