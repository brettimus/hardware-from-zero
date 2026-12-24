import type { SaveData } from '../contract';
import { isSaved } from '../game/save';
import { el } from './shell';

type Settings = SaveData['settings'];

/**
 * Two flags that SaveData has no field for. They have their own localStorage key.
 * unlockAll: every project is open. safetySeen: the safety card was shown.
 */
const FLAGS_KEY = 'hardware-notes-bench-ui';
export type UiFlag = 'unlockAll' | 'safetySeen';
/** Flags that changed since the page opened. They count also when the browser does not store them. */
const changed: Partial<Record<UiFlag, boolean>> = {};
function readFlags(): Partial<Record<UiFlag, boolean>> {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(FLAGS_KEY) ?? '{}') ?? {}; } catch { /* storage is off, or the text is broken */ }
  return { ...stored, ...changed };
}
export const getUiFlag = (f: UiFlag): boolean => !!readFlags()[f];
export function setUiFlag(f: UiFlag, on: boolean): void {
  changed[f] = on;
  try { localStorage.setItem(FLAGS_KEY, JSON.stringify(readFlags())); } catch { /* storage is off: the flag lasts until reload */ }
}

export const NOT_SAVED = 'Progress cannot be saved in this browser.';
/** False when the browser has no storage, or when it refused the last change of the save data. */
export function progressSaved(): boolean {
  try { return isSaved(window.localStorage); } catch { return false; }
}

export interface SettingsOptions {
  settings: Settings;
  unlockAll: boolean;
  /** Called with the complete new settings after each change. The caller saves and applies them. */
  onChange(settings: Settings): void;
  onUnlockAll(on: boolean): void;
  /** The player confirmed the reset. The caller clears the save. */
  onReset(): void;
}

export function createSettings(root: HTMLElement, opts: SettingsOptions) {
  let s = { ...opts.settings };
  const change = (p: Partial<Settings>) => { s = { ...s, ...p }; opts.onChange({ ...s }); showSaved(); };

  const toggle = (label: string, about: string, on: boolean, set: (on: boolean) => void) => {
    const state = el('span', { class: 'sb-switch-state', 'aria-hidden': 'true' }, on ? 'On' : 'Off');
    const input = el('input', { type: 'checkbox', role: 'switch', checked: on });
    input.addEventListener('change', () => { state.textContent = input.checked ? 'On' : 'Off'; set(input.checked); });
    const row = el('label', { class: 'sb-set' }, el('span', { class: 'sb-set-text' }, el('strong', {}, label), el('span', {}, about)), state, input);
    return { row, show(v: boolean) { input.checked = v; state.textContent = v ? 'On' : 'Off'; } };
  };

  const sound = toggle('Sound', 'Clicks, the sound of melting solder and the meter beep.', s.sound, (sound) => change({ sound }));
  const heat = toggle('Live heat view', 'Shows the temperatures of the pad and the lead (the metal leg of the part) while you solder. Metal above about 100 °C gets a warm tint. The ring marks round a joint close when it comes near the melting point. Later projects show the temperatures only after you solder.', s.heatView, (heatView) => change({ heatView }));
  const slow = toggle('Slow time', 'The game runs at half speed. Your score does not change.', s.slow, (slow) => change({ slow }));
  const unlock = toggle('Unlock all projects', 'Open every project now.', opts.unlockAll, (on) => opts.onUnlockAll(on));

  const motionBtns = ([[null, 'Same as device'], [true, 'Less'], [false, 'Full']] as const).map(([v, name]) =>
    [v, el('button', { type: 'button', onclick: () => { change({ reducedMotion: v }); showMotion(); } }, name)] as const);
  const showMotion = () => motionBtns.forEach(([v, b]) => b.setAttribute('aria-pressed', String(s.reducedMotion === v)));
  showMotion();

  const unsaved = el('p', { class: 'sb-unsaved', role: 'status' });
  const showSaved = () => { unsaved.textContent = progressSaved() ? '' : `${NOT_SAVED} Your progress and settings are lost when you close or reload this page.`; };
  showSaved();

  const done = el('p', { class: 'sb-reset-done', role: 'status' });
  const ask = el('button', { type: 'button', class: 'btn' }, 'Reset progress');
  const keep = el('button', { type: 'button', class: 'btn' }, 'Keep progress');
  const wipe = el('button', { type: 'button', class: 'btn sb-danger' }, 'Delete progress');
  const confirm = el('div', { class: 'sb-confirm', role: 'group', 'aria-label': 'Confirm the reset', hidden: true },
    el('p', {}, 'This deletes all stars and finished projects in this browser. You cannot undo it.'),
    el('div', {}, wipe, keep));
  const showConfirm = (open: boolean) => { confirm.hidden = !open; ask.hidden = open; (open ? keep : ask).focus(); };
  ask.addEventListener('click', () => { done.textContent = ''; showConfirm(true); });
  keep.addEventListener('click', () => showConfirm(false));
  wipe.addEventListener('click', () => {
    opts.onReset();
    showConfirm(false);
    const ok = progressSaved();
    done.toggleAttribute('data-failed', !ok);
    done.textContent = ok ? 'Progress deleted.' : 'The browser did not delete the saved progress. It can come back when you reload this page.';
    showSaved();
  });

  const wrap = el('div', { class: 'sb-settings' },
    el('h2', {}, 'Settings'), unsaved,
    sound.row, heat.row, slow.row,
    el('div', { class: 'sb-set sb-set-stack' },
      el('span', { class: 'sb-set-text' }, el('strong', {}, 'Motion'), el('span', {}, 'Less motion removes camera moves and sliding panels.')),
      el('div', { class: 'sb-seg', role: 'group', 'aria-label': 'Motion' }, ...motionBtns.map((m) => m[1]))),
    unlock.row,
    el('div', { class: 'sb-reset' }, ask, confirm, done),
  );
  root.append(wrap);
  return {
    /** Show values that changed in another place, for example with the sound button. */
    update(settings: Settings, unlockAll: boolean) {
      s = { ...settings };
      sound.show(s.sound); heat.show(s.heatView); slow.show(s.slow); unlock.show(unlockAll); showMotion(); showSaved();
    },
    destroy() { wrap.remove(); },
  };
}
