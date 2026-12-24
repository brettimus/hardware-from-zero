import { describe, expect, it } from 'vitest';
import type { Action, GameEvent, ISession, Phase, ProjectDef, Pt, ToolId } from '../contract';
import { getPart } from '../data/parts';
import { results, seriesPath } from '../sim/circuit';
import { boardBuilder } from '../sim/footprints';
import { solderAll } from '../sim/bots';
import { spotPoint as geometrySpot } from '../sim/geometry';
import { COACH_CONDITIONS, COACH_MIN_S, COACH_SHOW_S } from './coach';
import { emergencyAction } from './market';
import { createSession } from './session';

// ------------------------------------------------------------- test project

const o = { want: 'w' };
const R = 'res-220r-axial';
const LED = 'led-red-5mm';
const HDR = 'hdr-1x4';
/** J1 (supplied): VCC, GND and two free pins. R1 and D1 in series between VCC and GND. The GND pad of D1 is on a plane. */
const board = boardBuilder({ w: 40, h: 30, color: 'green', solderSide: 'bottom' })
  .slot('J1', 'header', 4, { ...o, answer: HDR, given: HDR, x: 0, z: -10, nets: ['VCC', 'GND', 'n3', 'n4'] })
  .slot('R1', 'axial', 2, { ...o, answer: R, x: -8, z: 4, nets: ['VCC', 'A'] })
  .slot('D1', 'led-5mm', 2, { ...o, answer: LED, x: 10, z: 4, nets: ['A', 'GND'] })
  .probe('tp-vcc', 'VCC test point', -15, 11, 'VCC').probe('tp-gnd', 'GND test point', 15, 11, 'GND')
  .build();

const project: ProjectDef = {
  id: 'test', n: 2, title: 'Test light', tagline: '', lessons: [], story: '', chapters: [], board,
  alloy: 'sac305', supply: { volts: 5, limitMa: 50, label: '5 V supply' }, schematic: '',
  shop: { budgetFen: 200, stalls: [{ id: 's', name: 'S', blurb: '', items: [R, 'res-10k-axial', LED, 'res-10k-0805'].map((partId) => ({ partId })) }] },
  tools: ['solder', 'flux', 'braid', 'cutters', 'meter'], tips: ['conical', 'chisel'],
  help: { heatView: 'live', freeRetry: true },
  coach: COACH_CONDITIONS.map((when) => ({ id: `c-${when}`, when, text: `Text ${when}` })),
  evaluate(ctx) {
    const { ok, fail } = results(ctx);
    const dark = [{ kind: 'led' as const, ref: 'D1', on: false, brightness: 0 }];
    const symptom = (cause: string) => [{ text: 'The LED stays dark.', area: 'Look at R1 and D1.', cause, refs: ['D1'] }];
    if (ctx.shorted('VCC', 'GND')) return fail(symptom('A bridge joins VCC and GND.'), dark, 999, true);
    const path = seriesPath(ctx, ['VCC', ['R1', 1], ['R1', 2], ['D1', 'A'], ['D1', 'K'], 'GND']);
    return path.ok ? ok('The LED is on.', [{ kind: 'led', ref: 'D1', on: true, brightness: 1 }], 13) : fail(symptom(path.reason!), dark, 0);
  },
};
/** The same board with all parts supplied and no shop. */
const supplied: ProjectDef = { ...project, shop: null };
const DONE = { solder: 1.3, wetPad: 0.95, wetLead: 0.95, phase: 'solid' as const, trimmed: true };
const allDone = Object.fromEntries(board.pads.map((p) => [p.id, DONE]));
/** A board that arrives soldered, like a repair job. */
const repair = (joints: Record<string, object> = {}, more: Partial<NonNullable<ProjectDef['preset']>> = {}, flipLed = false): ProjectDef => ({
  ...project, shop: null,
  preset: {
    placed: [{ ref: 'J1', partId: HDR, flipped: false }, { ref: 'R1', partId: R, flipped: false }, { ref: 'D1', partId: LED, flipped: flipLed }],
    joints: { ...allDone, ...joints }, ...more,
  },
});

// ------------------------------------------------------------------ player

class Player {
  readonly s: ISession;
  readonly events: GameEvent[] = [];
  constructor(p: ProjectDef = supplied, opts: { seed?: number; slow?: boolean } = {}) {
    this.s = createSession(p, { seed: opts.seed ?? 5, getPart, slow: opts.slow });
    this.s.on((e) => this.events.push(e));
  }
  get v() { return this.s.view(); }
  get w() { return this.v.world!; }
  do(...actions: Action[]): this { for (const a of actions) this.s.dispatch(a); return this; }
  go(phase: Phase): this { return this.do({ type: 'phase', phase }); }
  aim(p: Pt | null): this { return this.do({ type: 'aim', p }); }
  tool(tool: ToolId): this { return this.do({ type: 'tool', tool }); }
  click(p: Pt): this { return this.aim(p).do({ type: 'press' }, { type: 'release' }); }
  wait(s: number): this { for (let t = 0; t < s - 1e-9; t += 1 / 60) this.s.step(1 / 60); return this; }
  until(done: () => boolean, max = 15): this {
    for (let t = 0; t < max && !done(); t += 1 / 60) this.s.step(1 / 60);
    expect(done()).toBe(true);
    return this;
  }
  refusal(a: Action): string {
    const n = this.events.length;
    this.do(a);
    const e = this.events.slice(n).find((x) => x.type === 'refused');
    if (e?.type !== 'refused') throw new Error(`${JSON.stringify(a)} was accepted`);
    expect(this.v.prompt).toBe(e.reason);
    return e.reason;
  }
  accepts(a: Action): this {
    const n = this.events.length;
    this.do(a);
    expect(this.events.slice(n).filter((e) => e.type === 'refused')).toEqual([]);
    return this;
  }
  count(type: GameEvent['type']) { return this.events.filter((e) => e.type === type).length; }
  coached() { return this.events.flatMap((e) => (e.type === 'coach' ? [e.id.slice(2)] : [])); }

  /** Put the supplied parts in place. */
  build(flipLed = false): this {
    return this.go('place').do({ type: 'place', ref: 'J1', partId: HDR }, { type: 'place', ref: 'R1', partId: R }, { type: 'place', ref: 'D1', partId: LED, flipped: flipLed });
  }
  /** Go to the iron with the solder side up. */
  bench(): this { return this.build().do({ type: 'flip' }).go('solder'); }
  hot(id: string): this { const j = () => this.w.joints[id]; return this.until(() => j().padC > 228 && j().leadC > 228, 8); }
  filled(id: string, k = 1): this { return this.until(() => this.w.joints[id].solder >= this.w.joints[id].target * k, 10); }
  solid(id: string): this { return this.until(() => this.w.joints[id].phase === 'solid', 20).wait(0.2); }
  care(): this { return this.do({ type: 'wipe' }).wait(0.7).do({ type: 'tin' }).wait(0.7); }

