// Checks a deployed copy of the site in headless Chromium with software WebGL.
// Usage: node scripts/deploy-smoke.mjs [base URL ...]      default: https://hardware.boots.lol
// Prints one PASS or FAIL line for each check. Exit code 1 when a check fails.
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const bases = process.argv.slice(2).map((u) => u.replace(/\/+$/, ''));
if (!bases.length) bases.push('https://hardware.boots.lol');
const { site_title: siteTitle, chapters } = JSON.parse(readFileSync(new URL('../src/data/curriculum.json', import.meta.url), 'utf8'));
const READY_MS = 30_000;
let failures = 0;

/** Runs one check. `run` throws on failure and can return a short detail to print. */
async function check(name, run) {
  try {
    const detail = await run();
    console.log(`PASS  ${name}${detail ? ` (${detail})` : ''}`);
  } catch (e) {
    failures++;
    console.log(`FAIL  ${name}: ${String(e.message ?? e).split('\n')[0]}`);
  }
}
const must = (ok, message) => { if (!ok) throw new Error(message); };
const get = (url) => fetch(url, { signal: AbortSignal.timeout(20_000) });
async function getPage(url) {
  const r = await get(url);
  const text = await r.text();
  must(r.status === 200, `status ${r.status}`);
  return { r, text };
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

for (const base of bases) {
  console.log(`\n${base}`);

  await check('/ returns 200 with the site title', async () => {
    const { text } = await getPage(`${base}/`);
    const title = /<title>([^<]*)<\/title>/.exec(text)?.[1] ?? '';
    must(title.includes(siteTitle), `title is "${title}"`);
  });
  await check('/ has the security headers', async () => {
    const { r } = await getPage(`${base}/`);
    must(r.headers.get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options is missing');
    must(r.headers.get('referrer-policy'), 'Referrer-Policy is missing');
    must(r.headers.get('content-security-policy')?.includes('frame-ancestors'), 'the frame-ancestors rule is missing');
  });
  for (const path of ['/learn', `/learn/${chapters[0].slug}`]) await check(`${path} returns 200`, async () => { await getPage(base + path); });

  await check('/bench-harness returns 404', async () => {
    const { status } = await get(`${base}/bench-harness`);
    must(status === 404, `status ${status}`);
  });

  // The game page. The checks below share one page load.
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const pageErrors = [], failedRequests = [], assets = new Map();
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('requestfailed', (r) => failedRequests.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => {
    if (r.status() >= 400) failedRequests.push(`${r.url()} ${r.status()}`);
    if (new URL(r.url()).pathname.startsWith('/_astro/')) assets.set(r.url(), r.headers()['cache-control'] ?? '');
  });

  await check('/bench?debug=1 returns 200', async () => {
    const r = await page.goto(`${base}/bench?debug=1`, { waitUntil: 'load', timeout: READY_MS });
    must(r?.status() === 200, `status ${r?.status()}`);
  });
  await check('/bench becomes ready within 30 s', async () => {
    const start = Date.now();
    await page.waitForFunction(() => window.__bench?.ready === true, null, { timeout: READY_MS });
    return `${((Date.now() - start) / 1000).toFixed(1)} s`;
  });
  await check('/bench has a canvas with a size', async () => {
    const size = await page.evaluate(() => { const c = document.querySelector('canvas'); return c && [c.clientWidth, c.clientHeight]; });
    must(size, 'there is no canvas');
    must(size[0] > 0 && size[1] > 0, `the canvas is ${size.join(' x ')} px`);
  });
  await check("project 'practice' opens in phase 'brief'", async () => {
    await page.evaluate(() => window.__bench.open('practice'));
    await page.waitForFunction(() => {
      const b = window.__bench, view = typeof b.view === 'function' ? b.view() : b.view;
      return (view?.phase ?? b.phase) === 'brief';
    }, null, { timeout: READY_MS });
  });
  await check('/bench has no page errors', () => must(!pageErrors.length, pageErrors.join(' | ')));
  await check('/bench has no failed requests', () => must(!failedRequests.length, failedRequests.join(' | ')));
  await check('files under /_astro/ have an immutable cache header', () => {
    must(assets.size > 0, 'the page loaded no file from /_astro/');
    const bad = [...assets].filter(([, cache]) => !cache.includes('immutable'));
    must(!bad.length, `${bad.length} of ${assets.size} files do not, for example ${bad[0]?.[0]} (${bad[0]?.[1] || 'no header'})`);
    return `${assets.size} files`;
  });
  await page.context().close();
}

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
