// Take a screenshot of a page in headless Chromium with software WebGL.
// Usage: node scripts/bench-shot.mjs <url> <out.png> [--w 1280] [--h 800] [--mobile] [--wait 300] [--eval "js"] [--theme dark]
// Waits for window.__ready === true (set by the bench harness and by the game) for up to 30 s, then runs --eval, waits --wait ms, and saves the image.
// Prints console errors and page errors. Exit code 1 when the page reported an error.
import { chromium, devices } from '@playwright/test';
const args = process.argv.slice(2);
const [url, out] = args;
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes('--' + k);
if (!url || !out) { console.error('usage: bench-shot.mjs <url> <out.png> [--w n] [--h n] [--mobile] [--wait ms] [--eval js]'); process.exit(2); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(flag('mobile')
  ? { ...devices['iPhone 13'], defaultBrowserType: undefined, colorScheme: opt('theme', 'light') }
  : { viewport: { width: +opt('w', 1280), height: +opt('h', 800) }, deviceScaleFactor: 1, colorScheme: opt('theme', 'light') });
const page = await ctx.newPage();
let bad = 0;
page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('console.error:', m.text()); } });
page.on('pageerror', (e) => { bad++; console.log('pageerror:', e.message); });
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true || window.__ready === 'error', null, { timeout: 30000 }).catch(() => { bad++; console.log('timeout: window.__ready was not set'); });
const js = opt('eval', '');
if (js) { const r = await page.evaluate(js).catch((e) => { bad++; return 'eval error: ' + e.message; }); if (r !== undefined) console.log('eval:', JSON.stringify(r)); }
await page.waitForTimeout(+opt('wait', 300));
await page.screenshot({ path: out });
await browser.close();
console.log(bad ? `saved ${out} with ${bad} error(s)` : `saved ${out}`);
process.exit(bad ? 1 : 0);
