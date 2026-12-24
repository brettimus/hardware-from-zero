import type { Action, Phase, SessionView } from '../contract';
import { ICON, announce, el, gameButton, setAttr, setHidden, setText, yuan, type Shell } from './shell';
import { createCoach } from './coach';
import { createIronCard } from './ironCard';
import { TOOL_ICONS, createToolTray } from './tooltray';

const STEPS: { phase: Phase; label: string }[] = [
  { phase: 'brief', label: 'Brief' }, { phase: 'shop', label: 'Shop' }, { phase: 'place', label: 'Place' },
  { phase: 'solder', label: 'Solder' }, { phase: 'inspect', label: 'Inspect' }, { phase: 'test', label: 'Test' },
];

/** Rows of the help popover: key, then what it does. Pass `keys` to createHud when the input module has more. */
export const KEY_MAP: [key: string, does: string][] = [
  ['1 to 5', 'Take a tool in your other hand'],
  ['Space', 'Lift the iron'],
  ['W', 'Wipe the tip'],
  ['T', 'Tin the tip'],
  ['Tab', 'Go to the next control'],
  ['Enter', 'Press the selected button'],
  ['Esc', 'Close a window'],
];

export interface HudOptions {
  onLevels?: () => void;
  onSettings?: () => void;
  /** The player pressed the sound button. `on` is the new state. */
  onSound?: (on: boolean) => void;
  /** Opens the card "What this game cannot teach" from the help popover. */
  onLimits?: () => void;
  keys?: [key: string, does: string][];
  sound?: boolean;
  heatView?: boolean;
  reducedMotion?: boolean | null;
}

export interface Hud {
  update(view: SessionView): void;
  /** Apply settings. A value that is left out does not change. */
  setPrefs(p: { sound?: boolean; heatView?: boolean; reducedMotion?: boolean | null }): void;
  /** Show a short message in place of the prompt for some seconds, for example the reason of a refused action. */
  notify(text: string): void;
  destroy(): void;
}

interface Primary { label: string; action: Action; ready: boolean }

/** The main button for the phase. `ready` is false while work of this phase is still open; the button then looks quieter but still works. */
export function primaryFor(view: SessionView): Primary | null {
  const { board } = view.project;
  switch (view.phase) {
    case 'place': {
      const ready = board.slots.every((s) => view.placed[s.ref]);
      return view.side !== board.solderSide
        ? { label: 'Flip board to solder', action: { type: 'flip' }, ready }
        : { label: 'Start soldering', action: { type: 'phase', phase: 'solder' }, ready };
    }
    case 'solder':
      return { label: 'Inspect joints', action: { type: 'phase', phase: 'inspect' }, ready: !!view.world && Object.values(view.world.joints).every((j) => !j.hasLead || j.solder > 0) };
    case 'inspect': return { label: 'Test the board', action: { type: 'phase', phase: 'test' }, ready: true };
    case 'test': return { label: 'Finish', action: { type: 'finish' }, ready: !!view.power.result?.works };
    default: return null;
  }
}

/** A useful second button, or null. */
function secondaryFor(view: SessionView): Primary | null {
  if (view.phase === 'place' && view.side === view.project.board.solderSide && view.side === 'bottom') {
    return { label: 'Show parts side', action: { type: 'flip' }, ready: true };
  }
  if (view.phase === 'solder' && view.tool === 'cutters' && view.world) {
    const { joints, board } = view.world;
    if (board.pads.some((p) => p.kind === 'tht' && joints[p.id]?.phase === 'solid' && !joints[p.id].trimmed)) {
      return { label: 'Cut all leads', action: { type: 'trim-all' }, ready: true };
    }
  }
  return null;
}