  pointerJoint(id: string): this {
    this.click(this.s.spotPoint(id, 'both')).hot(id);
    this.aim(this.s.feedPoint(id)).do({ type: 'press' }).filled(id).do({ type: 'release' });
    return this.wait(0.6).do({ type: 'lift' }).solid(id);
  }
  keyJoint(id: string): this {
    this.aim(null).do({ type: 'select', joint: id }, { type: 'spot', spot: 'both' }, { type: 'feed-target', target: 'joint' });
    this.do({ type: 'press' }, { type: 'release' }).hot(id);
    this.do({ type: 'press' }).filled(id).do({ type: 'release' });
    return this.wait(0.6).do({ type: 'lift' }).solid(id);
  }
}
const pt = (id: string): Pt => { const p = board.pads.find((q) => q.id === id)!; return { x: p.x, z: p.z }; };
const tested = (p: ProjectDef = repair()) => new Player(p).go('test');
const PADS = board.pads.map((p) => p.id);

// --------------------------------------------------------------- whole game

describe.each(['pointer', 'keyboard'] as const)('a whole project with the %s path', (path) => {
  it('reaches three stars', () => {
    const g = new Player(project);
    expect(g.v).toMatchObject({ phase: 'brief', world: null, side: 'top', walletFen: 200, spentFen: 0, inventory: { [HDR]: 1 }, placed: {}, score: null });
    g.go('shop').do({ type: 'buy', partId: R, qty: getPart(R).minQty }, { type: 'buy', partId: LED, qty: 5 });
    const cost = getPart(R).priceFen * getPart(R).minQty + getPart(LED).priceFen * 5;
    expect(g.v).toMatchObject({ walletFen: 200 - cost, spentFen: cost, inventory: { [HDR]: 1, [R]: getPart(R).minQty, [LED]: 5 } });
    g.build();
    expect(Object.keys(g.v.placed)).toEqual(['J1', 'R1', 'D1']);
    expect(g.v.inventory).toEqual({ [R]: getPart(R).minQty - 1, [LED]: 4 });
    g.do({ type: 'flip' }).go('solder');
    expect(g.v).toMatchObject({ phase: 'solder', side: 'bottom', tool: 'solder', hand: 'iron' });
    expect(Object.keys(g.w.joints)).toEqual(PADS);

    for (const id of PADS) {
      g.care();
      if (path === 'pointer') g.pointerJoint(id); else g.keyJoint(id);
    }
    expect(g.w.reports().filter((r) => r.defects.some((d) => d !== 'untrimmed'))).toEqual([]);

    g.go('inspect').do({ type: 'trim-all' });
    expect(g.count('snip')).toBe(4);
    expect(g.w.iron.where).toBe('stand');
    expect(g.w.reports().every((r) => r.grade === 'good')).toBe(true);

    g.go('test');
    expect(g.v).toMatchObject({ tool: 'meter', power: { on: false, result: null, hintLevel: 0 } });
    g.do({ type: 'probe', a: 'tp-vcc', b: 'tp-gnd' });
    expect(g.v.meter).toMatchObject({ a: 'tp-vcc', b: 'tp-gnd', reading: { beep: false } });
    g.do({ type: 'power', on: true });
    expect(g.v.power).toMatchObject({ on: true, result: { works: true } });
    g.do({ type: 'tap' });
    expect(g.v.power.result?.works).toBe(true);
    g.do({ type: 'finish' });
    expect(g.v.phase).toBe('done');
    expect(g.v.score).toMatchObject({ stars: 3, works: true, allGood: true, thrifty: true, spentFen: cost });
    expect(g.v.habits).toEqual({
      wipedTip: true, tinnedTip: true, heatedBoth: true, fedJoint: true, solderOffFirst: true, checkedShorts: true, trimmedLeads: true, ironHome: true,
    });
    expect(g.count('refused')).toBe(0);
  });
});

// ------------------------------------------------------------------ phases

describe('phases', () => {
  it('skips the shop when the parts are supplied', () => {
    const g = new Player().go('shop');
    expect(g.v).toMatchObject({ phase: 'place', walletFen: 0, spentFen: 0, inventory: { [HDR]: 1, [R]: 1, [LED]: 1 } });
    expect(g.refusal({ type: 'phase', phase: 'shop' })).toContain('no shop');
  });
  it('needs every slot filled before solder, from every earlier phase', () => {
    const g = new Player();
    expect(g.refusal({ type: 'phase', phase: 'solder' })).toBe('Put a part in every place first. Empty: J1, R1, D1.');
    g.go('place').do({ type: 'place', ref: 'J1', partId: HDR });
    expect(g.refusal({ type: 'phase', phase: 'test' })).toContain('R1, D1');
    expect(g.v).toMatchObject({ phase: 'place', world: null });
  });
  it('always allows the way back', () => {
    const g = new Player(project.preset ? project : { ...repair(), shop: project.shop }).go('test');
    for (const phase of ['inspect', 'solder', 'place', 'shop', 'brief'] as const) {
      g.accepts({ type: 'phase', phase });
      expect(g.v.phase).toBe(phase);
    }
  });
  it('emits a phase event only when the phase changes', () => {
    const g = new Player().go('place').go('place');
    expect(g.count('phase')).toBe(1);
  });
  it('does not reach done without a power-on, and then refuses all changes', () => {
    const g = tested();
    expect(g.refusal({ type: 'phase', phase: 'done' })).toContain('power on once');
    g.do({ type: 'power', on: true }, { type: 'finish' });
    expect(g.v.phase).toBe('done');
    expect(g.refusal({ type: 'phase', phase: 'solder' })).toContain('finished');
    expect(g.refusal({ type: 'flip' })).toBeTruthy();
    expect(g.refusal({ type: 'probe', a: 'J1.1', b: 'J1.2' })).toBeTruthy();
  });
  it('starts a repair with its parts and joints', () => {
    const g = new Player(repair({ 'R1.1': { ...DONE, wetLead: 0.1 } }, { bridges: [{ a: 'J1.1', b: 'J1.2', solder: 0.4 }] }));
    expect(g.v.inventory).toEqual({});
    expect(Object.keys(g.v.placed)).toEqual(['J1', 'R1', 'D1']);
    expect(g.w.electrical('R1.1')).toBe('open');
    expect(g.w.bridges).toHaveLength(1);
    expect(g.go('solder').v.phase).toBe('solder');
  });
  it('does not age the tip while the player reads', () => {
    const g = new Player(repair());
    g.wait(5).go('solder').go('inspect');
    const before = { ...g.w.tip };
    g.s.step(600);
    expect(g.w.tip).toEqual(before);
  });
});

