import { describe, expect, it } from 'vitest';
import type { JointState } from '../contract';
import { electricalState, gradeJoint, type GradeContext } from './grade';

const joint = (o: Partial<JointState> = {}): JointState => ({
  id: 'R1.1', hasLead: true, padC: 25, leadC: 25, solder: 1.4, target: 1.4, phase: 'solid', flux: 0, wetPad: 0.97, wetLead: 0.96,
  burnt: 0, grain: 0, disturbed: false, damage: 0, lifted: false, trimmed: true, peakPadC: 280, peakLeadC: 275, ...o,
});
const ctx = (o: Partial<GradeContext> = {}): GradeContext => ({ alloy: 'sac305', tht: true, plane: false, needsTrim: true, damagedPart: null, bridgedTo: [], ...o });
const grade = (j: Partial<JointState>, c: Partial<GradeContext> = {}) => gradeJoint(joint(j), ctx(c));

describe('gradeJoint', () => {
  it('gives a good joint no defect and a high score', () => {
    expect(grade({})).toMatchObject({ grade: 'good', defect: null, defects: [], electrical: 'ok' });
    expect(grade({}).score).toBeGreaterThan(95);
  });

  it('lists defects in the fixed order', () => {
    const r = grade({ lifted: true, wetPad: 0.1, wetLead: 0.1, disturbed: true, solder: 4, burnt: 0.9, trimmed: false }, { damagedPart: 'R1', bridgedTo: ['R2 pad 1'] });
    expect(r.defects).toEqual(['lifted-pad', 'part-damaged', 'bridge', 'cold-pad', 'cold-lead', 'disturbed', 'excess', 'burnt', 'untrimmed']);
    expect(r.defect).toBe('lifted-pad');
  });

  it('explains a cold lead with the temperatures of the joint', () => {
    const r = grade({ wetLead: 0, peakLeadC: 160 });
    expect(r.cause).toBe('The lead reached 160 °C. This solder melts at 217 °C.');
    // Flux does not survive the freeze (review finding 12).
    expect(r.fix).toBe('Add flux first. Then rest the tip where the pad and the lead meet, and heat both together. Add wire only if the joint needs more solder. It holds 100% of the amount that it needs.');
    expect(grade({ wetLead: 0, peakLeadC: 160, phase: 'liquid' }).fix).toBe('Rest the tip where the pad and the lead meet.');
    expect(grade({ wetLead: 0, peakLeadC: 160 }, { alloy: 'sn63', tht: false }).cause).toBe('The terminal reached 160 °C. This solder melts at 183 °C.');
  });

  it('does not blame the temperature when the lead was hot enough', () => {
    const r = grade({ wetLead: 0.2, peakLeadC: 290 });
    expect(r.cause).toContain('live flux');
    expect(r.fix).toContain('Add flux');
  });

  it('never shows a peak below the liquidus as equal to it', () => {
    expect(grade({ wetLead: 0, peakLeadC: 216.8 }).cause).toContain('216 °C');
  });

  it('advises the chisel tip for a cold pad on a copper plane', () => {
    expect(grade({ wetPad: 0, peakPadC: 170 }, { plane: true }).fix).toContain('chisel');
  });

  it('states the solder amount for starved and excess joints', () => {
    expect(grade({ solder: 0.7 })).toMatchObject({ defect: 'starved', grade: 'usable' });
    expect(grade({ solder: 0.7 }).cause).toContain('50%');
    expect(grade({ solder: 2.8 })).toMatchObject({ defect: 'excess', grade: 'usable' });
    expect(grade({ solder: 2.8 }).cause).toContain('200%');
  });

  it('asks only long leads to be cut', () => {
    expect(grade({ trimmed: false })).toMatchObject({ defect: 'untrimmed', grade: 'usable', electrical: 'ok' });
    expect(grade({ trimmed: false }, { needsTrim: false }).defect).toBeNull();
  });

  it('keeps score and grade consistent, and always names a cause below good', () => {
    for (const solder of [0, 0.3, 0.8, 1.4, 2.6, 5]) for (const wetLead of [0, 0.4, 0.7, 0.98]) for (const disturbed of [false, true]) for (const hasLead of [false, true]) {
      const r = grade({ solder, wetLead, disturbed, hasLead });
      expect(r.grade === 'good').toBe(r.defect === null);
      const [lo, hi] = { good: [80, 100], usable: [50, 79], rework: [0, 49] }[r.grade];
      expect(r.score).toBeGreaterThanOrEqual(lo);
      expect(r.score).toBeLessThanOrEqual(hi);
      expect(r.cause).toMatch(/\.$/);
      expect(r.fix).toMatch(/\.$/);
    }
  });

  it('does not grade a pad without a part above usable', () => {
    const r = grade({ hasLead: false, wetLead: 0 });
    expect(r).toMatchObject({ grade: 'usable', electrical: 'open' });
    expect(r.cause).toContain('no part here');
  });
});

describe('electricalState', () => {
  it('has thresholds for open, weak and ok', () => {
    expect(electricalState(joint())).toBe('ok');
    expect(electricalState(joint({ wetPad: 0.51 }))).toBe('ok');
    expect(electricalState(joint({ wetPad: 0.49 }))).toBe('weak');
    expect(electricalState(joint({ wetPad: 0.14 }))).toBe('open');
    expect(electricalState(joint({ solder: 0.05 }))).toBe('open');
    expect(electricalState(joint({ solder: 0.35 }))).toBe('weak');
    expect(electricalState(joint({ disturbed: true }))).toBe('weak');
    expect(electricalState(joint({ lifted: true }))).toBe('weak');
    expect(electricalState(joint({ hasLead: false }))).toBe('open');
  });
});
