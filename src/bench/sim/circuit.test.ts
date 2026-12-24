import { describe, expect, it } from 'vitest';
import type { BridgeState, Electrical, JointState, PartType, PlacedPart } from '../contract';
import { createCircuit, formatOhms, ledBrightness, ledCurrentMa, meterRead, results, seriesPath, weakJointOhms } from './circuit';
import type { CircuitWorld } from './circuit';
import { boardBuilder } from './footprints';

const type = (over: Partial<PartType> & Pick<PartType, 'id' | 'kind' | 'package' | 'pins'>): PartType =>
  ({ name: over.id, short: over.id, priceFen: 1, minQty: 1, blurb: '', ...over });
const PARTS: Record<string, PartType> = Object.fromEntries([
  type({ id: 'r220', kind: 'resistor', package: 'axial', pins: 2, value: 220 }),
  type({ id: 'r10', kind: 'resistor', package: 'axial', pins: 2, value: 10 }),
  type({ id: 'led', kind: 'led', package: 'led-5mm', pins: 2, polarized: true, props: { vf: 2, pinNames: ['A', 'K'] } }),
  type({ id: 'soc', kind: 'socket', package: 'dip-8', pins: 8 }),
  type({ id: 'ic', kind: 'ic', package: 'dip-8', pins: 8, polarized: true, props: { pinNames: ['GND', 'P2', 'OUT', 'P4', 'P5', 'P6', 'P7', 'VCC'] } }),
  type({ id: 'sw', kind: 'switch', package: 'slide-switch', pins: 3 }),
].map((p) => [p.id, p]));
const getPart = (id: string) => PARTS[id];

const o = { want: 'w', answer: 'a' };
// VCC - R1 - A - D1 - GND, an IC in a socket, and a switch between VCC and SW.
const board = boardBuilder({ w: 70, h: 50, color: 'green', solderSide: 'bottom' })
  .slot('R1', 'axial', 2, { ...o, x: -20, z: -15, nets: ['VCC', 'A'] })
  .slot('D1', 'led-5mm', 2, { ...o, x: 0, z: -15, nets: ['A', 'GND'] })
  .slot('XU1', 'dip-8', 8, { ...o, x: 0, z: 5, nets: ['GND', 'n2', 'OUT', 'n4', 'n5', 'n6', 'n7', 'VCC'] })
  .slot('U1', 'dip-8', 8, { ...o, mount: 'plug', into: 'XU1' })
  .slot('S1', 'slide-switch', 3, { ...o, x: 20, z: 5, nets: ['VCC', 'SW', 'NC'] })
  .probe('tp-vcc', 'VCC', -30, 20, 'VCC').probe('tp-a', 'A', -25, 20, 'A').probe('tp-gnd', 'GND', -20, 20, 'GND')
  .probe('tp-vcc2', 'VCC again', -15, 20, 'VCC')
  .build();

const put = (ref: string, partId: string, flipped = false): PlacedPart => ({ ref, partId, flipped });
const ALL = [put('R1', 'r220'), put('D1', 'led'), put('XU1', 'soc'), put('U1', 'ic'), put('S1', 'sw')];

/** Plain data: the state of each joint (default ok), the bridges, and the damaged parts. */
function setup(over: { joints?: Record<string, Electrical>; bridges?: [string, string][]; placed?: PlacedPart[]; damaged?: string[]; seed?: number } = {}) {
  const placed = over.placed ?? ALL;
  const refs = new Set(placed.map((p) => p.ref));
  const world: CircuitWorld = {
    joints: Object.fromEntries(board.pads.map((p) => [p.id, { id: p.id, hasLead: refs.has(p.slot) } as JointState])),
    bridges: (over.bridges ?? []).map(([a, b]): BridgeState => ({ a, b, solder: 1 })),
    partHeat: Object.fromEntries((over.damaged ?? []).map((r) => [r, { dose: 9, damaged: true }])),
    electrical: (id) => (refs.has(board.pads.find((p) => p.id === id)!.slot) ? over.joints?.[id] ?? 'ok' : 'open'),
  };
  const seed = over.seed ?? 7;
  return {
    ctx: createCircuit({ board, world, placed, getPart, supply: { volts: 9, limitMa: 100 }, seed }),
    read: (a: string, b: string, switches?: Record<string, 1 | 3 | 'off'>, inputs?: Record<string, 0 | 1>) => meterRead({ board, world, placed, getPart, seed, switches, inputs }, a, b),
  };
}
const swap = (ref: string, p: PlacedPart | null) => ALL.filter((q) => q.ref !== ref).concat(p ? [p] : []);