// -------------------------------------------------------------------- shop

describe('shop', () => {
  const shop = (budgetFen = 200) => new Player({ ...project, shop: { ...project.shop!, budgetFen } }).go('shop');
  it('returns the money of a part', () => {
    const g = shop().do({ type: 'buy', partId: LED, qty: 5 }, { type: 'unbuy', partId: LED, qty: 5 });
    expect(g.v).toMatchObject({ walletFen: 200, spentFen: 0, inventory: { [HDR]: 1 } });
    expect(g.count('bought')).toBe(1);
  });
  it('returns no more pieces than the player has', () => {
    const g = shop().do({ type: 'buy', partId: LED, qty: 5 }, { type: 'unbuy', partId: LED, qty: 99 });
    expect(g.v).toMatchObject({ walletFen: 200, inventory: { [HDR]: 1 } });
  });
  it('refuses wrong orders', () => {
    const g = shop();
    expect(g.refusal({ type: 'buy', partId: LED, qty: 2 })).toContain('at least 5');
    expect(g.refusal({ type: 'buy', partId: LED, qty: 5.5 })).toContain('whole number');
    expect(g.refusal({ type: 'buy', partId: 'ic-ne555-dip8', qty: 1 })).toContain('No stall');
    expect(g.refusal({ type: 'buy', partId: 'no-such-part', qty: 1 })).toContain('No stall');
    expect(g.refusal({ type: 'buy', partId: LED, qty: 500 })).toContain('money');
    expect(g.refusal({ type: 'unbuy', partId: LED, qty: 5 })).toContain('not in your bag');
    expect(g.refusal({ type: 'unbuy', partId: HDR, qty: 1 })).toContain('did not pay');
    expect(g.go('place').refusal({ type: 'buy', partId: LED, qty: 5 })).toContain('only in the shop');
  });
  it('gives the correct part for free when the money is gone', () => {
    const g = shop(1).do({ type: 'buy', partId: LED, qty: 5 });
    expect(g.v).toMatchObject({ walletFen: 1, inventory: { [LED]: 1 } });
    // The need is covered now, so the next one costs money.
    expect(g.refusal({ type: 'buy', partId: LED, qty: 5 })).toContain('money');
    // A wrong part is never free.
    expect(g.refusal({ type: 'buy', partId: 'res-10k-axial', qty: 10 })).toContain('money');
    expect(g.refusal({ type: 'unbuy', partId: LED, qty: 1 })).toContain('did not pay');
  });
  it('opens the emergency drawer on request, and the third star is lost', () => {
    const g = shop().do(emergencyAction(project, 'R1'), emergencyAction(project, 'D1'));
    expect(g.v).toMatchObject({ walletFen: 200, inventory: { [R]: 1, [LED]: 1 } });
    expect(g.refusal(emergencyAction(project, 'R1'))).toContain('do not need');
    g.build().go('test').do({ type: 'power', on: true }, { type: 'finish' });
    expect(g.v.score).toMatchObject({ thrifty: false, works: false, stars: 0, spentFen: 0 });
  });
});

// ------------------------------------------------------------------- place

describe('place', () => {
  it('refuses parts that do not fit, are missing, or have no free slot', () => {
    const g = new Player({ ...project, shop: { ...project.shop!, budgetFen: 500 } }).go('shop').do({ type: 'buy', partId: 'res-10k-0805', qty: 20 }).go('place');
    expect(g.refusal({ type: 'place', ref: 'R1', partId: 'res-10k-0805' })).toContain('does not fit');
    expect(g.refusal({ type: 'place', ref: 'R1', partId: R })).toContain('not in your bag');
    expect(g.refusal({ type: 'place', ref: 'X9', partId: HDR })).toContain('X9');
    g.do({ type: 'place', ref: 'J1', partId: HDR });
    expect(g.refusal({ type: 'place', ref: 'J1', partId: HDR })).toContain('already has a part');
    expect(g.refusal({ type: 'turn', ref: 'R1' })).toContain('no part');
    expect(g.refusal({ type: 'unplace', ref: 'R1' })).toContain('no part');
  });
  it('turns a part and gives a removed part back', () => {
    const g = new Player().build();
    g.do({ type: 'turn', ref: 'D1' });
    expect(g.v.placed.D1.flipped).toBe(true);
    g.do({ type: 'turn', ref: 'D1' }, { type: 'unplace', ref: 'D1' });
    expect(g.v.placed.D1).toBeUndefined();
    expect(g.v.inventory).toEqual({ [LED]: 1 });
  });
  it('allows changes only in the place phase', () => {
    const g = new Player().bench();
    for (const type of ['turn', 'unplace'] as const) expect(g.refusal({ type, ref: 'D1' })).toContain('place step');
    expect(g.refusal({ type: 'place', ref: 'D1', partId: LED })).toContain('place step');
  });
  it('puts an IC into its socket, and takes them out in the reverse order', () => {
    const dip = Array.from({ length: 8 }, (_, i) => `d${i}`);
    const b = boardBuilder({ w: 30, h: 30, color: 'green', solderSide: 'bottom' })
      .slot('XU1', 'dip-8', 8, { ...o, answer: 'soc-dip8', x: 0, z: 0, nets: dip })
      .slot('U1', 'dip-8', 8, { ...o, answer: 'ic-ne555-dip8', mount: 'plug', into: 'XU1' }).build();
    const g = new Player({ ...supplied, board: b }).go('place');
    expect(g.refusal({ type: 'place', ref: 'U1', partId: 'ic-ne555-dip8' })).toContain('socket first');
    g.do({ type: 'place', ref: 'XU1', partId: 'soc-dip8', flipped: false });
    const SOCKET = 'Solder the socket first. Push the IC in when the joints are cold.';
    const push: Action = { type: 'place', ref: 'U1', partId: 'ic-ne555-dip8', flipped: false };
    expect(g.refusal(push)).toBe(SOCKET);
    expect(g.accepts({ type: 'phase', phase: 'solder' }).v.phase).toBe('solder');
    expect(g.go('place').refusal(push)).toBe(SOCKET);
    solderAll(g.go('solder').w);
    const w = g.w;
    g.w.joints['XU1.3'].phase = 'liquid';
    expect(g.go('place').refusal(push)).toBe(SOCKET);
    g.w.joints['XU1.3'].phase = 'solid';
    expect(g.wait(4.1).v.prompt).toBe('Push U1 into its socket.');
    const joints = JSON.stringify(w.joints);
    g.accepts(push);
    expect(g.v.prompt).toBe('Check the direction of U1. The notch of U1 must be at the notch in the print. Turn it if needed. Go to the test.');
    for (const type of ['unplace', 'turn'] as const) expect(g.refusal({ type, ref: 'XU1' })).toContain('Remove U1 first');
    expect(JSON.stringify(g.go('test').w.joints)).toBe(joints);
  });
  it('keeps the same world when nothing changed', () => {
    const g = new Player().bench().pointerJoint('J1.1');
    const w = g.w;
    g.go('place').go('solder');
    expect(g.w).toBe(w);
  });
  it('keeps the joints of parts that did not change, and clears the others', () => {
    const g = new Player().bench().pointerJoint('J1.1').pointerJoint('D1.1').pointerJoint('R1.1');
    const kept = { ...g.w.joints['J1.1'] };
    const samples = g.w.trace('J1.1').length;
    const used = g.w.feed.usedMm;
    g.go('place').do({ type: 'turn', ref: 'D1' });
    expect(g.v.prompt).toContain('Solder D1 again');
    g.do({ type: 'unplace', ref: 'R1' }, { type: 'place', ref: 'R1', partId: R }).go('solder');
    expect(g.w.joints['J1.1']).toMatchObject({ solder: kept.solder, wetPad: kept.wetPad, phase: 'solid' });
    expect(g.w.joints['D1.1'].solder).toBe(0);
    expect(g.w.joints['R1.1'].solder).toBe(0);
    expect(g.w.trace('J1.1')).toHaveLength(samples);
    expect(g.w.trace('D1.1')).toEqual([]);
    expect(g.w.feed.usedMm).toBe(used);
  });
  it('keeps heat damage of the pad when the part changes', () => {
    const g = new Player(repair({ 'D1.1': { ...DONE, damage: 1, lifted: true } })).go('place').do({ type: 'turn', ref: 'D1' }).go('solder');
    expect(g.w.joints['D1.1']).toMatchObject({ solder: 0, lifted: true });
  });
  it('a turned part keeps its heat damage, and a removed one is replaced from the kit', () => {
    const g = new Player(repair());
    g.w.partHeat.D1.damaged = true;
    g.go('place').do({ type: 'turn', ref: 'D1' }).go('solder');
    expect(g.w.partHeat.D1.damaged).toBe(true);
    g.go('place').do({ type: 'unplace', ref: 'D1' });
    expect(g.v.inventory).toEqual({ [LED]: 1 });
    expect(g.v.prompt).toContain('Heat destroyed D1');
    g.do({ type: 'place', ref: 'D1', partId: LED }).go('test').do({ type: 'power', on: true }, { type: 'finish' });
    expect(g.w.partHeat.D1.damaged).toBe(false);
    expect(g.v.score?.thrifty).toBe(false);
  });
  it('repairs a reversed LED', () => {
    const g = tested(repair({}, {}, true)).do({ type: 'power', on: true });
    expect(g.v.power.result?.symptoms[0].cause).toBe('reversed');
    g.go('place').do({ type: 'turn', ref: 'D1' }, { type: 'flip' }).go('solder').pointerJoint('D1.1').pointerJoint('D1.2');
    expect(g.go('test').do({ type: 'power', on: true }).v.power.result?.works).toBe(true);
  });
});

