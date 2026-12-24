/**
 * Progress in a Storage-like object. Missing, blocked or broken storage gives the defaults and never throws.
 *
 * One copy for each storage object stays in memory. Each change goes into the copy first and then into the storage, so
 * a browser that refuses the write loses nothing before the page closes. isSaved() tells if the last write worked.
 */
import { SAVE_KEY, type Habits, type SaveData, type Score } from '../contract';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** The game does not check `ironHome` any more. An old save can still have it, and it does not count. */
const HABIT_KEYS: (keyof Habits)[] = [
  'wipedTip', 'tinnedTip', 'heatedBoth', 'fedJoint', 'solderOffFirst', 'checkedShorts', 'trimmedLeads',
];

export function defaultSave(): SaveData {
  return { v: 1, levels: {}, habits: {}, settings: { sound: true, heatView: true, slow: false, reducedMotion: null } };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const inRange = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0);

/** Read each field on its own, so that one broken field does not lose the others. Null when the text holds no save data. */
function parse(text: string | null): SaveData | null {
  const out = defaultSave();
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.v !== 1) return null;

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

interface Copy {
  data: SaveData;
  /** The stored text that the copy agrees with. */
  text: string | null;
  /** False when the last write failed, so the copy is newer than the storage. */
  saved: boolean;
}
const copies = new WeakMap<object, Copy>();
/** Stands for the storage when the browser gives none. */
const NO_STORAGE = {};

/** The copy in memory. Another tab can write to the same storage, so new text in the storage replaces a copy that was saved. */
function copyOf(storage: StorageLike | null | undefined): Copy {
  const old = copies.get(storage ?? NO_STORAGE);
  if (old && (!storage || !old.saved)) return old;
  let text: string | null = null;
  try { text = storage?.getItem(SAVE_KEY) ?? null; } catch { /* The browser blocks the storage. */ }
  if (old && text === old.text) return old;
  const data = parse(text);
  if (old && !data) return old;
  const copy: Copy = { data: data ?? defaultSave(), text, saved: !!storage };
  copies.set(storage ?? NO_STORAGE, copy);
  return copy;
}

/** The present progress and settings. The caller gets its own object. */
export const loadSave = (storage: StorageLike | null | undefined): SaveData => structuredClone(copyOf(storage).data);

/** Replace all save data. Returns false when the browser does not allow the write. The data then lasts until the page closes. */
export function writeSave(storage: StorageLike | null | undefined, data: SaveData): boolean {
  const copy = copyOf(storage);
  copy.data = structuredClone(data);
  try {
    if (!storage) return false;
    const text = JSON.stringify(data);
    storage.setItem(SAVE_KEY, text);
    copy.text = text;
    copy.saved = true;
  } catch {
    copy.saved = false;
  }
  return copy.saved;
}

/** False when there is no storage, or when the last write failed. */
export const isSaved = (storage: StorageLike | null | undefined): boolean => copyOf(storage).saved;

/**
 * Add one finished project. Stars and the best joint average (0 to 100) never go down.
 * A level is done when its board worked at least once. A habit takes the value of the last project in which it came up.
 * The result is always in the returned data. isSaved() tells if it is also in the storage.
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