describe('createCircuit', () => {
  it('reports the part, its direction and its damage', () => {
    const { ctx } = setup({ damaged: ['D1'], placed: swap('D1', put('D1', 'led', true)) });
    expect(ctx.part('D1')).toEqual({ type: PARTS.led, flipped: true, damaged: true });
    expect(ctx.part('R1')?.damaged).toBe(false);
    expect(ctx.part('nothing')).toBeNull();
    expect(setup({ placed: swap('D1', null) }).ctx.part('D1')).toBeNull();
  });
  it('accepts placed parts as a record', () => {
    const { ctx } = setup();
    const world = { joints: {}, bridges: [], partHeat: {}, electrical: () => 'ok' as const };
    const c = createCircuit({ board, world, placed: Object.fromEntries(ALL.map((p) => [p.ref, p])), getPart, supply: ctx.supply, seed: 1 });
    expect(c.net('R1', 1)).toBe('VCC');
  });
  it('maps a turned LED to the other net', () => {
    expect(setup().ctx.net('D1', 'A')).toBe('A');
    expect(setup({ placed: swap('D1', put('D1', 'led', true)) }).ctx.net('D1', 'A')).toBe('GND');
  });
  it('uses the socket joints for a plugged IC, also when the IC is turned', () => {
    expect(setup().ctx.net('U1', 'VCC')).toBe('VCC');
    expect(setup({ joints: { 'XU1.8': 'weak' } }).ctx.joint('U1', 'VCC')).toBe('weak');
    const turned = setup({ placed: swap('U1', put('U1', 'ic', true)) }).ctx;
    expect(turned.net('U1', 'GND')).toBe('n5');
    expect(turned.net('U1', 'VCC')).toBe('n4');
  });
  it('a plugged IC has no connection when its socket is missing', () => {
    const { ctx } = setup({ placed: swap('XU1', null) });
    expect(ctx.joint('U1', 'VCC')).toBe('open');
    expect(ctx.net('U1', 'VCC')).toBeNull();
  });
  it('the direction of the socket makes no electrical difference', () => {
    expect(setup({ placed: swap('XU1', put('XU1', 'soc', true)) }).ctx.net('U1', 'VCC')).toBe('VCC');
  });
  it('an open joint gives no net, and a weak joint does', () => {
    const { ctx } = setup({ joints: { 'R1.1': 'open', 'R1.2': 'weak' } });
    expect(ctx.joint('R1', 1)).toBe('open');
    expect(ctx.net('R1', 1)).toBeNull();
    expect(ctx.on(['R1', 1], 'VCC')).toBe(false);
    expect(ctx.same(['R1', 1], ['R1', 1])).toBe(false);
    expect(ctx.net('R1', 2)).toBe('A');
    expect(ctx.weak(['R1', 1], ['R1', 2])).toBe(true);
    expect(ctx.weak(['D1', 'A'])).toBe(false);
  });
  it('a pin name that the placed part does not have is open', () => {
    expect(setup().ctx.joint('D1', 'GATE')).toBe('open');
    expect(setup().ctx.net('D1', 7)).toBeNull();
  });
  it('bridges merge nets for net, same, on and shorted', () => {
    const plain = setup().ctx;
    expect(plain.same(['R1', 2], ['D1', 'A'])).toBe(true);
    expect(plain.same(['D1', 'A'], ['D1', 'K'])).toBe(false);
    expect(plain.shorted('A', 'GND')).toBe(false);
    expect(plain.shorted('A', 'A')).toBe(false);
    const { ctx } = setup({ bridges: [['D1.1', 'D1.2']] });
    expect(ctx.same(['D1', 'A'], ['D1', 'K'])).toBe(true);
    expect(ctx.on(['D1', 'A'], 'GND')).toBe(true);
    expect(ctx.shorted('A', 'GND')).toBe(true);
    expect(ctx.net('D1', 'K')).toBe('A');
  });
  it('rng repeats for the same seed', () => {
    const list = (seed: number) => { const { ctx } = setup({ seed }); return [ctx.rng(), ctx.rng(), ctx.rng()]; };
    expect(list(3)).toEqual(list(3));
    expect(list(3)).not.toEqual(list(4));
    for (const v of list(3)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
});

describe('meterRead', () => {
  it('beeps between two leads on the same copper', () => {
    const r = setup().read('R1.2', 'D1.1');
    expect(r).toMatchObject({ mode: 'continuity', ohms: 0.04, beep: true });
    expect(r.note).toMatch(/both joints conduct/);
  });
  it('reads 0 between two probe points of one net, and on the same place', () => {
    expect(setup().read('tp-vcc', 'tp-vcc2')).toMatchObject({ ohms: 0, beep: true });
    expect(setup().read('R1.1', 'R1.1')).toMatchObject({ ohms: 0, beep: true });
  });
  it('an open joint separates the lead from its copper', () => {
    const r = setup({ joints: { 'R1.1': 'open' } }).read('R1.1', 'tp-vcc');
    expect(r).toMatchObject({ ohms: Infinity, beep: false });
    expect(r.note).toMatch(/this joint is open/);
  });
  it('says that one of two joints is open when two leads share copper', () => {
    expect(setup({ joints: { 'D1.1': 'open' } }).read('R1.2', 'D1.1').note).toMatch(/at least one of the two joints is open/);
  });
  it('an open joint does not stop a reading between other places of the net', () => {
    expect(setup({ joints: { 'R1.1': 'open' } }).read('tp-vcc', 'XU1.8').beep).toBe(true);
  });
  it('a weak joint reads 5 Ω to 50 Ω, the same each time', () => {
    const s = setup({ joints: { 'R1.1': 'weak' } });
    const r = s.read('R1.1', 'tp-vcc');
    expect(r.ohms).toBeGreaterThanOrEqual(5);
    expect(r.ohms).toBeLessThan(50);
    expect(r).toEqual(s.read('R1.1', 'tp-vcc'));
    expect(r.note).toMatch(/weak/);
    const all = Array.from({ length: 200 }, (_, i) => weakJointOhms(i, 'R1.1'));
    expect(Math.min(...all)).toBeLessThan(10);
    expect(Math.max(...all)).toBeGreaterThan(45);
  });
  it('reads a resistor by value, without a beep', () => {
    const r = setup().read('tp-vcc', 'tp-a');
    expect(r).toMatchObject({ ohms: 220.04, beep: false });
    expect(r.note).toBe('The path goes through R1, so the meter shows 220 Ω.');
    expect(setup().read('R1.1', 'R1.2').ohms).toBe(220);
  });
  it('beeps through a resistor below 50 Ω', () => {
    expect(setup({ placed: swap('R1', put('R1', 'r10')) }).read('R1.1', 'R1.2')).toMatchObject({ ohms: 10, beep: true });
  });
  it('reads open through a resistor with an open joint, and names the reason', () => {
    const r = setup({ joints: { 'R1.2': 'open' } }).read('tp-vcc', 'tp-a');
    expect(r.ohms).toBe(Infinity);
    expect(r.note).toMatch(/a joint between them is open/);
  });
  it('finds a bridge, and prefers it to a resistor', () => {
    const r = setup({ bridges: [['R1.1', 'D1.1']] }).read('tp-vcc', 'tp-a');
    expect(r).toMatchObject({ ohms: 0.05, beep: true });
    expect(r.note).toMatch(/bridge/);
  });
  it('mentions both the resistor and the bridge', () => {
    const r = setup({ bridges: [['D1.1', 'D1.2']] }).read('tp-vcc', 'tp-gnd');
    expect(r.ohms).toBe(220.09);
    expect(r.note).toMatch(/R1.*solder bridge/);
  });
  it('does not measure through an LED', () => {
    const r = setup().read('tp-a', 'tp-gnd');
    expect(r).toMatchObject({ ohms: Infinity, beep: false });
    expect(r.note).toMatch(/D1 is between/);
  });
  it('different copper gives no connection', () => {
    expect(setup().read('tp-gnd', 'XU1.2').note).toMatch(/different copper/);
  });
  it('a pad without a part is bare copper', () => {
    const s = setup({ placed: swap('R1', null) });
    expect(s.read('R1.1', 'tp-vcc')).toMatchObject({ ohms: 0, beep: true });
    expect(s.read('tp-vcc', 'tp-a').ohms).toBe(Infinity);
  });
  it('follows the switch, also when the switch is turned', () => {
    expect(setup().read('S1.1', 'S1.2')).toMatchObject({ ohms: 0.1, beep: true });
    expect(setup().read('S1.2', 'S1.3').ohms).toBe(Infinity);
    expect(setup().read('S1.2', 'S1.3', { S1: 3 }).ohms).toBe(0.1);
    expect(setup().read('S1.1', 'S1.2', { S1: 'off' }).ohms).toBe(Infinity);
    expect(setup({ placed: swap('S1', put('S1', 'sw', true)) }).read('S1.2', 'S1.3').ohms).toBe(0.1);
  });
  it('an input of the project moves the lever between pad 3 and pad 1', () => {
    const s = setup({ placed: swap('S1', put('S1', 'sw', true)) });
    const read = (inputs?: Record<string, 0 | 1>, a = 'S1.1') => s.read(a, 'S1.2', undefined, inputs).ohms;
    expect([read({ S1: 1 }), read({ S1: 0 })]).toEqual([0.1, Infinity]);
    expect([read({ S1: 1 }, 'S1.3'), read({ S1: 0 }, 'S1.3')]).toEqual([Infinity, 0.1]);
  });
  it('says that no connection from the supply to ground is correct', () => {
    expect(setup().read('tp-vcc', 'tp-gnd').note).toBe('No connection between VCC and GND. That is correct.');
    // An open joint at the lead says nothing about the copper.
    expect(setup({ joints: { 'R1.1': 'open' } }).read('R1.1', 'tp-gnd').note).not.toMatch(/That is correct/);
  });
  it('ctx.input gives the position, and 0 when it is not known', () => {
    const { ctx } = setup();
    expect(ctx.input?.('S1')).toBe(0);
  });
  it('an unknown place gives an open reading', () => {
    expect(setup().read('nowhere', 'tp-vcc')).toMatchObject({ ohms: Infinity, beep: false });
  });
  it('gives the same resistance in both directions', () => {
    const s = setup({ joints: { 'R1.1': 'weak' }, bridges: [['D1.1', 'D1.2']] });
    expect(s.read('tp-gnd', 'R1.1').ohms).toBe(s.read('R1.1', 'tp-gnd').ohms);
  });
});

describe('helpers for evaluate()', () => {
  it('ledCurrentMa', () => {
    expect(ledCurrentMa(3, 2, 220)).toBeCloseTo(4.545, 3);
    expect(ledCurrentMa(2, 3.1, 220)).toBe(0);
    expect(ledCurrentMa(3, 2, 0)).toBe(Infinity);
  });
  it('ledBrightness stays in 0..1', () => {
    expect(ledBrightness(0)).toBe(0);
    expect(ledBrightness(2.5)).toBe(0.5);
    expect(ledBrightness(Infinity)).toBe(1);
  });
  it('formatOhms', () => {
    expect([0, 0.04, 0.1, 10, 27.35, 220.04, 4700, 10_000, 999.9, 1e6, Infinity].map(formatOhms))
      .toEqual(['0 Ω', '0.04 Ω', '0.1 Ω', '10 Ω', '27.4 Ω', '220 Ω', '4.7 kΩ', '10 kΩ', '1 kΩ', '1 MΩ', 'open']);
  });

  const PATH = ['VCC', ['R1', 1], ['R1', 2], ['D1', 'A'], ['D1', 'K'], 'GND'] as const;
  const check = (over?: Parameters<typeof setup>[0]) => seriesPath(setup(over).ctx, PATH.map((p) => (typeof p === 'string' ? p : [p[0], p[1]])));
  it('seriesPath accepts a correct path, with the resistor either way round', () => {
    expect(check()).toEqual({ ok: true, weak: false, reason: null, refs: [] });
    expect(check({ placed: swap('R1', put('R1', 'r220', true)) }).ok).toBe(true);
  });
  it('seriesPath reports a reversed LED', () => {
    expect(check({ placed: swap('D1', put('D1', 'led', true)) })).toMatchObject({ ok: false, reason: 'reversed', refs: ['D1'] });
  });
  it('seriesPath reports missing parts, open joints and weak joints', () => {
    expect(check({ placed: swap('R1', null) })).toMatchObject({ ok: false, reason: 'missing-part', refs: ['R1'] });
    expect(check({ joints: { 'D1.2': 'open' } })).toMatchObject({ ok: false, reason: 'open-joint', refs: ['D1'] });
    expect(check({ joints: { 'D1.2': 'weak' } })).toMatchObject({ ok: true, weak: true });
  });
  it('seriesPath reports the parts at a wrong net', () => {
    expect(seriesPath(setup().ctx, ['VCC', ['R1', 1], ['R1', 2], ['U1', 'OUT']])).toMatchObject({ ok: false, reason: 'wrong-net', refs: ['R1', 'U1'] });
  });

  it('results() fills in the supply', () => {
    const { ok, fail } = results(setup().ctx);
    const symptom = { text: 't', area: 'a', cause: 'c', refs: ['D1'] };
    expect(ok('Works.', [], 4.5454)).toEqual({ works: true, supply: { volts: 9, ma: 4.5, limited: false }, outputs: [], symptoms: [], summary: 'Works.' });
    expect(fail([symptom], [], 0)).toMatchObject({ works: false, supply: { ma: 0, limited: false }, symptoms: [symptom] });
    expect(fail([symptom], [], Infinity).supply).toEqual({ volts: 0.5, ma: 100, limited: true });
    expect(fail([symptom], [], 0, true, 1.5).supply.volts).toBe(1.5);
    expect(fail([symptom], [], 300).supply.volts).toBe(3);
    expect(fail([symptom], [], 20, true).supply).toMatchObject({ ma: 100, limited: true });
    expect(() => fail([], [], 0)).toThrow(/symptom/);
  });
});
