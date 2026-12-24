/** Rules for pads at 1.27 mm pitch and below, for braid near the target, and for the history that the reports use. */
import { describe, expect, it } from 'vitest';
import type { IWorld, TipKind } from '../contract';
import { badJoint, goodJoint, wait, waitUntil } from './bots';
import { contactAt, feedPoint, padById, spotPoint } from './geometry';
import { smdWorld, testInit, thtBoard, thtWorld } from './world-fixtures';
import { createWorld } from './world';

const A = 'U1.2';
const B = 'U1.3';
const fill = (w: IWorld, id: string) => w.joints[id].solder / w.joints[id].target;
const lift = (w: IWorld) => { w.feedAt(null); w.ironUp(); wait(w, 5); };
const rest = (w: IWorld, id: string) => { const at = spotPoint(w.board, id, 'both', w.tip.kind); w.ironDown(at); return at; };

interface Feed { flux?: boolean; tip?: TipKind; neighbour?: boolean; to: number }
/** Solder A beside a good joint B, feed until A or a bridge holds `to` times the target. */
function feedA(o: Feed): IWorld {
  const w = smdWorld();
  if (o.neighbour !== false) goodJoint(w, B);
  if (o.tip) w.setTip(o.tip);
  if (o.flux) w.applyFlux(A);
  const at = rest(w, A);
  wait(w, 0.7);
  w.feedAt(feedPoint(w.board, A, at));
  waitUntil(w, () => w.bridges.length > 0 || fill(w, A) >= o.to, 10);
  lift(w);
  return w;
}

describe('bridges at 1.27 mm pitch', () => {
  it('without pen flux: none at 1.2 times the target, one at 1.4 times', () => {
    expect(feedA({ to: 1.2 }).bridges).toHaveLength(0);
    expect(feedA({ to: 1.4 }).bridges).toHaveLength(1);
  });
  it('with pen flux: none at 1.8 times the target, one at 2.1 times', () => {
    expect(feedA({ to: 1.8, flux: true }).bridges).toHaveLength(0);
    expect(feedA({ to: 2.1, flux: true }).bridges).toHaveLength(1);
  });
  it('a cold bare neighbour needs more solder, but three times the target always bridges', () => {
    expect(feedA({ to: 1.7, neighbour: false }).bridges).toHaveLength(0);
    expect(feedA({ to: 2.1, neighbour: false }).bridges).toHaveLength(1);
    expect(feedA({ to: 3.05, neighbour: false, flux: true }).bridges).toHaveLength(1);
  });
  it('the chisel tip touches the neighbours and bridges a normal joint, but not with flux', () => {
    expect(feedA({ to: 1, tip: 'conical' }).report(A).grade).toBe('good');
    expect(feedA({ to: 1, tip: 'chisel' }).report(A).defect).toBe('bridge');
    const w = feedA({ to: 1, tip: 'chisel', flux: true });
    expect(w.report(A).grade).toBe('good');
    expect(w.report(B).grade).toBe('good');
  });
  it('the chisel tip warms the neighbours and does not melt them', () => {
    const peak = (tip: TipKind) => {
      const w = feedA({ to: 1, tip, flux: true });
      return Math.max(...w.trace(B).slice(-80).map((s) => s.padC));
    };
    expect(peak('chisel')).toBeGreaterThan(peak('conical') + 10);
    expect(peak('chisel')).toBeLessThan(217);
  });
  it('a tip between two pads touches both, and bridges them without flux', () => {
    const w = smdWorld();
    goodJoint(w, A);
    goodJoint(w, B);
    const a = padById(w.board, A);
    const b = padById(w.board, B);
    w.joints[A].flux = w.joints[B].flux = 0;
    Object.assign(w.joints[A], { pen: 0 });
    Object.assign(w.joints[B], { pen: 0 });
    w.ironDown({ x: spotPoint(w.board, A, 'both', 'conical').x, z: (a.z + b.z) / 2 });
    wait(w, 2);
    expect(w.bridges).toHaveLength(1);
  });
});

