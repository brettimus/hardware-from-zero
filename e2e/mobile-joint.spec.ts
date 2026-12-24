import { expect, test } from '@playwright/test';
import { buildWith, centreOf, fingerFor, inspect, onCanvas, openProject, point, settled, state, step, stepUntil, Touchscreen } from './helpers';

test.beforeEach(async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await settled(page, 'J1.1');
});

test('a joint with real touches: aim, rest the iron, hold to feed, lift with the other thumb', async ({ page }) => {
  const J = 'J1.1';
  const touch = await Touchscreen.open(page);
  // The finger starts at a wrong place and slides to the joint. The tool is above the finger.
  const at = await fingerFor(page, await point(page, J, 'spot-both'));
  await touch.start(await onCanvas(page, { x: at.x + 40, y: at.y + 10 }));
  await touch.move({ x: at.x + 15, y: at.y + 4 });
  await touch.move(at);
  expect((await state(page)).iron.where, 'the finger only aims').not.toBe('down');
  await touch.end();
  expect((await state(page)).iron).toMatchObject({ where: 'down', joint: J });

  await stepUntil(page, { joint: J, hot: 235 }, 4);
  await touch.start(await fingerFor(page, await point(page, J, 'feed')));
  expect((await state(page)).feed.active).toBe(true);
  await stepUntil(page, { joint: J, solder: 0.95 }, 4);
  await touch.end();
  expect((await state(page)).feed.active).toBe(false);
  await step(page, 0.4);

  await touch.tap(await centreOf(page.getByRole('button', { name: /^Lift/ })), 1);
  await expect.poll(async () => (await state(page)).iron.where).not.toBe('down');
  await step(page, 4);
  const report = await inspect(page, J);
  expect(['good', 'usable'], report.cause).toContain(report.grade);
  expect(report.electrical).toBe('ok');
});

test('the Lift button works while the first finger is still on the board', async ({ page }) => {
  const J = 'J1.1';
  const touch = await Touchscreen.open(page);
  // A touch that does not move acts at the finger, and the iron goes to the usual place on that joint.
  await touch.tap(await onCanvas(page, await point(page, J)));
  expect((await state(page)).iron).toMatchObject({ where: 'down', joint: J });
  await stepUntil(page, { joint: J, hot: 235 }, 4);
  await touch.start(await fingerFor(page, await point(page, J, 'feed')), 0);
  await stepUntil(page, { joint: J, solder: 0.8 }, 4);
  const lift = await centreOf(page.getByRole('button', { name: /^Lift/ }));
  await touch.start(lift, 1);
  await touch.end(1);
  await expect.poll(async () => (await state(page)).iron.where).not.toBe('down');
  await touch.end(0);
  expect((await state(page)).feed.active).toBe(false);
});

test('a still finger rests the iron at the joint after any time', async ({ page }) => {
  const J = 'J1.1';
  const touch = await Touchscreen.open(page);
  const at = await onCanvas(page, await point(page, J));
  await touch.start(at);
  await page.waitForTimeout(900);
  // Less than 10 px is not a move.
  await touch.move({ x: at.x + 4, y: at.y - 3 });
  await page.waitForTimeout(300);
  expect((await state(page)).iron.where).not.toBe('down');
  await touch.end();
  expect((await state(page)).iron).toMatchObject({ where: 'down', joint: J });
});

test('a finger directly on the joint also feeds the joint', async ({ page }) => {
  const J = 'J1.1';
  const touch = await Touchscreen.open(page);
  // A touch that does not move acts at the finger, and the iron goes to the usual place on that joint.
  await touch.tap(await onCanvas(page, await point(page, J)));
  expect((await state(page)).iron).toMatchObject({ where: 'down', joint: J });
  await stepUntil(page, { joint: J, hot: 235 }, 4);
  await touch.start(await onCanvas(page, await point(page, J)));
  await step(page, 0.3);
  expect((await state(page)).feed).toMatchObject({ active: true, target: 'joint' });
  await touch.end();
});
