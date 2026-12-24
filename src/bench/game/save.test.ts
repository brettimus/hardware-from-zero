import { describe, expect, it } from 'vitest';
import { SAVE_KEY, type Score } from '../contract';
import { defaultSave, loadSave, saveResult, writeSave, type StorageLike } from './save';

function memory(initial?: string): StorageLike & { text(): string | null } {
  let text = initial ?? null;
  return { getItem: (k) => (k === SAVE_KEY ? text : null), setItem: (_k, v) => { text = v; }, text: () => text };
}
const score = (over: Partial<Score> = {}): Score => ({ stars: 2, works: true, allGood: false, thrifty: true, jointAvg: 81.5, spentFen: 300, ...over });
const blocked: StorageLike = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };

describe('loadSave', () => {
  it('gives the defaults when nothing is stored', () => {
    expect(loadSave(memory())).toEqual(defaultSave());
    expect(loadSave(null)).toEqual(defaultSave());
  });
  it.each(['', '{', 'null', '7', '"text"', '[]', '{"v":2,"levels":{"a":{"stars":3}}}'])('gives the defaults for %j', (text) => {
    expect(loadSave(memory(text))).toEqual(defaultSave());
  });
  it('gives the defaults when the browser blocks storage', () => {
    expect(loadSave(blocked)).toEqual(defaultSave());
  });
  it('keeps the good fields and repairs the broken ones', () => {
    const data = loadSave(memory(JSON.stringify({
      v: 1, levels: { a: { stars: 9, best: 'x', done: true }, b: 4 }, habits: { fedJoint: true, wipedTip: 'yes', other: true },
      settings: { sound: false, slow: 1, reducedMotion: true },
    })));
    expect(data.levels).toEqual({ a: { stars: 3, best: 0, done: true } });
    expect(data.habits).toEqual({ fedJoint: true });
    expect(data.settings).toEqual({ sound: false, heatView: true, slow: false, reducedMotion: true });
  });
  it('gives a new object each time', () => {
    loadSave(memory()).levels.a = { stars: 1, best: 1, done: true };
    expect(loadSave(memory()).levels).toEqual({});
  });
});

describe('saveResult', () => {
  it('stores a result that loadSave reads back', () => {
    const m = memory();
    const data = saveResult(m, 'light', score(), { fedJoint: true, ironHome: false });
    expect(data.levels.light).toEqual({ stars: 2, best: 81.5, done: true });
    expect(data.habits).toEqual({ fedJoint: true, ironHome: false });
    expect(loadSave(m)).toEqual(data);
  });
  it('never lowers stars, best or done', () => {
    const m = memory();
    saveResult(m, 'light', score({ stars: 3, jointAvg: 95 }), {});
    expect(saveResult(m, 'light', score({ stars: 0, works: false, jointAvg: 20 }), {}).levels.light).toEqual({ stars: 3, best: 95, done: true });
  });
  it('does not mark a level as done when the board does not work', () => {
    expect(saveResult(memory(), 'light', score({ works: false }), {}).levels.light.done).toBe(false);
  });
  it('keeps the settings, other levels and habits that did not come up', () => {
    const m = memory();
    const first = defaultSave();
    first.settings.slow = true;
    expect(writeSave(m, first)).toBe(true);
    saveResult(m, 'a', score(), { fedJoint: false, tinnedTip: true });
    const data = saveResult(m, 'b', score(), { fedJoint: true });
    expect(data.settings.slow).toBe(true);
    expect(Object.keys(data.levels)).toEqual(['a', 'b']);
    expect(data.habits).toEqual({ fedJoint: true, tinnedTip: true });
  });
  it('returns the result when storage is blocked', () => {
    expect(saveResult(blocked, 'a', score(), {}).levels.a.stars).toBe(2);
    expect(writeSave(blocked, defaultSave())).toBe(false);
  });
});
