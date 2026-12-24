import { describe, expect, it } from 'vitest';
import type { BridgeState, CircuitCtx, IWorld, JointState, PlacedPart, ProjectDef, Pt, TestResult } from '../contract';
import { PARTS, getPart } from '../data/parts';
import { fits, needList } from '../game/market';
import { solderAll } from '../sim/bots';
import { createCircuit } from '../sim/circuit';
import { solderTarget } from '../sim/geometry';
import { createWorld } from '../sim/world';
import { astableHz, blinkerProject } from './blinker';
import { PROJECTS, getProject } from './index';
import { type BenchResult, lightProject, tapped } from './light';
import { practiceProject } from './practice';
import { REPAIR_FAULTS, makeRepairProject, repairFaults, repairProject } from './repair';

interface Change {
  /** Slot to part id. null leaves the slot empty. */
  parts?: Record<string, string | null>;
  flip?: string[];
  open?: string[];
  weak?: string[];
  bridges?: [string, string][];
  damaged?: string[];
}

function placedFor(p: ProjectDef, { parts = {}, flip = [] }: Change = {}): PlacedPart[] {
  return p.board.slots.filter((s) => parts[s.ref] !== null)
    .map((s) => ({ ref: s.ref, partId: parts[s.ref] ?? s.answer, flipped: flip.includes(s.ref) }));
}
const build = (p: ProjectDef, placed: PlacedPart[], preset?: { joints?: Record<string, Partial<JointState>>; bridges?: BridgeState[] }) =>
  createWorld({ board: p.board, alloy: p.alloy, seed: 3, preset, parts: placed.map((q) => ({ placed: q, type: getPart(q.partId) })) });
const circuit = (p: ProjectDef, world: IWorld, placed: PlacedPart[]): CircuitCtx =>
  createCircuit({ board: p.board, world, placed, getPart, supply: p.supply, seed: 1 });

/** Test a board with finished joints and the given changes. */
function ctxOf(p: ProjectDef, c: Change = {}): CircuitCtx {
  const placed = placedFor(p, c);
  const joints: Record<string, Partial<JointState>> = {};
  for (const pad of p.board.pads) {
    const full = solderTarget(pad, p.board.thickness);
    joints[pad.id] = { solder: c.open?.includes(pad.id) ? 0 : full, wetPad: 0.95, wetLead: c.weak?.includes(pad.id) ? 0.3 : 0.95 };
  }
  const world = build(p, placed, { joints, bridges: (c.bridges ?? []).map(([a, b]) => ({ a, b, solder: 0.5 })) });
  for (const ref of c.damaged ?? []) world.partHeat[ref].damaged = true;
  return circuit(p, world, placed);
}
const test = (p: ProjectDef, c?: Change) => p.evaluate(ctxOf(p, c)) as BenchResult;
const led = (r: TestResult) => r.outputs.find((o) => o.kind === 'led')!;
const smoke = (r: TestResult) => r.outputs.find((o) => o.kind === 'smoke');

/** Every failure must have all three hint steps and a finite supply reading. */
function broken(r: TestResult): TestResult {
  expect(r.works).toBe(false);
  expect(r.symptoms.length).toBeGreaterThan(0);
  for (const s of r.symptoms) {
    for (const t of [s.text, s.area, s.cause]) {
      expect(t).toMatch(/[.]$/);
      expect(t).not.toMatch(/undefined|NaN|Infinity|null/);
    }
    expect(s.refs.length).toBeGreaterThan(0);
  }
  expect(Number.isFinite(r.supply.ma)).toBe(true);
  return r;
}

/** Distance from a point to a track. */
function near(pts: Pt[], p: Pt): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz));
  }
  return best;
}
function crosses(a: Pt[], b: Pt[]): boolean {
  const turn = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return a.some((p, i) => i > 0 && b.some((r, k) => k > 0
    && turn(a[i - 1], p, b[k - 1]) * turn(a[i - 1], p, r) < 0 && turn(b[k - 1], r, a[i - 1]) * turn(b[k - 1], r, p) < 0));
}

const ALL = [practiceProject, lightProject, blinkerProject, repairProject];

