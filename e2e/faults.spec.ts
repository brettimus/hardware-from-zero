import { expect, test } from '@playwright/test';
import {
  buildWith, button, clickBoard, desolder, dispatch, feedWire, inspect, openProject, panel, powerOn, pushChips, restIron, solderAll, state, step, stepUntil, toSolder, toTest,
} from './helpers';
import { getPart } from '../src/bench/data/parts';
import { getProject } from '../src/bench/projects';
import { repairFaults } from '../src/bench/projects/repair';

test('project 2, LED the wrong way round: it stays dark, and the hints name the cause in steps', async ({ page }) => {
  await openProject(page, 'light');
  await buildWith(page, 'light', {}, ['D1']);
  await solderAll(page);
  await toTest(page);
  const result = await powerOn(page);
  expect(result.works).toBe(false);
  expect(result.outputs).toEqual([expect.objectContaining({ kind: 'led', ref: 'D1', on: false })]);
  expect(result.symptoms).toHaveLength(1);
  const { text, area, cause } = result.symptoms[0];
  expect(text).toBe('The LED stays dark.');
  expect(cause).toContain('D1 is the wrong way round');

  const p = panel(page);
  await expect(p).toContainText(text);
  await expect(p).not.toContainText(area);
  await p.getByRole('button', { name: 'Hint: where to look' }).click();
  await expect(p).toContainText(area);
  await expect(p).not.toContainText(cause);
  await p.getByRole('button', { name: 'Hint: show the cause' }).click();
  await expect(p).toContainText(cause);
  expect((await state(page)).power.hintLevel).toBe(3);

  await p.getByRole('button', { name: 'Finish' }).click();
  expect((await state(page)).score).toMatchObject({ works: false, allGood: true });
  await expect(p.getByRole('heading', { name: 'Project ended' })).toBeVisible();
});

test('project 2, a 22 Ω resistor makes the LED too bright, and the LED still works with 220 Ω', async ({ page }) => {
  await openProject(page, 'light');
  await buildWith(page, 'light', { R1: 'res-22r-axial' });
  await solderAll(page);
  await toTest(page);
  const result = await powerOn(page);
  expect(result.works).toBe(false);
  expect(result.outputs).toEqual([{ kind: 'led', ref: 'D1', on: true, brightness: 1 }]);
  expect(result.supply.ma).toBeGreaterThan(20);
  expect(result.symptoms[0]).toMatchObject({ text: 'The LED is too bright.', refs: ['R1'], cause: expect.stringContaining('R1 is 22 Ω') });
  await expect(panel(page)).toContainText('The LED is too bright.');

  await dispatch(page, { type: 'phase', phase: 'shop' }, { type: 'buy', partId: 'res-220r-axial', qty: 10 }, { type: 'phase', phase: 'place' },
    { type: 'unplace', ref: 'R1' }, { type: 'place', ref: 'R1', partId: 'res-220r-axial' });
  await toSolder(page);
  await solderAll(page);
  await toTest(page);
  expect(await powerOn(page)).toMatchObject({ works: true });
});

test('project 3, a reversed timing capacitor survives, and a turn repairs the board', async ({ page }) => {
  await openProject(page, 'blinker');
  await buildWith(page, 'blinker', {}, ['C1']);
  await solderAll(page);
  await pushChips(page);
  await toTest(page);
  const result = await powerOn(page);
  expect(result.works).toBe(false);
  expect(result.outputs.filter((o) => o.kind === 'smoke')).toEqual([]);
  expect(result.outputs).toContainEqual(expect.objectContaining({ kind: 'led', ref: 'D1', on: true }));
  expect(result.symptoms[0]).toMatchObject({ refs: ['C1'], cause: expect.stringContaining('wrong way round') });

  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'turn', ref: 'C1' });
  await toSolder(page);
  await solderAll(page);
  await toTest(page);
  expect(await powerOn(page)).toMatchObject({ works: true, symptoms: [] });
});

test('project 6, a regulator that smoked stays damaged until a new one is fitted', async ({ page }) => {
  await openProject(page, 'sensor');
  await buildWith(page, 'sensor', {}, ['U1']);
  await solderAll(page);
  await toTest(page);
  const first = await powerOn(page);
  expect(first.works).toBe(false);
  expect(first.outputs).toContainEqual({ kind: 'smoke', ref: 'U1' });

  // Only a turn is not enough.
  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'turn', ref: 'U1' });
  expect((await state(page)).prompt).toBe('U1 is destroyed. Fit a new part.');
  await toSolder(page);
  await solderAll(page);
  await toTest(page);
  const turned = await powerOn(page);
  expect(turned.works).toBe(false);
  expect(turned.symptoms.some((x) => x.refs.includes('U1'))).toBe(true);

  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'unplace', ref: 'U1' });
  const answer = getProject('sensor')!.board.slots.find((x) => x.ref === 'U1')!.answer;
  if (!((await state(page)).inventory[answer] > 0)) {
    await dispatch(page, { type: 'phase', phase: 'shop' }, { type: 'buy', partId: answer, qty: getPart(answer).minQty }, { type: 'phase', phase: 'place' });
  }
  await dispatch(page, { type: 'place', ref: 'U1', partId: answer, flipped: false });
  await toSolder(page);
  await solderAll(page);
  await toTest(page);
  expect(await powerOn(page)).toMatchObject({ works: true, symptoms: [] });
});

