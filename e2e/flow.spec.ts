import { expect, test, type Page } from '@playwright/test';
import { button, clickBoard, openProject, panel, powerOn, solderAll, state, step, watchErrors } from './helpers';
import { needList } from '../src/bench/game/market';
import { PROJECTS } from '../src/bench/projects';

const phase = async (page: Page) => (await state(page)).phase;

/** From the solder phase to the result panel, with the buttons that the player uses. */
async function testAndFinish(page: Page, title: string): Promise<void> {
  await button(page, 'Inspect joints').click();
  expect(await phase(page)).toBe('inspect');
  const { reports } = await state(page);
  expect(reports!.filter((r) => r.grade !== 'good'), 'joints that are not good').toEqual([]);

  await button(page, 'Test the board').click();
  expect(await phase(page)).toBe('test');
  const result = await powerOn(page);
  expect(result.symptoms).toEqual([]);
  expect(result.works).toBe(true);
  await expect(panel(page)).toContainText(result.summary);

  await panel(page).getByRole('button', { name: 'Finish' }).click();
  const s = await state(page);
  expect(s.phase).toBe('done');
  expect(s.score).toMatchObject({ stars: 3, works: true, allGood: true, thrifty: true });
  await expect(panel(page).getByRole('heading', { name: 'Project complete' })).toBeVisible();
  await expect(panel(page)).toContainText(title);
  await expect(panel(page)).toContainText('3 of 3 stars');
  await expect(panel(page)).toContainText('The board works.');
  await expect(panel(page)).toContainText('Every joint is good.');
}

for (const def of PROJECTS) {
  test(`project ${def.n}, ${def.id}: from the brief to three stars`, async ({ page }) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    await openProject(page, def.id);
    expect(await phase(page)).toBe('brief');
    await expect(panel(page).getByRole('heading', { name: def.title })).toBeVisible();

    await panel(page).getByRole('button', { name: def.shop ? /^Go to the shop/ : /^(Place the parts|Start the repair)$/ }).click();
    if (def.shop) {
      expect(await phase(page)).toBe('shop');
      await page.evaluate(() => window.__bench.bot.buyAnswers());
      const lines = needList(def).length;
      await expect(panel(page).locator('.mk-line.got')).toHaveCount(lines);
      await button(page, 'Go to the board').click();
    }
    expect(await phase(page)).toBe('place');
    await page.evaluate(() => window.__bench.bot.placeAnswers());
    expect(Object.keys((await state(page)).placed)).toHaveLength(def.board.slots.length);

    if (def.board.solderSide === 'bottom') {
      await button(page, 'Flip board to solder').click();
      expect((await state(page)).side).toBe('bottom');
    }
    await page.locator('.sb-action').getByRole('button', { name: 'Start soldering' }).click();
    expect(await phase(page)).toBe('solder');
    expect((await state(page)).side).toBe(def.board.solderSide);
    await solderAll(page);
    await testAndFinish(page, def.title);

    const next = panel(page).getByRole('button', { name: 'Next project' });
    await expect(next).toHaveCount(def.n < PROJECTS.length ? 1 : 0);
    expect(errors).toEqual([]);
  });
}

test('project 2: buy in the drawers and place in the tray', async ({ page }) => {
  await openProject(page, 'light');
  await panel(page).getByRole('button', { name: /^Go to the shop/ }).click();
  const start = (await state(page)).wallet;
  const buy = (name: RegExp) => panel(page).getByRole('button', { name }).click();
  await buy(/^Buy .*red, red, brown/);
  await buy(/^Buy .*Red, 5 mm/);
  await buy(/^Buy .*CR2032 holder/);
  let s = await state(page);
  expect(s.inventory).toMatchObject({ 'res-220r-axial': 10, 'led-red-5mm': 5, 'hold-cr2032': 1 });
  expect(s.wallet).toBeLessThan(start);
  await expect(panel(page).locator('.mk-line.got')).toHaveCount(3);

  // A part that goes back gives the money back.
  const wallet = s.wallet;
  await buy(/^Buy .*Green, 5 mm/);
  expect((await state(page)).wallet).toBeLessThan(wallet);
  await buy(/^Put back .*Green, 5 mm/);
  expect((await state(page)).wallet).toBe(wallet);

  await button(page, 'Go to the board').click();
  // Two parts through the list of places, one part with a click on the board.
  for (const [part, ref] of [['220 Ω', 'R1'], ['CR2032', 'BT1']]) {
    await panel(page).locator('.sbp-part', { hasText: part }).click();
    await panel(page).getByRole('button', { name: new RegExp(`^Place .* at ${ref}$`) }).click();
    expect((await state(page)).placed[ref]).toBeTruthy();
  }
  await panel(page).locator('.sbp-part', { hasText: /LED/i }).click();
  await clickBoard(page, 'D1');
  s = await state(page);
  expect(s.placed).toMatchObject({ R1: { partId: 'res-220r-axial' }, BT1: { partId: 'hold-cr2032' }, D1: { partId: 'led-red-5mm', flipped: false } });
  await expect(panel(page)).toContainText('3 of 3 filled');

  await button(page, 'Flip board to solder').click();
  await button(page, 'Start soldering').click();
  await step(page, 0);
  await solderAll(page);
  await testAndFinish(page, 'Coin cell light');
});
