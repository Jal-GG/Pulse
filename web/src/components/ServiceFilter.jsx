import { useMemo, useState } from 'react';
import { Button, Checkbox, Popover, ScrollArea, TextInput } from '@mantine/core';
import { IconChevronDown, IconSearch } from '@tabler/icons-react';

// Compact multi-select that stays one line tall however many services are picked, and scrolls when there are many.
// picked = [] means "all services".
export default function ServiceFilter({ services, picked, setPicked }) {
  const [q, setQ] = useState('');
  // sel is the in-dropdown selection while it is open. It can be empty ("Clear all"), which is not applied until a service is ticked.
  const [sel, setSel] = useState(null);
  const all = services.map((s) => s.name);
  const current = sel ?? (picked.length ? picked : all);
  const isOn = (n) => current.includes(n);
  const shown = useMemo(() => services.filter((s) => `${s.name} ${s.region}`.toLowerCase().includes(q.trim().toLowerCase())), [services, q]);

  const apply = (names) => setPicked(names.length === all.length ? [] : all.filter((x) => names.includes(x)));
  const toggle = (n) => {
    const cur = new Set(current);
    cur.has(n) ? cur.delete(n) : cur.add(n);
    const next = all.filter((x) => cur.has(x));
    setSel(next);
    if (next.length) apply(next);
  };
  const selectAll = () => { setSel(null); setPicked([]); };
  const clearAll = () => setSel([]);

  const label = picked.length === 0 ? `All services (${all.length})` : picked.length === 1 ? picked[0] : `${picked.length} of ${all.length} services`;

  return (
    <Popover width={300} position="bottom-start" shadow="md" radius="md" trapFocus onClose={() => { setQ(''); setSel(null); }}>
      <Popover.Target>
        <Button variant="default" size="xs" fullWidth justify="space-between" rightSection={<IconChevronDown size={14} />} aria-label="Filter by service" styles={{ label: { overflow: 'hidden', textOverflow: 'ellipsis' } }}>{label}</Button>
      </Popover.Target>
      <Popover.Dropdown p="xs">
        <TextInput size="xs" placeholder="Search services" leftSection={<IconSearch size={14} />} value={q} onChange={(e) => setQ(e.currentTarget.value)} data-autofocus aria-label="Search services" />
        <div className="svc-actions">
          <span className="acts"><button onClick={selectAll}>Select all</button><button onClick={clearAll} disabled={current.length === 0}>Clear all</button></span>
          <span className="muted">{current.length} selected</span>
        </div>
        {current.length === 0 && <div className="svc-warn">Nothing selected. Tick at least one service to update the page.</div>}
        <ScrollArea.Autosize mah={260} type="auto">
          {shown.length === 0 && <div className="empty" style={{ padding: 16 }}>No services match.</div>}
          {shown.map((s) => (
            <button type="button" className="svc-row" key={s.name} role="checkbox" aria-checked={isOn(s.name)} onClick={() => toggle(s.name)}>
              <Checkbox size="xs" checked={isOn(s.name)} readOnly tabIndex={-1} styles={{ root: { pointerEvents: 'none' } }} aria-hidden />
              <span className="svc-l"><b>{s.name}</b><small>{s.region}</small></span>
            </button>
          ))}
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}