describe.each(ALL.map((p) => [p.id, p] as const))('%s: definition', (_id, p) => {
  it('has an answer in the catalogue that fits each slot', () => {
    for (const s of p.board.slots) {
      expect(PARTS[s.answer], s.answer).toBeDefined();
      expect(fits(getPart(s.answer), s), s.ref).toBe(true);
      if (s.given) expect(fits(getPart(s.given), s), s.ref).toBe(true);
      expect(s.want).not.toBe('');
    }
  });
  it('has probe points for VCC and GND on the solder side', () => {
    for (const net of ['VCC', 'GND']) expect(p.board.probes.some((q) => q.net === net && q.side === p.board.solderSide)).toBe(true);
  });
  it('joins every pad and test point of a net with copper', () => {
    for (const net of new Set(p.board.pads.map((q) => q.net))) {
      const traces = p.board.traces.filter((t) => t.net === net);
      const spots = [...p.board.pads.filter((q) => q.net === net).map((q) => ({ ...q, r: q.w / 2, side: null })), ...p.board.probes.filter((q) => q.net === net).map((q) => ({ ...q, r: 0.3 }))];
      const reached = new Set([spots[0].id]);
      const used = new Set<number>();
      for (let grew = true; grew;) {
        grew = false;
        traces.forEach((t, i) => {
          if (used.has(i)) return;
          const on = spots.filter((q) => (q.side === null || q.side === t.side) && near(t.pts, q) <= t.width / 2 + q.r);
          const meets = [...used].some((k) => traces[k].side === t.side && (t.pts.some((q) => near(traces[k].pts, q) < 0.5) || traces[k].pts.some((q) => near(t.pts, q) < 0.5)));
          if (!meets && !on.some((q) => reached.has(q.id))) return;
          used.add(i);
          on.forEach((q) => reached.add(q.id));
          grew = true;
        });
      }
      expect(spots.map((q) => q.id).filter((id) => !reached.has(id)), net).toEqual([]);
    }
  });
  it('keeps copper of different nets apart', () => {
    for (const t of p.board.traces) {
      for (const q of p.board.pads) if (q.net !== t.net) expect(near(t.pts, q) - t.width / 2 - q.w / 2, `${t.net} to ${q.id}`).toBeGreaterThan(0.15);
      for (const o of p.board.traces) {
        if (o.net === t.net || o.side !== t.side) continue;
        const gap = Math.min(...o.pts.map((q) => near(t.pts, q)), ...t.pts.map((q) => near(o.pts, q))) - (t.width + o.width) / 2;
        expect(gap, `${t.net} to ${o.net}`).toBeGreaterThan(0.15);
        expect(crosses(t.pts, o.pts), `${t.net} crosses ${o.net}`).toBe(false);
      }
    }
  });
  it('has no text with a wrong character and a schematic that names every part', () => {
    expect(p.schematic).toMatch(/^<svg [^>]*viewBox=/);
    expect(p.schematic).toContain('currentColor');
    expect(p.schematic).not.toMatch(/undefined|NaN/);
    for (const s of p.board.slots) if (s.package !== 'dip-8' || s.mount === 'plug') expect(p.schematic).toContain(s.ref);
    expect([...p.lessons, p.story, p.tagline, ...p.coach.map((c) => c.text)].join(' ')).not.toMatch(/!/);
  });
  it('uses each coach id once', () => {
    expect(new Set(p.coach.map((c) => c.id)).size).toBe(p.coach.length);
    expect(new Set(p.coach.map((c) => c.when)).size).toBe(p.coach.length);
  });
});

describe.each([lightProject, blinkerProject].map((p) => [p.id, p] as const))('%s: shop', (_id, p) => {
  const items = p.shop!.stalls.flatMap((s) => s.items);
  it('sells catalogue parts, each in one drawer', () => {
    for (const i of items) expect(PARTS[i.partId], i.partId).toBeDefined();
    expect(new Set(items.map((i) => i.partId)).size).toBe(items.length);
  });
  it('sells every part that the player needs', () => {
    for (const s of needList(p)) expect(items.map((i) => i.partId)).toContain(s.answer);
  });
  it('sells wrong parts that also fit the slots', () => {
    const answers = new Set(needList(p).map((s) => s.answer));
    const traps = items.filter((i) => !answers.has(i.partId) && needList(p).some((s) => fits(getPart(i.partId), s)));
    expect(traps.length).toBeGreaterThanOrEqual(5);
  });
  it('has a budget for the answers and some spares', () => {
    const cost = [...new Set(needList(p).map((s) => s.answer))].reduce((n, id) => n + getPart(id).priceFen * getPart(id).minQty, 0);
    expect(p.shop!.budgetFen).toBeGreaterThanOrEqual(cost * 1.25);
    expect(p.shop!.budgetFen).toBeLessThanOrEqual(cost * 2.5);
  });
});

