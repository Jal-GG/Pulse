// One command: build the UI if needed, then start the server.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

if (!existsSync('dist/index.html')) {
  console.log('Building UI...');
  const vite = createRequire(import.meta.url).resolve('vite/bin/vite.js');
  const r = spawnSync(process.execPath, [vite, 'build'], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
await import('../server/index.js');
