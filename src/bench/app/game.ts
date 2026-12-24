/**
 * One run of one project. Owns the session, the stage, the 3D scene, the HUD, the panel of the phase and the loop.
 *
 * Two loops work together. The step loop (requestAnimationFrame here) advances the session and the interface while
 * something can change. The stage renders on demand: continuously while something moves, and else only when asked.
 */
import type { Vector3 } from 'three';
import type { Action, Habits, Phase, ProjectDef, Pt, SaveData, Score, SessionView } from '../contract';
import type { Sfx } from '../audio/sfx';
import { getPart } from '../data/parts';
import { fits } from '../game/market';
import { createSession, startsFlipped } from '../game/session';
import type { Stage } from '../render/api';
import { jointFocusPoint } from '../render/focus';
import { createStage } from '../render/stage';
import { createBrief, type Panel } from '../ui/brief';
import { createHud } from '../ui/hud';
import { createInspect } from '../ui/inspect';
import { createMarket } from '../ui/market';
import { createPlaceTray } from '../ui/placeTray';
import { createResult } from '../ui/result';
import { createShell, el, gameButton, setAttr, setHidden, setText } from '../ui/shell';
import { createTestPanel } from '../ui/testPanel';
import { slotBox, slotDistance } from './contact';
import { createFeedback } from './feedback';
import { createFraming } from './framing';
import { createInput, KEYS } from './input';
import { createMarkers } from './markers';
import { createScene, type Ghost } from './scene';
import { createVerdict } from './verdict';
import { inputHint, jointName } from './words';

type Settings = SaveData['settings'];

export interface GameOptions {
  root: HTMLElement;
  project: ProjectDef;
  seed: number;
  settings: Settings;
  sfx: Sfx;
  /** Test mode: the loop does not advance the session, and the camera does not ease. */
  test: boolean;
  onLevels(): void;
  onSettings(): void;
  onLimits(): void;
  onSound(on: boolean): void;
  /** The project is finished. Called once, before the result screen shows. */
  onFinish(score: Score, habits: Habits): void;
  onReplay(): void;
  onNext: (() => void) | null;
}

export interface Game {
  readonly project: ProjectDef;
  readonly stage: Stage;
  view(): SessionView;
  dispatch(a: Action): void;
  applySettings(s: Settings): void;
  /** Advance the session by fixed steps and draw one frame. */
  step(seconds: number): void;
  setRealtime(on: boolean): void;
  /** Draw the present state now. */
  draw(): void;
  /** Run a function that drives the world directly, without sounds and messages. */
  silently<T>(fn: () => T): T;
  clientPoint(p: Pt): { x: number; y: number };
  spotPoint(joint: string, spot: 'pad' | 'both' | 'lead'): Pt;
  feedPoint(joint: string): Pt;
  /** Numbers for the leak check. */
  memory(): { geometries: number; textures: number };
  /** Releases everything. Returns what the renderer still holds after that; both numbers must be 0. */
  destroy(): { geometries: number; textures: number };
}

