import { expect, test } from '@playwright/test';
import { SAVE_KEY } from '../src/bench/contract';
import { gotoBench, ready, skipDrawing, state, watchErrors } from './helpers';

test('the home page shows the game, and its button opens it', async ({ page }) => {
  await page.goto('/');
  const section = page.getByRole('region', { name: /Solder Bench/ });
  await expect(section.getByRole('listitem')).toHaveCount(7);
  await section.getByRole('link', { name: 'Open Solder Bench' }).click();
  await expect(page).toHaveURL(/\/bench\/?$/);
  await ready(page);
  expect((await state(page)).screen).toBe('levels');
});

test('the navigation has the game and marks it as the present page', async ({ page }) => {
  await page.goto('/learn');
  const link = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Solder Bench' });
  await expect(link).toHaveAttribute('href', '/bench');
  await link.click();
  await expect(page.getByRole('heading', { name: 'Solder Bench', level: 1 })).toBeVisible();
  await expect(link).toHaveAttribute('aria-current', 'page');
});

test('a link in a chapter opens the brief of its project, when the player finished the project before it', async ({ page }) => {
  await skipDrawing(page);
  const follow = async () => {
    await page.goto('/learn/voltage-current-power');
    await page.getByRole('main').locator('a[href="/bench?level=light"]').first().click();
    await expect(page).toHaveURL(/\/bench\/?\?level=light$/);
    await ready(page);
  };
  await follow();
  expect((await state(page)).screen).toBe('levels');
  await expect(page.getByText('Project 2 opens after project 1. You can unlock all projects in Settings.')).toBeVisible();

  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ v: 1, levels: { practice: { stars: 3, best: 95, done: true } } })), SAVE_KEY);
  await follow();
  expect(await state(page)).toMatchObject({ screen: 'game', project: 'light', phase: 'brief' });
  await expect(page.getByRole('heading', { name: 'Coin cell light', level: 2 })).toBeVisible();
});

test('the search finds the game', async ({ page }) => {
  await page.goto('/learn');
  await page.getByRole('button', { name: 'Search' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search' });
  await dialog.getByRole('searchbox').fill('Solder Bench');
  await expect(dialog.getByRole('link', { name: /^Solder Bench/ }).first()).toBeVisible();
  await dialog.locator('a[href="/bench"]').click();
  await expect(page).toHaveURL(/\/bench\/?$/);
});

for (const path of ['/', '/learn', '/bench']) {
  test(`${path} has no page errors`, async ({ page }) => {
    const errors = watchErrors(page);
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    if (path === '/bench') await gotoBench(page, ''); else await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    expect(errors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
}
