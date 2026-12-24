import { expect, test, type Page } from '@playwright/test';
import { button, dispatch, gotoBench, openProject, ready, solderAll, state, toTest } from './helpers';

const kits = (page: Page) => page.locator('.sb-kit');
const locked = (page: Page) => page.locator('.sb-kit[data-locked]');

/** Finish project 1 with the bot, and go back to the list. */
async function finishFirst(page: Page): Promise<void> {
  await openProject(page, 'practice');
  await page.evaluate(() => window.__bench.bot.placeAnswers());
  await solderAll(page);
  await toTest(page);
  await dispatch(page, { type: 'power', on: true }, { type: 'finish' });
  expect((await state(page)).score!.stars).toBe(3);
  await button(page, 'Level list').click();
  await expect(kits(page).first()).toBeVisible();
  await ready(page);
}

test('a new player sees seven projects, and only the first is open', async ({ page }) => {
  await gotoBench(page);
  await expect(kits(page)).toHaveCount(7);
  await expect(locked(page)).toHaveCount(6);
  await expect(kits(page).first()).not.toHaveAttribute('data-locked');
  await expect(kits(page).first().getByRole('button', { name: 'Open kit' })).toBeVisible();
  await expect(kits(page).nth(1)).toContainText('Finish project 1 first');
  await expect(kits(page).nth(1).getByRole('button')).toHaveCount(0);
});

test('project 1 gives stars and opens project 2, also after a reload', async ({ page }) => {
  await finishFirst(page);
  for (let visit = 0; visit < 2; visit++) {
    await expect(kits(page).first().getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
    await expect(kits(page).nth(1).getByRole('button', { name: 'Open kit' })).toBeVisible();
    await expect(locked(page)).toHaveCount(5);
    await page.reload();
    await ready(page);
  }
});

test('the setting "Unlock all projects" opens and locks the projects', async ({ page }) => {
  await gotoBench(page);
  const toggle = async (on: boolean) => {
    await button(page, 'Settings').click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByRole('switch', { name: /Unlock all projects/ }).setChecked(on);
    await dialog.getByRole('button', { name: 'Close' }).click();
  };
  await toggle(true);
  await expect(locked(page)).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(locked(page)).toHaveCount(0);
  await toggle(false);
  await expect(locked(page)).toHaveCount(6);
});

test('a reset of the progress asks first, and then removes the stars', async ({ page }) => {
  await finishFirst(page);
  await button(page, 'Settings').click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Reset progress' }).click();
  await dialog.getByRole('button', { name: 'Keep progress' }).click();
  await expect(locked(page)).toHaveCount(5);
  await dialog.getByRole('button', { name: 'Reset progress' }).click();
  await dialog.getByRole('button', { name: 'Delete progress' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Progress deleted.');
  await expect(locked(page)).toHaveCount(6);
  await page.reload();
  await ready(page);
  await expect(locked(page)).toHaveCount(6);
  await expect(kits(page).first().getByRole('img', { name: '0 of 3 stars' })).toBeVisible();
});

test('a direct link to a locked project shows the list and the reason (D19)', async ({ page }) => {
  await gotoBench(page, 'test=1&level=ring');
  expect((await state(page)).screen).toBe('levels');
  await expect(page.getByText('Project 7 opens after project 6. You can unlock all projects in Settings.')).toBeVisible();
  await expect(kits(page).nth(6)).toHaveAttribute('data-asked', /.*/);
  // The debug mode of the tests opens it.
  await openProject(page, 'ring');
  expect(await state(page)).toMatchObject({ screen: 'game', project: 'ring', phase: 'brief' });
});

test('a link to an unknown project shows the list', async ({ page }) => {
  await gotoBench(page, 'test=1&level=nothing');
  expect((await state(page)).screen).toBe('levels');
  await expect(kits(page)).toHaveCount(7);
});

test('the Back button of the browser returns to the list, and Forward opens the project', async ({ page }) => {
  await gotoBench(page);
  await kits(page).first().getByRole('button', { name: 'Open kit' }).click();
  await page.waitForFunction(() => window.__ready === true && window.__bench.state().screen === 'game');
  await expect(page).toHaveURL(/level=practice/);
  await page.goBack();
  await expect(kits(page)).toHaveCount(7);
  await expect(kits(page).first()).toBeVisible();
  await expect.poll(async () => (await state(page)).screen).toBe('levels');
  await page.goForward();
  await expect.poll(async () => (await state(page)).project).toBe('practice');
});

test('the safety card shows once, before project 1', async ({ page }) => {
  test.setTimeout(60_000);
  // The card does not show with test=1.
  await gotoBench(page, '');
  const card = page.getByRole('dialog', { name: 'Safety rules' });
  await expect(card).toBeHidden();
  await kits(page).first().getByRole('button', { name: 'Open kit' }).click();
  await expect(card).toBeVisible({ timeout: 25_000 });
  await card.getByRole('button', { name: 'Go to the bench' }).click();
  await expect(card).toBeHidden();
  await button(page, 'Levels').click();
  await expect(kits(page).first()).toBeVisible();
  await ready(page);
  await kits(page).first().getByRole('button', { name: 'Open kit' }).click();
  await page.waitForFunction(() => window.__ready === true && window.__bench.state().screen === 'game');
  await expect(button(page, 'Go to the board')).toBeVisible();
  await expect(card).toBeHidden();
});