// ------------------------------------------------------------------ solder

describe('iron and wire', () => {
  it('latches the iron on press and moves the pointer to the other hand', () => {
    const g = new Player().bench().aim(pt('J1.1'));
    expect(g.w.iron.where).toBe('air');
    g.click(g.s.spotPoint('J1.1', 'both'));
    expect(g.v.hand).toBe('tool');
    expect(g.w.iron).toMatchObject({ where: 'down', joint: 'J1.1' });
    g.aim({ x: 5, z: 5 }).wait(0.1);
    expect(g.w.iron.joint).toBe('J1.1');
    g.do({ type: 'lift' });
    expect(g.v.hand).toBe('iron');
    expect(g.w.iron.where).toBe('air');
  });
  it('feeds at the aim point until release, and follows the aim', () => {
    const g = new Player().bench().click(geometrySpot(board, 'J1.1', 'both', 'conical'));
    g.aim(g.s.feedPoint('J1.1')).do({ type: 'press' }).wait(0.1);
    expect(g.w.feed).toMatchObject({ active: true, jointId: 'J1.1' });
    g.aim({ x: 0, z: 12 }).wait(0.1);
    expect(g.w.feed).toMatchObject({ active: true, target: 'board' });
    g.aim(null).wait(0.1);
    expect(g.w.feed.active).toBe(false);
    g.do({ type: 'release' }).aim(g.s.feedPoint('J1.1')).wait(0.1);
    expect(g.w.feed.active).toBe(false);
  });
  it('leaves the wire in the joint when the iron goes up first, and the joint is disturbed', () => {
    const g = new Player().bench().click(geometrySpot(board, 'J1.1', 'both', 'conical')).hot('J1.1');
    g.aim(g.s.feedPoint('J1.1')).do({ type: 'press' }).filled('J1.1', 0.6).do({ type: 'lift' });
    expect(g.v.prompt).toBe('The iron is up, but the wire is still in the joint. Release the wire.');
    g.aim({ x: 5, z: 5 }).solid('J1.1');
    expect(g.w.joints['J1.1'].disturbed).toBe(true);
    expect(g.v.habits.solderOffFirst).toBe(false);
  });
  it('feeds the tip with the keyboard', () => {
    const g = new Player().bench().aim(null).do({ type: 'select', joint: 'J1.2' }, { type: 'spot', spot: 'pad' }, { type: 'press' }, { type: 'release' });
    expect(g.w.iron).toMatchObject({ joint: 'J1.2', ...g.s.spotPoint('J1.2', 'pad') });
    expect(g.w.iron.leadK).toBeLessThan(0.1);
    g.do({ type: 'feed-target', target: 'tip' }, { type: 'press' }).wait(0.2);
    expect(g.w.feed).toMatchObject({ target: 'tip', melting: true });
  });
  it('refuses without an aim or a selection, and off the board', () => {
    const g = new Player().bench();
    expect(g.refusal({ type: 'press' })).toContain('Choose a joint');
    g.aim({ x: 99, z: 0 });
    expect(g.refusal({ type: 'press' })).toContain('not above the board');
    expect(g.refusal({ type: 'select', joint: 'nope' })).toContain('no such joint');
  });
  it('keeps the iron busy for 0.6 s after a wipe or a tinning', () => {
    const g = new Player().bench().aim(pt('J1.1')).do({ type: 'wipe' });
    expect(g.refusal({ type: 'press' })).toContain('brass wool');
    expect(g.refusal({ type: 'tin' })).toContain('brass wool');
    expect(g.refusal({ type: 'tip', kind: 'chisel' })).toContain('brass wool');
    g.wait(0.7).accepts({ type: 'tin' });
    expect(g.refusal({ type: 'wipe' })).toContain('fresh solder');
    g.wait(0.7).accepts({ type: 'press' });
    expect([g.count('wipe'), g.count('tin')]).toEqual([1, 1]);
  });
  it('needs the iron up for wipe, tin, tip change and flip', () => {
    const g = new Player().bench().click(pt('J1.1'));
    for (const a of [{ type: 'wipe' }, { type: 'tin' }, { type: 'tip', kind: 'chisel' }, { type: 'flip' }] as Action[]) {
      expect(g.refusal(a)).toContain('Lift the iron');
    }
  });
  it('refuses to tin with a cold tip', () => {
    const g = new Player().bench().do({ type: 'temp', c: 150 });
    g.until(() => g.w.tip.tempC < 200, 400);
    expect(g.refusal({ type: 'tin' })).toContain('melts at 217 °C');
  });
  it('sets the temperature and the tip', () => {
    const g = new Player({ ...supplied, tips: ['conical'] }).bench().do({ type: 'temp', c: 380 });
    expect(g.w.tip.setC).toBe(380);
    expect(g.refusal({ type: 'tip', kind: 'chisel' })).toContain('does not have that tip');
    const h = new Player().bench().do({ type: 'tip', kind: 'chisel' });
    expect(h.w.tip.kind).toBe('chisel');
    expect(h.s.spotPoint('J1.1', 'both')).toEqual(geometrySpot(board, 'J1.1', 'both', 'chisel'));
    expect(new Player().refusal({ type: 'temp', c: 300 })).toContain('solder step');
  });
  it('a press on the wrong side flips the board', () => {
    const g = new Player().build().go('solder').aim(pt('J1.1'));
    expect(g.v.prompt).toBe('Flip the board to its solder side.');
    g.do({ type: 'press' });
    expect(g.v.side).toBe('bottom');
    expect(g.w.iron.where).toBe('stand');
  });
  it('a flip disturbs a liquid joint', () => {
    const g = new Player().bench().click(geometrySpot(board, 'J1.1', 'both', 'conical')).hot('J1.1');
    g.aim(g.s.feedPoint('J1.1')).do({ type: 'press' }).filled('J1.1', 0.6).do({ type: 'release' }, { type: 'lift' }, { type: 'flip' });
    expect(g.w.joints['J1.1'].disturbed).toBe(true);
    expect(g.v.side).toBe('top');
  });
  it('puts the iron in the stand when the player leaves', () => {
    const g = new Player().bench().click(geometrySpot(board, 'J1.1', 'both', 'conical'));
    g.aim(g.s.feedPoint('J1.1')).do({ type: 'press' }).go('inspect');
    expect(g.w.iron.where).toBe('stand');
    expect(g.w.feed.active).toBe(false);
  });
  it('runs at half speed with slow', () => {
    const [a, b] = [new Player(), new Player(supplied, { slow: true })].map((g) => g.bench().wait(2).w.time);
    expect(a).toBeCloseTo(2, 1);
    expect(b).toBeCloseTo(1, 1);
  });
});

