/**
 * Shared steps for the Solder Bench tests.
 *
 * The tests read state through window.__bench (src/bench/app/debug.ts), not from pixels. With ?test=1 the time of the
 * game moves only in step(), so a slow machine does not change a result. Coordinates come from __bench.point(), and the
 * mouse, key and touch events are real.
 *
 * WebGL draw calls do nothing in most tests. The scene, the camera and the interface still run, but a software renderer
 * needs up to a second for one picture on a busy machine, and no test reads pixels. Tests with { draw: true } draw the
 * real pictures. E2E_DRAW=1 draws them in all tests.
 */
import { expect, type CDPSession, type Locator, type Page } from '@playwright/test';
import type { BenchDebug, PointKind } from '../src/bench/app/debug';
import type { Action, BridgeState, Habits, JointReport, MeterReading, Phase, PlacedPart, Score, TestResult } from '../src/bench/contract';
import { getPart } from '../src/bench/data/parts';
import { needList } from '../src/bench/game/market';
import { getProject } from '../src/bench/projects';

declare global { interface Window { __bench: BenchDebug; __ready?: boolean | 'error' } }

export type XY = { x: number; y: number };
export interface JointView {
  solder: number; target: number; phase: 'none' | 'liquid' | 'solid'; wetPad: number; wetLead: number; padC: number; leadC: number; lifted: boolean; trimmed: boolean;
}
/** The result of __bench.state() while a project is open. */
export interface BenchState {
  screen: 'levels' | 'game'; project: string; phase: Phase; side: 'top' | 'bottom'; tool: string; hand: string;
  selection: { joint: string | null; spot: string; feedTarget: string };
  prompt: string; wallet: number; inventory: Record<string, number>; placed: Record<string, PlacedPart>; time: number;
  iron: { where: 'stand' | 'air' | 'down'; joint: string | null; onBraid: boolean };
  tip: { setC: number; tempC: number; tinned: number; oxide: number; blob: number };
  feed: { active: boolean; melting: boolean; target: string | null };
  progress: { done: number; total: number; next: string | null } | null; plug: { ref: string; into: string } | null;
  mainAction: string | null; focusPart: string | null;
  repair: { refs: string[]; text: string } | null; untrimmed: string[]; seen: string[]; inputs: Record<string, 0 | 1>; coach: { id: string; text: string } | null;
  joints: Record<string, JointView>; bridges: BridgeState[]; reports: JointReport[] | null;
  meter: { a: string | null; b: string | null; reading: MeterReading | null };
  power: { on: boolean; result: TestResult | null; last: TestResult | null; hintLevel: number; battery?: boolean }; score: Score | null; habits: Habits;
}

// ------------------------------------------------------------------- pages

const pageErrors = new WeakMap<Page, string[]>();
/** Uncaught errors of this page since the first call. */
export function watchErrors(page: Page): string[] {
  let list = pageErrors.get(page);
  if (!list) {
    list = [];
    pageErrors.set(page, list);
    page.on('pageerror', (e) => list!.push(e.message));
  }
  return list;
}

/** Make the WebGL draw calls empty. Call it before the page loads. */
export async function skipDrawing(page: Page): Promise<void> {
  await page.addInitScript(() => {
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const) WebGL2RenderingContext.prototype[name] = () => {};
  });
}
export interface OpenOptions { /** Draw the real pictures. */ draw?: boolean }

