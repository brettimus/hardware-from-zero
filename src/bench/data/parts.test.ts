import { describe, expect, it } from 'vitest';
import { BAND_COLORS, PARTS, PART_LIST, bandsFor, codeFor, formatValue, formatYuan, getPart, parseValue } from './parts';

const REQUIRED = [
  ...['22r', '100r', '220r', '330r', '470r', '1k', '2k', '4k7', '10k', '22k', '47k', '68k', '100k'].map((v) => `res-${v}-axial`),
  ...['100r', '330r', '1k', '2k', '4k7', '10k', '27k', '33k', '47k'].map((v) => `res-${v}-0805`),
  'cap-1u-radial', 'cap-10u-radial', 'cap-100u-radial', 'cap-10u-radial-6v3', 'cap-10n-disc', 'cap-100n-disc',
  'cap-100n-0805', 'cap-1u-0805', 'cap-4u7-0805',
  ...['red', 'green', 'blue', 'yellow', 'white'].map((c) => `led-${c}-5mm`), 'led-red-0805', 'led-green-0805',
  'ic-ne555-dip8', 'ic-lm358-dip8', 'soc-dip8', 'dio-1n5819-axial', 'dio-1n4148-axial', 'mos-irlz44n-to220', 'mos-irf540n-to220',
  'reg-3v3-sot23', 'reg-1v8-sot23', 'ic-mcp73831-sot235', 'hdr-1x6', 'hdr-1x4', 'hold-cr2032', 'sw-slide', 'term-2', 'wire-9v',
  'conn-jst-ph2', 'mod-ble-edge16', 'brk-ppg-4', 'brk-temp-4',
];

describe('catalogue', () => {
  it('holds exactly the agreed parts, without repeated ids', () => {
    expect(PART_LIST.map((p) => p.id).sort()).toEqual([...REQUIRED].sort());
    expect(new Set(PART_LIST.map((p) => p.id)).size).toBe(PART_LIST.length);
  });
  it.each(PART_LIST.map((p) => [p.id, p] as const))('%s is complete', (id, p) => {
    expect(PARTS[id]).toBe(p);
    expect(id).toMatch(/^[a-z]+(-[a-z0-9]+)+$/);
    expect(Number.isInteger(p.priceFen) && p.priceFen > 0).toBe(true);
    expect(Number.isInteger(p.minQty) && p.minQty > 0).toBe(true);
    expect(p.blurb).toMatch(/^[A-Z].*\.$/);
    if (p.props?.pinNames) expect(p.props.pinNames).toHaveLength(p.pins);
    const [prefix, code] = id.split('-');
    if (prefix === 'res' || prefix === 'cap') {
      expect(p.value).toBeCloseTo(parseValue(code), 15);
      expect(p.value! / parseValue(code)).toBeCloseTo(1, 9);
    }
  });
  it('has bands and codes that decode to the value of every resistor', () => {
    for (const p of PART_LIST.filter((x) => x.kind === 'resistor')) {
      const d = p.marking!.bands ? p.marking!.bands.slice(0, 3).map((b) => BAND_COLORS.indexOf(b)) : [...p.marking!.code!].map(Number);
      expect((d[0] * 10 + d[1]) * 10 ** d[2]).toBe(p.value);
    }
  });
  it('matches known markings', () => {
    expect(bandsFor(220)).toEqual(['red', 'red', 'brown', 'gold']);
    expect(bandsFor(22)).toEqual(['red', 'red', 'black', 'gold']);
    expect(bandsFor(68000)).toEqual(['blue', 'grey', 'orange', 'gold']);
    expect(codeFor(4700)).toBe('472');
    expect(getPart('cap-10n-disc').marking?.code).toBe('103');
    expect(getPart('cap-100n-disc').marking?.code).toBe('104');
    expect(getPart('cap-10u-radial-6v3').marking?.text).toBe('10uF 6.3V');
  });
  it('sets the heat limits and the MOSFET gate voltages', () => {
    // The simulation sets the time limits. Its tests check them.
    expect(getPart('led-red-0805').props).toMatchObject({ heatLimitC: 300, heatLimitS: expect.any(Number) });
    expect(getPart('cap-10u-radial').props).toMatchObject({ heatLimitC: 350, heatLimitS: expect.any(Number) });
    expect(getPart('ic-mcp73831-sot235').props).toMatchObject({ heatLimitC: 300, heatLimitS: expect.any(Number), model: 'mcp73831' });
    expect(getPart('res-10k-axial').props?.heatLimitC).toBeUndefined();
    expect(getPart('mos-irlz44n-to220').props?.vgsOn).toBe(4);
    expect(getPart('mos-irf540n-to220').props?.vgsOn).toBe(10);
  });
  it('throws on an unknown id', () => {
    expect(() => getPart('res-1r-nope')).toThrow('Unknown part');
    expect(() => getPart('constructor')).toThrow('Unknown part');
  });
});

describe('formatting', () => {
  it('formats values', () => {
    expect(formatValue(getPart('res-22r-axial'))).toBe('22 Ω');
    expect(formatValue(getPart('res-4k7-0805'))).toBe('4.7 kΩ');
    expect(formatValue(getPart('res-100k-axial'))).toBe('100 kΩ');
    expect(formatValue(getPart('cap-10n-disc'))).toBe('10 nF');
    expect(formatValue(getPart('cap-1u-0805'))).toBe('1 µF');
    expect(formatValue(getPart('cap-4u7-0805'))).toBe('4.7 µF');
    expect(formatValue(getPart('ic-ne555-dip8'))).toBe('NE555');
  });
  it('formats money', () => {
    expect(formatYuan(150)).toBe('¥1.50');
    expect(formatYuan(5)).toBe('¥0.05');
    expect(formatYuan(0)).toBe('¥0.00');
    expect(formatYuan(-20)).toBe('-¥0.20');
  });
});
