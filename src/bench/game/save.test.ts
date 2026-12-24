import { describe, expect, it } from 'vitest';
import { SAVE_KEY, type Score } from '../contract';
import { defaultSave, isSaved, loadSave, saveResult, writeSave, type StorageLike } from './save';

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
    const data = saveResult(m, 'light', score(), { fedJoint: true, trimmedLeads: false });
    expect(data.levels.light).toEqual({ stars: 2, best: 81.5, done: true });
    expect(data.habits).toEqual({ fedJoint: true, trimmedLeads: false });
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

describe('the copy in memory', () => {
  /** Reads work, and each write fails, for example because the storage is full. */
  const full = (text: string | null = null): StorageLike => ({ getItem: () => text, setItem() { throw new Error('QuotaExceededError'); } });
  const settings = { sound: false, heatView: false, slow: true, reducedMotion: true };

  it.each([
    ['a storage that refuses writes', () => full()],
    ['a storage that throws at each call', (): StorageLike => ({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } })],
    ['a storage with corrupt text that refuses writes', () => full('{"v":1,"lev')],
  ])('keeps all results and settings with %s', (_name, make) => {
    const s = make();
    expect(writeSave(s, { ...loadSave(s), settings })).toBe(false);
    saveResult(s, 'a', score(), { fedJoint: true });
    const data = saveResult(s, 'b', score({ stars: 3 }), {});
    expect(Object.keys(data.levels)).toEqual(['a', 'b']);
    expect(data).toMatchObject({ settings, habits: { fedJoint: true } });
    expect(loadSave(s)).toEqual(data);
    expect(isSaved(s)).toBe(false);
  });
  it('keeps all results when there is no storage', () => {
    expect(writeSave(null, { ...defaultSave(), settings })).toBe(false);
    saveResult(null, 'a', score(), {});
    expect(saveResult(undefined, 'b', score(), {})).toMatchObject({ settings, levels: { a: { done: true }, b: { done: true } } });
    expect(isSaved(null)).toBe(false);
    writeSave(null, defaultSave());
  });
  it('reports that a reset failed, and forgets the progress in memory', () => {
    const s = full(JSON.stringify({ v: 1, levels: { a: { stars: 3, best: 90, done: true } } }));
    expect(loadSave(s).levels.a.stars).toBe(3);
    expect(writeSave(s, defaultSave())).toBe(false);
    expect(loadSave(s).levels).toEqual({});
  });
  it('replaces corrupt text at the next write', () => {
    const m = memory('{"v":1,"lev');
    expect(loadSave(m)).toEqual(defaultSave());
    const data = saveResult(m, 'a', score(), {});
    expect(isSaved(m)).toBe(true);
    expect(JSON.parse(m.text()!)).toEqual(data);
  });
  it('writes everything when the storage works again', () => {
    let on = false;
    const m = memory();
    const s: StorageLike = { getItem: m.getItem, setItem(k, v) { if (!on) throw new Error('full'); m.setItem(k, v); } };
    saveResult(s, 'a', score(), {});
    on = true;
    saveResult(s, 'b', score(), {});
    expect(isSaved(s)).toBe(true);
    expect(Object.keys(JSON.parse(m.text()!).levels)).toEqual(['a', 'b']);
  });
  it('takes the progress that another tab stored', () => {
    const m = memory();
    saveResult(m, 'a', score(), {});
    const other = loadSave(m);
    other.levels.b = { stars: 1, best: 50, done: true };
    m.setItem(SAVE_KEY, JSON.stringify(other));
    expect(Object.keys(saveResult(m, 'c', score(), {}).levels)).toEqual(['a', 'b', 'c']);
  });
});
