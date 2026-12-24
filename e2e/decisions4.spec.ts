/** The decisions of playtest round 4 in the real page. The ids are in the names. */
import { expect, test, type Page } from '@playwright/test';
import { button, buildWith, cleanTip, clickBoard, dispatch, feedWire, liftIron, openProject, panel, powerOn, restIron, solderAll, state, step, stepUntil, toSolder, toTest } from './helpers';

const card = (page: Page) => page.locator('.sba-verdict');
/** Names of the visible buttons with the main style. */
const blue = (page: Page) => page.locator('.sb-shell').evaluate((el) => [...new Set([...el.querySelectorAll<HTMLElement>('.btn.main, .sb-act[data-next]')]
  .filter((b) => b.checkVisibility() && b.getAttribute('aria-disabled') !== 'true').map((b) => b.getAttribute('aria-label') ?? b.firstElementChild?.textContent ?? b.textContent))]);
const onBoard = (page: Page) => expect(page.locator('.sb-canvas')).toBeFocused();
/** Hold the wire in the joint until the prompt says that it is enough, and then for `reaction` s more. */
async function feedByPrompt(page: Page, joint: string, reaction: number): Promise<void> {
  await feedWire(page, joint, 'feed', async () => {
    await expect(async () => { await step(page, 0.05); expect((await state(page)).prompt).toBe('Enough solder. Release.'); }).toPass({ intervals: [0], timeout: 10_000 });
    await step(page, reaction);
  });
}

test('R1: the solder comes off D1, the Turn button turns it, and the prompt asks for new joints', async ({ page }) => {
  await openProject(page, 'repair');
  await dispatch(page, { type: 'phase', phase: 'place' });
  await panel(page).getByRole('button', { name: 'Turn D1 by 180 degrees' }).click();
  expect(await state(page)).toMatchObject({ mainAction: 'solder', focusPart: 'D1', placed: { D1: { flipped: true } } });
  await button(page, 'Back to soldering').click();
  await button(page, 'Flip board to solder').click();
  for (const [joint, name] of [['D1.1', 'D1 pad 1'], ['D1.2', 'D1 pad 2']]) {
    expect((await state(page)).prompt).toBe(`Put flux on ${name}, and then lay the braid on it.`);
    // The tool that the prompt asks for has the main style.
    await expect(page.locator('.sb-tool[data-next]')).toContainText('Flux');
    await page.locator('.sb-tool[data-next]').click();
    await clickBoard(page, joint);
    await page.locator('.sb-tool[data-next]').click();
    await clickBoard(page, joint);
    await clickBoard(page, joint, 'spot-both');
    expect((await state(page)).iron).toMatchObject({ where: 'down', onBraid: true, joint });
    await step(page, 3);
    await page.keyboard.press('Space');
    await step(page, 4);
    expect((await state(page)).tool).toBe('solder');
  }
  expect(await state(page)).toMatchObject({ prompt: 'D1 is free of solder. Turn D1.', mainAction: 'turn:D1' });
  expect(await blue(page)).toEqual(['Turn D1']);
  await button(page, 'Turn D1').click();
  expect(await state(page)).toMatchObject({ phase: 'solder', side: 'bottom', tool: 'solder', prompt: 'Solder D1 again.', mainAction: 'rest', placed: { D1: { flipped: false } } });
});

test('R3: a normal reaction after "Enough solder" makes a good joint', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  for (const [joint, reaction] of [['J1.1', 0.3], ['J1.2', 0.5]] as const) {
    await restIron(page, joint);
    await stepUntil(page, { joint, hot: 230 }, 4);
    await feedByPrompt(page, joint, reaction);
    const { solder, target } = (await state(page)).joints[joint];
    expect(solder / target).toBeGreaterThan(0.9);
    expect(solder / target).toBeLessThan(1.3);
    expect(await blue(page)).toEqual(['Lift iron']);
    await liftIron(page, joint);
    await expect(card(page)).toHaveAttribute('data-grade', 'good');
  }
});

test('R8: after a failed test the solder step opens at the pad, and the joint can be made again', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await solderAll(page);
  await dispatch(page, { type: 'retry', joint: 'J1.4' });
  await page.evaluate(() => window.__bench.bot.badJoint('J1.4', 'padOnly'));
  await toTest(page);
  expect((await powerOn(page)).works).toBe(false);
  await panel(page).getByRole('button', { name: 'Power off' }).click();
  expect((await state(page)).repair!.refs).toEqual(['J1.4']);
  await panel(page).getByRole('button', { name: 'Back to soldering' }).click();
  await step(page, 0);
  expect(await state(page)).toMatchObject({ phase: 'solder', side: 'bottom', selection: { joint: 'J1.4' }, prompt: expect.stringContaining('Check J1 pad 4.') });
  await expect(card(page)).toContainText('J1 pad 4');
  await card(page).getByRole('button', { name: 'Try again' }).click();
  expect((await state(page)).joints['J1.4'].solder).toBe(0);
  await onBoard(page);
});

test('R9: Finish needs a test with S1 at on, and then works in both positions', async ({ page }) => {
  await openProject(page, 'switch');
  await buildWith(page, 'switch');
  await solderAll(page);
  await toTest(page);
  await powerOn(page);
  await step(page, 0);
  await panel(page).getByRole('button', { name: 'Finish', exact: true }).click();
  expect(await state(page)).toMatchObject({ phase: 'test', prompt: 'Slide S1 to on and test the fan first.' });
  // VP7: a click on the switch in the picture moves it.
  await clickBoard(page, 'S1');
  expect(await state(page)).toMatchObject({ inputs: { S1: 1 }, power: { result: { works: true } } });
  await clickBoard(page, 'S1');
  expect((await state(page)).inputs).toEqual({ S1: 0 });
  await panel(page).getByRole('button', { name: 'Finish', exact: true }).click();
  expect((await state(page)).score).toMatchObject({ stars: 3, works: true });
});