describe('repair of a bridge at 1.27 mm pitch', () => {
  const small = () => { const w = feedA({ to: 1.6 }); w.wipe(); w.tin(); wait(w, 2); expect(w.bridges).toHaveLength(1); return w; };
  it('flux and a clean tinned tip clear a small bridge from both ends, and the joints are good', () => {
    for (const id of [A, B]) {
      const w = small();
      expect(w.report(id).fix).toMatch(/^Add flux to U1 pad \d, and rest a clean tinned tip/);
      w.applyFlux(id);
      w.takeEvents();
      rest(w, id);
      const t0 = w.time;
      expect(waitUntil(w, () => w.bridges.length === 0, 3)).toBe(true);
      expect(w.time - t0).toBeGreaterThan(1);
      expect(w.time - t0).toBeLessThan(2);
      lift(w);
      expect(w.takeEvents().filter((e) => e.type === 'bridge-cleared' || e.type === 'bridge').map((e) => e.type)).toEqual(['bridge-cleared']);
      expect([w.report(A).grade, w.report(B).grade]).toEqual(['good', 'good']);
    }
  });
  it('needs the flux, a clean tip and a tinned tip', () => {
    for (const [flux, tip] of [[false, {}], [true, { oxide: 0.7 }], [true, { blob: 2 }]] as const) {
      const w = small();
      if (flux) w.applyFlux(A);
      Object.assign(w.tip, tip);
      rest(w, A);
      wait(w, 2.5);
      expect(w.bridges).toHaveLength(1);
    }
  });
  it('a large bridge needs braid', () => {
    const w = feedA({ to: 1.6 });
    w.applyFlux(A);
    w.feedAt(feedPoint(w.board, A, rest(w, A)));
    waitUntil(w, () => fill(w, A) > 3.5, 10);
    lift(w);
    w.wipe();
    w.tin();
    w.applyFlux(A);
    rest(w, A);
    wait(w, 3);
    expect(w.bridges.length).toBeGreaterThan(0);
    lift(w);
    expect(w.report(A).fix).toContain('lay braid on it');
    w.applyFlux(A);
    w.layBraid(A);
    rest(w, A);
    expect(waitUntil(w, () => w.bridges.length === 0, 5)).toBe(true);
    lift(w);
    expect(w.bridges).toHaveLength(0);
  });
  it('a joint at 2.8 times the target beside a bare pad is a large bridge', () => {
    const w = smdWorld();
    badJoint(w, A, 'tooMuch');
    expect(w.report(A).defect).toBe('bridge');
    expect(w.report(A).fix).toContain('lay braid on it');
  });
  it('adds no solder to a cold pad that has none', () => {
    const w = feedA({ to: 2.1, neighbour: false });
    const bare = w.bridges[0].a === A ? w.bridges[0].b : w.bridges[0].a;
    w.wipe();
    w.tin();
    w.applyFlux(A);
    rest(w, A);
    expect(waitUntil(w, () => w.bridges.length === 0, 3)).toBe(true);
    expect(w.joints[bare]).toMatchObject({ solder: 0, phase: 'none' });
    expect(w.tip.blob).toBeGreaterThan(0);
  });
});

