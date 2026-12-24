/** The decisions of playtest round 3 in the real page. The ids are in the names. */
import { expect, test, type Page } from '@playwright/test';
import { button, buildWith, desolder, dispatch, openProject, panel, powerOn, pushChips, solderAll, state, step, toSolder, toTest } from './helpers';

const prompt = async (page: Page) => (await state(page)).prompt;
const card = (page: Page) => page.locator('.sba-verdict');
/** Make one joint with the iron and the wire. */
async function solder(page: Page, joint: string): Promise<void> {
  await dispatch(page, { type: 'select', joint }, { type: 'spot', spot: 'both' }, { type: 'press' }, { type: 'release' });
  await page.evaluate((id) => {
    const { step, state, dispatch } = window.__bench;
    const until = (done: () => boolean) => { for (let t = 0; t < 6 && !done(); t += 0.05) step(0.05); };
    const j = () => state().joints[id];
    until(() => j().padC > 230 && j().leadC > 230);
    dispatch({ type: 'press' });
    until(() => j().solder >= 0.95 * j().target);
    dispatch({ type: 'release' });
    step(0.4);
    dispatch({ type: 'lift' });
    step(4);
  }, joint);
}

test('D1: the card cuts a long lead, and a long lead costs only star 2 until the player goes back', async ({ page }) => {
  await openProject(page, 'light');
  await buildWith(page, 'light');
  await solder(page, 'R1.1');
  await expect(card(page)).toHaveAttribute('data-grade', 'good');
  await expect(card(page)).toContainText('The lead is still long.');
  await button(page, 'Cut this lead').click();
  expect((await state(page)).joints['R1.1'].trimmed).toBe(true);
  await expect(card(page).getByText('The lead is still long.').filter({ visible: true })).toHaveCount(0);

  await solder(page, 'R1.2');
  // solderAll() would also cut this lead.
  await page.evaluate(() => { for (const id of ['D1.1', 'D1.2', 'BT1.1', 'BT1.2']) window.__bench.bot.goodJoint(id); });
  await step(page, 0);
  expect((await state(page)).untrimmed).toEqual(['R1.2']);
  await toTest(page);
  await powerOn(page);
  await dispatch(page, { type: 'finish' });
  expect((await state(page)).score).toMatchObject({ stars: 2, works: true });
  await button(page, 'Go back and cut the leads').click();
  expect((await state(page)).phase).toBe('solder');
  await button(page, 'Cut all leads').click();
  await toTest(page);
  await powerOn(page);
  await dispatch(page, { type: 'finish' });
  expect((await state(page)).score!.stars).toBe(3);
});

test('D5: the counter, the Next joint button and the key N go through the joints', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  const count = page.locator('.sba-count');
  await expect(count).toHaveText('Joint 1 of 6');
  await solder(page, 'J1.1');
  await expect(count).toHaveText('Joint 2 of 6');
  await card(page).getByRole('button', { name: 'Next joint' }).click();
  expect((await state(page)).selection.joint).toBe('J1.2');
  await solder(page, 'J1.2');
  await page.keyboard.press('n');
  expect((await state(page)).selection.joint).toBe('J1.3');
  await expect(card(page)).toBeHidden();
  await solderAll(page);
  await step(page, 0);
  await expect(count).toHaveText('All 6 joints have solder');
});

test('D6: the chip goes into its socket after the soldering', async ({ page }) => {
  await openProject(page, 'blinker');
  await buildWith(page, 'blinker');
  expect((await state(page)).plug).toBe(null);
  await solderAll(page);
  await step(page, 0);
  expect((await state(page)).plug).toEqual({ ref: 'U1', into: 'XU1' });
  await button(page, 'Push U1 into its socket').click();
  expect(await state(page)).toMatchObject({ phase: 'place', side: 'top' });
  await button(page, 'Push U1 into its socket').click();
  expect((await state(page)).placed.U1).toBeTruthy();
  await button(page, 'Go to the test').click();
  expect((await state(page)).phase).toBe('test');
});

test('D7: the result stays after power-off, and the place step marks the part', async ({ page }) => {
  await openProject(page, 'light');
  await buildWith(page, 'light', {}, ['D1']);
  await solderAll(page);
  await toTest(page);
  await powerOn(page);
  await button(page, 'Power off').click();
  await expect(panel(page)).toContainText('Last test, power is now off');
  await expect(panel(page)).toContainText('The LED stays dark.');
  await panel(page).getByRole('button', { name: 'Change or turn a part' }).click();
  expect(await state(page)).toMatchObject({ phase: 'place', side: 'top', prompt: 'The LED stays dark. Check D1 here.', repair: { refs: ['D1'] } });
  await expect(panel(page)).toContainText('Check this part.');
  await panel(page).getByRole('button', { name: 'Turn D1 by 180 degrees' }).click();
  expect((await state(page)).repair).toBe(null);
});