describe('boards that a careful player solders', () => {
  it.each([practiceProject, lightProject, blinkerProject].map((p) => [p.id, p] as const))('%s works', (_id, p) => {
    const placed = placedFor(p);
    const world = build(p, placed);
    expect(solderAll(world).filter((r) => r.grade !== 'good')).toEqual([]);
    const ctx = circuit(p, world, placed);
    const r = p.evaluate(ctx) as BenchResult;
    expect(r.symptoms).toEqual([]);
    expect(r).toMatchObject({ works: true, weakJoints: [], supply: { limited: false } });
    expect(r.outputs.every((o) => o.kind !== 'text' || o.ok)).toBe(true);
    expect(p.evaluate(tapped(ctx)).works).toBe(true);
  });
});

describe('refs name the joints when a joint is the cause (R8)', () => {
  it('for an open joint, a bridge between two known pads, and the tester of project 1', () => {
    expect(test(practiceProject, { open: ['J1.4'] }).symptoms[0]).toMatchObject({ refs: ['J1.4'], cause: expect.not.stringContaining('Inspect') });
    expect(test(practiceProject, { bridges: [['J1.3', 'J1.4']] }).symptoms[0].refs).toEqual(['J1.3', 'J1.4']);
    expect(test(lightProject, { open: ['R1.2'] }).symptoms[0].refs).toEqual(['R1.2']);
    expect(test(blinkerProject, { open: ['XU1.6'] }).symptoms[0].refs).toEqual(['XU1.6']);
    expect(test(lightProject, { bridges: [['D1.1', 'D1.2']] }).symptoms[0].refs).toEqual(['D1.1', 'D1.2']);
  });
  it('a dim LED shows its current and stays below the light that a player can see', () => {
    const r = test(lightProject, { parts: { R1: 'res-22k-axial' } });
    expect(r.supply.ma).toBe(0.05);
    expect(led(r)).toMatchObject({ on: true });
    const l = led(r);
    expect(l.kind === 'led' && l.brightness).toBeLessThan(0.05);
  });
});