describe('braid near the target', () => {
  /** Time from the clear of the bridge, or from the start of the draw, to the fill. */
  const run = (w: IWorld, id: string) => {
    w.applyFlux(id);
    w.layBraid(id);
    w.takeEvents();
    rest(w, id);
  };
  it('leaves a usable amount for 1.5 s after the bridge is gone, stops at half, and empties the joint only after 2 s more', () => {
    for (const [make, a, b] of [[thtWorld, 'J1.3', 'J1.4'], [smdWorld, A, B]] as const) {
      const w = make();
      badJoint(w, a, 'tooMuch');
      badJoint(w, b, 'tooMuch');
      run(w, a);
      expect(waitUntil(w, () => !w.bridges.some((x) => x.a === a || x.b === a), 6)).toBe(true);
      const types = w.takeEvents().map((e) => e.type);
      expect(types.filter((t) => t === 'wicked')).toHaveLength(1);
      expect(types).toContain('bridge-cleared');
      wait(w, 1.5);
      expect(fill(w, a)).toBeGreaterThan(0.6);
      expect(waitUntil(w, () => fill(w, a) <= 0.501, 4)).toBe(true);
      wait(w, 1.9);
      expect(fill(w, a)).toBeCloseTo(0.5, 2);
      wait(w, 2);
      expect(fill(w, a)).toBeLessThan(0.1);
    }
  });
  it('draws more slowly close to the target', () => {
    const w = thtWorld({ preset: { joints: { 'J1.3': { solder: 5, wetPad: 1, wetLead: 1 } } } });
    run(w, 'J1.3');
    waitUntil(w, () => fill(w, 'J1.3') < 3, 5);
    const at = (f: number) => { waitUntil(w, () => fill(w, 'J1.3') <= f, 8); const s = w.joints['J1.3'].solder; wait(w, 0.1); return s - w.joints['J1.3'].solder; };
    expect(at(2)).toBeGreaterThan(3 * at(1.05));
  });
});

describe('history in the reports', () => {
  it('the burnt-flux cause gives the heating that burnt the flux, not the latest one', () => {
    const w = thtWorld();
    const first = badJoint(w, 'J1.3', 'tooLong');
    expect(first.cause).toMatch(/^The flux burned\. The pad reached \d+ °C, and the iron stayed on this joint for \d+ seconds\.$/);
    const peak = Math.round(Math.max(...w.trace('J1.3').map((s) => s.padC)));
    expect(first.cause).toContain(`${peak} °C`);
    wait(w, 30);
    rest(w, 'J1.3');
    waitUntil(w, () => w.joints['J1.3'].phase === 'liquid', 5);
    wait(w, 0.2);
    lift(w);
    expect(w.joints['J1.3'].peakPadC).toBeLessThan(peak - 20);
    expect(w.report('J1.3')).toMatchObject({ defect: 'burnt', cause: first.cause });
  });
  it('the cold-lead cause gives the same peak as the record', () => {
    const w = thtWorld();
    const r = badJoint(w, 'J1.3', 'padOnly');
    wait(w, 10);
    const peak = Math.round(Math.max(...w.trace('J1.3').map((s) => s.leadC)));
    expect(w.report('J1.3').cause).toContain(`The lead reached ${peak} °C`);
    expect(r.defect).toBe('cold-lead');
  });
  it('a lifted pad keeps the time and temperature that lifted it, and the world passes on its help', () => {
    const w = createWorld({ ...testInit(thtBoard()), help: { tools: ['solder', 'meter'], freeRetry: true } });
    w.setTemp(450);
    wait(w, 10);
    w.feedAt(feedPoint(w.board, 'J1.3', rest(w, 'J1.3')));
    wait(w, 2);
    w.feedAt(null);
    waitUntil(w, () => w.joints['J1.3'].lifted, 20);
    lift(w);
    const r = w.report('J1.3');
    expect(r.cause).toMatch(/for \d+ seconds in total, and the pad reached \d{3} °C/);
    rest(w, 'J1.3');
    wait(w, 5);
    lift(w);
    expect(w.report('J1.3').cause).toBe(r.cause);
    expect(r.fix).toContain('"Try again"');
    w.resetJoint('J1.3');
    expect(w.joints['J1.3'].lifted).toBe(false);
  });
  it('the main contact is still one joint', () => {
    const w = smdWorld();
    expect(contactAt(w.board, spotPoint(w.board, A, 'both', 'chisel'), 'chisel').joint).toBe(A);
  });
});
