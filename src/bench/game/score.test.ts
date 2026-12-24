import { describe, expect, it } from 'vitest';
import type { Defect, JointReport } from '../contract';
import { computeScore, nameList, type ScoreInput } from './score';

const report = (grade: JointReport['grade'], score: number, id = 'R1.1', defect: Defect | null = null): JointReport =>
  ({ id, grade, score, defect, defects: [], electrical: 'ok', cause: '', fix: '' });
const base: ScoreInput = {
  works: true, reports: [report('good', 95), report('good', 90)], untrimmed: [], nameOf: (id) => id.replace('.', ' pad '), spentFen: 400, budgetFen: 500, emergency: [], damaged: [],
};
const HEAT = 'Too much heat damaged D1.';

describe('computeScore', () => {
  it('gives three stars for a board that works, good joints and careful spending', () => {
    expect(computeScore(base)).toEqual({ stars: 3, works: true, allGood: true, thrifty: true, jointAvg: 92.5, spentFen: 400, missing: [] });
  });
  it('takes one star for each goal that is missed', () => {
    expect(computeScore({ ...base, works: false })).toMatchObject({ stars: 2, works: false });
    expect(computeScore({ ...base, reports: [report('good', 95), report('usable', 60)] })).toMatchObject({ stars: 2, allGood: false });
    expect(computeScore({ ...base, untrimmed: ['R1.1'] })).toMatchObject({ stars: 2, allGood: false, jointAvg: 92.5 });
    const none = computeScore({ ...base, works: false, reports: [report('rework', 0)], damaged: [HEAT] });
    expect(none.stars).toBe(0);
    expect(none.missing).toHaveLength(3);
  });
  it('is not thrifty over budget, with an emergency part or with a damaged part', () => {
    expect(computeScore({ ...base, spentFen: 500 }).thrifty).toBe(true);
    expect(computeScore({ ...base, spentFen: 501 }).thrifty).toBe(false);
    expect(computeScore({ ...base, emergency: ['R1'] }).thrifty).toBe(false);
    expect(computeScore({ ...base, damaged: [HEAT] }).thrifty).toBe(false);
  });
  it('accepts a project with supplied parts', () => {
    expect(computeScore({ ...base, spentFen: 0, budgetFen: null }).thrifty).toBe(true);
  });
  it('does not call an empty board good', () => {
    expect(computeScore({ ...base, reports: [] })).toMatchObject({ allGood: false, jointAvg: 0, missing: ['There are no joints.'] });
  });
  it('names the joints and the parts of each missing star', () => {
    const missing = (o: Partial<ScoreInput>) => computeScore({ ...base, ...o }).missing;
    const bad = [report('usable', 60, 'J1.5', 'burnt'), report('usable', 60, 'J1.6', 'starved')];
    expect(missing({ works: false, symptom: 'The LED stays dark.' })).toEqual(['The board does not work. The LED stays dark.']);
    expect(missing({ reports: bad })).toEqual(['J1 pad 5 (too much heat) and J1 pad 6 (too little solder) are not good.']);
    expect(missing({ untrimmed: ['R1.1', 'R1.2'] })).toEqual(['The leads of R1 pad 1 and R1 pad 2 are still long.']);
    expect(missing({ reports: [bad[0]], untrimmed: ['R1.1'] })).toEqual(['J1 pad 5 (too much heat) is not good, and the lead of R1 pad 1 is still long.']);
    expect(missing({ damaged: [HEAT], emergency: ['R1'] })).toEqual([`${HEAT} You took the part for R1 from the emergency drawer.`]);
  });
  it('makes long lists short', () => {
    expect(nameList(['a', 'b', 'c', 'd'])).toBe('a, b, c and d');
    expect(nameList(['a', 'b', 'c', 'd', 'e'], 'more joints')).toBe('a, b, c and 2 more joints');
  });
});
