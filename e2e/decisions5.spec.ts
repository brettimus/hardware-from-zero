/** The findings of playtest round 5 in the real page. The ids are in the names: D desktop, F faults. */
import { expect, test, type Page } from '@playwright/test';
import { button, buildWith, dispatch, feedWire, liftIron, openProject, panel, point, powerOn, restIron, settled, solderAll, state, step, stepUntil, toTest } from './helpers';

const card = (page: Page) => page.locator('.sba-verdict');
const leaveWindow = (page: Page) => page.getByRole('dialog', { name: 'Leave this project' });

test('D1: Finish and the panel wait for a test with S1 at on, also when S1 moved with the power off', async ({ page }) => {
  await openProject(page, 'switch');
  await buildWith(page, 'switch');
  await solderAll(page);
  await toTest(page);
  await powerOn(page);
  await dispatch(page, { type: 'power', on: false }, { type: 'input', ref: 'S1', value: 1 });
  await step(page, 0);
  await expect(panel(page)).not.toContainText('The board does not work yet');
  await expect(panel(page)).toContainText('Switch the power on to test the board with S1 at on.');
  await panel(page).getByRole('button', { name: 'Finish', exact: true }).click();
  expect(await state(page)).toMatchObject({ phase: 'test', prompt: 'Switch the power on with S1 at on first.' });
  await powerOn(page);
  await panel(page).getByRole('button', { name: 'Finish', exact: true }).click();
  expect((await state(page)).score).toMatchObject({ stars: 3, works: true });
});

test('D3: the card and the view of a bad joint stay until the player acts', async ({ page }) => {
  await openProject(page, 'light');
  await buildWith(page, 'light');
  await restIron(page, 'R1.1');
  await step(page, 1.6);
  await feedWire(page, 'R1.1', 'feed', () => stepUntil(page, { joint: 'R1.1', solder: 3 }));
  await liftIron(page, 'R1.1');
  await expect(card(page)).toHaveAttribute('data-grade', 'rework');
  await settled(page, 'R1.1');
  const before = await point(page, 'R1.1');
  await step(page, 20);
  await expect(card(page)).toBeVisible();
  await settled(page, 'R1.1');
  expect(await point(page, 'R1.1')).toEqual(before);
  // Flux on the same joint is a part of the repair. Work on another joint ends it.
  await dispatch(page, { type: 'tool', tool: 'flux' }, { type: 'aim', p: null }, { type: 'press' }, { type: 'release' });
  await expect(card(page)).toBeVisible();
  await dispatch(page, { type: 'select', joint: 'R1.2' });
  await expect(card(page)).toBeHidden();
});

test('D6: a link of the site asks before it discards the board', async ({ page }) => {
  await openProject(page, 'light');
  const link = page.locator('a[href="/kit"], a[href="/kit/"]').filter({ visible: true }).first();
  await buildWith(page, 'light');
  await link.click();
  await expect(leaveWindow(page)).toBeVisible();
  await button(page, 'Stay here').click();
  await expect(leaveWindow(page)).toBeHidden();
  expect(await state(page)).toMatchObject({ project: 'light', phase: 'solder' });
  await link.click();
  const dialogs: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.type()); void d.accept(); });
  await button(page, 'Leave the project').click();
  await page.waitForURL(/\/kit\/?$/);
  // The player answered already, so the browser does not ask again.
  expect(dialogs).toEqual([]);
});

test('F2: a reload asks before it discards the board, and not before there is work', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.type()); void d.dismiss(); });
  await openProject(page, 'light');
  await button(page, /^Mute|Sound is/).click(); // The browser asks only after an input.
  await dispatch(page, { type: 'phase', phase: 'shop' });
  const asks = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  expect(await asks()).toBe(false);
  await buildWith(page, 'light');
  expect(await asks()).toBe(true);
  await page.evaluate(() => { setTimeout(() => location.reload()); });
  await expect.poll(() => dialogs).toEqual(['beforeunload']);
  expect(await state(page)).toMatchObject({ project: 'light', phase: 'solder' });
});
