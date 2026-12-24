import { describe, expect, it } from 'vitest';
import type { JointState, ToolId } from '../contract';
import { electricalState, gradeJoint, type GradeContext, type JointRecord } from './grade';

const joint = (o: Partial<JointState> = {}): JointState => ({
  id: 'R1.1', hasLead: true, padC: 25, leadC: 25, solder: 1.4, target: 1.4, phase: 'solid', flux: 0, wetPad: 0.97, wetLead: 0.96,
  burnt: 0, grain: 0, disturbed: false, damage: 0, lifted: false, trimmed: true, peakPadC: 280, peakLeadC: 275, ...o,
});
const ctx = (o: Partial<GradeContext> = {}): GradeContext => ({ alloy: 'sac305', tht: true, plane: false, needsTrim: true, damagedPart: null, bridgedTo: [], ...o });
const grade = (j: Partial<JointRecord>, c: Partial<GradeContext> = {}) => gradeJoint(joint(j), ctx(c));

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
    expect(r.fix).toBe('Add flux, then heat the pad and the lead together until the solder flows. Add wire only if the joint needs more solder. It holds 100% of the amount that it needs.');
    expect(grade({ wetLead: 0, peakLeadC: 160, phase: 'liquid' }).fix).toBe('Heat the pad and the lead together until the solder flows.');
    expect(grade({ wetLead: 0, peakLeadC: 160 }, { alloy: 'sn63', tht: false }).cause).toBe('The lead reached 160 °C. This solder melts at 183 °C.');
  });

  it('does not blame the temperature when the lead was hot enough', () => {
    const r = grade({ wetLead: 0.2, peakLeadC: 290 });
    expect(r.cause).toContain('fresh flux');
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

  it('a long lead is information only: it changes neither the grade, the score nor the first cause', () => {
    expect(grade({ trimmed: false })).toMatchObject({
      defect: null, defects: ['untrimmed'], grade: 'good', score: grade({}).score, electrical: 'ok',
      cause: 'Good joint. The lead is still long.', fix: 'Cut the lead close to the top of the solder.',
    });
    expect(grade({ trimmed: false }, { needsTrim: false }).defects).toEqual([]);
    const { defects, ...long } = grade({ trimmed: false, wetLead: 0.1 });
    expect(defects).toEqual(['cold-lead', 'untrimmed']);
    expect(long).toEqual((({ defects: _, ...r }) => r)(grade({ wetLead: 0.1 })));
  });

  it('more than 140% of the target is too much, and the text gives the shape', () => {
    expect(grade({ solder: 1.4 * 1.38 }).grade).toBe('good');
    const r = grade({ solder: 1.4 * 1.6 });
    expect(r).toMatchObject({ grade: 'usable', defect: 'excess' });
    expect(r.cause).toBe('Too much solder: 160% of the amount that this joint needs. The sides do not curve inward, so you cannot see if it covers the pad.');
    expect(grade({ solder: 1.4 * 2.2 }).cause).toContain('round ball');
  });

  it('blames a dark or dry tip that touched the joint well and did not heat it', () => {
    const dark = { tipOxide: 0.9, tipTinned: 0, tipK: 0.9 };
    const none = grade({ solder: 0, contactS: 8, heatPadC: 117, ...dark }, { help: { tools: ['solder'], freeRetry: true } });
    expect(none).toMatchObject({ defect: 'no-solder', cause: 'The tip was dark with oxide, so it passed little heat. The pad reached 117 °C. This solder melts at 217 °C.' });
    expect(none.fix).toBe('Wipe and tin the tip, then heat the pad and the lead together. Then feed solder into the joint.');
    const cold = { wetLead: 0, peakLeadC: 190 };
    expect(grade({ ...cold, ...dark }).cause).toMatch(/^The tip was dark with oxide.*The lead reached 190 °C/);
    expect(grade({ ...cold, ...dark, tipOxide: 0.1 }).cause).toMatch(/^The tip was dry/);
    // On the pad only, the place of the tip is the cause.
    expect(grade({ ...cold, ...dark, tipK: 0 }).cause).toBe('The lead reached 190 °C. This solder melts at 217 °C.');
    expect(grade({ ...cold, tipOxide: 0.1, tipTinned: 0.9, tipK: 0.9 }).cause).toMatch(/^The lead/);
  });

  it('blames the tip and never the flux when the tip was dark or dry (VD7)', () => {
    for (const tip of [{ tipOxide: 0.7, tipTinned: 0.1, tipK: 0.8 }, { tipOxide: 0.1, tipTinned: 0.1, tipK: 0.8 }]) {
      for (const j of [{ wetPad: 0.3, peakPadC: 221 }, { wetLead: 0.3, peakLeadC: 230 }, { grain: 0.8 }, { burnt: 0.7, burntS: 9, burntPadC: 300 }, { solder: 0, contactS: 6, heatPadC: 225 }]) {
        const r = grade({ ...j, ...tip });
        expect(r.cause).toMatch(/^The tip was (dark with oxide|dry), so/);
        expect(r.cause.split('. ')[0]).not.toContain('flux');
        expect(r.fix).toMatch(/^Wipe and tin the tip, /);
      }
    }
    expect(grade({ wetPad: 0.3, peakPadC: 221, tipOxide: 0.7, tipK: 0.8 }).cause).toContain('reached only 221 °C');
  });

  it('gives the heat instruction in the first sentence for each cold joint, on one line of the card', () => {
    const cold: Partial<JointRecord>[] = [{ wetPad: 0, peakPadC: 90 }, { wetPad: 0.2, peakPadC: 300 }, { wetLead: 0, peakLeadC: 90 }, { wetLead: 0.2, peakLeadC: 300, tipFed: 1.4 }, { fused: 0.2 }];
    for (const j of cold) for (const plane of [false, true]) for (const dark of [false, true]) for (const freeRetry of [false, true]) {
      const { fix } = grade({ ...j, ...(dark && { tipOxide: 0.8, tipK: 0.9 }) }, { plane, help: { tools: ['solder', 'flux', 'braid'], freeRetry } });
      const first = fix.replace('Press "Try again" on this joint. Then ', '').split(/(?<=\.) /)[0];
      expect(first).toMatch(/heat the pad and the lead together/);
      expect(first.length).toBeLessThanOrEqual(76);
      if (!dark && !freeRetry) expect(first).toBe('Add flux, then heat the pad and the lead together until the solder flows.');
    }
  });

  it('does not name the chisel tip to a player who used it', () => {
    for (const j of [{ wetPad: 0, peakPadC: 170 }, { wetPad: 0, peakPadC: 170, tipOxide: 0.8, tipK: 0.9 }, { solder: 0, heatPadC: 150, tipOxide: 0.8, tipK: 0.9 }, { solder: 4 }] as Partial<JointRecord>[]) {
      const at = (tipKind: 'conical' | 'chisel') => grade({ ...j, tipKind }, { plane: true, help: { tools: ['solder', 'flux', 'braid'], freeRetry: false } }).fix;
      expect(at('conical')).toContain('chisel tip');
      expect(at('chisel')).not.toContain('chisel');
      if (j.wetPad === 0) expect(at('chisel')).toContain('This pad joins a large copper area. Heat it for longer before you add solder.');
    }
  });

  it('keeps score and grade consistent, and always names a cause below good', () => {
    for (const solder of [0, 0.3, 0.8, 1.4, 2.6, 5]) for (const wetLead of [0, 0.4, 0.7, 0.98]) for (const disturbed of [false, true]) for (const hasLead of [false, true]) {
      const r = grade({ solder, wetLead, disturbed, hasLead });
      expect(r.grade === 'good').toBe(r.defect === null);
      const [lo, hi] = { good: [80, 100], usable: [50, 79], rework: [0, 49] }[r.grade];
      expect(r.score).toBeGreaterThanOrEqual(lo);
      expect(r.score).toBeLessThanOrEqual(hi);
      expect(r.cause).toMatch(/\.$/);
      if (r.grade === 'good') expect(r.fix).toBe('');
      else expect(r.fix).toMatch(/\.$/);
    }
  });

  it('does not grade a pad without a part above usable', () => {
    const r = grade({ hasLead: false, wetLead: 0 });
    expect(r).toMatchObject({ grade: 'usable', electrical: 'open' });
    expect(r.cause).toContain('no part here');
  });
});