const isDark = () => (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
/** The session has timers for advice and messages. The step loop runs this long after the last action, s. */
const AWAKE_S = 12;
/** Drawing continues this long after the last input, so that tools can finish their moves, s. */
const SETTLE_S = 1.2;

export async function createGame(o: GameOptions): Promise<Game> {
  const { project, test, sfx } = o;
  const { board } = project;
  let settings = o.settings;
  const session = createSession(project, { seed: o.seed, getPart });
  const shell = createShell(o.root);
  const shellEl = shell.canvas.parentElement!;
  const cover = el('div', { class: 'sba-cover', role: 'status' }, el('p', {}, 'Preparing the bench.'));
  shellEl.append(cover);

  // The stage gets the motion setting with each move, so that a change applies at once.
  const still = () => test || reduced();
  /** The game waits while a window or the help is open. */
  const paused = () => !!document.querySelector('dialog[open], [popover]:popover-open');
  const reduced = () => settings.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stage: Stage;
  try {
    stage = await createStage({ canvas: shell.canvas, test, reducedMotion: false });
  } catch (e) {
    shell.destroy();
    throw e;
  }
  stage.setBoardSize(board.w, board.h, board.thickness);
  stage.setTheme(isDark());

  let destroyed = false, lost = false, realtime = !test;
  let now = 0;
  let awakeUntil = 0, drawUntil = 0;
  let ghost: Ghost | null = null;
  /** Places that the marks show for the picked part. */
  let slotMarks: { fit: string[]; bad: string | null } = { fit: [], bad: null };
  let picked: string | null = null;
  let refused = false;
  /** Actions that an event asks for. They run after the action that caused the event. */
  let pending: Action[] = [];

  const view = () => session.view();
  const ironDown = () => view().world?.iron.where === 'down';
  /** The visible joint of a pad, for the camera. */
  const padPoint = (id: string | null | undefined): Pt | null => (board.pads.some((p) => p.id === id) ? jointFocusPoint(board, id!) : null);

  const scene = createScene(stage, project);
  const framing = createFraming(stage, shell, board, { still: still(), frozen: () => ironDown() });

  function dispatch(a: Action): void {
    refused = false;
    session.dispatch(a);
    while (pending.length) { const list = pending; pending = []; list.forEach((x) => session.dispatch(x)); }
    if (!refused && a.type !== 'aim' && a.type !== 'release' && a.type !== 'spot') hud.notify('');
    follow(a);
    feedback.acted(a);
    wake();
  }

  const hud = createHud(shell, dispatch, {
    onLevels: o.onLevels, onSettings: o.onSettings, onLimits: o.onLimits, onSound: o.onSound, keys: KEYS,
    sound: settings.sound, heatView: settings.heatView, reducedMotion: settings.reducedMotion,
  });
  const notify = (text: string) => { refused = true; hud.notify(text); wake(); };
  const feedback = createFeedback({
    root: shellEl, session, scene, sfx, notify,
    onFreeze: (pad) => verdict.show(pad, view().world!.report(pad.id)),
  });
  const markers = createMarkers(stage, framing, session, shell);
  const verdict = createVerdict(shell.bottom, {
    freeRetry: project.help.freeRetry,
    onRetry(joint) {
      dispatch({ type: 'retry', joint });
      const pad = board.pads.find((p) => p.id === joint)!;
      if (!refused) notify(`The solder on ${jointName(pad)} is gone. Heat the joint again.`);
    },
    onDetails(joint) { dispatch({ type: 'phase', phase: 'inspect' }); dispatch({ type: 'select', joint }); },
    onHide: () => wake(),
  });
  // The hint for mouse, touch or keys stands with the prompt.
  const hint = el('span', { class: 'sba-hint', hidden: true });
  const promptEl = shell.bottom.querySelector<HTMLElement>('.sb-prompt')!;
  const line = el('div', { class: 'sba-line' });
  promptEl.replaceWith(line);
  line.append(promptEl, hint);

  // --------------------------------------------------------- view buttons

  // The short words show on a phone.
  const viewButton = (onPress: () => void) => {
    const full = el('span', { class: 'sba-full' }), short = el('span', { class: 'sba-short', 'aria-hidden': 'true' });
    const n = gameButton({ class: 'btn sba-view-btn' }, onPress, full, short);
    return { n, name(a: string, b: string) { setText(full, a); setText(short, b); setAttr(n, 'aria-label', a); } };
  };
  const zoomView = viewButton(() => zoom(framing.near ? 'board' : 'close')), zoomBtn = zoomView.n;
  const flipView = viewButton(() => dispatch({ type: 'flip' })), flipBtn = flipView.n;
  flipView.name('Flip board', 'Flip');
  const viewBtns = el('div', { class: 'sba-view', role: 'group', 'aria-label': 'View' }, zoomBtn, flipBtn);
  shell.left.append(viewBtns);

  // --------------------------------------------------------------- camera

  /** Joint in the middle of the close view: the one that the player works on. */
  function workPoint(v: SessionView): Pt {
    const w = v.world;
    const joint = w?.iron.where === 'down' ? w.iron.joint : v.selection.joint;
    const open = board.pads.find((p) => w?.joints[p.id].hasLead && w.joints[p.id].solder <= 0);
    return padPoint(joint) ?? padPoint((open ?? board.pads[0]).id)!;
  }
  function zoom(to: 'board' | 'close', at?: Pt): void {
    const v = view();
    if (v.phase === 'place') return zoomPlace(to, at);
    if (v.phase !== 'solder') return;
    if (ironDown()) return notify('Lift the iron before you move the view.');
    if (to === 'board') framing.set('board', null);
    else {
      const p = at && { x: Math.max(-board.w / 2, Math.min(board.w / 2, at.x)), z: Math.max(-board.h / 2, Math.min(board.h / 2, at.z)) };
      framing.set('close', p ?? workPoint(v));
    }
    wake();
  }
  /** Places in the picture in the place step, and true when the player asked for the whole board. */
  let looked: string[] = [];
  let wide = false;
  /** World points around some places, with room for the parts on them. */
  function areaOf(refs: string[]): Vector3[] {
    return board.slots.filter((s) => refs.includes(s.ref)).flatMap((s) => {
      const b = slotBox(board, s), mx = Math.max(3.5, 6 - (b.x1 - b.x0) / 2), mz = Math.max(3.5, 5 - (b.z1 - b.z0) / 2);
      return [b.x0 - mx, b.x1 + mx].flatMap((x) => [stage.toWorld({ x, z: b.z0 - mz }, 6), stage.toWorld({ x, z: b.z1 + mz })]);
    });
  }
  function lookAt(refs: string[]): void {
    if (refs.length) looked = refs;
    const v = view();
    if (v.phase !== 'place') return;
    framing.set('board', null, !wide && v.side === 'top' && looked.length ? areaOf(looked) : null);
    wake();
  }
  function zoomPlace(to: 'board' | 'close', at?: Pt): void {
    wide = to === 'board';
    const near = at && [...board.slots].sort((a, b) => slotDistance(board, a, at) - slotDistance(board, b, at))[0];
    lookAt(near ? [near.ref] : looked.length ? looked : [board.slots[0].ref]);
  }
  /** The player picked a part: show the places where it fits. */
  function pickPart(id: string | null): void {
    picked = id;
    if (id) lookAt(openFor(id));
    wake();
  }

  /** Set the camera for the phase. */
  function frameView(): void {
    const v = view();
    const right = v.side === board.solderSide;
    framing.include([]);
    switch (v.phase) {
      case 'brief': case 'shop': framing.set('bench', null); break;
      case 'solder': framing.set(right ? 'close' : 'board', right ? workPoint(v) : null); break;
      case 'inspect': {
        const p = padPoint(v.selection.joint);
        framing.set(p && right ? 'inspect' : 'board', p && right ? p : null);
        break;
      }
      case 'test': case 'done': if (v.side === 'top') framing.include(scene.loadPoints(v)); framing.set('board', null); break;
      default: looked = []; wide = false; framing.set('board', null);
    }
  }
  /** The view moves only after an explicit choice of a joint or a place. A lift never moves it. */
  function follow(a: Action): void {
    const v = view();
    if (v.phase === 'inspect' && (a.type === 'select' || a.type === 'press')) {
      const p = padPoint(v.selection.joint);
      if (p && v.side === board.solderSide) framing.set('inspect', p);
      return;
    }
    if (v.phase === 'place' && (a.type === 'place' || a.type === 'turn' || a.type === 'unplace') && !refused) return lookAt([a.ref]);
    if (a.type !== 'select' || v.phase !== 'solder' || v.side !== board.solderSide || ironDown() || framing.view !== 'close') return;
    const target = padPoint(a.joint);
    if (!target) return;
    // A small distance does not move the view, so the next joint does not jump away under the pointer.
    const p = stage.project(target), c = shell.canvas.getBoundingClientRect(), f = framing.free;
    const dx = Math.abs(p.x - c.left - f.x - f.w / 2) / f.w, dy = Math.abs(p.y - c.top - f.y - f.h / 2) / f.h;
    if (dx > 0.2 || dy > 0.2) framing.set('close', target);
  }

  // --------------------------------------------------------------- place

  /** All joints of a part hold solid solder. A chip goes into its socket only then. */
  function soldered(ref: string): boolean {
    const v = view();
    return !!v.placed[ref] && board.pads.filter((p) => p.slot === ref).every((p) => v.world?.joints[p.id].phase === 'solid');
  }
  /** Empty places where a part can go now. */
  function openFor(partId: string): string[] {
    const v = view(), type = getPart(partId);
    return board.slots.filter((s) => !v.placed[s.ref] && fits(type, s) && !(s.mount === 'plug' && s.into && !soldered(s.into))).map((s) => s.ref);
  }
  /** Nearest empty place at a board point. Where two are equally near, the one that fits the picked part counts. */
  function slotAt(p: Pt): string | null {
    const v = view();
    let best: string | null = null, bestD = 4;
    for (const s of board.slots) {
      if (v.placed[s.ref]) continue;
      const d = slotDistance(board, s, p) + (picked && !fits(getPart(picked), s) ? 0.5 : 0);
      if (d < bestD) { best = s.ref; bestD = d; }
    }
    return best;
  }
  function placeAt(p: Pt): void {
    const ref = slotAt(p);
    if (!ref) return;
    if (!picked) return notify(`This is the place for ${ref}. Pick a part first.`);
    dispatch({ type: 'place', ref, partId: picked });
  }
  function updateGhost(v: SessionView): void {
    ghost = null;
    slotMarks = { fit: [], bad: null };
    if (v.phase !== 'place' || !picked || v.side !== 'top' || !(v.inventory[picked] > 0)) return;
    const fit = openFor(picked);
    const over = input.hover ? slotAt(input.hover) : null;
    // The preview stands only at the place under the pointer, or at the only place that is left.
    const ref = over ? fit.find((s) => s === over) : !input.hover && fit.length === 1 ? fit[0] : undefined;
    // The preview has the direction in which the part goes down.
    if (ref) ghost = { ref, partId: picked, flipped: !!board.slots.find((s) => s.ref === ref)!.polarized && startsFlipped(o.seed, ref) };
    const slot = board.slots.find((s) => s.ref === over);
    slotMarks = { fit, bad: slot && !fits(getPart(picked), slot) ? slot.ref : null };
  }

  // --------------------------------------------------------------- panels

  let panel: Panel | null = null;
  let panelPhase: Phase | null = null;
  function mountPanel(phase: Phase): void {
    if (phase === panelPhase) return;
    panelPhase = phase;
    panel?.destroy();
    panel = null;
    picked = null;
    const root = shell.panel;
    shellEl.setAttribute('data-phase', phase);
    switch (phase) {
      case 'brief': panel = createBrief(root, dispatch); break;
      case 'shop': panel = createMarket(root, dispatch); break;
      case 'place': panel = createPlaceTray(root, dispatch, pickPart); break;
      case 'inspect': panel = createInspect(root, dispatch); break;
      case 'test': panel = createTestPanel(root, dispatch); break;
      case 'done': panel = createResult(root, dispatch, { onReplay: o.onReplay, onNext: o.onNext, onLevels: o.onLevels }); break;
    }
    shell.setPanelOpen(!!panel);
    panel?.update(view());
    root.scrollTop = 0;
    // The keyboard goes on from the new panel, or from the board.
    (panel ? root : shell.canvas).focus({ preventScroll: true });
  }

  let inspected = false;
  const offEvents = session.on((e) => {
    if (e.type === 'contact') verdict.hide();
    else if (e.type === 'phase') {
      const v = view();
      input.forget();
      verdict.hide();
      if (e.phase === 'done' && v.score) o.onFinish(v.score, v.habits);
      // The parts side is up after a test. Show the joints again.
      const again = e.phase === 'inspect' || (e.phase === 'solder' && inspected);
      if (again && v.side !== board.solderSide) pending.push({ type: 'flip' });
      if (e.phase === 'inspect') inspected = true;
      mountPanel(e.phase);
      hud.update(shownView());
      frameView();
    } else if (e.type === 'flipped') {
      stage.setSide(e.side, still());
      frameView();
    } else if (e.type === 'power' && e.on) {
      // The lights and the fan are on the parts side.
      const v = view();
      const liquid = Object.values(v.world?.joints ?? {}).some((j) => j.phase === 'liquid');
      if (v.side === 'bottom' && !liquid && e.result?.outputs.some((x) => x.kind !== 'text')) pending.push({ type: 'flip' });
    }
  });

  // ----------------------------------------------------------------- loop

  const heatOn = (v: SessionView) => project.help.heatView === 'live' && settings.heatView && v.phase === 'solder';

  /** The view for the HUD. The prompt of the session does not know the camera and the kind of input. */
  function shownView(): SessionView {
    const v = view(), solder = v.phase === 'solder' && v.side === board.solderSide;
    if (solder && input.dragging) {
      return { ...v, prompt: v.hand === 'iron' ? 'The tip rests at the mark when you lift your finger.' : 'The tool works above your finger. Lift your finger to use it.' };
    }
    if (solder && framing.view === 'board' && input.mode === 'pointer' && !ironDown() && v.tool !== 'meter') {
      return { ...v, prompt: 'Choose a joint to move closer to it.' };
    }
    return v;
  }
  function toolAim(v: SessionView): Pt | null {
    if (v.phase !== 'solder' && !(v.phase === 'test' && v.tool === 'meter')) return null;
    if (v.phase === 'solder' && v.side !== board.solderSide) return null;
    if (v.aim) return v.aim;
    return input.mode === 'keys' && v.tool !== 'solder' ? padPoint(v.selection.joint) : null;
  }

  function updateUi(): void {
    const v = shownView();
    hud.update(v);
    panel?.update(v);
    const right = v.side === board.solderSide, down = v.phase === 'solder' && ironDown();
    // While the iron is on the board, both buttons can only refuse, and a finger needs the room.
    const canZoom = !down && ((v.phase === 'solder' && right) || (v.phase === 'place' && v.side === 'top'));
    const canFlip = !down && (v.phase === 'solder' || v.phase === 'test');
    setHidden(zoomBtn, !canZoom);
    setHidden(flipBtn, !canFlip);
    setHidden(viewBtns, !canZoom && !canFlip);
    if (framing.near) zoomView.name('Whole board', 'Board'); else zoomView.name('Close view', 'Closer');
    const text = inputHint(v, input.kind, { far: v.phase === 'solder' && right && !framing.near && v.tool !== 'meter' });
    setText(hint, text);
    // A short message stands in place of the prompt.
    setHidden(hint, !text || !!hint.closest('[data-notice]'));
    keepFocus();
    framing.measure();
  }

  /** Last control of the game that had the focus. */
  let focused: HTMLElement | null = null;
  const onFocus = (e: FocusEvent) => { focused = e.target as HTMLElement; };
  shellEl.addEventListener('focusin', onFocus);
  /** When the control with the focus goes away, the focus goes to the board and not to the page. */
  function keepFocus(): void {
    const on = document.activeElement as HTMLElement | null;
    if (!focused || (on && on !== document.body && on !== focused) || paused()) return;
    if (focused.isConnected && focused.checkVisibility({ visibilityProperty: true })) return;
    focused = null;
    shell.canvas.focus({ preventScroll: true });
  }

  /** True while the picture changes without input. */
  function lively(v: SessionView): boolean {
    if (scene.lively) return true;
    const w = v.world;
    if (!w) return false;
    if (w.iron.where === 'down' || w.feed.active) return true;
    const heat = heatOn(v);
    return Object.values(w.joints).some((j) => j.phase === 'liquid' || (heat && Math.max(j.padC, j.leadC) > 60));
  }
  const warm = (v: SessionView) => Object.values(v.world?.joints ?? {}).some((j) => j.phase === 'liquid' || Math.max(j.padC, j.leadC) > 40);

  let raf = 0, last = 0;
  function tick(t: number): void {
    raf = 0;
    if (destroyed || document.hidden || lost) return;
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    now += dt;
    const stopped = paused();
    if (realtime && !stopped) { session.step(settings.slow ? dt / 2 : dt); verdict.tick(dt); }
    if (pending.length) { const list = pending; pending = []; list.forEach((a) => session.dispatch(a)); }
    const v = view();
    updateGhost(v);
    updateUi();
    feedback.tick(dt);
    const moving = lively(v) || now < drawUntil;
    stage.setContinuous(moving);
    if (v.phase === 'solder' || moving || now < awakeUntil || warm(v)) raf = requestAnimationFrame(tick);
  }
  function wake(): void {
    if (destroyed) return;
    awakeUntil = now + AWAKE_S;
    drawUntil = now + SETTLE_S;
    if (!raf && !document.hidden && !lost) { last = performance.now(); raf = requestAnimationFrame(tick); }
    stage.invalidate();
  }

  const offFrame = stage.onFrame((dt) => {
    if (destroyed) return;
    const v = view();
    if (framing.step(dt)) drawUntil = Math.max(drawUntil, now + 0.1);
    input.refresh(dt);
    const latest = view();
    scene.sync(latest, dt, { heat: heatOn(v), ghost, toolAim: toolAim(latest) });
    // After the camera has moved and the frame is drawn.
    queueMicrotask(() => { if (!destroyed) markers.update(view(), { keys: input.mode === 'keys', heat: heatOn(v), touch: input.kind === 'touch', slots: slotMarks }); });
  });

  const input = createInput({
    canvas: shell.canvas, panel: shell.panel, shell: shellEl, stage, framing, session, dispatch, zoom, placeAt, notify,
    onInput(gesture) { if (gesture) sfx.unlock(); wake(); },
    verdict: () => verdict.act(),
    blocked: () => lost || paused(),
  });

  // --------------------------------------------------------------- window

  const onVisible = () => {
    if (document.hidden) {
      input.cancel();
      feedback.hush();
      stage.setContinuous(false);
      cancelAnimationFrame(raf);
      raf = 0;
      sfx.setMuted(true);
    } else { sfx.setMuted(!settings.sound); wake(); }
  };
  const lostCard = el('div', { class: 'sba-cover', role: 'alert', hidden: true },
    el('div', { class: 'sba-cover-card' },
      el('h2', {}, 'The 3D view stopped'),
      el('p', {}, 'The browser took the graphics memory away. Reload the page to go on. Finished projects are saved, but this board is not.'),
      el('button', { type: 'button', class: 'btn main', onclick: () => location.reload() }, 'Reload the page')));
  shellEl.append(lostCard);
  const onLost = () => { lost = true; input.cancel(); feedback.hush(); lostCard.hidden = false; lostCard.querySelector('button')!.focus(); };
  const onRestored = () => { lost = false; lostCard.hidden = true; wake(); };
  // Touches on a button while another finger is on the canvas do not make a click. The Lift button must work then.
  const onSecondTouch = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || e.isPrimary) return;
    const b = (e.target as Element).closest('button');
    if (!b) return;
    // Some browsers send a click later. Only one of the two may count.
    const swallow = (c: Event) => { if (c.isTrusted) { c.stopImmediatePropagation(); c.preventDefault(); } };
    b.click();
    b.addEventListener('click', swallow, true);
    setTimeout(() => b.removeEventListener('click', swallow, true), 500);
  };
  const theme = new MutationObserver(() => stage.setTheme(isDark()));
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const onScheme = () => stage.setTheme(isDark());
  const sizes = new ResizeObserver(() => { framing.measure(); wake(); });
  sizes.observe(shell.canvas);
  sizes.observe(shell.panel);

  document.addEventListener('visibilitychange', onVisible);
  scheme.addEventListener('change', onScheme);
  shell.canvas.addEventListener('webglcontextlost', onLost);
  shell.canvas.addEventListener('webglcontextrestored', onRestored);
  shellEl.addEventListener('pointerdown', onSecondTouch);

  // ---------------------------------------------------------------- start

  sfx.setMuted(!settings.sound);
  mountPanel('brief');
  hud.update(shownView());
  frameView();
  updateUi();

  function draw(): void {
    updateGhost(view());
    updateUi();
    stage.renderNow();
  }
  draw();
  cover.remove();
  wake();

  return {
    project, stage, view, dispatch,
    applySettings(s) {
      settings = s;
      sfx.setMuted(!s.sound);
      framing.setStill(still());
      hud.setPrefs({ sound: s.sound, heatView: s.heatView, reducedMotion: s.reducedMotion });
      wake();
    },
    step(seconds) {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) {
        session.step(1 / 60);
        const v = view();
        scene.sync(v, 1 / 60, { heat: heatOn(v), ghost, toolAim: toolAim(v) });
      }
      verdict.tick(seconds);
      draw();
    },
    setRealtime(on) { realtime = on; wake(); },
    draw,
    silently(fn) {
      feedback.quiet = true;
      try {
        const r = fn();
        // The world keeps its events until the next step of the session.
        session.step(1 / 60);
        return r;
      } finally { feedback.quiet = false; draw(); wake(); }
    },
    clientPoint: (p) => stage.project(p),
    spotPoint: (joint, spot) => session.spotPoint(joint, spot),
    feedPoint: (joint) => session.feedPoint(joint),
    memory: () => ({ geometries: stage.renderer.info.memory.geometries, textures: stage.renderer.info.memory.textures }),
    destroy() {
      if (destroyed) return { geometries: 0, textures: 0 };
      destroyed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisible);
      scheme.removeEventListener('change', onScheme);
      shell.canvas.removeEventListener('webglcontextlost', onLost);
      shell.canvas.removeEventListener('webglcontextrestored', onRestored);
      shellEl.removeEventListener('pointerdown', onSecondTouch);
      theme.disconnect();
      sizes.disconnect();
      input.destroy();
      offFrame();
      offEvents();
      feedback.destroy();
      panel?.destroy();
      hud.destroy();
      markers.destroy();
      verdict.destroy();
      shellEl.removeEventListener('focusin', onFocus);
      scene.dispose();
      const { renderer } = stage;
      stage.dispose();
      const { geometries, textures } = renderer.info.memory;
      // Browsers allow only a few graphics contexts. Give this one back now.
      renderer.forceContextLoss();
      shell.destroy();
      return { geometries, textures };
    },
  };
}
