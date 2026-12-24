/** Progress in a Storage-like object. Missing, blocked or broken storage gives the defaults and never throws. */
import { SAVE_KEY, type Habits, type SaveData, type Score } from '../contract';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const HABIT_KEYS: (keyof Habits)[] = [
  'wipedTip', 'tinnedTip', 'heatedBoth', 'fedJoint', 'solderOffFirst', 'checkedShorts', 'trimmedLeads', 'ironHome',
];

export function defaultSave(): SaveData {
  return { v: 1, levels: {}, habits: {}, settings: { sound: true, heatView: true, slow: false, reducedMotion: null } };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const inRange = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0);

/** Read each field on its own, so that one broken field does not lose the others. */
export function loadSave(storage: StorageLike | null | undefined): SaveData {
  const out = defaultSave();
  let raw: unknown;
  try {
    raw = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null');
  } catch {
    return out;
  }
  if (!isObject(raw) || raw.v !== 1) return out;

  if (isObject(raw.levels)) {
    const levels: [string, SaveData['levels'][string]][] = [];
    for (const [id, l] of Object.entries(raw.levels)) {
      if (isObject(l)) levels.push([id, { stars: Math.round(inRange(l.stars, 3)), best: inRange(l.best, 100), done: l.done === true }]);
    }
    out.levels = Object.fromEntries(levels);
  }
  if (isObject(raw.habits)) {
    for (const k of HABIT_KEYS) {
      const v = raw.habits[k];
      if (typeof v === 'boolean') out.habits[k] = v;
    }
  }
  if (isObject(raw.settings)) {
    const { sound, heatView, slow, reducedMotion } = raw.settings;
    if (typeof sound === 'boolean') out.settings.sound = sound;
    if (typeof heatView === 'boolean') out.settings.heatView = heatView;
    if (typeof slow === 'boolean') out.settings.slow = slow;
    if (typeof reducedMotion === 'boolean') out.settings.reducedMotion = reducedMotion;
  }
  return out;
}

/** Returns false when the browser does not allow the write. */
export function writeSave(storage: StorageLike | null | undefined, data: SaveData): boolean {
  try {
    if (!storage) return false;
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/**
 * Add one finished project. Stars and the best joint average (0 to 100) never go down.
 * A level is done when its board worked at least once. A habit takes the value of the last project in which it came up.
 */
export function saveResult(storage: StorageLike | null | undefined, projectId: string, score: Score, habits: Habits): SaveData {
  const data = loadSave(storage);
  const old = Object.hasOwn(data.levels, projectId) ? data.levels[projectId] : { stars: 0, best: 0, done: false };
  data.levels[projectId] = {
    stars: Math.max(old.stars, score.stars),
    best: Math.max(old.best, score.jointAvg),
    done: old.done || score.works,
  };
  for (const k of HABIT_KEYS) if (habits[k] !== undefined) data.habits[k] = habits[k];
  writeSave(storage, data);
  return data;
}
