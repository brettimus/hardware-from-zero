import { describe, expect, it } from 'vitest';
import type { BoardDef, PackageId, SilkDef } from '../contract';
import { PROJECTS } from '../projects/index';
import { boardBuilder, directionMarks, footprint, MIN_PAD_GAP, padGap, partCover, rotate } from './footprints';
import type { Rot } from './footprints';
import { pinAtPad } from './netlist';

const PACKAGES: [PackageId, number][] = [
  ['axial', 2], ['led-5mm', 2], ['radial-cap', 2], ['disc-cap', 2], ['dip-8', 8], ['header', 6], ['header', 1], ['to-92', 3], ['to-220', 3],
  ['coin-holder', 2], ['slide-switch', 3], ['terminal-2', 2], ['wire-pair', 2], ['0805', 2], ['sot-23', 3], ['sot-23-5', 5],
  ['jst-ph-2', 2], ['module-edge', 16], ['breakout-4', 4],
];
const PITCH: [PackageId, number, number][] = [
  ['axial', 2, 10.16], ['led-5mm', 2, 2.54], ['radial-cap', 2, 2.54], ['disc-cap', 2, 5.08], ['dip-8', 8, 2.54], ['header', 6, 2.54],
  ['to-92', 3, 2.54], ['to-220', 3, 2.54], ['coin-holder', 2, 20.5], ['slide-switch', 3, 2.54], ['terminal-2', 2, 5.08],
  ['wire-pair', 2, 5.08], ['jst-ph-2', 2, 2], ['module-edge', 16, 1.27], ['breakout-4', 4, 2.54],
];
const o = { want: 'w', answer: 'a' };
const make = (solderSide: 'top' | 'bottom' = 'bottom') => boardBuilder({ w: 60, h: 40, color: 'green', solderSide });

describe('footprint', () => {
  it.each(PACKAGES)('%s with %i pins: right count, no pads too close, sensible holes', (pkg, n) => {
    const { pads, body } = footprint(pkg, n);
    expect(pads).toHaveLength(n);
    expect(body.w).toBeGreaterThan(0);
    const at = pads.map((p) => ({ ...p, x: p.dx, z: p.dz }));
    at.forEach((p, i) => at.slice(i + 1).forEach((q) => expect(padGap(p, q)).toBeGreaterThan(MIN_PAD_GAP)));
    for (const p of pads) {
      if (p.kind === 'tht') expect(p.w - p.hole!).toBeGreaterThanOrEqual(0.6);
      else expect(p.hole).toBeUndefined();
      if (p.shape === 'round') expect(p.w).toBe(p.h);
    }
  });
  it.each(PITCH)('%s (%i pins) has the pitch of the contract, %f mm', (pkg, n, pitch) => {
    const [a, b] = footprint(pkg, n).pads;
    expect(Math.hypot(a.dx - b.dx, a.dz - b.dz)).toBeCloseTo(pitch, 2);
  });
  it('a half turn moves the pads as the flip rule says', () => {
    // The two packages with an uneven pad pattern are not symmetric, so they are not in this test.
    for (const [pkg, n] of PACKAGES.filter(([p]) => !p.startsWith('sot'))) {
      const { pads } = footprint(pkg, n);
      pads.forEach((p, i) => {
        const under = pads[pinAtPad(pkg, n, true, i + 1) - 1];
        expect(under.dx).toBeCloseTo(-p.dx, 6);
        expect(under.dz).toBeCloseTo(-p.dz, 6);
      });
    }
  });
  it('dip-8 counts counter-clockwise from the back left, 7.62 mm between rows', () => {
    const { pads } = footprint('dip-8', 8);
    expect(pads.map((p) => [p.dx, p.dz])).toEqual([
      [-3.81, -3.81], [-3.81, -1.27], [-3.81, 1.27], [-3.81, 3.81], [3.81, 3.81], [3.81, 1.27], [3.81, -1.27], [3.81, -3.81],
    ]);
    expect(pads.map((p) => p.shape === 'rect')).toEqual([true, ...Array(7).fill(false)]);
  });
  it('sot-23 has pins 1 and 2 on one side, and sot-23-5 has 1, 2, 3', () => {
    expect(footprint('sot-23', 3).pads.map((p) => Math.sign(p.dx))).toEqual([-1, -1, 1]);
    expect(footprint('sot-23-5', 5).pads.map((p) => Math.sign(p.dx))).toEqual([-1, -1, -1, 1, 1]);
  });
  it('rejects a wrong pin count', () => {
    expect(() => footprint('dip-8', 6)).toThrow(/has 8 pins/);
    expect(() => footprint('header', 0)).toThrow();
    expect(() => footprint('module-edge', 15)).toThrow(/even/);
  });
});