test('RG1: the keyboard goes on at the board after "Next joint" and "Try again"', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await page.keyboard.press('Escape');
  const joint = async (id: string, amount: number) => {
    await stepUntil(page, { joint: id, hot: 230 }, 4);
    await page.keyboard.down('f');
    await stepUntil(page, { joint: id, solder: amount });
    await page.keyboard.up('f');
    await step(page, 0.4);
    await page.keyboard.press('Space');
    await step(page, 4);
  };
  await page.keyboard.press(']');
  await page.keyboard.press('Enter');
  await joint('J1.1', 0.95);
  await card(page).getByRole('button', { name: 'Next joint' }).focus();
  await page.keyboard.press('Enter');
  await onBoard(page);
  await page.keyboard.press('Enter');
  expect((await state(page)).iron).toMatchObject({ where: 'down', joint: 'J1.2' });
  await joint('J1.2', 0.2);
  await expect(card(page)).toHaveAttribute('data-grade', 'rework');
  await card(page).getByRole('button', { name: 'Try again' }).focus();
  await page.keyboard.press('Enter');
  await onBoard(page);
  expect((await state(page)).joints['J1.2'].solder).toBe(0);
  await page.keyboard.press('Enter');
  expect((await state(page)).iron).toMatchObject({ where: 'down', joint: 'J1.2' });
  await joint('J1.2', 0.95);
  // Enter on a good joint does not heat it again. It goes on to the next one.
  await page.keyboard.press('Enter');
  expect(await state(page)).toMatchObject({ iron: { where: 'air' }, selection: { joint: 'J1.3' } });
  // The care of the tip gives the focus back too, and Enter never leaves the step.
  await button(page, /^Wipe/).focus();
  await page.keyboard.press('Enter');
  await step(page, 0.7);
  await page.keyboard.press('Enter');
  await step(page, 0.7);
  await onBoard(page);
  expect((await state(page)).phase).toBe('solder');
});

test('RG2: after a part is removed, the focus is on its place, and Enter turns no other part', async ({ page }) => {
  await openProject(page, 'light');
  await page.evaluate(() => { window.__bench.bot.buyAnswers(); window.__bench.bot.placeAnswers(); });
  const before = (await state(page)).placed;
  await panel(page).getByRole('button', { name: 'Remove R1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.sbp-slot[data-ref="R1"]')).toBeFocused();
  await page.keyboard.press('Enter');
  const { R1: _gone, ...rest } = before;
  expect((await state(page)).placed).toEqual(rest);
  // A key picks the part, and the next Enter puts it down.
  await page.locator('.sbp-part[data-f="part:res-220r-axial"]').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Place 220 Ω at R1')).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await state(page)).placed.R1).toMatchObject({ partId: 'res-220r-axial' });
});

test('only the action of the prompt is blue, and nothing is blue while the player waits', async ({ page }) => {
  await openProject(page, 'practice');
  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'place', ref: 'J1', partId: 'hdr-1x6', flipped: false });
  await toSolder(page);
  expect(await blue(page)).toEqual(['Wipe']);
  await cleanTip(page);
  await step(page, 0);
  expect(await blue(page)).toEqual([]);
  await restIron(page, 'J1.1');
  await step(page, 0.1);
  expect((await state(page)).prompt).toMatch(/^Wait\./);
  expect(await blue(page)).toEqual([]);
});

test('the first close view shows the joint that the game offers', async ({ page }) => {
  await openProject(page, 'blinker');
  await buildWith(page, 'blinker');
  const { progress } = await state(page);
  expect(progress!.next).toMatch(/^R/);
  await restIron(page, progress!.next!);
});

for (const width of [1000, 1100, 1280]) {
  test(`the prompt bar with two buttons fits beside the panel, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await openProject(page, 'light');
    await page.evaluate(() => { window.__bench.bot.buyAnswers(); window.__bench.bot.placeAnswers(); });
    await button(page, 'Check direction').click();
    await step(page, 0);
    const box = async (sel: string) => (await page.locator(sel).filter({ visible: true }).first().boundingBox())!;
    const bar = await box('.sb-action'), main = await box('.sb-main'), side = await box('.sb-panel'), text = await box('.sb-prompt');
    expect(main.x + main.width).toBeLessThanOrEqual(side.x);
    expect(bar.height).toBeLessThan(150);
    expect(text.width).toBeGreaterThan(120);
  });
}

test('VP2: "Check direction" shows the part that the player turned last, then the others, and the Turn button names the part in view', async ({ page }) => {
  await openProject(page, 'light');
  await page.evaluate(() => { window.__bench.bot.buyAnswers(); window.__bench.bot.placeAnswers(); });
  await dispatch(page, { type: 'turn', ref: 'D1' });
  await step(page, 0);
  for (const ref of ['D1', 'BT1', 'D1']) {
    await button(page, 'Check direction').click();
    await step(page, 5);
    await expect(page.locator('.sb-prompt')).toContainText(`Check the direction of ${ref}.`);
    await expect(button(page, `Turn ${ref}`)).toBeVisible();
  }
});