describe('advice that fits the project', () => {
  const practice = { tools: ['solder', 'meter'] as ToolId[], freeRetry: true };
  const all = { tools: ['solder', 'flux', 'braid', 'cutters', 'meter'] as ToolId[], freeRetry: false };
  const bad: [string, Partial<JointRecord>, Partial<GradeContext>][] = [
    ['lifted-pad', { lifted: true }, {}], ['part-damaged', {}, { damagedPart: 'J1' }], ['bridge', {}, { bridgedTo: ['J1 pad 4'] }],
    ['no-solder', { solder: 0, contactS: 3 }, {}], ['cold-pad', { wetPad: 0, peakPadC: 90 }, {}], ['cold-pad', { wetPad: 0.1 }, { plane: true }],
    ['cold-lead', { wetLead: 0, peakLeadC: 90 }, {}], ['cold-lead', { hasLead: false }, {}], ['cold-lead', { wetLead: 0.1, tipFed: 1.4 }, {}],
    ['disturbed', { disturbed: true }, {}], ['disturbed', { grain: 0.8, lateFed: 0.5 }, {}], ['starved', { solder: 0.6 }, {}], ['excess', { solder: 3 }, {}],
    ['burnt', { burnt: 0.8 }, {}], ['burnt', { damage: 0.8 }, {}], ['burnt', { grain: 0.8 }, {}], ['burnt', { grain: 0.8, tipFed: 1.4 }, {}],
  ];

  it('with a free retry says to try again, and names no tool that the project does not have', () => {
    for (const [defect, j, c] of bad) for (const smallBridge of [false, true]) {
      const r = grade(j, { ...c, smallBridge, help: practice });
      expect(r.defect).toBe(defect);
      expect(r.fix, defect).toContain('"Try again" on this joint');
      expect(r.fix, defect).not.toMatch(/braid|flux|cutters/i);
    }
    expect(grade({ trimmed: false }, { help: practice }).fix).not.toMatch(/cut/i);
    expect(grade({ solder: 0 }, { help: practice }).fix, 'a pad that nobody touched').not.toContain('Try again');
  });

  it('without a free retry never mentions it, and without tools names none', () => {
    for (const [defect, j, c] of bad) {
      expect(grade(j, { ...c, help: all }).fix, defect).not.toContain('Try again');
      const r = grade(j, { ...c, help: { tools: ['solder'], freeRetry: false } });
      expect(r.fix.replace('for its flux', ''), defect).not.toMatch(/braid|add flux|cutters/i);
    }
  });

  it('says to lift braid and iron together', () => {
    for (const [j, c] of [[{}, { bridgedTo: ['J1 pad 4'] }], [{}, { bridgedTo: ['J1 pad 4'], smallBridge: true }], [{ solder: 3 }, {}], [{ hasLead: false }, {}]] as const) {
      expect(grade(j, { ...c, bridgedTo: 'bridgedTo' in c ? [...c.bridgedTo] : [], help: all }).fix).toContain('lift the braid and the iron together while the solder is liquid');
    }
  });

  it('offers flux and a clean tip first for a small bridge', () => {
    expect(grade({}, { bridgedTo: ['M1 pad 4'], label: 'M1 pad 3', smallBridge: true, help: all }).fix).toMatch(/^Add flux to M1 pad 3, and rest a clean tinned tip on it for about 2 seconds\. If the bridge stays, lay braid/);
  });

  it('states what lifted a pad, and that it stays lifted', () => {
    const j = { lifted: true, liftedS: 9.8, liftedPadC: 431, contactS: 14, maxPadC: 440 };
    const r = grade(j, { help: all });
    expect(r.cause).toBe('Too much heat lifted this pad off the board. The iron heated this joint for 10 seconds in total, and the pad reached 431 °C.');
    expect(r.fix).toContain('cannot be repaired in this game');
    expect(r.fix).toContain('a small wire from the lead to the copper trace');
    expect(grade(j, { help: practice }).fix).toContain('to get a new pad');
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
