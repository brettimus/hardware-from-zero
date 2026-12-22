// Requests every external link in the site and lists the ones that fail. Run: npm run check:links
import { readFileSync, readdirSync } from 'node:fs';

const files = [
  ...readdirSync('src/content/chapters').map((f) => `src/content/chapters/${f}`),
  ...['projects', 'people', 'events', 'kit'].map((f) => `src/data/${f}.json`),
];
const where = new Map();
for (const f of files) for (const [raw] of readFileSync(f, 'utf8').matchAll(/https?:\/\/[^\s"<>\]]+/g)) {
  let url = raw.replace(/[.,;:*]+$/, '');
  while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1);
  where.set(url, (where.get(url) ?? new Set()).add(f.split('/').pop()));
}
const queue = [...where.keys()], bad = [], blocked = [];
const headers = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36' };
await Promise.all(Array.from({ length: 24 }, async () => {
  for (let url; (url = queue.pop()); ) {
    let status;
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
      status = r.status; await r.body?.cancel();
    } catch (e) { status = e.cause?.code ?? e.name; }
    const line = `${status}  ${url}  (${[...where.get(url)].join(', ')})`;
    if (status === 404 || status === 410 || status === 'ENOTFOUND') bad.push(line);
    else if (typeof status !== 'number' || status >= 400) blocked.push(line);
  }
}));
console.log(`${where.size} links.\n\nBroken: ${bad.length}\n${bad.join('\n')}\n\nCould not check (site blocks scripts or timed out): ${blocked.length}\n${blocked.join('\n')}`);
process.exitCode = bad.length ? 1 : 0;
