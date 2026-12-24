import { expect, test } from '@playwright/test';
import {
  buildWith, button, clickBoard, dispatch, feedWire, openProject, panel, powerOn, pushChips, restIron, solderAll, state, step, stepUntil, toSolder, toTest,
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

test('project 3, a capacitor that smoked stays damaged until a new one is fitted', async ({ page }) => {
  await openProject(page, 'blinker');
  await buildWith(page, 'blinker', {}, ['C1']);
  await solderAll(page);
  await pushChips(page);
  await toTest(page);
  expect((await powerOn(page)).works).toBe(false);

  // Only a turn is not enough.
  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'turn', ref: 'C1' });
  await toSolder(page);
  await solderAll(page);
  await toTest(page);
  const turned = await powerOn(page);
  expect(turned.works).toBe(false);
  expect(turned.symptoms.some((x) => x.refs.includes('C1') && /new capacitor|new part/.test(x.cause))).toBe(true);

  await dispatch(page, { type: 'phase', phase: 'place' }, { type: 'unplace', ref: 'C1' });
  const answer = getProject('blinker')!.board.slots.find((x) => x.ref === 'C1')!.answer;
  if (!((await state(page)).inventory[answer] > 0)) {
    await dispatch(page, { type: 'phase', phase: 'shop' }, { type: 'buy', partId: answer, qty: getPart(answer).minQty }, { type: 'phase', phase: 'place' });
  }
  await dispatch(page, { type: 'place', ref: 'C1', partId: answer, flipped: false });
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
  const result = await powerOn(page);
  expect(result.works).toBe(false);
  // The game lets the fan creep, because this MOSFET conducts a little at 3.3 V.
  expect(result.supply.ma).toBeLessThan(50);
  expect(result.outputs).toContainEqual(expect.objectContaining({ label: 'S1 at ON', value: 'the fan turns slowly', ok: false }));
  expect(result.symptoms[0]).toMatchObject({ text: 'The fan only just moves when S1 is at ON.', refs: ['Q1'], cause: expect.stringContaining('logic-level') });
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
  await p.getByRole('button', { name: /^Set the probes to VCC/ }).click();
  await p.getByRole('button', { name: 'Measure' }).click();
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
  expect((await powerOn(page)).supply.limited).toBe(true);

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
  expect((await powerOn(page)).supply.limited).toBe(false);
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

  // The power test shows the two parts that are the wrong way round.
  const first = await powerOn(page);
  expect(first.works).toBe(false);
  expect(first.symptoms.map((s) => s.refs)).toEqual([['C1'], ['D1']]);
  for (const s of first.symptoms) expect(s.cause).toContain('wrong way round');

  await dispatch(page, { type: 'power', on: false }, { type: 'phase', phase: 'place' });
  await panel(page).getByRole('button', { name: 'Turn D1 by 180 degrees' }).click();
  // C1 smoked, so it goes in the bin. The kit gives a new one.
  await dispatch(page, { type: 'unplace', ref: 'C1' }, { type: 'place', ref: 'C1', partId: getProject('repair')!.board.slots.find((s) => s.ref === 'C1')!.answer, flipped: false });
  await toSolder(page);
  await page.evaluate(() => { for (const id of ['C1.1', 'C1.2', 'D1.1', 'D1.2']) window.__bench.bot.goodJoint(id); });

  // With both parts correct, only the bridge is left.
  await toTest(page);
  const second = await powerOn(page);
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
  await page.evaluate(([a, b]) => { window.__bench.bot.goodJoint(a); window.__bench.bot.goodJoint(b); }, [bridge.a, bridge.b]);

  await toTest(page);
  await dispatch(page, { type: 'probe', a: bridge.a, b: bridge.b });
  expect((await state(page)).meter.reading!.beep).toBe(false);
  const last = await powerOn(page);
  expect(last).toMatchObject({ works: true, symptoms: [] });
  await panel(page).getByRole('button', { name: 'Finish' }).click();
  expect((await state(page)).score!.works).toBe(true);
});