/** Go to an address of the game and wait until its screen is ready. */
export async function gotoBench(page: Page, query = 'test=1', { draw = !!process.env.E2E_DRAW }: OpenOptions = {}): Promise<void> {
  watchErrors(page);
  if (!draw) await skipDrawing(page);
  // The dev server reloads pages when somebody saves a file. That must not stop a test.
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/bench?${query}`);
  await ready(page);
}
/** Wait until the present screen of the game has loaded. */
export async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__ready === true || window.__ready === 'error', null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__ready), 'the 3D bench starts').toBe(true);
}
/** Open one project in test mode, at its brief. */
export async function openProject(page: Page, id: string, opts?: OpenOptions): Promise<void> {
  await gotoBench(page, `test=1&debug=1&level=${id}`, opts);
  await expect.poll(async () => (await state(page)).project).toBe(id);
}

export const state = (page: Page) => page.evaluate(() => window.__bench.state()) as Promise<BenchState>;
export const step = (page: Page, seconds: number) => page.evaluate((s) => window.__bench.step(s), seconds);
export const dispatch = (page: Page, ...actions: Action[]) => page.evaluate((list) => list.forEach((a) => window.__bench.dispatch(a)), actions);
export const point = (page: Page, at: string, kind: PointKind = 'center'): Promise<XY> => page.evaluate(([a, k]) => window.__bench.point(a, k as PointKind), [at, kind]);

/** A visible button with exactly this name. */
export const button = (page: Page, name: string | RegExp): Locator => page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).filter({ visible: true }).first();
/** The panel of the present step. Its name is the name of the step, for example "Test the board". */
export const panel = (page: Page): Locator => page.locator('.sb-panel');

// ------------------------------------------------------------------ phases

/** Wipe and tin the tip, as a good player does before the first joint. */
export async function cleanTip(page: Page): Promise<void> {
  await dispatch(page, { type: 'wipe' });
  await step(page, 0.7);
  await dispatch(page, { type: 'tin' });
  await step(page, 0.7);
  expect((await state(page)).tip.oxide).toBeLessThan(0.2);
}
/** Buy and place the correct parts, with other parts in some places. Then go to the solder phase. A tip that starts dirty is cleaned. A chip for a socket stays in the bag: see pushChips(). */
export async function buildWith(page: Page, project: string, swap: Record<string, string> = {}, turned: string[] = []): Promise<void> {
  const def = getProject(project)!;
  const buy = needList(def).map((s) => swap[s.ref] ?? s.answer);
  const actions: Action[] = def.shop ? [{ type: 'phase', phase: 'shop' }] : [];
  for (const id of new Set(buy)) {
    const min = getPart(id).minQty;
    actions.push({ type: 'buy', partId: id, qty: Math.max(min, buy.filter((x) => x === id).length) });
  }
  actions.push({ type: 'phase', phase: 'place' });
  // Without `flipped`, a polarized part lands in a random direction.
  const soldered = def.board.slots.filter((s) => s.mount === 'solder');
  for (const s of soldered) {
    actions.push({ type: 'place', ref: s.ref, partId: swap[s.ref] ?? s.answer, flipped: turned.includes(s.ref) });
  }
  await dispatch(page, ...actions);
  const s = await state(page);
  expect(Object.keys(s.placed).sort(), 'every place has a part').toEqual(soldered.map((x) => x.ref).sort());
  await toSolder(page);
  if (def.startTip) await cleanTip(page);
}
/** Push the chips into their sockets, after the sockets are soldered. Returns to the solder phase. */
export async function pushChips(page: Page, turned: string[] = []): Promise<void> {
  const def = getProject((await state(page)).project)!;
  const chips = def.board.slots.filter((s) => s.mount === 'plug');
  await dispatch(page, { type: 'phase', phase: 'place' },
    ...chips.map((s): Action => ({ type: 'place', ref: s.ref, partId: s.answer, flipped: turned.includes(s.ref) })));
  expect(Object.keys((await state(page)).placed)).toHaveLength(def.board.slots.length);
  await toSolder(page);
}
/** Go to the solder phase with the solder side up. All places for soldered parts must be full. */
export async function toSolder(page: Page): Promise<void> {
  await dispatch(page, { type: 'phase', phase: 'solder' });
  const s = await state(page);
  expect(s.phase).toBe('solder');
  if (s.side !== getProject(s.project)!.board.solderSide) await dispatch(page, { type: 'flip' });
  await step(page, 0);
}
/** Take the solder off the joints of a part with flux, braid and the iron. Ends in the place phase with the parts side up. */
export async function desolder(page: Page, ref: string): Promise<void> {
  const { pads } = getProject((await state(page)).project)!.board;
  await toSolder(page);
  for (const { id } of pads.filter((p) => p.slot === ref)) {
    const share = async () => { const j = (await state(page)).joints[id]; return j.solder / j.target; };
    // Two uses of the braid for 3 s are enough for every joint that comes off in a repair.
    for (let use = 0; use < 2 && await share() >= 0.2; use++) {
      await dispatch(page, { type: 'aim', p: null }, { type: 'select', joint: id },
        { type: 'tool', tool: 'flux' }, { type: 'press' }, { type: 'release' },
        { type: 'tool', tool: 'braid' }, { type: 'press' }, { type: 'release' }, { type: 'press' }, { type: 'release' });
      expect((await state(page)).iron).toMatchObject({ where: 'down', joint: id, onBraid: true });
      await step(page, 3);
      await dispatch(page, { type: 'lift' });
      await step(page, 4);
    }
    expect(await share(), `solder that is left on ${id}`).toBeLessThan(0.2);
  }
  await dispatch(page, { type: 'tool', tool: 'solder' }, { type: 'phase', phase: 'place' });
  if ((await state(page)).side !== 'top') await dispatch(page, { type: 'flip' });
  await step(page, 0);
}
export const solderAll = async (page: Page): Promise<void> => { await page.evaluate(() => { window.__bench.bot.solderAll(); }); };
export async function toTest(page: Page): Promise<void> {
  await dispatch(page, { type: 'phase', phase: 'inspect' }, { type: 'phase', phase: 'test' });
  expect((await state(page)).phase).toBe('test');
}
/** Switch the power on with the button, and return the result. */
export async function powerOn(page: Page): Promise<TestResult> {
  await panel(page).getByRole('button', { name: 'Power on' }).click();
  const { power } = await state(page);
  expect(power.on).toBe(true);
  return power.result!;
}
/** The report of one joint. Goes to the inspection. */
export async function inspect(page: Page, joint: string): Promise<JointReport> {
  await dispatch(page, { type: 'phase', phase: 'inspect' });
  const { reports } = await state(page);
  return reports!.find((r) => r.id === joint)!;
}

// -------------------------------------------------------------------- time

type Until = { joint: string; hot?: number; solder?: number; solid?: boolean };
/** Move the time in small steps until the joint has this state: pad and lead at `hot` °C, `solder` parts of the target, or `solid`. */
export async function stepUntil(page: Page, u: Until, maxS = 10): Promise<void> {
  const ok = await page.evaluate(([w, max]) => {
    const done = () => {
      const j = window.__bench.state().joints[w.joint];
      return (w.hot === undefined || (j.padC >= w.hot && j.leadC >= w.hot)) && (w.solder === undefined || j.solder >= w.solder * j.target) && (!w.solid || j.phase === 'solid');
    };
    for (let t = 0; t < max; t += 0.1) { if (done()) return true; window.__bench.step(0.1); }
    return done();
  }, [u, maxS] as const);
  expect(ok, `${JSON.stringify(u)} within ${maxS} s of game time`).toBe(true);
}

// ------------------------------------------------------------------- mouse

/** Fail when something covers the canvas at this point, because an event there would go to the wrong place. */
export async function onCanvas(page: Page, p: XY): Promise<XY> {
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className ?? 'nothing', p);
  expect(hit, `the canvas is free at ${Math.round(p.x)}, ${Math.round(p.y)}`).toBe('sb-canvas');
  return p;
}
export async function clickBoard(page: Page, at: string, kind: PointKind = 'center', opts: { button?: 'left' | 'right' } = {}): Promise<void> {
  const p = await onCanvas(page, await point(page, at, kind));
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y, opts);
}
/** Rest the iron on a joint with the mouse. */
export async function restIron(page: Page, joint: string, spot: 'pad' | 'both' | 'lead' = 'both'): Promise<void> {
  await clickBoard(page, joint, `spot-${spot}`);
  const { iron } = await state(page);
  expect(iron).toMatchObject({ where: 'down', joint });
}
/** Move the wire to a point and hold the mouse button until `hold` has finished. */
export async function feedWire(page: Page, joint: string, at: PointKind, hold: () => Promise<void>): Promise<void> {
  const p = await onCanvas(page, await point(page, joint, at));
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  try { await hold(); } finally { await page.mouse.up(); }
}
/** Lift the iron with the right mouse button, and wait until the solder is solid. */
export async function liftIron(page: Page, joint: string): Promise<void> {
  await page.mouse.click(...(Object.values(await point(page, joint, 'feed')) as [number, number]), { button: 'right' });
  expect((await state(page)).iron.where).not.toBe('down');
  await step(page, 4);
}

// ------------------------------------------------------------------- touch

/**
 * Real touch input, sent with CDP Input.dispatchTouchEvent. Give each finger its own id when two are down.
 * Do not mix it with page.tap while a finger is down: Chromium then drops the pointerup of the held finger.
 */
export class Touchscreen {
  private down = new Map<number, XY>();
  private constructor(private readonly session: CDPSession) {}
  static async open(page: Page): Promise<Touchscreen> { return new Touchscreen(await page.context().newCDPSession(page)); }

  async start(p: XY, id = 0): Promise<void> { this.down.set(id, p); await this.send('touchStart'); }
  async move(p: XY, id = 0): Promise<void> { this.down.set(id, p); await this.send('touchMove'); }
  /** Move two fingers in one event. */
  async moveBoth(a: XY, b: XY): Promise<void> { this.down.set(0, a).set(1, b); await this.send('touchMove'); }
  /** Lift one finger. The others stay down. */
  async end(id = 0): Promise<void> {
    const p = this.down.get(id)!;
    this.down.delete(id);
    await this.session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: this.down.size ? [{ ...p, id }] : [] });
  }
  async tap(p: XY, id = 0): Promise<void> {
    await this.start(p, id);
    await this.end(id);
  }
  private send(type: 'touchStart' | 'touchMove') {
    return this.session.send('Input.dispatchTouchEvent', { type, touchPoints: [...this.down].map(([id, p]) => ({ ...p, id })) });
  }
}
export async function centreOf(l: Locator): Promise<XY> {
  const b = await l.boundingBox();
  if (!b) throw new Error(`Not visible: ${l}`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** Wait until the view has moved to its place. The size of the controls changes at the start of a step, and the view follows. */
export async function settled(page: Page, at: string): Promise<void> {
  let last = '';
  await expect.poll(async () => { const now = JSON.stringify(await point(page, at)); const same = now === last; last = now; return same; }, { intervals: [150] }).toBe(true);
}
/** Where the finger must be so that the tool is at p. The tool is drawn above the finger. */
export async function fingerFor(page: Page, p: XY): Promise<XY> {
  return onCanvas(page, { x: p.x, y: p.y + await page.evaluate(() => window.__bench.touchOffset) });
}
