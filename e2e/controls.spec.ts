import { expect, test, type Page } from '@playwright/test';
import { buildWith, button, dispatch, openProject, panel, powerOn, solderAll, state, step, stepUntil, toTest } from './helpers';

const focusClass = (page: Page) => page.evaluate(() => document.activeElement?.className ?? '');

/** Names of the cards that a view button overlaps, at the present size. */
const overlaps = (page: Page) => page.evaluate(() => {
  const boxes = [...document.querySelectorAll('.sba-view-btn')].map((n) => n.getBoundingClientRect()).filter((r) => r.height);
  return ['.sb-action', '.sb-coach', '.sba-verdict', '.sb-tray', '.sb-iron', '.sb-heat', '.sb-panel'].filter((sel) => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    return !!r?.height && boxes.some((b) => b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1);
  });
});
/** Make a good joint by the keyboard path. The result card shows after it. */
async function goodJoint(page: Page, joint: string): Promise<void> {
  await dispatch(page, { type: 'select', joint }, { type: 'press' }, { type: 'release' });
  await stepUntil(page, { joint, hot: 235 }, 4);
  await dispatch(page, { type: 'press' });
  await stepUntil(page, { joint, solder: 0.95 }, 5);
  await dispatch(page, { type: 'release' });
  await step(page, 0.4);
  await dispatch(page, { type: 'lift' });
  await step(page, 4);
  await expect(page.locator('.sba-verdict')).toHaveAttribute('data-grade', 'good');
}
/** Put too little solder on a joint, so that the result card shows. */
async function shortJoint(page: Page, joint: string): Promise<void> {
  await dispatch(page, { type: 'select', joint }, { type: 'press' }, { type: 'release' });
  await stepUntil(page, { joint, hot: 235 }, 4);
  await dispatch(page, { type: 'press' });
  await stepUntil(page, { joint, solder: 0.2 }, 3);
  await dispatch(page, { type: 'release' }, { type: 'lift' });
  await step(page, 4);
  await expect(page.locator('.sba-verdict')).toBeVisible();
}

test('the view buttons overlap no other control at any width', async ({ page }) => {
  test.setTimeout(90_000);
  const bad: string[] = [];
  const sweep = async (phase: string) => {
    for (const height of [390, 500, 800]) {
      for (const width of [320, 390, 560, 720, 721, 800, 900, 901, 1050, 1199, 1200, 1280, 1500, 1920]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await step(page, 0);
        bad.push(...(await overlaps(page)).map((sel) => `${phase} ${width}x${height} ${sel}`));
      }
    }
  };
  await openProject(page, 'switch');
  await page.evaluate(() => { window.__bench.bot.buyAnswers(); window.__bench.dispatch({ type: 'phase', phase: 'place' }); });
  await sweep('place');
  await buildWith(page, 'switch');
  await shortJoint(page, 'R1.1');
  await sweep('solder');
  await solderAll(page);
  await toTest(page);
  await sweep('test');
  expect(bad).toEqual([]);
});

test('on a small screen the result card of a good joint is one line, and the card of another joint shows the reason', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  const card = page.locator('.sba-verdict');
  // A joint that needs work shows its reason at once.
  await shortJoint(page, 'J1.1');
  await expect(card.locator('.sba-verdict-reason')).toBeVisible();
  await expect(card.locator('.sba-why')).toBeHidden();

  await goodJoint(page, 'J1.2');
  await expect(card).toContainText('J1 pad 2');
  await expect(card.locator('.sba-verdict-reason')).toBeHidden();
  expect((await card.boundingBox())!.height).toBeLessThan(54);
  await button(page, /^Why/).click();
  await expect(card.locator('.sba-verdict-reason')).toBeVisible();
  await button(page, /^Hide the reason/).click();
  await expect(card.locator('.sba-verdict-reason')).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(card.locator('.sba-verdict-reason')).toBeVisible();
  await expect(card.locator('.sba-why')).toBeHidden();
});

test('the focus goes to a useful place when a pressed control disappears', async ({ page }) => {
  await openProject(page, 'light');
  await buildWith(page, 'light');
  await button(page, 'Hide this advice').focus();
  await page.keyboard.press('Enter');
  await step(page, 0);
  await expect(page.locator('.sb-coach')).toBeHidden();
  expect(await focusClass(page)).toBe('sb-canvas');

  // One joint with a long lead gives the button that cuts all leads.
  await dispatch(page, { type: 'select', joint: 'D1.1' }, { type: 'press' }, { type: 'release' });
  await stepUntil(page, { joint: 'D1.1', hot: 235 }, 6);
  await dispatch(page, { type: 'press' });
  await stepUntil(page, { joint: 'D1.1', solder: 0.9 }, 5);
  await dispatch(page, { type: 'release' }, { type: 'lift' });
  await step(page, 4);
  await dispatch(page, { type: 'tool', tool: 'cutters' });
  await step(page, 0);
  await button(page, /^Cut all leads/).focus();
  await page.keyboard.press('Enter');
  await step(page, 0);
  expect((await state(page)).joints['D1.1'].trimmed).toBe(true);
  await expect(page.getByRole('button', { name: /^Cut all leads/ })).toBeHidden();
  expect(await page.evaluate(() => document.activeElement !== document.body && document.activeElement!.checkVisibility())).toBe(true);
});

test('the inspection leads from one side of a bridge to the other', async ({ page }) => {
  await openProject(page, 'repair');
  await dispatch(page, { type: 'phase', phase: 'solder' }, { type: 'phase', phase: 'inspect' });
  const { bridges } = await state(page);
  expect(bridges.length).toBeGreaterThan(0);
  const { a, b } = bridges[0];
  await dispatch(page, { type: 'select', joint: a });
  await step(page, 0);
  // The player answers first. Then the report shows.
  const see = panel(page).getByRole('button', { name: `See the bridge from ${b.replace('.', ' pad ')}`, exact: true });
  if (!(await see.isVisible())) await panel(page).locator('.sbp-detail button').first().click();
  await see.click();
  expect((await state(page)).selection.joint).toBe(b);
});

test('the stages after the first fault are not reached', async ({ page }) => {
  await openProject(page, 'sensor');
  await buildWith(page, 'sensor', {}, ['U1']);
  await solderAll(page);
  await toTest(page);
  const result = await powerOn(page);
  expect(result.outputs).toContainEqual({ kind: 'smoke', ref: 'U1' });
  const stages = panel(page).locator('.sbp-stages > li');
  await expect(stages.first()).toContainText('0 V');
  await expect(stages.nth(1)).toContainText('not checked yet. Repair stage 1 first.');
});