test('project 3, a 1 µF capacitor gives the wrong rate', async ({ page }) => {
  await openProject(page, 'blinker');
  await buildWith(page, 'blinker', { C1: 'cap-1u-radial' });
  await solderAll(page);
  await pushChips(page);
  await toTest(page);
  const result = await powerOn(page);
  expect(result.works).toBe(false);
  const led = result.outputs.find((o) => o.kind === 'led')!;
  expect(led).toMatchObject({ ref: 'D1', on: true });
  // Ten times less capacitance than the design, which blinks about once per second.
  expect((led as { blinkHz: number }).blinkHz).toBeGreaterThan(8);
  expect((led as { blinkHz: number }).blinkHz).toBeLessThan(12);
  expect(result.symptoms[0]).toMatchObject({ text: expect.stringContaining('blinks too fast'), refs: ['C1'], cause: 'C1 is 1 µF, and the design needs 10 µF.' });
});

test('project 4, a MOSFET that is not logic-level does not switch the fan fully on', async ({ page }) => {
  await openProject(page, 'switch');
  await buildWith(page, 'switch', { Q1: 'mos-irf540n-to220' });
  await solderAll(page);
  await toTest(page);
  // The fault shows only with S1 at on.
  expect(await powerOn(page)).toMatchObject({ works: false, symptoms: [] });
  await panel(page).getByRole('button', { name: 'S1: on', exact: true }).click();
  const result = (await state(page)).power.result!;
  expect(result.works).toBe(false);
  // The game lets the fan creep, because this MOSFET conducts a little at 3.3 V.
  expect(result.supply.ma).toBeLessThan(50);
  expect(result.outputs).toContainEqual(expect.objectContaining({ label: 'S1 at on', value: 'the fan turns slowly', ok: false }));
  expect(result.symptoms[0]).toMatchObject({ text: 'S1 is at on, but the fan only just moves.', refs: ['Q1'], cause: expect.stringContaining('logic-level') });
});

test('project 7, a 2 kΩ resistor sets a charge current that is not safe', async ({ page }) => {
  await openProject(page, 'ring');
  await buildWith(page, 'ring', { R1: 'res-2k-0805' });
  await solderAll(page);
  await toTest(page);
  const result = await powerOn(page);
  expect(result.works).toBe(false);
  expect(result.outputs).toContainEqual(expect.objectContaining({ label: 'Charge current setting', value: '500 mA (limit of this cell: 40 mA)', ok: false }));
  expect(result.symptoms).toHaveLength(1);
  expect(result.symptoms[0]).toMatchObject({ text: expect.stringContaining('The charge current is set to 500 mA'), refs: ['R1'] });
  await expect(panel(page)).toContainText('Do not connect the battery');
});

test('project 1, too much solder joins supply and ground: the meter beeps and the supply limits', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await solderAll(page);
  for (const joint of ['J1.1', 'J1.2']) {
    await dispatch(page, { type: 'select', joint });
    await step(page, 0);
    await restIron(page, joint);
    await stepUntil(page, { joint, hot: 235 }, 4);
    await feedWire(page, joint, 'feed', () => stepUntil(page, { joint, solder: 2.8 }, 15));
    await page.keyboard.press('Space');
    await step(page, 4);
  }
  expect((await state(page)).bridges).toEqual([expect.objectContaining({ a: 'J1.1', b: 'J1.2' })]);
  await toTest(page);

  const p = panel(page);
  await p.getByRole('button', { name: /^Measure VCC/ }).click();
  const { meter, habits } = await state(page);
  expect(meter.reading).toMatchObject({ beep: true });
  expect(habits.checkedShorts).toBe(true);
  await expect(p).toContainText('It beeps now. This is a short circuit.');

  const result = await powerOn(page);
  expect(result.works).toBe(false);
  expect(result.supply).toMatchObject({ limited: true, ma: 50 });
  await expect(p).toContainText('Current limit reached');
});