describe('rotate and padGap', () => {
  it('turns counter-clockwise seen from the top', () => {
    const p = { x: 2, z: 1 };
    expect(([0, 90, 180, 270] as Rot[]).map((r) => rotate(p, r))).toEqual([{ x: 2, z: 1 }, { x: 1, z: -2 }, { x: -2, z: -1 }, { x: -1, z: 2 }]);
  });
  it('measures round and square pads', () => {
    const round = (x: number, z = 0) => ({ x, z, w: 2, h: 2, shape: 'round' as const });
    const rect = (x: number, z = 0) => ({ x, z, w: 2, h: 1, shape: 'rect' as const });
    expect(padGap(round(0), round(3))).toBeCloseTo(1);
    expect(padGap(rect(0), round(3))).toBeCloseTo(1);
    expect(padGap(round(3), rect(0))).toBeCloseTo(1);
    expect(padGap(rect(0), rect(5, 5))).toBeCloseTo(5);
    expect(padGap(rect(0), rect(1))).toBe(0);
  });
});

describe('boardBuilder', () => {
  it('makes pads with ids, nets, planes and rotated sizes', () => {
    const b = make('top')
      .slot('R1', '0805', 2, { ...o, x: 5, z: 3, rot: 90, nets: ['VCC', 'GND'], plane: [2], given: 'res' })
      .build();
    expect(b.thickness).toBe(1.6);
    expect(b.pads[0]).toEqual({ id: 'R1.1', x: 5, z: 4.15, side: 'top', kind: 'smd', shape: 'rect', w: 1.4, h: 1.5, net: 'VCC', slot: 'R1', index: 1 });
    expect(b.pads[1]).toMatchObject({ id: 'R1.2', z: 1.85, net: 'GND', plane: true });
    expect(b.slots[0]).toMatchObject({ ref: 'R1', pads: ['R1.1', 'R1.2'], mount: 'solder', polarized: false, given: 'res', rot: 90 });
  });
  it('puts a plug slot on its socket, with no pads', () => {
    const b = make().slot('XU1', 'dip-8', 8, { ...o, x: 4, z: 2, rot: 90, nets: Array.from({ length: 8 }, (_, i) => `n${i}`) })
      .slot('U1', 'dip-8', 8, { ...o, mount: 'plug', into: 'XU1' }).build();
    expect(b.slots[1]).toMatchObject({ mount: 'plug', into: 'XU1', pads: [], x: 4, z: 2, rot: 90 });
    expect(b.pads).toHaveLength(8);
  });
  it('keeps text, shapes, traces and probes', () => {
    const b = make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'] })
      .trace('A', [{ x: -5.08, z: 0 }, { x: -5.08, z: 9 }], 0.8).text('Hi', 0, 10).line([{ x: 0, z: 12 }, { x: 3, z: 12 }], 0.2, 'bottom')
      .rect(0, 15, 4, 2).circle(10, 10, 1, true).probe('tp1', 'Test A', -5.08, 9, 'A').build();
    expect(b.traces).toEqual([{ net: 'A', side: 'bottom', width: 0.8, pts: [{ x: -5.08, z: 0 }, { x: -5.08, z: 9 }] }]);
    expect(b.silk.slice(-4).map((s) => s.kind)).toEqual(['text', 'line', 'rect', 'circle']);
    expect(b.probes).toEqual([{ id: 'tp1', label: 'Test A', x: -5.08, z: 9, side: 'bottom', net: 'A' }]);
  });

  const bad: [string, RegExp, () => BoardDef][] = [
    ['a reference used twice', /R1: this reference is used twice/, () => make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'] }).slot('R1', 'axial', 2, { ...o, x: 0, z: 9, nets: ['A', 'B'] }).build()],
    ['pads that touch', /R1\.1 and R2\.1 are too close/, () => make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'] }).slot('R2', 'axial', 2, { ...o, x: 0, z: 2.1, nets: ['A', 'B'] }).build()],
    ['a pad outside the board', /pad R1\.2 is outside the board/, () => make().slot('R1', 'axial', 2, { ...o, x: 24.5, z: 0, nets: ['A', 'B'] }).build()],
    ['a wrong number of nets', /2 pads need 2 nets, not 1/, () => make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A'] }).build()],
    ['a missing position', /x and z are missing/, () => make().slot('R1', 'axial', 2, { ...o, nets: ['A', 'B'] }).build()],
    ['a wrong pin count', /has 8 pins, not 6/, () => make().slot('U1', 'dip-8', 6, { ...o, x: 0, z: 0, nets: [] }).build()],
    ['a surface-mount part on a bottom-side board', /surface-mount/, () => make().slot('R1', '0805', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'] }).build()],
    ['a plug with no socket', /needs 'into'/, () => make().slot('U1', 'dip-8', 8, { ...o, mount: 'plug', into: 'XU1' }).build()],
    ['a plane index that does not exist', /plane pad 0/, () => make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'], plane: [0] }).build()],
    ['a probe on an unknown net', /no pad has the net Z/, () => make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'] }).probe('p', 'P', 0, 5, 'Z').build()],
    ['a probe id that is a pad id', /this id is used twice/, () => make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'] }).probe('R1.1', 'P', 0, 5, 'A').build()],
    ['a trace on an unknown net', /trace on Z/, () => make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'B'] }).trace('Z', [{ x: 0, z: 0 }, { x: 1, z: 0 }]).build()],
  ];
  it.each(bad)('build() throws on %s', (_, message, run) => expect(run).toThrow(message));
});

describe('silkscreen', () => {
  const one = (pkg: PackageId, pins: number, extra: object = {}, side: 'top' | 'bottom' = 'bottom'): SilkDef[] =>
    make(side).slot('X1', pkg, pins, { ...o, x: 0, z: 0, nets: Array.from({ length: pins }, (_, i) => `n${i}`), ...extra }).build().silk;
  /** Line width of a plus or a minus sign. */
  const PLUS = 0.25;
  const signs = (silk: SilkDef[], side: 'top' | 'bottom') => points(silk.filter((s) => s.kind === 'line' && s.width === PLUS && s.side === side));
  const points = (silk: SilkDef[], min = 0) => silk.flatMap((s) => (s.kind === 'line' && (s.width ?? 0) >= min ? s.pts : []));

  it('prints the reference and an outline for every package, on the top side, clear of the pads', () => {
    for (const [pkg, n] of PACKAGES) {
      const smd = footprint(pkg, n).pads[0].kind !== 'tht';
      const b = make(smd ? 'top' : 'bottom').slot('X1', pkg, n, { ...o, x: 0, z: 0, nets: Array.from({ length: n }, (_, i) => `n${i}`) }).build();
      expect(b.silk.filter((s) => s.kind === 'text' && s.text === 'X1')).toHaveLength(1);
      expect(b.silk.some((s) => s.kind === 'line')).toBe(true);
      // Only the plus sign of an LED, an electrolytic capacitor or a coin cell holder is on the solder side too.
      const below = b.silk.filter((s) => s.side === 'bottom');
      expect(below).toHaveLength(['led-5mm', 'radial-cap', 'coin-holder'].includes(pkg) ? 2 : 0);
      expect(below.every((s) => s.kind === 'line' && s.width === 0.25)).toBe(true);
      for (const p of points(b.silk)) for (const q of b.pads) {
        expect(padGap({ ...p, w: 0.1, h: 0.1, shape: 'round' }, q), `${pkg} ${JSON.stringify(p)}`).toBeGreaterThan(0);
      }
    }
  });
  it('dip-8 and module-edge have a filled dot next to pad 1', () => {
    for (const [pkg, n, side] of [['dip-8', 8, 'bottom'], ['module-edge', 16, 'top']] as const) {
      const dot = one(pkg, n, {}, side).find((s) => s.kind === 'circle' && s.filled)!;
      const p1 = footprint(pkg, n).pads[0];
      expect(dot).toMatchObject({ kind: 'circle' });
      if (dot.kind === 'circle') expect(Math.hypot(dot.x - p1.dx, dot.z - p1.dz)).toBeLessThan(4);
    }
  });
  it('each direction mark of every project lies outside all fitted parts, on the board, and not on a pad or a text (R6)', () => {
    let seen = 0;
    for (const { id, board } of PROJECTS) {
      const own = board.slots.filter((s) => s.mount === 'solder');
      const covers = own.map((s) => {
        const c = partCover(s.package, s.pins), a = rotate({ x: c.x0, z: c.z0 }, s.rot as Rot), b = rotate({ x: c.x1, z: c.z1 }, s.rot as Rot);
        return { ref: s.ref, x0: s.x + Math.min(a.x, b.x), x1: s.x + Math.max(a.x, b.x), z0: s.z + Math.min(a.z, b.z), z1: s.z + Math.max(a.z, b.z) };
      });
      const texts = board.silk.flatMap((t) => (t.kind === 'text' ? [{ ref: `text ${t.text}`, side: t.side, x0: t.x - t.text.length * t.size * 0.35, x1: t.x + t.text.length * t.size * 0.35, z0: t.z - t.size / 2, z1: t.z + t.size / 2 }] : []));
      for (const slot of own.filter((s) => s.polarized)) {
        for (const m of [1, 2].flatMap((k) => directionMarks(slot.package, slot.pins, k as 1 | 2))) {
          const p = rotate(m, slot.rot as Rot), x = slot.x + p.x, z = slot.z + p.z;
          // Only the marks that are in the print of this board.
          const near = (q: { x: number; z: number }) => Math.hypot(q.x - x, q.z - z) < 1.8;
          const kind = { plus: 2, minus: 1, bar: 1, dot: 0 }[m.kind];
          const lines = board.silk.filter((s) => s.kind === 'line' && s.side === m.side && s.pts.length === 2 && near({ x: (s.pts[0].x + s.pts[1].x) / 2, z: (s.pts[0].z + s.pts[1].z) / 2 }) && Math.hypot((s.pts[0].x + s.pts[1].x) / 2 - x, (s.pts[0].z + s.pts[1].z) / 2 - z) < 0.02);
          const dots = board.silk.filter((s) => s.kind === 'circle' && s.filled && Math.hypot(s.x - x, s.z - z) < 0.02);
          if (kind === 0 ? dots.length === 0 : lines.length < kind) continue;
          seen++;
          const name = `${id} ${slot.ref} ${m.kind} ${m.side}`;
          expect(Math.abs(x) + m.s, name).toBeLessThan(board.w / 2);
          expect(Math.abs(z) + m.s, name).toBeLessThan(board.h / 2);
          const thin = m.kind === 'bar' ? 0.25 : m.s;
          const [hx, hz] = slot.rot % 180 === 0 ? [thin, m.s] : [m.s, thin];
          const hits = (b: { x0: number; x1: number; z0: number; z1: number }) => x + hx > b.x0 && x - hx < b.x1 && z + hz > b.z0 && z - hz < b.z1;
          if (m.side === 'top') for (const c of covers) expect(hits(c), `${name} under ${c.ref}`).toBe(false);
          for (const t of texts.filter((t) => t.side === m.side)) expect(hits(t), `${name} on ${t.ref}`).toBe(false);
          for (const q of board.pads) expect(padGap({ x, z, w: 2 * hx, h: 2 * hz, shape: 'rect' }, q), `${name} on ${q.id}`).toBeGreaterThan(-0.01);
        }
      }
      // Each polarized slot has a mark in its print. A TO-220 part has the letters of its pins.
      for (const slot of own.filter((s) => s.polarized && s.package !== 'to-220')) expect(directionMarks(slot.package, slot.pins).length, `${id} ${slot.ref}`).toBeGreaterThan(0);
    }
    expect(seen).toBeGreaterThan(20);
  });
  it('the flat side of the LED ring is at the cathode, and `mark` moves it', () => {
    const reach = (silk: SilkDef[]) => { const x = points(silk.filter((s) => s.kind === 'line' && s.width !== PLUS)).map((p) => p.x); return [Math.min(...x), Math.max(...x)]; };
    const [l, r] = reach(one('led-5mm', 2));
    expect(-l).toBeGreaterThan(r + 0.3);
    const [l1, r1] = reach(one('led-5mm', 2, { mark: 1 }));
    expect(r1).toBeGreaterThan(-l1 + 0.3);
  });
  it('a diode has a band at the cathode, and a resistor has none', () => {
    const band = points(one('axial', 2, { polarized: true }), 0.4);
    expect(band.length).toBe(2);
    expect(band[0].x).toBeGreaterThan(1);
    expect(points(one('axial', 2), 0.4)).toHaveLength(0);
  });
  it('an electrolytic capacitor has a plus sign on the side of pad 1', () => {
    for (const side of ['top', 'bottom'] as const) {
      const plus = signs(one('radial-cap', 2), side);
      expect(plus).toHaveLength(4);
      expect(plus.every((p) => p.x < -2)).toBe(true);
    }
  });
  it('an LED has a plus sign at its anode on both sides, and `mark` moves it', () => {
    for (const side of ['top', 'bottom'] as const) {
      const plus = signs(one('led-5mm', 2), side);
      expect(plus).toHaveLength(4);
      const mean = (silk: SilkDef[]) => signs(silk, side).reduce((sum, p) => sum + p.x, 0) / 4;
      const away = -Math.sign(footprint('led-5mm', 2).pads[1].dx);
      expect(mean(one('led-5mm', 2)) * away).toBeGreaterThan(2);
      expect(mean(one('led-5mm', 2, { mark: 1 })) * away).toBeLessThan(-2);
    }
  });
  it('a chip LED has a plus sign at its anode, and a chip resistor has none', () => {
    expect(signs(one('0805', 2, { polarized: true }, 'top'), 'top').map((p) => p.x).every((x) => x < -2)).toBe(true);
    expect(signs(one('0805', 2, { polarized: true }, 'top'), 'top')).toHaveLength(4);
    expect(signs(one('0805', 2, {}, 'top'), 'top')).toHaveLength(0);
  });
});

describe('autoTraces', () => {
  const thtBoard = () => boardBuilder({ w: 64, h: 46, color: 'green', solderSide: 'bottom' })
    .slot('XU1', 'dip-8', 8, { ...o, x: 0, z: 0, nets: ['GND', 'THR', 'OUT', 'VCC', 'CTRL', 'THR', 'DIS', 'VCC'] })
    .slot('R1', 'axial', 2, { ...o, x: 12, z: -8, nets: ['VCC', 'DIS'] }).slot('R2', 'axial', 2, { ...o, x: 15.1, z: 0.2, nets: ['DIS', 'THR'] })
    .slot('C1', 'radial-cap', 2, { ...o, x: -12, z: -6, nets: ['THR', 'GND'] }).slot('C2', 'disc-cap', 2, { ...o, x: 12, z: 7, nets: ['CTRL', 'GND'] })
    .slot('R3', 'axial', 2, { ...o, x: -14, z: 6, rot: 90, nets: ['OUT', 'LA'] }).slot('D1', 'led-5mm', 2, { ...o, x: -23, z: 0, rot: 90, nets: ['LA', 'GND'] })
    .slot('J1', 'wire-pair', 2, { ...o, x: -22, z: -16, nets: ['VCC', 'GND'], plane: [2] }).autoTraces();
  const smdBoard = () => boardBuilder({ w: 46, h: 36, color: 'purple', solderSide: 'top' })
    .slot('U1', 'module-edge', 16, { ...o, x: 4, z: -2, nets: ['V33', 'GND', 'SDA', 'SCL', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10', 'n11', 'n12', 'n13', 'n14', 'n15', 'GND'] })
    .slot('U2', 'sot-23-5', 5, { ...o, x: -9, z: 2, nets: ['ST', 'GND', 'BAT', 'VBUS', 'PROG'] })
    .slot('R1', '0805', 2, { ...o, x: -9, z: -4, nets: ['PROG', 'GND'] })
    .slot('U3', 'breakout-4', 4, { ...o, x: 15, z: 6, rot: 270, nets: ['V33', 'GND', 'SDA', 'SCL'] }).autoTraces();

  it.each([['through-hole', thtBoard], ['surface-mount', smdBoard]])('%s board: right angles, all nets joined, no contact with other nets', (_, board) => {
    const bb = board();
    const b = bb.build();
    expect(bb.unrouted).toEqual([]);
    for (const t of b.traces) for (let i = 1; i < t.pts.length; i++) {
      const [p, q] = [t.pts[i - 1], t.pts[i]];
      expect(p.x === q.x || p.z === q.z).toBe(true);
      const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.1));
      for (let k = 0; k <= n; k++) {
        const dot = { x: p.x + ((q.x - p.x) * k) / n, z: p.z + ((q.z - p.z) * k) / n, w: t.width, h: t.width, shape: 'round' as const };
        for (const pad of b.pads) {
          if (pad.net !== t.net && (pad.kind === 'tht' || pad.side === t.side)) expect(padGap(dot, pad), `${t.net} at ${pad.id}`).toBeGreaterThan(0.1);
        }
      }
    }
    // Two traces of different nets on one side never cross.
    const samples = b.traces.map((t) => ({ t, pts: t.pts.flatMap((q, i) => {
      if (i === 0) return [q];
      const p = t.pts[i - 1];
      const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.2));
      return Array.from({ length: n }, (_v, k) => ({ x: p.x + ((q.x - p.x) * (k + 1)) / n, z: p.z + ((q.z - p.z) * (k + 1)) / n }));
    }) }));
    let closest = Infinity;
    samples.forEach((s, i) => samples.slice(i + 1).forEach((u) => {
      if (s.t.net === u.t.net || s.t.side !== u.t.side) return;
      for (const p of s.pts) for (const q of u.pts) closest = Math.min(closest, Math.hypot(p.x - q.x, p.z - q.z) - (s.t.width + u.t.width) / 2);
    }));
    expect(closest).toBeGreaterThan(0.05);
  });
  it('gives the same routes each time, and none without the call', () => {
    expect(thtBoard().build().traces).toEqual(thtBoard().build().traces);
    expect(make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'A'] }).build().traces).toEqual([]);
  });
  it('does not repeat a trace that the author drew', () => {
    const b = make().slot('R1', 'axial', 2, { ...o, x: 0, z: 0, nets: ['A', 'A'] }).trace('A', [{ x: -5.08, z: 0 }, { x: 5.08, z: 0 }]).autoTraces().build();
    expect(b.traces).toHaveLength(1);
  });
});
