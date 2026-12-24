/** The panels at the side: a press must always act once, also while the values in the panel change. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { button, buildWith, centreOf, dispatch, openProject, panel, powerOn, ready, solderAll, state, step, stepUntil, toTest } from './helpers';

const J = 'J1.1';

/** Solder one joint and go to the inspection while its solder is still liquid. */
async function inspectHot(page: Page): Promise<void> {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await solderAll(page);
  await dispatch(page, { type: 'retry', joint: J }, { type: 'select', joint: J }, { type: 'spot', spot: 'both' }, { type: 'press' }, { type: 'release' });
  await stepUntil(page, { joint: J, hot: 225 });
  await dispatch(page, { type: 'press' });
  await stepUntil(page, { joint: J, solder: 0.9 });
  await dispatch(page, { type: 'release' }, { type: 'phase', phase: 'inspect' }, { type: 'select', joint: J });
  await step(page, 0);
  const skip = button(page, /^Skip these questions/);
  if (await skip.isVisible()) await skip.click();
  expect((await state(page)).joints[J].phase).toBe('liquid');
}

/** Press the button, let the joint cool, and release at the same place. */
async function slowPress(page: Page, b: Locator, seconds: number): Promise<void> {
  await b.scrollIntoViewIfNeeded();
  const p = await centreOf(b);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (let t = 0; t < seconds; t += 0.25) await step(page, 0.25);
  await page.mouse.up();
}

for (const seconds of [0.25, 4]) {
  test(`"Try again" acts once when the joint cools during a press of ${seconds} s`, async ({ page }) => {
    await inspectHot(page);
    await slowPress(page, button(page, 'Try again'), seconds);
    expect((await state(page)).joints[J].solder).toBe(0);
  });
  test(`"Next joint" acts once when the joint cools during a press of ${seconds} s`, async ({ page }) => {
    await inspectHot(page);
    await slowPress(page, button(page, 'Next joint'), seconds);
    // All other joints are good, so the next joint is the next one in the list.
    expect((await state(page)).selection.joint).toBe('J1.2');
  });
}

test('the buttons of the inspection stay in the page while a joint cools', async ({ page }) => {
  await inspectHot(page);
  const count = () => panel(page).evaluate((el) => [...el.querySelectorAll('button')].filter((b) => (b as { mark?: boolean }).mark).length);
  const all = await panel(page).evaluate((el) => {
    const list = [...el.querySelectorAll('button')];
    for (const b of list) (b as { mark?: boolean }).mark = true;
    return list.length;
  });
  const chart = panel(page).locator('.sbp-chart desc');
  const before = await chart.textContent();
  for (let i = 0; i < 16; i++) await step(page, 0.25);
  expect((await state(page)).joints[J].phase).toBe('solid');
  expect(await count()).toBe(all);
  await expect(chart, 'the chart goes on').not.toHaveText(before!);
  // The verdict of the panel agrees with the report of the simulation.
  const { reports } = await state(page);
  await expect(panel(page).locator('.sbp-detail')).toContainText(reports!.find((r) => r.id === J)!.cause);
});

test('Finish works after the power is off again', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await solderAll(page);
  await toTest(page);
  const finish = panel(page).getByRole('button', { name: 'Finish', exact: true });
  await expect(finish).toBeDisabled();
  await powerOn(page);
  await panel(page).getByRole('button', { name: 'Power off' }).click();
  await expect(panel(page)).toContainText('Last test, power is now off');
  await expect(finish).toBeEnabled();
  await finish.click();
  expect(await state(page)).toMatchObject({ phase: 'done', score: { works: true } });
});

/** Solder a project with the bots, switch the power on and finish. */
const play = (page: Page) => page.evaluate(() => {
  const { bot, dispatch } = window.__bench;
  bot.buyAnswers();
  bot.placeAnswers();
  bot.solderAll();
  dispatch({ type: 'phase', phase: 'inspect' });
  dispatch({ type: 'phase', phase: 'test' });
  dispatch({ type: 'power', on: true });
  dispatch({ type: 'finish' });
});

test('a browser that refuses to store data keeps the progress of the visit and says so', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await openProject(page, 'practice');
  await play(page);
  await expect(panel(page)).toContainText('Progress cannot be saved in this browser.');
  await button(page, 'Next project').click();
  await expect.poll(async () => (await state(page)).project).toBe('light');
  await ready(page);
  await play(page);
  await page.evaluate(() => window.__bench.levels());
  await expect(page.getByText('You have 6 of 21 stars.')).toBeVisible();

  await button(page, 'Settings').click();
  await expect(page.locator('.sb-unsaved')).toContainText('Progress cannot be saved in this browser.');
  await button(page, 'Reset progress').click();
  await button(page, 'Delete progress').click();
  await expect(page.locator('.sb-reset-done')).toContainText('The browser did not delete the saved progress.');
});

test('the reset reports success when the browser stores it', async ({ page }) => {
  await openProject(page, 'practice');
  await play(page);
  await expect(panel(page)).not.toContainText('cannot be saved');
  await page.evaluate(() => window.__bench.levels());
  await button(page, 'Settings').click();
  await expect(page.locator('.sb-unsaved')).toBeHidden();
  await button(page, 'Reset progress').click();
  await button(page, 'Delete progress').click();
  await expect(page.locator('.sb-reset-done')).toHaveText('Progress deleted.');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hardware-notes-bench')!).levels)).toEqual({});
});