/** Builds the whole heads-up display: top bar, tool tray, iron card, coach bubble, prompt line and phase button. */
export function createHud(
  shell: Pick<Shell, 'top' | 'left' | 'right' | 'bottom' | 'live'>,
  dispatch: (a: Action) => void,
  opts: HudOptions = {},
): Hud {
  let sound = opts.sound ?? true;
  let heatView = opts.heatView ?? true;

  // ---- top bar
  const num = el('span', { class: 'sb-num' });
  const title = el('span', { class: 'sb-title-text' });
  const stepper = el('ol', { class: 'sb-steps' });
  const wallet = el('p', { class: 'sb-wallet' }, el('span', {}, 'Wallet '), el('strong'));
  const walletValue = wallet.lastElementChild!;
  const soundBtn = gameButton({ class: 'sb-icon' }, () => { setSound(!sound); opts.onSound?.(sound); });
  const setSound = (on: boolean) => {
    sound = on;
    soundBtn.innerHTML = on ? ICON.soundOn : ICON.soundOff;
    soundBtn.setAttribute('aria-label', on ? 'Sound is on. Turn it off.' : 'Sound is off. Turn it on.');
    soundBtn.title = on ? 'Sound on' : 'Sound off';
  };
  setSound(sound);

  const pop = el('div', { class: 'sb-help', popover: 'auto', role: 'dialog', 'aria-label': 'Keys' },
    el('h2', {}, 'Keys'),
    el('dl', {}, ...(opts.keys ?? KEY_MAP).flatMap(([k, d]) => [el('dt', {}, el('kbd', {}, k)), el('dd', {}, d)])),
    opts.onLimits && el('button', { type: 'button', class: 'sb-link', onclick: () => { pop.hidePopover(); opts.onLimits!(); } }, 'What this game cannot teach'),
  );
  const helpBtn = el('button', { type: 'button', class: 'sb-icon sb-help-btn', 'aria-label': 'Help: keys', title: 'Help', html: ICON.help });
  helpBtn.popoverTargetElement = pop;
  pop.addEventListener('beforetoggle', () => {
    const r = helpBtn.getBoundingClientRect();
    pop.style.top = `${r.bottom + 8}px`;
    pop.style.right = `${Math.max(8, document.documentElement.clientWidth - r.right)}px`;
  });

  const topBar = el('div', { class: 'sb-bar' },
    el('h1', { class: 'sb-title' }, num, title),
    el('nav', { 'aria-label': 'Project steps' }, stepper),
    el('div', { class: 'sb-bar-end' },
      wallet,
      gameButton({ class: 'sb-icon sb-icon-text' }, () => opts.onLevels?.(), el('span', { html: ICON.levels }), el('span', {}, 'Levels')),
      gameButton({ class: 'sb-icon', 'aria-label': 'Settings', title: 'Settings', html: ICON.settings }, () => opts.onSettings?.()),
      soundBtn, helpBtn),
  );
  shell.top.append(topBar, pop);

  // ---- sides and coach
  const tray = createToolTray(shell.left, dispatch);
  const iron = createIronCard(shell.right, dispatch, () => heatView);
  const coach = createCoach(shell.bottom, shell.live);

  // ---- action bar
  let main: Primary | null = null;
  let extra: Primary | null = null;
  const hand = el('span', { class: 'sb-hand' });
  const prompt = el('p', { class: 'sb-prompt' });
  const extraBtn = gameButton({ class: 'btn sb-extra' }, () => { if (extra) dispatch(extra.action); });
  const mainBtn = gameButton({ class: 'btn sb-main' }, () => { if (main) dispatch(main.action); });
  const action = el('div', { class: 'sb-card sb-action' }, hand, prompt, extraBtn, mainBtn);
  shell.bottom.append(action);

  let project = '';
  let phase: Phase | null = null;
  let handKey = '';
  let notice = '';
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let promptText = '';
  const stepBtns = new Map<Phase, HTMLButtonElement>();

  const showPrompt = () => {
    setText(prompt, notice || promptText);
    setAttr(action, 'data-notice', notice ? '' : null);
  };

  function buildSteps(view: SessionView) {
    stepBtns.clear();
    stepper.replaceChildren(...STEPS.filter((s) => s.phase !== 'shop' || view.project.shop).map((s) => {
      const b = gameButton({}, () => dispatch({ type: 'phase', phase: s.phase }), el('span', { class: 'sb-step-dot', html: ICON.check }), s.label);
      stepBtns.set(s.phase, b);
      return el('li', {}, b);
    }));
  }

  const setPrefs: Hud['setPrefs'] = (p) => {
    if (p.sound !== undefined) setSound(p.sound);
    if (p.heatView !== undefined) heatView = p.heatView;
    if (p.reducedMotion !== undefined) {
      const root = shell.top.closest('.sb-shell');
      if (root) setAttr(root, 'data-motion', p.reducedMotion === null ? null : p.reducedMotion ? 'reduced' : 'full');
    }
  };
  setPrefs({ reducedMotion: opts.reducedMotion });

  return {
    update(view) {
      if (view.project.id !== project) {
        project = view.project.id;
        phase = null;
        num.textContent = String(view.project.n);
        num.setAttribute('aria-label', `Project ${view.project.n}:`);
        title.textContent = view.project.title;
        title.title = view.project.title;
        buildSteps(view);
      }
      if (view.phase !== phase) {
        phase = view.phase;
        const order = [...stepBtns.keys()];
        const at = phase === 'done' ? order.length : order.indexOf(phase);
        order.forEach((p, i) => {
          const b = stepBtns.get(p)!;
          setAttr(b, 'data-state', i < at ? 'past' : i === at ? 'now' : 'later');
          setAttr(b, 'aria-current', i === at ? 'step' : null);
          setAttr(b, 'aria-disabled', i < at ? null : 'true');
          setAttr(b, 'title', i < at ? `Go back to ${b.textContent}` : null);
        });
      }
      setHidden(wallet, !view.project.shop);
      setText(walletValue, yuan(view.walletFen));

      tray.update(view);
      iron.update(view);
      coach.update(view);

      main = primaryFor(view);
      extra = secondaryFor(view);
      promptText = view.prompt;
      showPrompt();
      setHidden(mainBtn, !main);
      if (main) { setText(mainBtn, main.label); mainBtn.classList.toggle('main', main.ready); }
      setHidden(extraBtn, !extra);
      if (extra) setText(extraBtn, extra.label);
      setHidden(action, !main && !prompt.textContent);

      // A small picture of what the pointer moves now.
      const key = view.phase !== 'solder' ? '' : view.hand === 'iron' ? 'iron' : view.tool;
      setHidden(hand, !key);
      if (key && key !== handKey) hand.innerHTML = view.hand === 'iron' ? ICON.iron : TOOL_ICONS[view.tool];
      handKey = key;
    },
    setPrefs,
    notify(text) {
      clearTimeout(noticeTimer);
      notice = text;
      setHidden(action, false);
      showPrompt();
      announce(shell.live, text);
      noticeTimer = setTimeout(() => { notice = ''; showPrompt(); }, 4500);
    },
    destroy() {
      clearTimeout(noticeTimer);
      tray.destroy(); iron.destroy(); coach.destroy();
      topBar.remove(); pop.remove(); action.remove();
    },
  };
}
