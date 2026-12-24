// Runs after `astro build`. Removes the development harness page and the files that only it used from the output, and prints the largest script and style files.
// Usage: node scripts/postbuild.mjs [dist folder]
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = process.argv[2] ?? 'dist';
const assets = join(dist, '_astro');
if (!existsSync(assets)) { console.error(`${assets} does not exist. Run astro build first.`); process.exit(1); }

const harness = join(dist, 'bench-harness');
if (existsSync(harness)) { rmSync(harness, { recursive: true }); console.log(`Removed ${harness}`); }

// Walk from the pages, and from all other text files that are not in _astro, through the scripts and the styles to each file
// that they name. The names have a hash, so a name in the text is a reference. All other files of _astro go away.
const TEXT = /\.(html|js|mjs|css|json|xml|txt|svg|webmanifest)$/;
const under = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
const built = new Set(under(assets));
const queue = under(dist).filter((f) => !built.has(f) && TEXT.test(f));
if (!queue.some((f) => f.endsWith('.html'))) { console.error(`${dist} has no HTML file.`); process.exit(1); }
const left = new Map([...built].map((f) => [f, basename(f)]));
while (queue.length) {
  const text = readFileSync(queue.pop(), 'utf8');
  for (const [f, name] of left) {
    if (!text.includes(name) && !text.includes(encodeURI(name))) continue;
    left.delete(f);
    if (TEXT.test(f)) queue.push(f);
  }
}
for (const f of left.keys()) { console.log(`Removed ${relative('.', f)}: no page uses it`); rmSync(f); }
console.log(`${left.size} files of ${assets} removed, ${built.size - left.size} kept`);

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
