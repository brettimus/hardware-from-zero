import { LIQUIDUS, type Action, type SessionView, type TipKind, type TipState } from '../contract';
import { tipIsDirty } from '../game/coach';
import { mainAction } from './next';
import { el, gameButton, setAttr, setHidden, setText } from './shell';

export const TEMP_MIN = 250;
export const TEMP_MAX = 450;
const TEMP_STEP = 10;
/** Right end of the heat bars, in °C. */
const HEAT_MAX = 350;

/** Three steps of the tip in use: clean, soon, now. Wiped: clean metal with no solder on it. Blob: old solder hangs on the tip. */
export type TipCondition = 'clean' | 'soon' | 'now' | 'wiped' | 'blob';

const CONDITION: Record<TipCondition, { name: string; short: string; advice: string; fix: 'wipe' | 'tin' | null }> = {
  clean: { name: 'Clean and tinned', short: 'Clean', advice: 'Ready to use.', fix: null },
  soon: { name: 'Getting dark', short: 'Darker', advice: 'Wipe and tin the tip soon.', fix: 'wipe' },
  now: { name: 'Dark and dry', short: 'Dark', advice: 'Black oxide blocks the heat. Wipe and tin the tip now.', fix: 'wipe' },
  wiped: { name: 'Wiped, not tinned', short: 'Dry', advice: 'Tin it now. A thin film of solder carries the heat.', fix: 'tin' },
  blob: { name: 'Carrying a blob', short: 'Blob', advice: 'Old solder is on the tip. Wipe it off.', fix: 'wipe' },
};

/** Oxide at which the card asks for tip care, before the tip is dark. */
const SOON = 0.25;

/** The first condition that the player must correct. */
export function tipCondition(tip: TipState): TipCondition {
  if (tip.blob > 0.12) return 'blob';
  if (tipIsDirty(tip)) return 'now';
  if (tip.oxide > SOON) return 'soon';
  if (tip.tinned < 0.35) return 'wiped';
  return 'clean';
}

/** The tip points down. The metal colours are the same in both themes, because they show a real object. */
function tipDrawing(kind: TipKind, c: TipCondition): string {
  const working = kind === 'chisel' ? 'M16 28h16v14l-4 13h-8l-4-13z' : 'M16 28h16v8l-6 18q-2 3-4 0l-6-18z';
  const fill = { clean: '#dfe3ea', soon: '#8a6f5c', now: '#2b2a30', wiped: '#b7b3b0', blob: '#b9bfca' }[c];
  const extra = {
    clean: '<path d="M20.5 31v9l2 7" stroke="#fff" stroke-width="2.2"/>',
    soon: '<path d="M20 33h5M22 39h6M22 45h4" stroke="#4e3b2f" stroke-width="1.2"/>',
    now: '<path d="M20 32h1M27 34h1M23 38h1M26 43h1M22 45h1M25 49h1" stroke="#8d8692" stroke-width="2.2"/>',
    wiped: '<path d="M20 33h5M22 39h6M22 45h4" stroke="#8d8782" stroke-width="1.2"/>',
    blob: '<circle cx="24" cy="50" r="8.5" fill="#dfe3ea" stroke="#4d5162" stroke-width="1.5"/><path d="M20 48a4.5 4.5 0 0 1 4-3" stroke="#fff" stroke-width="2"/>',
  }[c];
  return `<svg viewBox="0 0 48 62" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M15 2h18v20H15z" fill="#8f96a6" stroke="#4d5162" stroke-width="1.5"/><path d="M19.5 4v16" stroke="#c9cedb" stroke-width="2"/>
    <path d="M12.5 21h23v7h-23z" fill="#6f7688" stroke="#4d5162" stroke-width="1.5"/>
    <path d="${working}" fill="${fill}" stroke="#4d5162" stroke-width="1.5"/>${extra}</svg>`;
}

/**
 * Iron controls and the live joint temperatures. Shows in the solder phase.
 * `heatAllowed` returns the player's "live heat view" setting.
 */