describe('other tools', () => {
  it('puts flux on the nearest joint with the iron up or down', () => {
    const g = new Player().bench().tool('flux');
    expect(g.v.hand).toBe('tool');
    g.click({ x: pt('J1.1').x - 0.5, z: pt('J1.1').z });
    expect(g.w.joints['J1.1'].flux).toBe(1);
    expect(g.w.iron.where).toBe('stand');
    g.tool('solder').click(pt('J1.2')).tool('flux').click(pt('J1.3'));
    expect(g.w.joints['J1.3'].flux).toBe(1);
    expect(g.w.iron.joint).toBe('J1.2');
    g.aim({ x: 0, z: 12 });
    expect(g.refusal({ type: 'press' })).toContain('Choose a joint');
  });
  it('cuts only a soldered long lead', () => {
    const g = new Player(repair({ 'R1.1': { ...DONE, trimmed: false }, 'R1.2': { trimmed: false, solder: 0 } })).do({ type: 'flip' });
    g.go('solder').do({ type: 'flip' }).tool('cutters').click(pt('R1.1'));
    expect(g.w.joints['R1.1'].trimmed).toBe(true);
    expect(g.refusal({ type: 'press' })).toContain('short already');
    g.aim(pt('R1.2'));
    expect(g.refusal({ type: 'press' })).toContain('before you cut');
    expect(g.refusal({ type: 'trim-all' })).toContain('No soldered lead');
  });
  it('lays braid, rests the iron on it, draws a bridge off, and lifts both', () => {
    const g = new Player(repair({}, { bridges: [{ a: 'J1.1', b: 'J1.2', solder: 0.3 }] })).go('solder').do({ type: 'flip' }).tool('flux').click(pt('J1.1'));
    g.tool('braid').click(pt('J1.1'));
    expect(g.w.braidOn).toBe('J1.1');
    expect(g.v.hand).toBe('iron');
    g.click(pt('J1.1'));
    expect(g.w.iron.onBraid).toBe(true);
    expect(g.refusal({ type: 'press' })).toContain('Lift the iron');
    g.until(() => g.w.bridges.length === 0, 10).do({ type: 'lift' });
    expect(g.w).toMatchObject({ braidOn: null, iron: { where: 'air', onBraid: false } });
    expect(g.events.filter((e) => e.type === 'braid').map((e) => e.type === 'braid' && e.joint)).toEqual(['J1.1', null]);
    expect(g.count('bridge-cleared')).toBe(1);
  });
  it('takes the braid away when the player takes another tool or lifts', () => {
    const g = new Player().bench().tool('braid').click(pt('J1.1')).tool('solder');
    expect(g.w.braidOn).toBeNull();
    g.tool('braid').click(pt('J1.1')).do({ type: 'lift' });
    expect(g.w.braidOn).toBeNull();
  });
  it('emits no braid event on a normal lift', () => {
    expect(new Player().bench().click(pt('J1.1')).do({ type: 'lift' }).count('braid')).toBe(0);
  });
  it('refuses tools that the project does not have', () => {
    expect(new Player({ ...supplied, tools: ['solder'] }).bench().refusal({ type: 'tool', tool: 'braid' })).toContain('does not have');
    expect(new Player().refusal({ type: 'tool', tool: 'flux' })).toContain('solder step');
  });
  it('takes the meter readings with presses, then starts again', () => {
    const g = new Player(repair()).go('solder').do({ type: 'flip' }).tool('meter').click(pt('J1.1'));
    expect(g.v.meter).toEqual({ a: 'J1.1', b: null, reading: null });
    g.click(pt('R1.1'));
    expect(g.v.meter).toMatchObject({ a: 'J1.1', b: 'R1.1', reading: { beep: true } });
    g.click({ x: 15, z: 11 });
    expect(g.v.meter).toEqual({ a: 'tp-gnd', b: null, reading: null });
    expect(g.count('probe')).toBe(1);
  });
});

