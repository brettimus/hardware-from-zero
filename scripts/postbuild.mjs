// Runs after `astro build`. Removes the development harness page from the output and prints the largest script and style files.
// Usage: node scripts/postbuild.mjs [dist folder]
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = process.argv[2] ?? 'dist';
const assets = join(dist, '_astro');
if (!existsSync(assets)) { console.error(`${assets} does not exist. Run astro build first.`); process.exit(1); }

const harness = join(dist, 'bench-harness');
if (existsSync(harness)) { rmSync(harness, { recursive: true }); console.log(`Removed ${harness}`); }

const SHOWN = 8;
const kb = (n) => `${(n / 1024).toFixed(1)} kB`.padStart(10);
for (const ext of ['.js', '.css']) {
  const files = readdirSync(assets, { recursive: true }).filter((f) => f.endsWith(ext)).map((name) => {
    const bytes = readFileSync(join(assets, name));
    return { name, raw: bytes.length, gzip: gzipSync(bytes).length };
  }).sort((a, b) => b.raw - a.raw);
  const total = (key) => files.reduce((sum, f) => sum + f[key], 0);
  console.log(`\nLargest ${ext} files in ${assets}\n${'raw'.padStart(10)}${'gzip'.padStart(10)}  file`);
  files.slice(0, SHOWN).forEach((f) => console.log(`${kb(f.raw)}${kb(f.gzip)}  ${f.name}`));
  console.log(`${kb(total('raw'))}${kb(total('gzip'))}  all ${files.length} files`);
}
