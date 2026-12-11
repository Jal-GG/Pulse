// One place that talks to the data. Normally it calls the Express API. In the static build (GitHub Pages,
// VITE_STATIC=1) there is no server, so the same functions run in the browser against the bundled JSON.
const STATIC = import.meta.env.VITE_STATIC === '1';
let local;

async function service() {
  if (!local) {
    const [{ createService }, raw] = await Promise.all([import('../../../server/service.js'), import('../../../data/service-usage.json')]);
    local = createService(raw.default);
  }
  return local;
}

export async function getMeta() {
  if (STATIC) return (await service()).meta;
  const r = await fetch('api/meta');
  if (!r.ok) throw new Error(`API ${r.status}`);
  return r.json();
}

export async function getOverview(query, signal) {
  if (STATIC) {
    const { status, body } = (await service()).getOverview(Object.fromEntries(new URLSearchParams(query)));
    if (status !== 200) throw new Error(body.error);
    return body;
  }
  const r = await fetch(`api/overview?${query}`, { signal });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `API ${r.status}`);
  return r.json();
}
