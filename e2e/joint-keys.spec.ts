import { expect, test } from '@playwright/test';
import { buildWith, inspect, openProject, state, step, stepUntil } from './helpers';

test.beforeEach(async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await page.locator('.sb-canvas').focus();
});

test('the keyboard alone makes a good joint', async ({ page }) => {
  const k = page.keyboard;
  await k.press('w');
  await step(page, 0.7);
  await k.press('t');
  await step(page, 0.7);
  await k.press('Equal');
  expect((await state(page)).tip.setC).toBe(360);
  await k.press('Minus');
  await k.press('Minus');
  expect((await state(page)).tip.setC).toBe(340);
  await k.press('Equal');
  await step(page, 1);

  await k.press(']');
  expect((await state(page)).selection.joint).toBe('J1.1');
  await k.press('ArrowRight');
  expect((await state(page)).selection.joint).toBe('J1.2');
  await k.press('[');
  const J = 'J1.1';
  expect((await state(page)).selection.joint).toBe(J);
  await k.press('a');
  expect((await state(page)).selection.spot).toBe('pad');
  await k.press('s');
  expect((await state(page)).selection.spot).toBe('both');

  await k.press('Enter');
  expect((await state(page)).iron).toMatchObject({ where: 'down', joint: J });
  await stepUntil(page, { joint: J, hot: 235 }, 4);
  await k.down('f');
  await stepUntil(page, { joint: J, solder: 0.95 }, 4);
  await k.up('f');
  expect((await state(page)).feed.active).toBe(false);
  await step(page, 0.4);
  await k.press('Space');
  expect((await state(page)).iron.where).not.toBe('down');
  await step(page, 4);
  expect((await state(page)).habits).toMatchObject({ wipedTip: true, tinnedTip: true, heatedBoth: true, fedJoint: true, solderOffFirst: true });
  expect(await inspect(page, J)).toMatchObject({ grade: 'good', defect: null });
});

test('Space lifts the iron also when a button has the focus, and does not press that button', async ({ page }) => {
  await page.keyboard.press(']');
  await page.keyboard.press('Enter');
  const sound = page.getByRole('button', { name: /^Sound is/ });
  await expect(sound).toHaveAccessibleName(/Sound is on/);
  await sound.focus();
  await page.keyboard.press('Space');
  expect((await state(page)).iron.where).not.toBe('down');
  await expect(sound).toHaveAccessibleName(/Sound is on/);
  // With the iron up, Space belongs to the button.
  await page.keyboard.press('Space');
  await expect(sound).toHaveAccessibleName(/Sound is off/);
});

test('the game ignores its keys while the search is open', async ({ page }) => {
  await page.keyboard.press(']');
  await page.keyboard.press('Enter');
  const before = await state(page);
  expect(before.iron.where).toBe('down');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Search' });
  await expect(dialog).toBeVisible();
  await page.keyboard.type(' ]a=fz5');
  // Also with the focus on the window and not in its text field.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  for (const key of ['Space', ']', 'a', 'Equal', 'f', '5']) await page.keyboard.press(key);
  const now = await state(page);
  expect(now.iron).toEqual(before.iron);
  expect(now.selection).toEqual(before.selection);
  expect(now.tip.setC).toBe(before.tip.setC);
  expect(now.tool).toBe(before.tool);
  await page.keyboard.press('Escape');
  if (await dialog.isVisible()) await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('.sb-canvas').focus();
  await page.keyboard.press('Space');
  expect((await state(page)).iron.where).not.toBe('down');
});
