import { describe, expect, it } from 'vitest';
import type { PackageId, PartType } from '../contract';
import { mergedNets, padOfPin, pinAtPad, pinNumber } from './netlist';

const PACKAGES: [PackageId, number][] = [
  ['axial', 2], ['led-5mm', 2], ['radial-cap', 2], ['disc-cap', 2], ['dip-8', 8], ['header', 6], ['to-92', 3], ['to-220', 3],
  ['coin-holder', 2], ['slide-switch', 3], ['terminal-2', 2], ['wire-pair', 2], ['0805', 2], ['sot-23', 3], ['sot-23-5', 5],
  ['jst-ph-2', 2], ['module-edge', 16], ['breakout-4', 4],
];
const part = (over: Partial<PartType>): PartType => ({
  id: 'x', kind: 'ic', package: 'dip-8', pins: 8, name: 'x', short: 'x', priceFen: 1, minQty: 1, blurb: 'x', ...over,
});

describe('pin and pad mapping', () => {
  const pinsOnPads = (pkg: PackageId, n: number, flipped: boolean) =>
    Array.from({ length: n }, (_, i) => pinAtPad(pkg, n, flipped, i + 1));

  it.each(PACKAGES)('%s: equal numbers in the reference orientation', (pkg, n) => {
    expect(pinsOnPads(pkg, n, false)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
  });

  it.each(PACKAGES)('%s: turned, follows the contract rule and padOfPin is the inverse', (pkg, n) => {
    const rows = pkg === 'dip-8' || pkg === 'module-edge';
    const want = Array.from({ length: n }, (_, i) => (rows ? ((i + n / 2) % n) + 1 : n - i));
    expect(pinsOnPads(pkg, n, true)).toEqual(want);
    for (let k = 1; k <= n; k++) for (const f of [false, true]) expect(padOfPin(pkg, n, f, pinAtPad(pkg, n, f, k))).toBe(k);
  });

  it('dip-8 turned: written out', () => expect(pinsOnPads('dip-8', 8, true)).toEqual([5, 6, 7, 8, 1, 2, 3, 4]));
  it('rejects a pad or a pin that does not exist', () => {
    expect(() => pinAtPad('axial', 2, false, 0)).toThrow(/outside 1..2/);
    expect(() => padOfPin('axial', 2, true, 3)).toThrow(/outside 1..2/);
  });
});

describe('pinNumber', () => {
  const ic = part({ props: { pinNames: ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THRES', 'DISCH', 'VCC'] } });
  it('resolves names in any case, numbers, and numbers as text', () => {
    expect(pinNumber(ic, 'VCC')).toBe(8);
    expect(pinNumber(ic, 'trig')).toBe(2);
    expect(pinNumber(ic, 3)).toBe(3);
    expect(pinNumber(ic, '4')).toBe(4);
  });
  it('knows long names of LED and capacitor pins, also without pinNames', () => {
    const led = part({ kind: 'led', package: 'led-5mm', pins: 2 });
    expect(pinNumber(led, 'anode')).toBe(1);
    expect(pinNumber(led, 'K')).toBe(2);
    expect(pinNumber(part({ kind: 'capacitor', pins: 2 }), '-')).toBe(2);
    expect(pinNumber(part({ kind: 'diode', pins: 2, props: { pinNames: ['K', 'A'] } }), 'cathode')).toBe(1);
  });
  it('throws for a pin that the part does not have', () => {
    expect(() => pinNumber(ic, 'SDA')).toThrow(/no pin named "SDA"/);
    expect(() => pinNumber(ic, 9)).toThrow();
    expect(() => pinNumber(ic, 1.5)).toThrow();
  });
});

describe('mergedNets', () => {
  const board = { pads: ['A', 'B', 'C', 'D', 'A'].map((net, i) => ({ id: `P.${i + 1}`, net })) } as never;
  const br = (a: number, b: number) => ({ a: `P.${a}`, b: `P.${b}`, solder: 1 });

  it('leaves nets alone when there is no bridge', () => {
    const f = mergedNets(board, []);
    expect(['A', 'B', 'other'].map(f)).toEqual(['A', 'B', 'other']);
  });
  it('joins a chain of bridges and uses the net that comes first on the board', () => {
    const f = mergedNets(board, [br(3, 4), br(3, 2)]);
    expect(['A', 'B', 'C', 'D'].map(f)).toEqual(['A', 'B', 'B', 'B']);
  });
  it('does not depend on the order of the bridges', () => {
    const list = [br(4, 3), br(2, 3), br(1, 4)];
    const f = mergedNets(board, list);
    const g = mergedNets(board, [...list].reverse());
    for (const n of ['A', 'B', 'C', 'D']) { expect(f(n)).toBe('A'); expect(g(n)).toBe('A'); }
  });
  it('ignores a bridge inside one net and a bridge to an unknown pad', () => {
    const f = mergedNets(board, [br(1, 5), br(1, 99)]);
    expect(['A', 'B', 'C', 'D'].map(f)).toEqual(['A', 'B', 'C', 'D']);
  });
});
