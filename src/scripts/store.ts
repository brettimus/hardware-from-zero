// All progress lives in this browser, under one localStorage key.
type State = { done: string[]; tasks: string[]; cards: Record<string, { box: number; due: number }> };
const KEY = 'hardware-notes';
const empty = (): State => ({ done: [], tasks: [], cards: {} });

export function load(): State {
  try {
    return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return empty();
  }
}
export function save(state: State) {
  localStorage.setItem(KEY, JSON.stringify(state));
}
export function toggle(list: 'done' | 'tasks', id: string, on: boolean) {
  const state = load();
  state[list] = state[list].filter((x) => x !== id);
  if (on) state[list].push(id);
  save(state);
}