describe('inspect', () => {
  it('removes the solder of one joint with free retry', () => {
    const g = new Player(repair()).go('inspect').accepts({ type: 'retry', joint: 'J1.1' });
    expect(g.w.joints['J1.1'].solder).toBe(0);
    expect(g.w.joints['J1.2'].solder).toBeGreaterThan(1);
    expect(g.v.selection.joint).toBe('J1.1');
  });
  it('refuses a retry when the project does not allow it', () => {
    const g = new Player({ ...repair(), help: { heatView: 'replay', freeRetry: false } }).go('inspect');
    expect(g.refusal({ type: 'retry', joint: 'J1.1' })).toContain('no free retry');
  });
  it('selects a joint with a press', () => {
    expect(new Player(repair()).go('inspect').click(pt('R1.2')).v.selection.joint).toBe('R1.2');
  });
});

// -------------------------------------------------------------------- test

const WEAK = { ...DONE, wetLead: 0.3 };
const OPEN = { ...DONE, wetLead: 0.05 };

describe('power', () => {
  it('clears the result when the power goes off, and the score still counts the test', () => {
    const g = tested().do({ type: 'power', on: true }, { type: 'power', on: false });
    expect(g.v.power).toMatchObject({ on: false, result: null, hintLevel: 0 });
    g.do({ type: 'finish' });
    expect(g.v.score?.works).toBe(true);
    expect(g.v.power).toMatchObject({ on: false, result: { works: true } });
  });
  it('keeps the last result after the power goes off, until the board changes', () => {
    const g = tested();
    expect(g.v.power.last).toBeNull();
    g.do({ type: 'power', on: true });
    const { result } = g.v.power;
    expect(g.v.power.last).toBe(result);
    g.do({ type: 'power', on: false });
    expect(g.v.power).toMatchObject({ on: false, result: null, last: { works: true } });
    // A look at the joints changes nothing. A new try of a joint does.
    g.go('inspect').go('test');
    expect(g.v.power.last).toBe(result);
    g.go('inspect').do({ type: 'retry', joint: 'R1.1' });
    expect(g.v.power.last).toBeNull();
  });
  it('gives the result of the tap test as the last result', () => {
    const g = tested(repair({ 'R1.1': WEAK })).do({ type: 'power', on: true }, { type: 'tap' }, { type: 'power', on: false });
    expect(g.v.power).toMatchObject({ result: null, last: { works: false } });
  });
  it('opens weak joints in the tap test, until the player solders them again', () => {
    const g = tested(repair({ 'R1.1': WEAK })).do({ type: 'power', on: true });
    expect(g.v.power.result?.works).toBe(true);
    g.do({ type: 'tap' });
    expect(g.v.power.result?.works).toBe(false);
    g.do({ type: 'power', on: false }, { type: 'probe', a: 'R1.1', b: 'tp-vcc' });
    expect(g.v.meter.reading).toMatchObject({ beep: false, ohms: Infinity });
    expect(g.do({ type: 'power', on: true }).v.power.result?.works).toBe(false);
    g.go('solder').do({ type: 'flip' }).tool('flux').click(pt('R1.1')).tool('solder').click(g.s.spotPoint('R1.1', 'both'));
    g.hot('R1.1').wait(1).do({ type: 'lift' }).solid('R1.1').go('test').do({ type: 'power', on: true }, { type: 'tap' });
    expect(g.v.power.result?.works).toBe(true);
  });
  it('refuses tap, hint and probe at the wrong time', () => {
    const g = tested();
    expect(g.refusal({ type: 'tap' })).toContain('power on');
    expect(g.refusal({ type: 'hint' })).toContain('no fault');
    g.do({ type: 'power', on: true });
    expect(g.refusal({ type: 'hint' })).toContain('no fault');
    expect(g.refusal({ type: 'probe', a: 'J1.1', b: 'J1.2' })).toContain('power off');
    expect(new Player(repair()).refusal({ type: 'power', on: true })).toContain('test step');
    expect(new Player().refusal({ type: 'probe', a: 'J1.1', b: 'J1.2' })).toContain('Place all parts');
  });
  it('raises the hint level to 3 at most, and keeps it for the same symptom', () => {
    const g = tested(repair({ 'R1.1': OPEN })).do({ type: 'power', on: true });
    const levels = [1, 2, 3, 4].map(() => g.do({ type: 'hint' }).v.power.hintLevel);
    expect(levels).toEqual([1, 2, 3, 3]);
    g.do({ type: 'power', on: false });
    expect(g.v.power.hintLevel).toBe(3);
    expect(g.do({ type: 'power', on: true }).v.power.hintLevel).toBe(3);
  });
  it('a short between the supply nets limits the supply and damages nothing', () => {
    const g = tested(repair({}, { bridges: [{ a: 'J1.1', b: 'J1.2', solder: 0.4 }] }));
    const joints = JSON.stringify(g.w.joints);
    g.do({ type: 'probe', a: 'J1.1', b: 'J1.2' });
    expect(g.v.meter.reading?.beep).toBe(true);
    g.do({ type: 'power', on: true });
    expect(g.v.power.result).toMatchObject({ works: false, supply: { limited: true, ma: 50 } });
    expect(JSON.stringify(g.w.joints)).toBe(joints);
    expect(Object.values(g.w.partHeat).some((h) => h.damaged)).toBe(false);
  });
  it('forgets the result when the board changes', () => {
    const g = tested().do({ type: 'power', on: true }).go('solder').go('test');
    expect(g.v.power.last?.works).toBe(true);
    g.go('place').do({ type: 'turn', ref: 'R1' }).go('test');
    expect(g.v.power).toEqual({ on: false, result: null, last: null, hintLevel: 0 });
    expect(g.refusal({ type: 'finish' })).toContain('power on once');
  });
});

// ------------------------------------------------------------------ habits