test('D8: the battery of project 7 comes after a good test with the power off', async ({ page }) => {
  await openProject(page, 'ring');
  await buildWith(page, 'ring');
  await solderAll(page);
  await pushChips(page);
  await toTest(page);
  const battery = panel(page).getByRole('button', { name: 'Plug in the battery' });
  expect((await powerOn(page)).works).toBe(true);
  await dispatch(page, { type: 'battery' });
  expect((await state(page)).power.battery).toBe(false);
  await panel(page).getByRole('button', { name: 'Power off' }).click();
  await battery.click();
  expect((await state(page)).power.battery).toBe(true);
  await expect(panel(page)).toContainText('The board runs from the battery now.');
  await expect(panel(page).getByRole('button', { name: 'Power on' })).toBeDisabled();
});

test('D9: the fan turns only with S1 at on', async ({ page }) => {
  await openProject(page, 'switch');
  await buildWith(page, 'switch');
  await solderAll(page);
  await toTest(page);
  expect(await powerOn(page)).toMatchObject({ works: false, symptoms: [] });
  expect(await prompt(page)).toBe('S1 is off. Slide S1 to on to test the fan.');
  await button(page, 'Slide S1 to on').click();
  const now = await state(page);
  expect(now.inputs).toEqual({ S1: 1 });
  expect(now.power.result).toMatchObject({ works: true, symptoms: [] });
  await panel(page).getByRole('button', { name: 'S1: off', exact: true }).click();
  expect((await state(page)).power.result!.outputs.find((o) => o.kind === 'motor')).toMatchObject({ on: false });
});

test('D10: the game warns about a hot part before the damage', async ({ page }) => {
  await openProject(page, 'ring');
  await buildWith(page, 'ring');
  await dispatch(page, { type: 'temp', c: 450 });
  await step(page, 6);
  await dispatch(page, { type: 'select', joint: 'M1.4' }, { type: 'press' }, { type: 'release' });
  const seen: string[] = [];
  for (let t = 0; t < 6; t += 0.25) {
    await step(page, 0.25);
    const p = await prompt(page);
    if (seen.at(-1) !== p) seen.push(p);
  }
  const hot = seen.findIndex((x) => x.startsWith('M1 is hot. Lift the iron')), broken = seen.findIndex((x) => x.includes('damaged'));
  expect(hot).toBeGreaterThanOrEqual(0);
  expect(broken).toBeGreaterThan(hot);
});

test('D11: project 1 starts with a dark tip, which passes little heat until it is clean', async ({ page }) => {
  await openProject(page, 'practice');
  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'place', ref: 'J1', partId: 'hdr-1x6', flipped: false });
  await toSolder(page);
  expect(await prompt(page)).toBe('The tip is dark with oxide. Wipe the tip, and then tin it.');
  const heat = async () => {
    await dispatch(page, { type: 'select', joint: 'J1.1' }, { type: 'press' }, { type: 'release' });
    await step(page, 3);
    const { padC } = (await state(page)).joints['J1.1'];
    await dispatch(page, { type: 'lift' });
    await step(page, 0.2);
    return padC;
  };
  expect(await heat()).toBeLessThan(217);
  await expect(card(page)).toContainText('The tip was dark with oxide');
  await step(page, 20);
  await button(page, /^Wipe/).click();
  await step(page, 0.7);
  await button(page, /^Tin/).click();
  await step(page, 0.7);
  await expect(card(page)).toBeHidden();
  expect(await heat()).toBeGreaterThan(217);
});

test('D14: no result card and no blue skip button show while the player takes a part off', async ({ page }) => {
  await openProject(page, 'repair');
  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'turn', ref: 'D1' });
  await toSolder(page);
  await dispatch(page, { type: 'select', joint: 'D1.1' }, { type: 'tool', tool: 'flux' }, { type: 'press' }, { type: 'release' },
    { type: 'tool', tool: 'braid' }, { type: 'press' }, { type: 'release' }, { type: 'press' }, { type: 'release' });
  await step(page, 3);
  await dispatch(page, { type: 'lift' });
  await step(page, 4);
  await expect(card(page)).toBeHidden();
  await expect(page.locator('.sb-shell .btn.main').filter({ visible: true })).toHaveCount(0);
  // One use of the braid with fresh flux empties the joint, and the solder wire comes back to the hand.
  expect(await state(page)).toMatchObject({ prompt: 'Put flux on D1 pad 2, and then lay the braid on it.', tool: 'solder', mainAction: 'flux' });
  await desolder(page, 'D1');
  await panel(page).getByRole('button', { name: 'Turn D1 by 180 degrees' }).click();
  expect((await state(page)).placed.D1.flipped).toBe(false);
});

test('D20: project 1 ends with a result that says what the test found', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await solderAll(page);
  await toTest(page);
  await powerOn(page);
  await expect(panel(page)).toContainText('All 6 test lamps are on. Every lead conducts, and no two leads are joined.');
});
