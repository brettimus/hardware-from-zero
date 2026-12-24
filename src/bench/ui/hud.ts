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
];
/** These rows follow the rows that the input module gives, unless it has them. */
const MORE_KEYS: [key: string, does: string][] = [
  ['Tab', 'Go to the next control. In a list, the arrow keys go to the next item.'],
  ['Esc', 'Go back to the game area, or close a window'],
];
const TOUCH = [
  'The tool is above your finger, so that you can see it. Slide to aim.',
  'Lift your finger to rest the tip on the joint.',
  'Then touch below the joint and hold to feed solder. Lift your finger to stop.',
  'Press Lift to take the iron away.',
  'Move two fingers to move or zoom the view.',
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

interface Primary { label: string; action: Action; ready: boolean; /** Key that does the same. */ key?: string }

/** The main button for the phase. `ready` is false while work of this phase is still open; the button then looks quieter but still works. */
export function primaryFor(view: SessionView): Primary | null {
  const { board } = view.project;
  switch (view.phase) {
    case 'place': {
      // A chip goes into its socket after the soldering.
      const ready = board.slots.every((s) => s.mount === 'plug' || view.placed[s.ref]);
      return view.side !== board.solderSide
        ? { label: 'Flip board to solder', action: { type: 'flip' }, ready, key: 'B' }
        : { label: 'Start soldering', action: { type: 'phase', phase: 'solder' }, ready };
    }
    case 'solder':
      return { label: 'Inspect joints', key: 'I', action: { type: 'phase', phase: 'inspect' }, ready: !!view.world && Object.values(view.world.joints).every((j) => !j.hasLead || j.solder > 0) };
    case 'inspect': return { label: 'Test the board', action: { type: 'phase', phase: 'test' }, ready: true };
    case 'test': return { label: 'Finish', action: { type: 'finish' }, ready: !!view.power.result?.works };
    default: return null;
  }
}

/** A useful second button, or null. */
function secondaryFor(view: SessionView): Primary | null {
  if (view.phase === 'place' && view.side === view.project.board.solderSide && view.side === 'bottom') {
    return { label: 'Show parts side', action: { type: 'flip' }, ready: true, key: 'B' };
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
  const toggleSound = () => { setSound(!sound); opts.onSound?.(sound); };
  const soundBtn = gameButton({ class: 'sb-icon' }, toggleSound);
  const phaseText = el('p', { class: 'sb-phase' });
  const setSound = (on: boolean) => {
    sound = on;
    soundBtn.innerHTML = on ? ICON.soundOn : ICON.soundOff;
    soundBtn.setAttribute('aria-label', on ? 'Sound is on. Turn it off.' : 'Sound is off. Turn it on.');
    soundBtn.title = on ? 'Sound on' : 'Sound off';
    menuSound.innerHTML = `${on ? ICON.soundOn : ICON.soundOff}<span>${on ? 'Turn the sound off' : 'Turn the sound on'}</span>`;
  };

  const given = opts.keys ?? KEY_MAP;
  const rows = [...given, ...MORE_KEYS.filter(([k]) => !given.some(([g]) => g.toLowerCase().startsWith(k.toLowerCase())))];
  const keyHelp = [el('h2', {}, 'Keys'), el('dl', {}, ...rows.flatMap(([k, d]) => [el('dt', {}, el('kbd', {}, k)), el('dd', {}, d)]))];
  const touchHelp = [el('h2', {}, 'Touch screen'), el('ul', {}, ...TOUCH.map((t) => el('li', {}, t)))];
  const pop = el('div', { class: 'sb-help', popover: 'auto', role: 'dialog', 'aria-label': 'Help', tabindex: -1, autofocus: true },
    ...(matchMedia('(pointer: coarse)').matches ? [...touchHelp, ...keyHelp] : [...keyHelp, ...touchHelp]),
    opts.onLimits && el('button', { type: 'button', class: 'sb-link', onclick: () => { pop.hidePopover(); opts.onLimits!(); } }, 'What this game cannot teach'),
  );
  const helpBtn = el('button', { type: 'button', class: 'sb-icon sb-help-btn', 'aria-label': 'Help: keys and touch', title: 'Help', html: ICON.help });
  helpBtn.popoverTargetElement = pop;

  // ---- compact layout: one menu holds the steps, the level list, the settings, the sound and the help
  const menuSteps = el('ol', { class: 'sb-menu-steps' });
  const menuTitle = el('p', { class: 'sb-menu-title' });
  const menuBtn = el('button', { type: 'button', class: 'sb-icon sb-menu-btn', 'aria-label': 'Menu', title: 'Menu', html: ICON.menu });
  const menuItem = (icon: string, label: string, run: () => void) =>
    el('button', { type: 'button', class: 'sb-menu-item', onclick: () => { menu.hidePopover(); run(); }, html: `${icon}<span>${label}</span>` });
  const menuSound = menuItem('', '', toggleSound);
  const menu = el('div', { class: 'sb-help sb-menu', popover: 'auto', role: 'dialog', 'aria-label': 'Menu' },
    menuTitle, menuSteps,
    menuItem(ICON.levels, 'Levels', () => opts.onLevels?.()),
    menuItem(ICON.settings, 'Settings', () => opts.onSettings?.()),
    menuSound,
    menuItem(ICON.help, 'Help', () => pop.showPopover()));
  menuBtn.popoverTargetElement = menu;
  setSound(sound);

  const shownBtn = () => (menuBtn.getClientRects().length ? menuBtn : helpBtn);
  for (const p of [pop, menu]) {
    p.addEventListener('beforetoggle', () => {
      const r = shownBtn().getBoundingClientRect();
      p.style.top = `${r.bottom + 4}px`;
      p.style.maxHeight = `${document.documentElement.clientHeight - r.bottom - 12}px`;
      p.style.right = `${Math.max(8, document.documentElement.clientWidth - r.right)}px`;
    });
  }
  // The help that opened from the menu has no button of its own to go back to.
  pop.addEventListener('toggle', (e) => {
    if ((e as ToggleEvent).newState === 'closed' && document.activeElement === document.body) shownBtn().focus({ preventScroll: true });
  });

  const topBar = el('div', { class: 'sb-bar' },
    el('h1', { class: 'sb-title' }, num, title),
    phaseText,
    el('nav', { 'aria-label': 'Project steps' }, stepper),
    el('div', { class: 'sb-bar-end' },
      wallet,
      gameButton({ class: 'sb-icon sb-icon-text' }, () => opts.onLevels?.(), el('span', { html: ICON.levels }), el('span', {}, 'Levels')),
      gameButton({ class: 'sb-icon', 'aria-label': 'Settings', title: 'Settings', html: ICON.settings }, () => opts.onSettings?.()),
      soundBtn, helpBtn, menuBtn),
  );
  shell.top.append(topBar, pop, menu);

  // ---- sides and coach
  const tray = createToolTray(shell.left, dispatch);
  const iron = createIronCard(shell.right, dispatch, () => heatView);
  const coach = createCoach(shell.bottom, shell.live);

  // ---- action bar
  let main: Primary | null = null;
  let extra: Primary | null = null;
  const hand = el('span', { class: 'sb-hand' });
  const prompt = el('p', { class: 'sb-prompt' });
  const phaseButton = (cls: string, run: () => void) => {
    const label = el('span'), key = el('kbd', { 'aria-hidden': 'true' });
    const btn = gameButton({ class: `btn ${cls}` }, run, label, key);
    return { btn, show(p: Primary | null) {
      setHidden(btn, !p);
      if (!p) return;
      setText(label, p.label);
      setText(key, p.key ?? '');
      key.hidden = !p.key;
      setAttr(btn, 'aria-keyshortcuts', p.key ?? null);
    } };
  };
  const extraUi = phaseButton('sb-extra', () => { if (extra) dispatch(extra.action); });
  const mainUi = phaseButton('sb-main', () => { if (main) dispatch(main.action); });
  const action = el('div', { class: 'sb-card sb-action' }, hand, prompt, extraUi.btn, mainUi.btn);
  shell.bottom.append(action);

  let project = '';
  let phase: Phase | null = null;
  let handKey = '';
  let notice = '';
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let promptText = '';
  /** The buttons of each step: one in the top bar and one in the menu. */
  const stepBtns = new Map<Phase, HTMLButtonElement[]>();

  const showPrompt = () => {
    setText(prompt, notice || promptText);
    setAttr(action, 'data-notice', notice ? '' : null);
  };

  function buildSteps(view: SessionView) {
    stepBtns.clear();
    const steps = STEPS.filter((s) => s.phase !== 'shop' || view.project.shop);
    for (const list of [stepper, menuSteps]) {
      list.replaceChildren(...steps.map((s) => {
        const b = gameButton({}, () => { if (list === menuSteps) menu.hidePopover(); dispatch({ type: 'phase', phase: s.phase }); },
          el('span', { class: 'sb-step-dot', html: ICON.check }), s.label);
        stepBtns.set(s.phase, [...(stepBtns.get(s.phase) ?? []), b]);
        return el('li', {}, b);
      }));
    }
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
        menuTitle.textContent = `Project ${view.project.n}: ${view.project.title}`;
        buildSteps(view);
      }
      if (view.phase !== phase) {
        phase = view.phase;
        const order = [...stepBtns.keys()];
        const at = phase === 'done' ? order.length : order.indexOf(phase);
        order.forEach((p, i) => {
          for (const b of stepBtns.get(p)!) {
            setAttr(b, 'data-state', i < at ? 'past' : i === at ? 'now' : 'later');
            setAttr(b, 'aria-current', i === at ? 'step' : null);
            setAttr(b, 'aria-disabled', i < at ? null : 'true');
            setAttr(b, 'title', i < at ? `Go back to ${b.textContent}` : null);
          }
        });
        setText(phaseText, phase === 'done' ? 'Result' : `${at + 1} of ${order.length}: ${STEPS.find((s) => s.phase === phase)!.label}`);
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
      mainUi.show(main);
      if (main) mainUi.btn.classList.toggle('main', main.ready);
      extraUi.show(extra);
      // The compact layout hides the button of the next step while the iron is down, so that the prompt has room.
      setAttr(action, 'data-iron-down', view.phase === 'solder' && view.world?.iron.where === 'down' ? '' : null);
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
      topBar.remove(); pop.remove(); menu.remove(); action.remove();
    },
  };
}
