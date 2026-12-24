import { describe, expect, it } from 'vitest';
import type { JointReport } from '../contract';
import { computeScore, type ScoreInput } from './score';

const report = (grade: JointReport['grade'], score: number): JointReport =>
  ({ id: 'x', grade, score, defect: null, defects: [], electrical: 'ok', cause: '', fix: '' });
const base: ScoreInput = { works: true, reports: [report('good', 95), report('good', 90)], spentFen: 400, budgetFen: 500, emergency: false, damaged: false };

describe('computeScore', () => {
  it('gives three stars for a board that works, good joints and careful spending', () => {
    expect(computeScore(base)).toEqual({ stars: 3, works: true, allGood: true, thrifty: true, jointAvg: 92.5, spentFen: 400 });
  });
  it('takes one star for each goal that is missed', () => {
    expect(computeScore({ ...base, works: false })).toMatchObject({ stars: 2, works: false });
    expect(computeScore({ ...base, reports: [report('good', 95), report('usable', 60)] })).toMatchObject({ stars: 2, allGood: false });
    expect(computeScore({ ...base, works: false, reports: [report('rework', 0)], damaged: true }).stars).toBe(0);
  });
  it('is not thrifty over budget, with an emergency part or with a damaged part', () => {
    expect(computeScore({ ...base, spentFen: 500 }).thrifty).toBe(true);
    expect(computeScore({ ...base, spentFen: 501 }).thrifty).toBe(false);
    expect(computeScore({ ...base, emergency: true }).thrifty).toBe(false);
    expect(computeScore({ ...base, damaged: true }).thrifty).toBe(false);
  });
  it('accepts a project with supplied parts', () => {
    expect(computeScore({ ...base, spentFen: 0, budgetFen: null }).thrifty).toBe(true);
  });
  it('does not call an empty board good', () => {
    expect(computeScore({ ...base, reports: [] })).toMatchObject({ allGood: false, jointAvg: 0 });
  });
});
