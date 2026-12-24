import { expect, test, type Page } from '@playwright/test';
import { buildWith, dispatch, fingerFor, onCanvas, openProject, point, solderAll, state, step, toTest, Touchscreen } from './helpers';
import { getProject } from '../src/bench/projects';

/** Run a check in each phase of project 2, which has all phases. */
async function inEachPhase(page: Page, check: (phase: string) => Promise<void>): Promise<void> {
  await openProject(page, 'light');
  await check('brief');
  await dispatch(page, { type: 'phase', phase: 'shop' });
  await step(page, 0);
  await check('shop');
  await page.evaluate(() => { window.__bench.bot.buyAnswers(); window.__bench.dispatch({ type: 'phase', phase: 'place' }); });
  await step(page, 0);
  await check('place, empty');
  await page.evaluate(() => window.__bench.bot.placeAnswers());
  await check('place, full');
  await dispatch(page, { type: 'phase', phase: 'solder' }, { type: 'flip' });
  await step(page, 0);
  await check('solder');
  await solderAll(page);
  await dispatch(page, { type: 'phase', phase: 'inspect' }, { type: 'select', joint: 'R1.1' });
  await step(page, 0);
  await check('inspect');
  await toTest(page);
  await dispatch(page, { type: 'power', on: true });
  await step(page, 0);
  await check('test');
  await dispatch(page, { type: 'finish' });
  await step(page, 0);
  await check('done');
}

test('the page never scrolls sideways', async ({ page }) => {
  await inEachPhase(page, async (phase) => {
    const wide = await page.evaluate(() => {
      const p = document.querySelector('.sb-panel')!;
      return { page: document.documentElement.scrollWidth - innerWidth, panel: p.scrollWidth - p.clientWidth };
    });
    expect(wide.page, `${phase}: page`).toBeLessThanOrEqual(0);
    expect(wide.panel, `${phase}: panel`).toBeLessThanOrEqual(0);
  });
});

test('every button of the game is at least 44 px in both directions', async ({ page }) => {
  const small = new Set<string>();
  await inEachPhase(page, async (phase) => {
    const found = await page.locator('.sb-shell button:visible').evaluateAll((list) => list
      .map((b) => ({ r: b.getBoundingClientRect(), name: b.getAttribute('aria-label') ?? b.textContent!.trim(), cls: b.className }))
      .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
      .map(({ r, name, cls }) => `${name} (${cls}) ${Math.round(r.width)} x ${Math.round(r.height)}`));
    for (const f of found) small.add(`${phase}: ${f}`);
  });
  expect([...small]).toEqual([]);
});

/** The controls whose box contains the point or comes nearer than 8 px, and the number of visible controls. */
async function coversOf(page: Page, p: { x: number; y: number }): Promise<{ over: string[]; seen: string[] }> {
  return page.evaluate(({ x, y }) => {
    const over: string[] = [], seen: string[] = [];
    for (const sel of ['.sb-top', '.sb-tray', '.sb-iron', '.sb-heat', '.sb-panel', '.sb-action', '.sb-coach', '.sba-view']) {
      const n = document.querySelector<HTMLElement>(sel);
      const r = n?.getBoundingClientRect();
      if (!n || !r?.width || !r.height || !n.checkVisibility({ visibilityProperty: true })) continue;
      seen.push(sel);
      if (x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8) over.push(sel);
    }
    return { over, seen };
  }, p);
}

for (const id of ['practice', 'switch', 'ring']) {
  test(`no control covers the joint under work: ${id}`, async ({ page }) => {
    await openProject(page, id);
    await buildWith(page, id);
    const covered: string[] = [];
    const { pads } = getProject(id)!.board;
    for (const pad of pads) {
      await dispatch(page, { type: 'aim', p: null }, { type: 'select', joint: pad.id });
      await step(page, 0);
      await dispatch(page, { type: 'press' }, { type: 'release' });
      expect((await state(page)).iron).toMatchObject({ where: 'down', joint: pad.id });
      await step(page, 0.1);
      const { over, seen } = await coversOf(page, await point(page, pad.id));
      expect(seen).toEqual(expect.arrayContaining(['.sb-top', '.sb-tray', '.sb-iron', '.sb-action']));
      // An upright phone shows the temperatures beside the joint, and not in a card.
      expect(seen).not.toContain('.sb-heat');
      if (id === 'practice') await expect(page.locator('.sba-temp')).toContainText(/\d+ °C/);
      covered.push(...over.map((sel) => `${pad.id} by ${sel}`));
      // The finger is below the joint while it feeds, so that place must be free too.
      const finger = await point(page, pad.id, 'feed').then((f) => fingerFor(page, f)).catch(() => null);
      if (!finger) covered.push(`the finger that feeds ${pad.id}`);
      await dispatch(page, { type: 'lift' });
    }
    await solderAll(page);
    await dispatch(page, { type: 'phase', phase: 'inspect' });
    for (const pad of pads) {
      await dispatch(page, { type: 'select', joint: pad.id });
      await step(page, 0);
      const { over, seen } = await coversOf(page, await point(page, pad.id));
      expect(seen).toContain('.sb-panel');
      covered.push(...over.map((sel) => `${pad.id} by ${sel} in the inspection`));
    }
    expect(covered).toEqual([]);
  });
}

test('a pinch on the board moves the camera and does not zoom the page', async ({ page }) => {
  const scale = () => page.evaluate(() => visualViewport!.scale);
  const touch = await Touchscreen.open(page);
  const pinch = async (y: number, from: number, to: number) => {
    await touch.start({ x: 195 - from, y }, 0);
    await touch.start({ x: 195 + from, y }, 1);
    for (let i = 1; i <= 8; i++) {
      const d = from + ((to - from) * i) / 8;
      await touch.moveBoth({ x: 195 - d, y }, { x: 195 + d, y });
    }
    await touch.end(1);
    await touch.end(0);
  };
  // Control: the same gesture zooms a normal page.
  await page.goto('/learn');
  await pinch(300, 30, 140);
  await expect.poll(scale).toBeGreaterThan(1.2);

  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  expect(await scale()).toBe(1);
  const free = await onCanvas(page, await point(page, 'J1.1'));
  const gap = async () => { const [a, b] = [await point(page, 'J1.1'), await point(page, 'J1.2')]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const close = await gap();
  await pinch(free.y, 140, 30);
  await step(page, 0);
  expect(await gap(), 'fingers together: the whole board shows').toBeLessThan(close * 0.7);
  await pinch(free.y, 30, 140);
  await step(page, 0);
  expect(await gap(), 'fingers apart: the close view shows').toBeCloseTo(close, 0);
  expect(await scale()).toBe(1);
  expect((await state(page)).iron.where).not.toBe('down');
});
