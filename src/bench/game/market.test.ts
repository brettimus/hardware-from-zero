import { describe, expect, it } from 'vitest';
import type { ProjectDef, SlotDef } from '../contract';
import { getPart } from '../data/parts';
import { canAfford, emergencyAction, emergencyPart, fits, matchBag, needList, priceFen, stallsFor } from './market';

const slot = (ref: string, answer: string, more: Partial<SlotDef> = {}) =>
  ({ ref, answer, package: getPart(answer).package, pins: getPart(answer).pins, want: '', pads: [], ...more }) as SlotDef;
const project = (slots: SlotDef[], more: Partial<ProjectDef> = {}) =>
  ({ board: { slots }, shop: { budgetFen: 1000, stalls: [{ id: 'a', name: 'A', blurb: '', items: [] }] }, ...more }) as unknown as ProjectDef;

const blinker = project([
  slot('U1', 'ic-ne555-dip8'), slot('XU1', 'soc-dip8', { given: 'soc-dip8' }),
  slot('R1', 'res-10k-axial'), slot('R2', 'res-68k-axial'), slot('R3', 'res-330r-axial'), slot('C1', 'cap-10u-radial'),
]);

describe('fits', () => {
  it('compares package and pin count, not value or kind', () => {
    const r = slot('R1', 'res-10k-axial');
    expect(fits(getPart('res-22r-axial'), r)).toBe(true);
    expect(fits(getPart('dio-1n4148-axial'), r)).toBe(true);
    expect(fits(getPart('res-10k-0805'), r)).toBe(false);
    expect(fits(getPart('ic-lm358-dip8'), slot('U1', 'ic-ne555-dip8'))).toBe(true);
    expect(fits(getPart('hdr-1x4'), slot('J1', 'hdr-1x6'))).toBe(false);
  });
});

describe('prices', () => {
  it('multiplies the piece price and never goes below zero', () => {
    const p = getPart('res-10k-axial');
    expect(priceFen(p.id, 10)).toBe(p.priceFen * 10);
    expect(priceFen(p.id, 0)).toBe(0);
    expect(priceFen(p.id, -3)).toBe(0);
  });
  it('allows a purchase that uses the last fen', () => {
    const cost = priceFen('ic-ne555-dip8', 1);
    expect(canAfford(cost, 'ic-ne555-dip8', 1)).toBe(true);
    expect(canAfford(cost - 1, 'ic-ne555-dip8', 1)).toBe(false);
  });
});

describe('project helpers', () => {
  it('lists only the slots to shop for', () => {
    expect(needList(blinker).map((s) => s.ref)).toEqual(['U1', 'R1', 'R2', 'R3', 'C1']);
    expect(needList(project([slot('R1', 'res-10k-axial')], { shop: null }))).toEqual([]);
    const repair = project([slot('R1', 'res-10k-axial'), slot('R2', 'res-68k-axial')], { preset: { placed: [{ ref: 'R1', partId: 'res-10k-axial', flipped: false }] } });
    expect(needList(repair).map((s) => s.ref)).toEqual(['R2']);
  });
  it('gives the emergency part', () => {
    expect(emergencyPart(blinker, 'R2')).toBe('res-68k-axial');
    expect(emergencyAction(blinker, 'R2')).toEqual({ type: 'buy', partId: 'res-68k-axial', qty: 0 });
    expect(() => emergencyPart(blinker, 'R9')).toThrow('Unknown slot');
  });
  it('returns the stalls, or none', () => {
    expect(stallsFor(blinker)).toHaveLength(1);
    expect(stallsFor(project([], { shop: null }))).toEqual([]);
  });
});

describe('matchBag', () => {
  it('ticks lines with the correct parts', () => {
    const m = matchBag(blinker, { 'res-330r-axial': 10, 'res-10k-axial': 10, 'ic-ne555-dip8': 1 });
    expect(m).toEqual({ lines: { U1: 'ic-ne555-dip8', R1: 'res-10k-axial', R3: 'res-330r-axial' }, extra: [] });
  });
  it('ticks a line with a wrong part of the same kind and near value', () => {
    const m = matchBag(blinker, { 'cap-10u-radial-6v3': 5, 'ic-lm358-dip8': 1, 'res-470r-axial': 10 });
    expect(m.lines).toEqual({ C1: 'cap-10u-radial-6v3', U1: 'ic-lm358-dip8', R3: 'res-470r-axial' });
  });
  it('one resistor type fills one line, and the wrong package or kind fills none', () => {
    expect(Object.keys(matchBag(blinker, { 'res-10k-axial': 50 }).lines)).toEqual(['R1']);
    expect(matchBag(blinker, { 'res-10k-0805': 20, 'dio-1n4148-axial': 10, 'soc-dip8': 1 }))
      .toEqual({ lines: {}, extra: ['res-10k-0805', 'dio-1n4148-axial', 'soc-dip8'] });
  });
  it('equal lines share one part type as far as the count allows', () => {
    const p = project([slot('R1', 'res-4k7-0805'), slot('R2', 'res-4k7-0805')]);
    expect(matchBag(p, { 'res-10k-0805': 20 }).lines).toEqual({ R1: 'res-10k-0805', R2: 'res-10k-0805' });
    expect(matchBag(p, { 'res-4k7-0805': 1 }).lines).toEqual({ R1: 'res-4k7-0805' });
    expect(matchBag(p, { 'res-4k7-0805': 1, 'res-10k-0805': 1 }).lines).toEqual({ R1: 'res-4k7-0805', R2: 'res-10k-0805' });
  });
  it('ignores parts with a count of 0', () => {
    expect(matchBag(blinker, { 'res-10k-axial': 0 })).toEqual({ lines: {}, extra: [] });
  });
});
