/**
 * Compare the styles of Solder Bench in the dev server with the styles in the build.
 * The build loads the CSS of the game before the CSS of the site, and the dev server loads it after it. Each difference is a rule that needs a higher specificity.
 *
 * Use: npm run build, start both servers, and then npm run check:css
 *   node scripts/css-order-check.mjs [address of the dev server] [address of the build]
 */
import { chromium } from '@playwright/test';

const [DEV = 'http://localhost:4747', BUILD = 'http://localhost:4848'] = process.argv.slice(2);
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 664 }];
const THEMES = ['light', 'dark'];
const PROJECTS = ['practice', 'blinker', 'ring'];
const STEPS = ['brief', 'shop', 'place', 'solder', 'inspect', 'test', 'done'];
const PROPS = ['background-color', 'color', 'border-top-width', 'border-top-color', 'padding', 'margin', 'font-size', 'font-weight', 'line-height', 'display', 'border-radius'];

async function ready(page) {
  await page.waitForFunction(() => window.__ready === true || window.__ready === 'error', null, { timeout: 60_000 });
  if (await page.evaluate(() => window.__ready) !== true) throw new Error(`The game does not start at ${page.url()}`);
  // Without transitions, each value is final.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
}

/** Go to one step of the open project. Runs in the page. The steps come in the order of STEPS. */
function goTo(step) {
  const { bot, dispatch, state, step: wait } = window.__bench;
  const phase = (p) => dispatch({ type: 'phase', phase: p });
  if (step === 'shop') {
    if (state().project === 'practice') return false;
    phase('shop');
  } else if (step === 'place') {
    bot.buyAnswers();
    bot.placeAnswers();
    phase('place');
  } else if (step === 'solder') {
    phase('solder');
    if (/^Flip the board/.test(state().prompt)) dispatch({ type: 'flip' });
    dispatch({ type: 'wipe' }); wait(0.7);
    dispatch({ type: 'tin' }); wait(0.7);
    // One joint with the iron, so that its result card shows.
    const joint = state().progress.next;
    dispatch({ type: 'select', joint }); dispatch({ type: 'press' }); dispatch({ type: 'release' });
    wait(2);
    dispatch({ type: 'press' }); wait(0.8); dispatch({ type: 'release' });
    wait(0.3);
    dispatch({ type: 'lift' });
    wait(4);
    if (!document.querySelector('.sba-verdict')?.checkVisibility()) throw new Error('The result card does not show.');
  } else if (step === 'inspect') {
    bot.solderAll();
    bot.plugAnswers();
    phase('inspect');
  } else if (step === 'test') {
    phase('test');
    dispatch({ type: 'power', on: true });
  } else if (step === 'done') dispatch({ type: 'finish' });
  wait(0.5);
  if (state().phase !== step) throw new Error(`The game is in the step ${state().phase}, not ${step}.`);
  return true;
}

/** The styles of all elements in the root of the game, in document order. Runs in the page. */
function read(props) {
  return [...document.querySelectorAll('#bench, #bench *')].filter((e) => !['SCRIPT', 'STYLE'].includes(e.tagName)).map((e) => {
    const css = getComputedStyle(e);
    const own = (n) => `${n.tagName.toLowerCase()}${[...n.classList].map((c) => `.${c}`).join('')}`;
    const parents = [];
    for (let n = e; n && n.id !== 'bench' && parents.length < 4; n = n.parentElement) parents.unshift(own(n));
    return { name: parents.join(' > ') || '#bench', seen: e.checkVisibility(), values: props.map((p) => css.getPropertyValue(p)) };
  });
}

/** All states of one server, one window size and one theme: name of the state, and its elements. */
async function collect(browser, base, viewport, colorScheme) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce', colorScheme });
  await page.addInitScript(() => {
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[name] = () => {};
  });
  const out = new Map();
  await page.goto(`${base}/bench?test=1`);
  await ready(page);
  out.set('level list', await page.evaluate(read, PROPS));
  for (const id of PROJECTS) {
    await page.goto(`${base}/bench?test=1&debug=1&level=${id}`);
    await ready(page);
    for (const step of STEPS) {
      if (await page.evaluate(goTo, step)) out.set(`${id}, ${step}`, await page.evaluate(read, PROPS));
    }
  }
  await page.close();
  return out;
}

const browser = await chromium.launch();
/** One line for each different rule, with the states that show it. */
const found = new Map();
let compared = 0;
try {
  for (const [size, theme] of SIZES.flatMap((s) => THEMES.map((t) => [s, t]))) {
    const [dev, build] = await Promise.all([collect(browser, DEV, size, theme), collect(browser, BUILD, size, theme)]);
    for (const [name, a] of dev) {
      const b = build.get(name), at = `${size.width}x${size.height}, ${theme}, ${name}`;
      if (a.length !== b.length || a.some((x, i) => x.name !== b[i].name)) {
        const i = a.findIndex((x, k) => x.name !== b[k]?.name);
        found.set(`The elements are not the same: ${a[i]?.name} and ${b[i]?.name}. Is the build up to date?`, [at]);
        continue;
      }
      compared += a.length;
      a.forEach((x, i) => x.values.forEach((v, k) => {
        if (v === b[i].values[k]) return;
        const line = `${x.name}  ${PROPS[k]}: ${v} in dev, ${b[i].values[k]} in the build${x.seen ? '' : ' (not visible)'}`;
        found.set(line, [...new Set([...(found.get(line) ?? []), at])]);
      }));
    }
  }
} finally { await browser.close(); }

for (const [line, states] of found) console.log(`${line}\n    ${states.slice(0, 3).join('; ')}${states.length > 3 ? `; and ${states.length - 3} more` : ''}`);
console.log(found.size ? `\n${found.size} differences.` : `No difference in ${compared} elements.`);
process.exitCode = found.size ? 1 : 0;