describe('habits', () => {
  const both = (id: string) => geometrySpot(board, id, 'both', 'conical');
  it('are empty at the start', () => expect(new Player().bench().v.habits).toEqual({}));
  it('wipedTip and tinnedTip count each before the first joint, and a contact without a joint breaks nothing', () => {
    const g = new Player().bench().click(both('J1.1')).do({ type: 'lift' });
    expect([g.v.habits.wipedTip, g.v.habits.tinnedTip]).toEqual([undefined, undefined]);
    expect(g.care().v.habits).toMatchObject({ wipedTip: true, tinnedTip: true });
    const h = new Player().bench().do({ type: 'tin' }).wait(0.7).pointerJoint('J1.1').care();
    expect(h.v.habits.tinnedTip).toBe(true);
    expect(h.v.habits.wipedTip).toBeUndefined();
  });
  it('heatedBoth looks at the first contact with each joint', () => {
    const g = new Player().bench().click(geometrySpot(board, 'J1.1', 'pad', 'conical')).do({ type: 'lift' });
    expect(g.v.habits.heatedBoth).toBe(false);
    g.click(both('J1.1')).do({ type: 'lift' });
    expect(g.v.habits.heatedBoth).toBe(false);
    g.click(both('J1.2')).do({ type: 'lift' }).click(both('J1.3'));
    expect(g.v.habits.heatedBoth).toBe(true);
  });
  it('fedJoint becomes false after 0.3 s of melting on the tip in total', () => {
    const g = new Player().bench().click(both('J1.1')).aim(both('J1.1'));
    g.do({ type: 'press' }).wait(0.2).do({ type: 'release' });
    expect(g.v.habits.fedJoint).toBeUndefined();
    g.do({ type: 'press' }).wait(0.2).do({ type: 'release' });
    expect(g.v.habits.fedJoint).toBe(false);
    g.do({ type: 'lift' }).pointerJoint('J1.2');
    expect(g.v.habits.fedJoint).toBe(false);
  });
  it('solderOffFirst stays unknown when no solder was fed', () => {
    expect(new Player().bench().click(both('J1.1')).do({ type: 'lift' }).v.habits.solderOffFirst).toBeUndefined();
  });
  it('checkedShorts needs the supply nets, before the first power-on', () => {
    const late = tested().do({ type: 'probe', a: 'J1.1', b: 'R1.1' });
    expect(late.v.habits.checkedShorts).toBeUndefined();
    late.do({ type: 'power', on: true }, { type: 'power', on: false }, { type: 'probe', a: 'J1.1', b: 'J1.2' });
    expect(late.v.habits.checkedShorts).toBe(false);
    expect(tested().do({ type: 'probe', a: 'D1.2', b: 'tp-vcc' }).v.habits.checkedShorts).toBe(true);
  });
  it('trimmedLeads is false when a long lead stays, and unknown when there was nothing to cut', () => {
    const end: Action[] = [{ type: 'power', on: true }, { type: 'finish' }];
    expect(tested(repair({ 'R1.1': { ...DONE, trimmed: false } })).do(...end).v.habits.trimmedLeads).toBe(false);
    expect(tested().do(...end).v.habits.trimmedLeads).toBeUndefined();
  });
  it('ironHome is false after 10 s of rest on the board', () => {
    const g = new Player().bench().click(both('J1.1')).wait(9);
    expect(g.v.habits.ironHome).toBeUndefined();
    g.wait(2);
    expect(g.v.habits.ironHome).toBe(false);
    expect(g.go('inspect').v.habits.ironHome).toBe(false);
    expect(new Player().bench().click(both('J1.1')).wait(2).go('inspect').v.habits.ironHome).toBe(true);
  });
});

// ------------------------------------------------------------------- coach

describe('coach', () => {
  it('shows each step once, in order of occurrence', () => {
    const g = new Player().bench().pointerJoint('J1.1').wait(3).pointerJoint('J1.2').go('inspect').go('test').do({ type: 'power', on: true });
    expect(g.coached()).toEqual([
      'placed-all', 'flipped', 'start-solder',
      // Nothing starts while the iron is down. After the lift, the advice about the liquid solder comes first.
      'first-lift', 'close-pads', 'first-feed', 'first-freeze', 'old-joint-no-flux', 'first-inspect', 'before-power', 'power-fail',
    ]);
  });
  it('fires for tip feeding and a bad joint', () => {
    const g = new Player().bench().aim(null).do({ type: 'select', joint: 'J1.1' }, { type: 'feed-target', target: 'tip' }, { type: 'press' }, { type: 'release' });
    g.do({ type: 'press' }).wait(2.5).do({ type: 'release' }).wait(3).do({ type: 'lift' }).solid('J1.1').wait(8);
    for (const id of ['fed-tip', 'first-bad-joint']) expect(g.coached()).toContain(id);
  });
  it('fires for a tip with much oxide, but not after a wipe', () => {
    const g = new Player().bench().do({ type: 'wipe' }).wait(1);
    expect(g.coached()).not.toContain('tip-dirty');
    g.do({ type: 'temp', c: 450 }).until(() => g.w.tip.oxide > 0.46, 600).wait(0.1);
    expect(g.coached()).toContain('tip-dirty');
  });
  it('fires for a pad on a copper plane, but not for a normal pad', () => {
    const b = { ...board, pads: board.pads.map((p) => (p.id === 'R1.2' ? { ...p, plane: true } : p)) };
    const g = new Player({ ...supplied, board: b }).bench().click(pt('R1.1')).wait(4);
    expect(g.coached()).not.toContain('plane-pad');
    expect(g.do({ type: 'lift' }).click(pt('R1.2')).wait(4).coached()).not.toContain('plane-pad');
    expect(g.do({ type: 'lift' }).wait(4).coached()).toContain('plane-pad');
  });
  it('fires power-ok when the board works', () => {
    expect(tested().do({ type: 'power', on: true }).coached().at(-1)).toBe('power-ok');
  });
  it('hides a step after 8 s', () => {
    const g = new Player().bench();
    expect(g.v.coach).toEqual({ id: 'c-start-solder', text: 'Text start-solder' });
    g.wait(COACH_SHOW_S - 0.2);
    expect(g.v.coach?.id).toBe('c-start-solder');
    expect(g.wait(0.4).v.coach).toBeNull();
  });
  it('starts no step while the iron is down, and shows the steps one after the other after the lift', () => {
    const g = new Player().bench().click(geometrySpot(board, 'J1.1', 'both', 'conical')).wait(1.5);
    expect(g.v.coach?.id).toBe('c-start-solder');
    g.aim(g.s.feedPoint('J1.1')).do({ type: 'press' }).wait(0.5).do({ type: 'release' });
    expect(g.v.coach?.id).toBe('c-start-solder');
    g.do({ type: 'lift' });
    expect(g.v.coach?.id).toBe('c-first-lift');
    expect(g.wait(COACH_MIN_S - 0.1).v.coach?.id).toBe('c-first-lift');
    expect(g.wait(0.2).v.coach?.id).toBe('c-close-pads');
  });
  it('ignores a project without steps', () => {
    expect(new Player({ ...supplied, coach: [] }).bench().v.coach).toBeNull();
  });
});