test('project 7, braid removes a bridge between 3.3 V and ground', async ({ page }) => {
  await openProject(page, 'ring');
  await buildWith(page, 'ring');
  await solderAll(page);
  await page.evaluate(() => { window.__bench.bot.badJoint('M1.1', 'tooMuch'); });
  expect((await state(page)).bridges).toHaveLength(1);
  await toTest(page);
  await dispatch(page, { type: 'probe', a: 'M1.1', b: 'M1.2' });
  expect((await state(page)).meter.reading!.beep).toBe(true);
  // R7: the charger limits the current, so the supply does not reach its limit. All values name the same fault.
  const short = await powerOn(page);
  expect(short).toMatchObject({ works: false, supply: { limited: false } });
  expect(short.symptoms[0].text).toContain('The charger U1 limits the current to 30 mA');
  expect(short.symptoms[0].cause).toContain('Solder joins the 3.3 V copper to ground.');
  await expect(panel(page)).toContainText('Battery voltage: near 0 V');

  await dispatch(page, { type: 'phase', phase: 'solder' }, { type: 'select', joint: 'M1.1' });
  await step(page, 0);
  await page.keyboard.press('2');
  await clickBoard(page, 'M1.1');
  await page.keyboard.press('3');
  await clickBoard(page, 'M1.1');
  await clickBoard(page, 'M1.1', 'spot-both');
  expect((await state(page)).iron).toMatchObject({ where: 'down', onBraid: true });
  await step(page, 4);
  await page.keyboard.press('Space');
  await step(page, 4);
  expect((await state(page)).bridges).toEqual([]);

  await toTest(page);
  await dispatch(page, { type: 'probe', a: 'M1.1', b: 'M1.2' });
  expect((await state(page)).meter.reading!.beep).toBe(false);
  const after = await powerOn(page);
  expect(after.outputs.find((o) => o.kind === 'text' && o.label === '3.3 V rail')).toMatchObject({ ok: true });
});

test('project 5: find the three faults and repair them', async ({ page }) => {
  // The first repair board always has the faults of seed 1.
  const { faults, preset } = repairFaults(1);
  expect([...faults].sort()).toEqual(['bridge', 'reversed-capacitor', 'reversed-led']);
  const [bridge] = preset.bridges!;

  await openProject(page, 'repair');
  await button(page, 'Start the repair').click();
  await dispatch(page, { type: 'phase', phase: 'inspect' });

  // The inspection shows the bridge, and nothing else.
  const bad = (await state(page)).reports!.filter((r) => r.grade !== 'good');
  expect(bad.map((r) => r.id).sort()).toEqual([bridge.a, bridge.b].sort());
  for (const r of bad) expect(r.defects).toContain('bridge');

  // The meter confirms it.
  await toTest(page);
  await dispatch(page, { type: 'probe', a: bridge.a, b: bridge.b });
  expect((await state(page)).meter.reading).toMatchObject({ beep: true, note: expect.stringContaining('bridge') });

  // The first power test names the LED. A dark LED hides the other faults.
  const power = async () => { await toTest(page); return powerOn(page); };
  const first = await power();
  expect(first.works).toBe(false);
  expect(first.symptoms.map((x) => x.refs)).toEqual([['D1']]);
  expect(first.symptoms[0].cause).toContain('wrong way round');

  // The solder comes off before the part turns.
  const turn = async (ref: string) => {
    await dispatch(page, { type: 'power', on: false }, { type: 'phase', phase: 'place' });
    const button = panel(page).getByRole('button', { name: `Turn ${ref} by 180 degrees` });
    await button.click();
    let now = await state(page);
    expect(now.placed[ref].flipped, `${ref} does not turn while solder holds it`).toBe(true);
    expect(now.prompt).toBe(`Remove the solder from both joints of ${ref} first: flux, braid, iron.`);
    expect(now.selection.joint).toBe(`${ref}.1`);
    await desolder(page, ref);
    await button.click();
    now = await state(page);
    expect(now.placed[ref].flipped).toBe(false);
    await toSolder(page);
    await page.evaluate((r) => { for (const id of [`${r}.1`, `${r}.2`]) window.__bench.bot.goodJoint(id); }, ref);
  };
  await turn('D1');

  const second = await power();
  expect(second.works).toBe(false);
  expect(second.symptoms).toHaveLength(1);
  expect(second.symptoms[0].cause).toMatch(/bridge/);

  await dispatch(page,
    { type: 'phase', phase: 'solder' }, { type: 'select', joint: bridge.a },
    { type: 'tool', tool: 'flux' }, { type: 'press' }, { type: 'release' },
    { type: 'tool', tool: 'braid' }, { type: 'press' }, { type: 'release' }, { type: 'press' }, { type: 'release' });
  expect((await state(page)).iron).toMatchObject({ where: 'down', onBraid: true });
  await step(page, 3);
  await dispatch(page, { type: 'lift' });
  await step(page, 4);
  expect((await state(page)).bridges).toEqual([]);
  await dispatch(page, { type: 'tool', tool: 'solder' });
  // Only the joint under the braid lost solder. The other side of the bridge is good without more work.
  await page.evaluate((a) => { window.__bench.bot.goodJoint(a); }, bridge.a);
  expect(await inspect(page, bridge.b)).toMatchObject({ grade: 'good' });

  await toTest(page);
  await dispatch(page, { type: 'probe', a: bridge.a, b: bridge.b });
  expect((await state(page)).meter.reading!.beep).toBe(false);
  const third = await powerOn(page);
  expect(third.symptoms.map((x) => x.refs)).toEqual([['C1']]);
  await turn('C1');

  expect(await power()).toMatchObject({ works: true, symptoms: [] });
  await panel(page).getByRole('button', { name: 'Finish' }).click();
  expect((await state(page)).score).toMatchObject({ stars: 3, works: true });
});