describe('practice', () => {
  const p = practiceProject;
  it('works in both directions of the header', () => {
    expect(test(p).works).toBe(true);
    const r = test(p, { flip: ['J1'], open: ['J1.2'] });
    expect(broken(r).symptoms[0].area).toContain('J1 pad 2');
  });
  it('shows one test lamp for each lead', () => {
    const r = test(p);
    expect(r.outputs.filter((o) => o.kind === 'text' && /^Test lamp \d \(/.test(o.label) && o.value === 'on')).toHaveLength(6);
    expect(r.summary).toContain('All 6 test lamps are on.');
  });
  it('starts with a dark, dry tip, and the first solder step asks to wipe and tin', () => {
    expect(p.startTip).toEqual({ oxide: 0.9, tinned: 0 });
    expect(p.coach.find((c) => c.when === 'start-solder')!.text).toMatch(/Wipe.*Tin/);
  });
  it('names the open pins', () => {
    const r = broken(test(p, { open: ['J1.3', 'J1.5'] }));
    expect(r.symptoms[0].cause).toContain('J1 pad 3, J1 pad 5');
    expect(r.symptoms[0].text).toContain('2 test lamps stay dark');
    expect(r.outputs.slice(0, 6).map((o) => o.kind === 'text' && o.value)).toEqual(['on', 'on', 'dark', 'on', 'dark', 'on']);
  });
  it('reaches the current limit when VCC and GND are joined', () => {
    expect(broken(test(p, { bridges: [['J1.1', 'J1.2']] })).supply).toMatchObject({ limited: true, ma: 50 });
  });
  it('names a bridge between two signal pins', () => {
    const r = broken(test(p, { bridges: [['J1.3', 'J1.4'], ['J1.4', 'J1.5']] }));
    expect(r.supply.limited).toBe(false);
    expect(r.outputs[6]).toMatchObject({ value: '3 and 4, 4 and 5', ok: false });
  });
  it('fails without a header, and with no solder', () => {
    broken(test(p, { parts: { J1: null } }));
    expect(broken(p.evaluate(circuit(p, build(p, placedFor(p)), placedFor(p)))).supply.ma).toBe(0);
  });
});

describe('light', () => {
  const p = lightProject;
  it('lights the LED with about 5 mA', () => {
    const r = test(p);
    expect(r.works).toBe(true);
    expect(r.supply.ma).toBeCloseTo(4.5, 1);
    expect(led(r)).toMatchObject({ on: true });
  });
  it('stays dark with a reversed LED', () => {
    const r = broken(test(p, { flip: ['D1'] }));
    expect(led(r)).toMatchObject({ on: false });
    expect(r.symptoms[0].cause).toContain('wrong way round');
  });
  it('is too bright with 22 Ω, and the LED still works', () => {
    const r = broken(test(p, { parts: { R1: 'res-22r-axial' } }));
    expect(led(r)).toEqual({ kind: 'led', ref: 'D1', on: true, brightness: 1 });
    expect(r.symptoms[0]).toMatchObject({ text: 'The LED is too bright.', refs: ['R1'], cause: expect.stringMatching(/22 Ω, so about 45 mA.*20 mA all the time.*ages fast.*Fit 220 Ω/) });
    expect(r.supply).toMatchObject({ ma: 45.5, limited: false });
  });
  it('names both faults when the bridge that burnt the LED is still there', () => {
    const r = broken(test(p, { bridges: [['R1.1', 'R1.2']], damaged: ['D1'] }));
    expect(led(r)).toEqual({ kind: 'led', ref: 'D1', on: false, brightness: 0 });
    expect(r.symptoms[0].cause).toMatch(/new LED of the same kind.*First remove the solder.*R1/);
    expect(broken(test(p, { damaged: ['D1'], flip: ['D1'] })).symptoms[0].cause).toMatch(/new LED.*turn it/);
  });
  it('is too dim with 22 kΩ, and dim but visible with 1 kΩ', () => {
    const r = broken(test(p, { parts: { R1: 'res-22k-axial' } }));
    expect(led(r)).toMatchObject({ on: true });
    expect((led(r) as { brightness: number }).brightness).toBeLessThan(0.1);
    const k = test(p, { parts: { R1: 'res-1k-axial' } });
    expect(k.works).toBe(true);
    expect(k.summary).toContain('dim');
  });
  it('stays dark with a blue LED, which needs more than 3 V', () => {
    expect(broken(test(p, { parts: { D1: 'led-blue-5mm' } })).symptoms[0].cause).toContain('3.1 V');
  });
  it('works with a green LED and notes the colour', () => {
    const r = test(p, { parts: { D1: 'led-green-5mm' } });
    expect(r.works).toBe(true);
    expect(r.outputs).toContainEqual(expect.objectContaining({ kind: 'text', ok: false }));
  });
  it.each(['BT1.1', 'BT1.2', 'R1.1', 'R1.2', 'D1.1', 'D1.2'])('stays dark when %s is open, and names the joint', (pad) => {
    const r = broken(test(p, { open: [pad] }));
    expect(led(r)).toMatchObject({ on: false });
    expect(r.symptoms[0].cause).toContain(pad.replace('.', ' pad '));
    expect(r.supply.ma).toBe(0);
  });
  it('goes dark when a bridge joins the LED pads', () => {
    const r = broken(test(p, { bridges: [['D1.1', 'D1.2']] }));
    expect(led(r)).toMatchObject({ on: false });
    expect(r.supply.ma).toBeCloseTo(13.6, 1);
  });
  it('reaches the current limit with VCC joined to GND', () => {
    expect(broken(test(p, { bridges: [['BT1.1', 'BT1.2']] })).supply.limited).toBe(true);
  });
  it('burns the LED when a bridge goes past the resistor', () => {
    const r = broken(test(p, { bridges: [['R1.1', 'R1.2']] }));
    expect(led(r)).toMatchObject({ on: false, burnt: true });
    expect(r.symptoms[0].cause).toContain('fit a new LED of the same kind');
    // A burnt LED is open, so no current flows after the flash.
    expect(r.supply).toMatchObject({ ma: 0, limited: false });
  });
  it('stays dark with a reversed holder, a missing part or a damaged LED', () => {
    expect(broken(test(p, { flip: ['BT1'] })).symptoms[0].refs).toEqual(['BT1']);
    expect(broken(test(p, { parts: { R1: null } })).symptoms[0].cause).toContain('R1');
    expect(broken(test(p, { damaged: ['D1'] })).symptoms[0].cause).toContain('damaged');
  });
  it('works with a weak joint, reports it, and fails in the tap test', () => {
    const ctx = ctxOf(p, { weak: ['R1.2'] });
    const r = p.evaluate(ctx) as BenchResult;
    expect(r).toMatchObject({ works: true, weakJoints: ['R1.2'] });
    expect(broken(p.evaluate(tapped(ctx))).symptoms[0].cause).toContain('R1 pad 2');
  });
});

describe('blinker', () => {
  const p = blinkerProject;
  const hz = (r: TestResult) => (led(r) as { blinkHz?: number }).blinkHz;
  it('blinks at the rate that the values give', () => {
    const r = test(p);
    expect(r.works).toBe(true);
    expect(hz(r)).toBeCloseTo(1.44 / ((10e3 + 2 * 68e3) * 10e-6), 5);
    expect(hz(r)).toBeCloseTo(astableHz(10e3, 68e3, 10e-6), 5);
    expect(led(r)).toMatchObject({ on: true });
    expect(r.supply.ma).toBeLessThan(30);
  });
  it.each([
    ['C1', 'cap-1u-radial', 9.86, 'too fast'], ['C1', 'cap-100u-radial', 0.0986, 'too slowly'], ['R2', 'res-22k-axial', 2.67, 'too fast'],
    ['R2', 'res-47k-axial', 1.38, 'too fast'], ['R2', 'res-100k-axial', 0.686, 'too slowly'],
  ])('has the wrong rate with %s = %s', (ref, id, rate, text) => {
    const r = broken(test(p, { parts: { [ref]: id } }));
    expect(hz(r)).toBeCloseTo(rate, 1);
    expect(r.symptoms[0].text).toContain(text);
    expect(r.symptoms[0].refs).toEqual([ref]);
  });
  it('tells when R1 and R2 are exchanged', () => {
    expect(broken(test(p, { parts: { R1: 'res-68k-axial', R2: 'res-10k-axial' } })).symptoms[0].cause).toContain('Exchange');
  });
  it('gets hot and reaches the current limit when the IC is turned round', () => {
    const r = broken(test(p, { flip: ['U1'] }));
    expect(r.supply).toEqual({ volts: 1.5, limited: true, ma: 100 });
    expect(r.outputs).toContainEqual(expect.objectContaining({ kind: 'text', ref: 'U1', ok: false }));
    expect(led(r)).toMatchObject({ on: false });
  });
  it('does not care about the direction of the socket', () => {
    expect(test(p, { flip: ['XU1'] }).works).toBe(true);
  });
  it('stays on with a reversed timing capacitor, with no smoke and no damage', () => {
    const r = broken(test(p, { flip: ['C1'] }));
    expect(smoke(r)).toBeUndefined();
    expect(led(r)).toMatchObject({ on: true });
    expect(hz(r)).toBeUndefined();
    expect(r.symptoms[0]).toMatchObject({ refs: ['C1'], text: expect.stringContaining('does not blink at the correct rate'), cause: expect.stringMatching(/wrong way round.*leaks.*survives/) });
    expect(r.supply).toMatchObject({ volts: 9, limited: false });
  });
  it('works with a capacitor for 6.3 V, which gets at most 6 V, and says that the margin is small', () => {
    const r = test(p, { parts: { C1: 'cap-10u-radial-6v3' } });
    expect(r.works).toBe(true);
    expect(r.summary).toMatch(/6\.3 V.*up to 6 V.*margin is too small/);
    expect(test(p).summary).not.toMatch(/order/);
  });
  it('has a remark for a dim LED and for another filter capacitor', () => {
    expect(test(p, { parts: { R3: 'res-1k-axial' } }).summary).toMatch(/R3 is 1 kΩ.*330 Ω/);
    expect(test(p, { parts: { C2: 'cap-100n-disc' } }).summary).toMatch(/C2 is 100 nF.*10 nF/);
  });
  it('says the correct number of joints in the coach text', () => {
    const joints = p.board.pads.length;
    expect(joints).toBe(22);
    expect(p.coach.find((c) => c.when === 'start-solder')!.text).toContain(`${joints} joints`);
  });
  it('does not blink with the wrong IC', () => {
    const r = broken(test(p, { parts: { U1: 'ic-lm358-dip8' } }));
    expect(led(r)).toMatchObject({ on: false });
    expect(r.symptoms[0].cause).toContain('LM358');
  });
  it('stays dark with a reversed LED, which hides what the timer does', () => {
    expect(broken(test(p, { flip: ['D1'] })).symptoms[0].refs).toEqual(['D1']);
    const both = broken(test(p, { flip: ['D1', 'C1'] }));
    expect(both.symptoms.map((s) => s.refs[0])).toEqual(['D1']);
    expect(led(both)).toMatchObject({ on: false });
  });
  it('has a failed capacitor that is open and says which one to fit', () => {
    for (const [c, cause] of [
      [{ damaged: ['C1'] }, /bulged.*same kind\.$/],
      [{ damaged: ['C1'], flip: ['C1'] }, /same kind\. Turn it/],
    ] as [Change, RegExp][]) {
      const r = broken(test(p, c));
      expect(smoke(r)).toBeUndefined();
      expect(r.symptoms[0]).toMatchObject({ refs: ['C1'], text: expect.stringContaining('blinks too fast to see'), cause: expect.stringMatching(cause) });
      expect(hz(r)).toBeUndefined();
    }
  });
  it('stays dark with a damaged IC or a damaged LED', () => {
    expect(broken(test(p, { damaged: ['U1'] })).symptoms[0].cause).toMatch(/new IC of the same kind/);
    expect(broken(test(p, { damaged: ['D1'] })).symptoms[0].cause).toMatch(/new LED of the same kind/);
  });
  it('asks for the IC when only the socket is there', () => {
    expect(broken(test(p, { parts: { U1: null } })).symptoms[0].cause).toMatch(/U1 is not in its socket.*push it in/);
  });
  it('is too bright with 100 Ω at R3, burns with 22 Ω, and is too dim with 68 kΩ', () => {
    const bright = broken(test(p, { parts: { R3: 'res-100r-axial', C1: 'cap-1u-radial' } }));
    expect(led(bright)).toMatchObject({ on: true });
    expect(bright.symptoms.map((s) => s.refs)).toEqual([['R3'], ['C1']]);
    expect(led(broken(test(p, { parts: { R3: 'res-22r-axial' } })))).toMatchObject({ burnt: true, on: false });
    expect(broken(test(p, { parts: { R3: 'res-68k-axial' } })).symptoms[0].text).toContain('dim');
  });
  it.each([
    ['BT1.1', false, 'dark'], ['XU1.1', false, 'dark'], ['XU1.8', false, 'dark'], ['XU1.3', false, 'dark'], ['R3.1', false, 'dark'], ['D1.2', false, 'dark'],
    ['XU1.2', false, 'does not start'], ['XU1.6', true, 'does not blink'], ['XU1.7', false, 'lights once'], ['XU1.4', true, 'stops'],
    ['R1.1', true, 'does not blink'], ['R2.2', true, 'does not blink'], ['C1.1', true, 'too fast'],
  ])('with %s open: LED on = %s, "%s"', (pad, on, text) => {
    const r = broken(test(p, { open: [pad] }));
    expect(led(r)).toMatchObject({ on });
    expect(r.symptoms[0].text).toContain(text);
    expect(r.symptoms[0].cause).toContain(pad.replace('.', ' pad '));
  });
  it('still blinks without the filter capacitor, and notes it', () => {
    for (const c of [{ open: ['C2.1'] }, { open: ['XU1.5'] }, { parts: { C2: null } }]) {
      const r = test(p, c);
      expect(r.works).toBe(true);
      expect(r.outputs).toContainEqual(expect.objectContaining({ ref: 'C2', ok: false }));
    }
  });
  it.each([
    ['XU1.1', 'XU1.2', true, false], ['XU1.2', 'XU1.3', true, false], ['XU1.3', 'XU1.4', false, true], ['XU1.5', 'XU1.6', false, false],
    ['XU1.6', 'XU1.7', true, false], ['XU1.7', 'XU1.8', false, true], ['BT1.1', 'BT1.2', false, true], ['C1.1', 'C1.2', true, false], ['D1.1', 'D1.2', false, false],
  ])('stops blinking with a bridge from %s to %s', (a, b, on, limited) => {
    const r = broken(test(p, { bridges: [[a, b]] }));
    expect(led(r)).toMatchObject({ on });
    expect(hz(r)).toBeUndefined();
    expect(r.supply.limited).toBe(limited);
    expect(r.symptoms[0].cause).toMatch(/[Ss]older joins/);
  });
  it('gives a result for each single empty slot and for an empty board', () => {
    for (const s of p.board.slots) if (s.ref !== 'C2') broken(test(p, { parts: { [s.ref]: null } }));
    broken(test(p, { parts: Object.fromEntries(p.board.slots.map((s) => [s.ref, null])) }));
  });
  it('fails in the tap test with a weak socket joint', () => {
    const ctx = ctxOf(p, { weak: ['XU1.7'] });
    expect(p.evaluate(ctx)).toMatchObject({ works: true, weakJoints: ['XU1.7'] });
    broken(p.evaluate(tapped(ctx)));
  });
});

describe('repair', () => {
  const start = (p: ProjectDef) => {
    const world = build(p, p.preset!.placed, p.preset);
    return { world, ctx: circuit(p, world, p.preset!.placed) };
  };
  it('has three different faults and gives the same board for the same seed', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const { faults, preset } = repairFaults(seed);
      expect(new Set(faults).size).toBe(3);
      expect(repairFaults(seed)).toEqual({ faults, preset });
      faults.forEach((f) => seen.add(f));
    }
    expect([...seen].sort()).toEqual([...REPAIR_FAULTS].sort());
  });
  it('never works on arrival, and the reports show exactly the soldering faults', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const p = makeRepairProject(seed);
      const { faults } = repairFaults(seed);
      const { world, ctx } = start(p);
      broken(p.evaluate(ctx));
      const bad = world.reports().filter((r) => r.grade !== 'good');
      expect(bad.filter((r) => r.defect === 'bridge')).toHaveLength(faults.includes('bridge') ? 2 : 0);
      expect(bad.filter((r) => r.defect === 'cold-lead')).toHaveLength(faults.includes('cold-joint') ? 1 : 0);
      expect(bad.filter((r) => r.defect === 'starved')).toHaveLength(faults.includes('starved-joint') ? 1 : 0);
      expect(bad.every((r) => ['bridge', 'cold-lead', 'starved'].includes(r.defect!))).toBe(true);
    }
  });
  it('has a weak starved joint that only the tap test finds', () => {
    const seed = [...Array(60).keys()].find((s) => repairFaults(s).faults.includes('starved-joint'))!;
    expect((makeRepairProject(seed).evaluate(start(makeRepairProject(seed)).ctx) as BenchResult).weakJoints).toHaveLength(1);
  });
  it('works after a repair with flux, braid and solder, for many seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const p = makeRepairProject(seed);
      const placed = p.preset!.placed.map((q) => ({ ...q, flipped: false }));
      const world = build(p, placed, p.preset);
      expect(solderAll(world).filter((r) => r.grade !== 'good')).toEqual([]);
      const r = p.evaluate(circuit(p, world, placed)) as BenchResult;
      expect(r).toMatchObject({ works: true, weakJoints: [] });
    }
  });
  it('is seed 1 by default', () => {
    expect(repairProject.preset).toEqual(makeRepairProject(1).preset);
    expect(repairProject.shop).toBeNull();
  });
});

describe('index', () => {
  it('lists the seven projects in order', () => {
    expect(PROJECTS.map((p) => p.id)).toEqual(['practice', 'light', 'blinker', 'switch', 'repair', 'sensor', 'ring']);
    expect(PROJECTS.map((p) => p.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(getProject('repair')).toBe(repairProject);
    expect(() => getProject('none')).toThrow('Unknown project');
  });
});