// ------------------------------------------------------------------ prompt

/** A project with no live heat view. */
const normal: ProjectDef = { ...supplied, help: { heatView: 'replay', freeRetry: false } };

describe('prompt', () => {
  const both = (id: string) => geometrySpot(board, id, 'both', 'conical');
  const at = (g: Player) => g.v.prompt;
  it('guides through brief, shop and place', () => {
    const g = new Player(project);
    expect(at(g)).toBe('Read the order. Then go to the shop.');
    expect(at(new Player())).toBe('Read the order. Then go to the board.');
    expect(at(g.go('shop'))).toBe('Buy a part for each line of the list. Then go to the board.');
    expect(at(g.go('place'))).toBe('You have no parts yet. Go to the shop.');
    g.go('shop').do({ type: 'buy', partId: LED, qty: 5 });
    expect(at(g.go('place'))).toBe('You have no part that fits at R1. Go back to the shop.');
    const h = new Player().go('place');
    expect(at(h)).toBe('Choose a part, and then choose a place on the board.');
    const CHECK = 'Check the direction of D1. The flat side of the LED must be at the flat side of the white outline. Turn it if needed.';
    expect(at(h.build())).toBe(`${CHECK} Flip the board to its solder side.`);
    expect(at(h.do({ type: 'turn', ref: 'D1' }))).toBe('All parts are in place. Flip the board to its solder side.');
    expect(at(h.do({ type: 'flip' }))).toBe('All parts are in place. Start to solder.');
    expect(at(new Player(repair()).go('place'))).toBe('All parts are in place. Go to the test.');
  });
  it('says what the tip touches in the live project', () => {
    const g = new Player().bench();
    expect(at(g)).toBe('Choose a joint. Rest the tip on the pad and the lead (the metal leg of a part).');
    expect(at(g.aim(both('J1.1')))).toBe('Rest the tip on the pad and the lead of J1 pad 1.');
    expect(at(g.aim(geometrySpot(board, 'J1.1', 'pad', 'conical')))).toContain('mostly above the pad');
    expect(at(g.aim(pt('J1.1')))).toContain('mostly above the lead');
    expect(at(g.aim({ x: 0, z: 12 }))).toBe('There is only bare board here. Choose a joint.');
    const late = new Player(normal).bench().aim(pt('J1.1'));
    expect(at(late)).toBe('Rest the tip on the pad and the lead of J1 pad 1.');
  });
  it('covers the other tools', () => {
    const g = new Player().bench().tool('flux').aim(pt('R1.1'));
    expect(at(g)).toBe('Put flux on R1 pad 1.');
    expect(at(g.tool('cutters'))).toBe('Solder R1 pad 1 before you cut its lead.');
    expect(at(g.tool('braid'))).toBe('Lay the braid on R1 pad 1.');
    expect(at(g.do({ type: 'press' }))).toBe('Rest the iron on the braid at R1 pad 1.');
    expect(at(g.do({ type: 'press' }))).toContain('Lift the braid and the iron together.');
    expect(at(g.do({ type: 'lift' }).tool('meter'))).toBe('Put the first probe on R1 pad 1.');
    expect(at(g.do({ type: 'press' }))).toBe('Put the second probe on R1 pad 1.');
    expect(at(g.do({ type: 'press' }))).toContain('to start a new reading');
    expect(at(g.aim(null))).toContain('Tap a place to start a new reading.');
  });
  it('covers inspect, test and done', () => {
    const g = new Player(repair()).go('inspect');
    expect(at(g)).toBe('Choose a joint to read its report. Then go to the test.');
    expect(at(g.go('test'))).toBe('Measure between supply and ground first. Then switch the power on.');
    expect(at(g.do({ type: 'probe', a: 'tp-vcc', b: 'tp-gnd' }))).toContain('No connection');
    expect(at(g.do({ type: 'power', on: true }))).toContain('The board works.');
    expect(at(g.do({ type: 'power', on: false }))).toBe('The board works. Finish the project.');
    expect(at(g.do({ type: 'finish' }))).toBe('The project is complete.');
    expect(at(tested(repair({ 'R1.1': OPEN })).do({ type: 'power', on: true }))).toContain('does not work yet');
  });
  it('shows a refusal until the next good action or for 4 s, also while the pointer moves', () => {
    const g = new Player().bench();
    const reason = g.refusal({ type: 'press' });
    expect(at(g.do({ type: 'release' }).aim(both('J1.1')).wait(1))).toBe(reason);
    expect(at(g.wait(3.2))).toContain('Rest the tip');
    g.aim(null).do({ type: 'press' });
    expect(at(g.do({ type: 'select', joint: 'J1.1' }))).toContain('Rest the tip');
  });
});

// ------------------------------------------------------------------ events

describe('events and determinism', () => {
  const run = (seed: number, chunk = 1 / 60) => {
    const g = new Player(supplied, { seed }).bench().click(geometrySpot(board, 'J1.1', 'both', 'conical'));
    for (let t = 0; t < 2 - 1e-9; t += chunk) g.s.step(chunk);
    g.aim(g.s.feedPoint('J1.1')).do({ type: 'press' });
    for (let t = 0; t < 1 - 1e-9; t += chunk) g.s.step(chunk);
    g.do({ type: 'release' }, { type: 'lift' });
    for (let t = 0; t < 5 - 1e-9; t += chunk) g.s.step(chunk);
    return JSON.stringify([g.w.joints, g.w.tip, g.v.habits, g.events]);
  };
  it('gives the same result for the same seed, and another one for another seed', () => {
    expect(run(3)).toBe(run(3));
    expect(run(3)).not.toBe(run(4));
  });
  it('does not depend on the frame rate', () => {
    expect(run(3, 1 / 30)).toBe(run(3, 1 / 60));
    expect(run(3, 0.5)).toBe(run(3, 1 / 60));
  });
  it('forwards world events and its own events, and stops after unsubscribe', () => {
    const g = new Player();
    const seen: string[] = [];
    const off = g.s.on((e) => seen.push(e.type));
    g.bench().pointerJoint('J1.1');
    for (const type of ['phase', 'placed', 'flipped', 'contact', 'melt-start', 'flow', 'melt-stop', 'lift', 'freeze']) expect(seen).toContain(type);
    off();
    const n = seen.length;
    g.go('inspect');
    expect(seen).toHaveLength(n);
  });
  it('does not change a view that the caller holds', () => {
    const g = new Player().go('place');
    const before = g.v;
    g.do({ type: 'place', ref: 'J1', partId: HDR });
    expect(before.placed).toEqual({});
    expect(before.inventory[HDR]).toBe(1);
  });
});