export function createIronCard(root: HTMLElement, dispatch: (a: Action) => void, heatAllowed: () => boolean = () => true) {
  let set = 350;
  const where = el('span', { class: 'sb-iron-where' });
  const value = el('output', { class: 'sb-temp-value', 'aria-label': 'Set temperature' });
  const setTemp = (d: number) => dispatch({ type: 'temp', c: Math.min(TEMP_MAX, Math.max(TEMP_MIN, Math.round((set + d) / TEMP_STEP) * TEMP_STEP)) });
  const minus = gameButton({ class: 'sb-step-btn', 'aria-label': `Lower the temperature by ${TEMP_STEP} °C` }, () => setTemp(-TEMP_STEP), '\u2212');
  const plus = gameButton({ class: 'sb-step-btn', 'aria-label': `Raise the temperature by ${TEMP_STEP} °C` }, () => setTemp(TEMP_STEP), '+');
  const now = el('p', { class: 'sb-temp-now' });

  const tipBtns = (['conical', 'chisel'] as const).map((k) =>
    [k, gameButton({}, () => dispatch({ type: 'tip', kind: k }), k === 'conical' ? 'Conical tip' : 'Chisel tip')] as const);
  const tips = el('div', { class: 'sb-seg sb-tips', role: 'group', 'aria-label': 'Tip shape' }, ...tipBtns.map((t) => t[1]));

  const pic = el('span', { class: 'sb-tip-pic' });
  /** Compact layout, in projects with two tips: the picture of the tip is a button that changes the tip. */
  const swapPic = el('span', { class: 'sb-tip-pic' });
  const swapName = el('span', { class: 'sb-tip-short', 'aria-hidden': 'true' });
  let kind: TipKind = 'conical';
  const swap = gameButton({ class: 'sb-swap' }, () => dispatch({ type: 'tip', kind: kind === 'conical' ? 'chisel' : 'conical' }), swapPic, swapName);
  const condName = el('strong', { class: 'sb-tip-name' });
  const condShort = el('span', { class: 'sb-tip-short', 'aria-hidden': 'true' });
  const condAdvice = el('span', { class: 'sb-tip-advice' });
  const cond = el('div', { class: 'sb-tip' }, pic, condShort, el('p', {}, condName, condAdvice));

  const act = (name: string, key: string, code: string, type: 'wipe' | 'tin' | 'lift', cls = '') =>
    gameButton({ class: `sb-act ${cls}`, 'aria-keyshortcuts': code }, () => dispatch({ type }),
      el('span', {}, ...(type === 'lift' ? ['Lift', el('span', { class: 'sb-wide-only' }, ' iron')] : [name])),
      el('kbd', { 'aria-hidden': 'true' }, key));
  const wipe = act('Wipe', 'W', 'W', 'wipe');
  const tin = act('Tin', 'T', 'T', 'tin');
  const lift = act('Lift iron', 'Space', 'Space', 'lift', 'sb-act-lift');
  const wire = el('strong');

  const card = el('section', { class: 'sb-card sb-iron', 'aria-label': 'Soldering iron', hidden: true },
    el('p', { class: 'sb-card-title' }, 'Iron', where),
    el('div', { class: 'sb-temp', role: 'group', 'aria-label': 'Temperature' }, minus, value, plus),
    now, tips, cond, swap,
    el('div', { class: 'sb-acts' }, wipe, tin, lift),
    el('p', { class: 'sb-wire' }, 'Solder wire used ', wire),
  );

  const bar = (name: string) => {
    const fill = el('span', { class: 'sb-heat-fill' });
    const num = el('strong');
    const state = el('span', { class: 'sb-heat-state' });
    const row = el('div', { class: 'sb-heat-row' },
      el('span', { class: 'sb-heat-name' }, name), el('span', { class: 'sb-heat-bar' }, fill), num, state);
    return { row, set(c: number, liquidus: number) {
      const width = `${Math.round(Math.min(1, Math.max(0, c / HEAT_MAX)) * 200) / 2}%`;
      if (fill.style.width !== width) fill.style.width = width;
      const hot = c >= liquidus;
      setAttr(row, 'data-hot', hot ? '' : null);
      setText(num, `${Math.round(c)} °C`);
      setText(state, hot ? 'hot enough' : 'too cold');
    } };
  };
  const pad = bar('Pad');
  const lead = bar('Lead');
  const mark = el('p', { class: 'sb-heat-mark' });
  const heat = el('section', { class: 'sb-card sb-heat', 'aria-label': 'Joint temperature', hidden: true },
    el('p', { class: 'sb-card-title' }, 'Joint temperature'), pad.row, lead.row, mark);
  root.append(card, heat);

  let drawn = '';
  const enable = (b: HTMLButtonElement, on: boolean, why: string) => {
    setAttr(b, 'aria-disabled', on ? null : 'true');
    setAttr(b, 'title', on ? null : why);
  };

  return {
    update(view: SessionView) {
      const w = view.world;
      const show = view.phase === 'solder' && !!w;
      setHidden(card, !show);
      const joint = w?.iron.joint ? w.joints[w.iron.joint] : undefined;
      const showHeat = show && view.project.help.heatView === 'live' && heatAllowed() && w!.iron.where === 'down' && !!joint;
      setHidden(heat, !showHeat);
      if (!show || !w) return;

      const { tip, iron } = w;
      const down = iron.where === 'down';
      set = tip.setC;
      setText(where, { stand: 'in the stand', air: 'in your hand', down: 'on the board' }[iron.where]);
      setText(value, `${Math.round(set)} °C`);
      setText(now, `Tip is ${Math.round(tip.tempC)} °C now.${set > 400 ? ' Above 400 °C it oxidises faster.' : ''}`);
      enable(minus, set > TEMP_MIN, `${TEMP_MIN} °C is the lowest setting.`);
      enable(plus, set < TEMP_MAX, `${TEMP_MAX} °C is the highest setting.`);

      const two = view.project.tips.length > 1;
      setHidden(tips, !two);
      setHidden(swap, !two);
      setAttr(card, 'data-tips', two ? '2' : '1');
      kind = tip.kind;
      for (const [k, b] of tipBtns) setAttr(b, 'aria-pressed', String(tip.kind === k));

      const c = tipCondition(tip);
      if (drawn !== tip.kind + c) {
        drawn = tip.kind + c;
        pic.innerHTML = tipDrawing(tip.kind, c);
        swapPic.innerHTML = pic.innerHTML;
        swapName.textContent = tip.kind === 'conical' ? 'Conical' : 'Chisel';
        swap.setAttribute('aria-label', `${tip.kind === 'conical' ? 'Conical' : 'Chisel'} tip, ${CONDITION[c].name.toLowerCase()}. Change to the ${tip.kind === 'conical' ? 'chisel' : 'conical'} tip.`);
        condName.textContent = CONDITION[c].name;
        condShort.textContent = CONDITION[c].short;
        condAdvice.textContent = CONDITION[c].advice;
        setAttr(cond, 'data-tip', c);
      }
      enable(wipe, !down, 'Lift the iron first.');
      enable(tin, !down, 'Lift the iron first.');
      enable(lift, down, 'The iron is not on the board.');
      // The session names the action of the prompt. While the player must wait it names none, and no button is blue.
      const act = mainAction(view)?.kind;
      setAttr(wipe, 'data-next', !down && act === 'wipe' ? '' : null);
      setAttr(tin, 'data-next', !down && act === 'tin' ? '' : null);
      setAttr(lift, 'data-next', down && act === 'lift' ? '' : null);
      setText(wire, `${Math.round(w.feed.usedMm)} mm`);

      if (showHeat && joint) {
        const liq = LIQUIDUS[w.alloy];
        heat.style.setProperty('--sb-liq', String(liq / HEAT_MAX));
        pad.set(joint.padC, liq);
        lead.set(joint.leadC, liq);
        setText(mark, `The line marks ${liq} °C. This solder melts there. The lead is the metal leg of the part.`);
      }
    },
    destroy() { card.remove(); heat.remove(); },
  };
}
