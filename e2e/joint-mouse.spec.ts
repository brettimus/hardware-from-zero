import { expect, test } from '@playwright/test';
import { buildWith, clickBoard, button, feedWire, inspect, liftIron, openProject, restIron, state, step, stepUntil } from './helpers';

const J = 'J1.1';

test.beforeEach(async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
});

test('a joint in real time, without step()', async ({ page }) => {
  test.setTimeout(60_000);
  await page.evaluate(() => window.__bench.setRealtime(true));
  const until = (what: 'hot' | 'fed' | 'solid') => page.waitForFunction(([w, id]) => {
    const j = window.__bench.state().joints[id];
    return w === 'hot' ? j.padC > 235 && j.leadC > 235 : w === 'fed' ? j.solder > 0.8 * j.target : j.phase === 'solid';
  }, [what, J] as const);
  await restIron(page, J);
  await until('hot');
  await feedWire(page, J, 'feed', async () => { await until('fed'); });
  await expect.poll(async () => { const j = (await state(page)).joints[J]; return Math.min(j.wetPad, j.wetLead); }).toBeGreaterThan(0.9);
  await page.keyboard.press('Space');
  expect((await state(page)).iron.where).not.toBe('down');
  await until('solid');
  const report = await inspect(page, J);
  // A busy machine sends the end of the feed late, so a little too much solder is possible.
  expect(['good', 'usable'], report.cause).toContain(report.grade);
  expect(report.electrical).toBe('ok');
});

test('a correct joint is good', async ({ page }) => {
  await restIron(page, J);
  await stepUntil(page, { joint: J, hot: 235 }, 4);
  await feedWire(page, J, 'feed', () => stepUntil(page, { joint: J, solder: 0.95 }, 4));
  await step(page, 0.4);
  await liftIron(page, J);
  const s = await state(page);
  expect(s.joints[J].phase).toBe('solid');
  expect(s.habits).toMatchObject({ heatedBoth: true, fedJoint: true, solderOffFirst: true });
  expect(await inspect(page, J)).toMatchObject({ grade: 'good', defect: null, electrical: 'ok' });
});

test('a tip on the pad only leaves the lead cold', async ({ page }) => {
  await restIron(page, J, 'pad');
  await step(page, 2);
  const { joints } = await state(page);
  expect(joints[J].padC).toBeGreaterThan(217);
  expect(joints[J].leadC).toBeLessThan(217);
  await feedWire(page, J, 'feed', () => step(page, 1));
  await liftIron(page, J);
  const report = await inspect(page, J);
  expect(report.defect).toBe('cold-lead');
  expect(report.grade).not.toBe('good');
  expect(report.cause).toMatch(/217 °C/);
});

test('wire on the tip breaks the habit, and the joint is not good', async ({ page }) => {
  await restIron(page, J);
  await feedWire(page, J, 'spot-both', async () => {
    await step(page, 0.4);
    expect((await state(page)).feed.target).toBe('tip');
    await step(page, 1.2);
  });
  await step(page, 1.5);
  await liftIron(page, J);
  expect((await state(page)).habits.fedJoint).toBe(false);
  expect((await inspect(page, J)).grade).not.toBe('good');
});

test('too much wire gives excess solder', async ({ page }) => {
  await restIron(page, J);
  await stepUntil(page, { joint: J, hot: 235 }, 4);
  await feedWire(page, J, 'feed', () => stepUntil(page, { joint: J, solder: 2.2 }, 12));
  await step(page, 0.4);
  await liftIron(page, J);
  const report = await inspect(page, J);
  expect(report.defects).toContain('excess');
  expect(report.grade).not.toBe('good');
});

test('450 °C for a long time damages the joint', async ({ page }) => {
  for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Raise the temperature by 10 °C' }).click();
  expect((await state(page)).tip.setC).toBe(450);
  await step(page, 8);
  await restIron(page, J);
  await stepUntil(page, { joint: J, hot: 235 }, 4);
  await feedWire(page, J, 'feed', () => stepUntil(page, { joint: J, solder: 0.95 }, 4));
  await step(page, 15);
  await liftIron(page, J);
  const report = await inspect(page, J);
  expect(report.defects.some((d) => d === 'lifted-pad' || d === 'burnt'), report.defects.join()).toBe(true);
  expect(report.grade).not.toBe('good');
});

test('a free retry removes the solder from a joint', async ({ page }) => {
  await page.evaluate((id) => { window.__bench.bot.badJoint(id, 'tooShort'); }, J);
  expect((await state(page)).joints[J].solder).toBeGreaterThan(0);
  await button(page, 'Inspect joints').click();
  await clickBoard(page, J);
  expect((await state(page)).selection.joint).toBe(J);
  // The inspection first asks for the player's own opinion about some joints.
  await step(page, 0);
  const skip = button(page, /^Skip these questions/);
  if (await skip.isVisible()) await skip.click();
  await button(page, 'Try again').click();
  expect((await state(page)).joints[J]).toMatchObject({ solder: 0, phase: 'none' });
});

test('project 1 shows the pad and lead temperatures while the iron is down', async ({ page }) => {
  const heat = page.getByRole('region', { name: 'Joint temperature' });
  await expect(heat).toBeHidden();
  await restIron(page, J);
  await step(page, 0.4);
  await expect(heat).toBeVisible();
  const read = async (name: string) => Number((await heat.locator('.sb-heat-row', { hasText: name }).locator('strong').innerText()).replace(' °C', ''));
  let last = 0;
  for (let i = 0; i < 3; i++) {
    const { padC, leadC } = (await state(page)).joints[J];
    expect(Math.abs(await read('Pad') - padC)).toBeLessThanOrEqual(1);
    expect(Math.abs(await read('Lead') - leadC)).toBeLessThanOrEqual(1);
    expect(padC).toBeGreaterThan(last);
    last = padC;
    await step(page, 0.4);
  }
  await liftIron(page, J);
  await expect(heat).toBeHidden();
});
