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
import { directionCheck } from '../game/direction';
import { fits } from '../game/market';
import { createSession, startsFlipped } from '../game/session';
import type { Stage } from '../render/api';
import { jointFocusPoint } from '../render/focus';
import { createStage } from '../render/stage';
import { createBrief, type Panel } from '../ui/brief';
import { createHud } from '../ui/hud';
import { createInspect } from '../ui/inspect';
import { createMarket } from '../ui/market';
import { damaged, faultInJoint, focusPart, mainAction, nextStep } from '../ui/next';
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
import { createVerdict, shownGrade } from './verdict';
import { isShown, popoverOpen, prepareBrowser } from './support';
import { inputHint, jointName, promptedAct, type JointMark } from './words';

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
  /** Opens the next project. Null when there is none, or when it is still locked. Called when the result screen opens. */
  next(): (() => void) | null;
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
/** Room light while the board shows light or radio waves: 0 is normal and 1 is the darkest. The dark theme has little light from the start. */
const DIM = { light: 0.8, dark: 0.4 };
/** Advice that waited behind the result card shows for this time after the card, s. */
const ADVICE_S = 8;
/** A contact that is shorter than this says nothing about the condition of the tip, s. */
const COLD_TIP_S = 2;
/** A turn from the solder step shows the parts side: time until the part turns, and until the board goes back, ms. */
const SHOW_TURN_MS = [650, 1900];
/** Height of a control of the board, for example a switch, mm. */
const INPUT_H = 9;
/** The canvas has no text, so a screen reader gets the keys from this sentence. */
const CANVAS_TEXT = 'In the solder step: the arrow keys select a joint. Enter rests the iron. Hold F to feed solder. Space lifts the iron. N goes to the next joint. The Help button lists all keys.';
const AWAY_TEXT = 'The game is paused and the iron is lifted. Click or tap the board to go on.';
const BACK_TEXT = 'The iron was lifted while the game was paused. Rest it on the joint again.';

/** Things to release, in the order in which the game made them. */
type Cleanup = (() => void)[];
/** Release everything, the newest first. An error in one step does not stop the others. */
function release(cleanup: Cleanup): void {
  while (cleanup.length) {
    try { cleanup.pop()!(); } catch (e) { console.error(e); }
  }
}

/** Start a project. When the start fails at any point, everything that was made is released before the error goes on. */
export async function createGame(o: GameOptions): Promise<Game> {
  const cleanup: Cleanup = [];
  try {
    return await build(o, cleanup);
  } catch (e) {
    release(cleanup);
    throw e;
  }
}

async function build(o: GameOptions, cleanup: Cleanup): Promise<Game> {
  prepareBrowser();
  const { project, test, sfx } = o;
  const { board } = project;
  let settings = o.settings;
  const session = createSession(project, { seed: o.seed, getPart });
  const shell = createShell(o.root);
  cleanup.push(() => shell.destroy());
  const shellEl = shell.canvas.parentElement!;
  const cover = el('div', { class: 'sba-cover', role: 'status' }, el('p', {}, 'Preparing the bench.'));
  shellEl.append(cover);

  // The stage gets the motion setting with each move, so that a change applies at once.
  const still = () => test || reduced();
  /** The game waits while a window or the help is open. */
  const paused = () => !!document.querySelector('dialog[open]') || popoverOpen();
  const reduced = () => settings.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** What the renderer still holds after its end. */
  let left = { geometries: 0, textures: 0 };
  // Browsers allow only a few graphics contexts. Give this one back at the end, also when the stage did not start.
  cleanup.push(() => shell.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
  const stage: Stage = await createStage({ canvas: shell.canvas, test, reducedMotion: false });
  cleanup.push(() => {
    stage.dispose();
    const { geometries, textures } = stage.renderer.info.memory;
    left = { geometries, textures };
  });
  stage.setBoardSize(board.w, board.h, board.thickness);
  stage.setTheme(isDark());

  let destroyed = false, lost = false, realtime = !test;
  /** The player is in another window or the input stopped. The clock waits for the next input. */
  let away = false;
  /** The iron was lifted because the player went away. */
  let liftedAway = false;
  /** The last step of the loop was in a pause. */
  let wasStopped = false;
  let now = 0;
  let awakeUntil = 0, drawUntil = 0;
  let ghost: Ghost | null = null;
  /** Places that the marks show for the picked part. */
  let slotMarks: { fit: string[]; bad: string | null } = { fit: [], bad: null };
  let picked: string | null = null;
  let refused = false;
  /** Actions that an event asks for. They run after the action that caused the event. */
  let pending: Action[] = [];
  /** Work that must wait until those actions are done. */
  let later: (() => void)[] = [];

  const view = () => session.view();
  const ironDown = () => view().world?.iron.where === 'down';
  /** The visible joint of a pad, for the camera. */
  const padPoint = (id: string | null | undefined): Pt | null => (board.pads.some((p) => p.id === id) ? jointFocusPoint(board, id!) : null);

  shell.canvas.setAttribute('role', 'application');
  const about = el('p', { class: 'sb-hush', id: 'sba-canvas-text' }, CANVAS_TEXT);
  shellEl.append(about);
  shell.canvas.setAttribute('aria-describedby', about.id);

  const scene = createScene(stage, project);
  cleanup.push(() => scene.dispose());
  const framing = createFraming(stage, shell, board, { still: still(), frozen: () => ironDown() });

  /** The keyboard goes on at the board. */
  const toBoard = () => shell.canvas.focus({ preventScroll: true });

  function dispatch(a: Action): void {
    // The player does something else during the picture of a turn: finish the turn first.
    if (turnShow && !turnShow.busy && a.type !== 'aim' && a.type !== 'spot' && a.type !== 'release') turnShow.finish();
    refused = false;
    session.dispatch(a);
    while (pending.length) { const list = pending; pending = []; list.forEach((x) => session.dispatch(x)); }
    const jobs = later;
    later = [];
    if (!refused && a.type !== 'aim' && a.type !== 'release' && a.type !== 'spot') hud.notify('');
    follow(a);
    feedback.acted(a);
    jobs.forEach((run) => run());
    if (a.type === 'select') { leaveCard(a.joint); review(a.joint); }
    wake();
  }

  /** The picture of a part that turns, started in the solder step. */
  let turnShow: { ref: string; done: boolean; /** Its own actions run. */ busy: boolean; finish(): void } | null = null;
  cleanup.push(() => { turnShow = null; });
  /** Turn a part. The session can refuse it outside the place step: then go there and come back. */
  function turnPart(ref: string): void {
    const at = () => view().placed[ref]?.flipped, was = at();
    dispatch({ type: 'turn', ref });
    if (at() !== was || view().phase !== 'solder' || view().removing?.left.length) return;
    for (const a of [{ type: 'phase', phase: 'place' }, { type: 'turn', ref }, { type: 'phase', phase: 'solder' }] as Action[]) dispatch(a);
  }
  /** Turn a part from the solder step. The board shows its parts side for a moment, so that the player sees the turn. */
  function turnHere(ref: string): void {
    if (view().phase !== 'solder') return dispatch({ type: 'turn', ref });
    toBoard();
    const own = (run: () => void) => { show.busy = true; try { run(); } finally { show.busy = false; } };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const turnNow = () => { if (turnShow === show && !show.done) { show.done = true; own(() => turnPart(ref)); hud.notify(`${ref} is turned by 180 degrees.`); } };
    const show = {
      ref, done: false, busy: false,
      finish() {
        if (turnShow !== show || show.busy) return;
        timers.forEach(clearTimeout);
        turnNow();
        turnShow = null;
        if (view().phase !== 'solder') return;
        if (view().side !== board.solderSide) dispatch({ type: 'flip' });
        const pad = board.pads.find((p) => p.slot === ref && !((view().world?.joints[p.id].solder ?? 0) > 0));
        if (pad) dispatch({ type: 'select', joint: pad.id });
        if (view().side === board.solderSide && !ironDown()) framing.set('close', padPoint(pad?.id) ?? workPoint(view()));
      },
    };
    turnShow = show;
    if (test || document.hidden) return show.finish();
    if (view().side !== 'top') own(() => dispatch({ type: 'flip' }));
    if (view().side !== 'top') return show.finish();
    timers.push(setTimeout(turnNow, SHOW_TURN_MS[0]), setTimeout(show.finish, SHOW_TURN_MS[1]));
  }
  const press = (a: Action) => (a.type === 'turn' ? turnHere(a.ref) : dispatch(a));

  const hud = createHud(shell, press, {
    onLevels: o.onLevels, onSettings: o.onSettings, onLimits: o.onLimits, onSound: o.onSound, keys: KEYS,
    sound: settings.sound, heatView: settings.heatView, reducedMotion: settings.reducedMotion,
  });
  cleanup.push(() => hud.destroy());
  const notify = (text: string) => { refused = true; hud.notify(text); wake(); };
  const feedback = createFeedback({
    root: shellEl, session, scene, sfx, notify,
    heat: () => heatOn(view()),
    onFreeze(pad) {
      // The player takes this part off. A grade, or the advice to add solder, would be wrong here.
      if (view().removing?.ref === pad.slot) return '';
      const text = verdict.show(pad, view().world!.report(pad.id));
      updateVerdict();
      clearCard();
      return text;
    },
    mark: (id) => jointMarks().get(id) ?? null,
  });
  cleanup.push(() => feedback.destroy());
  const markers = createMarkers(stage, framing, session, shell);
  cleanup.push(() => markers.destroy());
  const verdict = createVerdict(shell.bottom, {
    freeRetry: project.help.freeRetry,
    onRetry(joint) {
      toBoard();
      // The advice was about the solder that is gone now.
      waiting = null;
      dropped = view().coach;
      const pad = board.pads.find((p) => p.id === joint)!, had = view().world!.joints[joint].solder > 0;
      dispatch({ type: 'retry', joint });
      if (!refused && had) notify(`The solder on ${jointName(pad)} is gone. Heat the joint again.`);
    },
    onDetails(joint) { dispatch({ type: 'phase', phase: 'inspect' }); dispatch({ type: 'select', joint }); },
    onCut(joint) {
      // The aim point has priority over the selection. The tool of before comes back, so that the next joint can start.
      const { tool } = view();
      dispatch({ type: 'aim', p: null });
      dispatch({ type: 'select', joint });
      dispatch({ type: 'tool', tool: 'cutters' });
      dispatch({ type: 'press' });
      dispatch({ type: 'release' });
      const problem = refused ? view().prompt : '';
      dispatch({ type: 'tool', tool });
      if (problem) notify(problem);
      updateVerdict();
      toBoard();
    },
    onNext: () => nextJoint(),
    onHide(timeUp) {
      // The next joint is not in the picture: go there. A lift alone never moves the view.
      const v = view(), next = padPoint(v.progress?.next);
      if (timeUp && next && v.phase === 'solder' && v.side === board.solderSide && !ironDown() && framing.view === 'close' && !framing.shows(next)) framing.set('close', next);
      wake();
    },
  });
  cleanup.push(() => verdict.destroy());
  /** The card of a joint that is not good has no time limit. It goes away when the player works on another joint. */
  function leaveCard(id: string | null): void {
    if (id && verdict.joint && verdict.joint !== id && verdict.grade !== 'good') verdict.hide();
  }
  /** Tell the card what the player can do now. */
  function updateVerdict(): void {
    const v = view(), id = verdict.joint;
    if (id) verdict.update({ long: project.tools.includes('cutters') && !!v.untrimmed?.includes(id), next: !!v.progress?.next && v.progress.next !== id, main: mainAction(v)?.kind });
  }
  /** Move the view when the card covers its joint, a neighbour of it, or a bridge that it names. */
  function clearCard(): void {
    const id = verdict.joint, w = view().world, at = padPoint(id);
    if (!id || !w || !at) return;
    const joined = w.bridges.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    const pad = board.pads.find((p) => p.id === id)!;
    const near = board.pads.filter((p) => p.id === id || joined.includes(p.id) || (p.slot === pad.slot && Math.hypot(p.x - pad.x, p.z - pad.z) < 3));
    const top = verdict.card.getBoundingClientRect().top - shell.canvas.getBoundingClientRect().top;
    framing.clear(near.map((p) => padPoint(p.id)!), top - 1.3 * framing.scale);
  }
  function nextJoint(): void {
    const v = view(), id = v.progress?.next;
    if (v.phase !== 'solder') return;
    if (!id) return notify('No joint waits for solder.');
    if (ironDown()) return notify('Lift the iron before you go to the next joint.');
    toBoard();
    verdict.hide();
    dispatch({ type: 'select', joint: id });
    // The pointer stands at the old joint. The selection counts until the pointer moves again.
    if (v.side === board.solderSide) framing.set('close', padPoint(id));
    wake();
  }
  /** The player came back from the result page to repair a joint. */
  let reopened = false;
  /** After a failed test or a result with fewer stars, a joint that is not good shows its result card again, with its "Try again" button. */
  function review(id: string): void {
    const v = view(), w = v.world, j = w?.joints[id], pad = board.pads.find((p) => p.id === id);
    if (feedback.quiet || v.phase !== 'solder' || (!v.repair && !reopened) || v.removing || !w || !pad || j?.phase !== 'solid' || w.iron.where === 'down') return;
    const report = w.report(id);
    if (shownGrade(report).grade === 'good') { if (verdict.joint !== id) verdict.hide(); return; }
    if (verdict.joint && verdict.joint !== id) verdict.hide();
    feedback.say(verdict.show(pad, report, { stay: true }), 'verdict');
    updateVerdict();
    clearCard();
  }
  /** The joint that the failed test names, or null when the cause is not a joint. */
  function faultPad(v: SessionView): string | null {
    const w = v.world, refs = v.repair?.refs ?? [];
    if (!w || !refs.length || !faultInJoint(v)) return null;
    const bad = (id: string) => w.joints[id]?.phase === 'solid' && shownGrade(w.report(id)).grade !== 'good';
    return refs.find((r) => w.joints[r] && bad(r)) ?? board.pads.find((p) => refs.includes(p.slot) && bad(p.id))?.id ?? null;
  }

  let markKey = '', known = new Map<string, JointMark>();
  /** Joints that are not good, from the result cards that the player saw. The others are for the inspection to ask. */
  function jointMarks(): Map<string, JointMark> {
    const v = view(), w = v.world, r = (n: number) => Math.round(n * 20);
    const ids = w && v.phase === 'solder' ? (v.seen ?? []).filter((id) => w.joints[id]?.phase === 'solid') : [];
    const key = JSON.stringify([w?.bridges.map((b) => [b.a, b.b]), ids.map((id) => { const j = w!.joints[id]; return [id, r(j.solder), r(j.wetPad), r(j.wetLead), r(j.burnt), j.lifted, j.disturbed]; })]);
    if (key === markKey) return known;
    markKey = key;
    known = new Map(ids.map((id) => [id, shownGrade(w!.report(id)).grade] as const).filter(([, g]) => g !== 'good') as [string, JointMark][]);
    return known;
  }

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
  const checkView = viewButton(() => checkDirection()), checkBtn = checkView.n;
  checkView.name('Check direction', 'Check');
  const viewBtns = el('div', { class: 'sba-view', role: 'group', 'aria-label': 'View' }, zoomBtn, flipBtn, checkBtn);
  shell.left.append(viewBtns);
  const count = el('p', { class: 'sba-count', hidden: true });
  shellEl.append(count);

  // --------------------------------------------------------------- camera

  /** Joint in the middle of the close view: the one that the player works on. */
  function workPoint(v: SessionView): Pt {
    const w = v.world;
    const joint = w?.iron.where === 'down' ? w.iron.joint : v.selection.joint;
    const open = board.pads.find((p) => w?.joints[p.id].hasLead && w.joints[p.id].solder <= 0);
    // After a failed test, the place that the symptom names comes first.
    const fault = v.repair && !joint ? board.pads.find((p) => v.repair!.refs.includes(p.id)) ?? board.pads.find((p) => v.repair!.refs.includes(p.slot)) : undefined;
    // Without a choice of the player, the view shows the joint that "Next joint" offers.
    return padPoint(joint) ?? padPoint(fault?.id) ?? padPoint(v.progress?.next) ?? padPoint((open ?? board.pads[0]).id)!;
  }
  /** Places on the board that the symptom of the last test names. */
  const faultSlots = (v: SessionView): string[] => {
    const refs = v.repair?.refs ?? [];
    return board.slots.filter((s) => refs.includes(s.ref) || s.pads.some((id) => refs.includes(id))).map((s) => s.ref);
  };
  function zoom(to: 'board' | 'close', at?: Pt): void {
    const v = view();
    if (v.phase === 'place') return zoomPlace(to, at);
    if (v.phase === 'inspect') {
      const p = to === 'close' ? padPoint(v.selection.joint) : null;
      if (to === 'board' || p) framing.set(p ? 'inspect' : 'board', p);
      return wake();
    }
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
  /** Part whose direction the view from above shows. The prompt then gives the rule for this part. */
  let checking: string | null = null;
  /** The part that the player asked for with the button. */
  let asked: string | null = null;
  /** The last part that the player put in or turned. */
  let touched: string | null = null;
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
    const part = !wide && v.side === 'top' && looked.length === 1 && looked[0] === checking ? board.slots.find((s) => s.ref === checking) : undefined;
    framing.set('board', null, !wide && v.side === 'top' && looked.length ? areaOf(looked) : null, part ?? null);
    wake();
  }
  const hasDirection = (v: SessionView, ref: string | null): ref is string => {
    const part = ref && v.placed[ref] ? getPart(v.placed[ref].partId) : null;
    return !!part && (!!part.polarized || part.kind === 'socket') && !!board.slots.find((s) => s.ref === ref)?.polarized;
  };
  /** Look at a part from above, so that the player can compare its marks with the outline. */
  function lookDown(ref: string): void {
    wide = false;
    asked = null;
    checking = ref;
    lookAt([ref]);
  }
  /** The part that the place step is about: the last part that the player put in or turned. Another press goes to the next part with a direction. */
  function checkDirection(): void {
    const v = view(), all = board.slots.filter((s) => hasDirection(v, s.ref)).map((s) => s.ref);
    if (!all.length) return;
    if (v.side !== 'top') dispatch({ type: 'flip' });
    const shown = framing.near && checking && checking === asked ? all.indexOf(checking) : -1;
    lookDown(shown >= 0 ? all[(shown + 1) % all.length] : [focusPart(v), looked.length === 1 ? looked[0] : null, touched].find((ref) => hasDirection(v, ref ?? null)) ?? all[0]);
    asked = checking;
  }
  function zoomPlace(to: 'board' | 'close', at?: Pt): void {
    wide = to === 'board';
    checking = null;
    const near = at && [...board.slots].sort((a, b) => slotDistance(board, a, at) - slotDistance(board, b, at))[0];
    lookAt(near ? [near.ref] : looked.length ? looked : [board.slots[0].ref]);
  }
  /** The player picked a part: show the places where it fits. */
  function pickPart(id: string | null): void {
    picked = id;
    if (id) { checking = null; lookAt(openFor(id)); }
    wake();
  }

  /** Parts that the place step is about when it opens: the one that the session names, the ones of a failed test, a damaged one, or a chip for its socket. */
  function placeFocus(v: SessionView): string[] {
    const act = mainAction(v), named = act && ['turn', 'remove', 'replace', 'plug'].includes(act.kind) ? act.ref : null;
    if (named) return [named];
    if (v.repair) return faultSlots(v);
    const one = v.removing?.ref ?? damaged(v)[0] ?? v.plug?.ref;
    return one ? [one] : [];
  }

  /** Set the camera for the phase. */
  function frameView(): void {
    const v = view();
    const right = v.side === board.solderSide;
    framing.include([]);
    if (turnShow && v.phase === 'solder' && v.side === 'top') {
      framing.set('board', null, areaOf([turnShow.ref]), board.slots.find((s) => s.ref === turnShow!.ref) ?? null);
      return;
    }
    switch (v.phase) {
      case 'brief': case 'shop': framing.set('bench', null); break;
      case 'solder': framing.set(right ? 'close' : 'board', right ? workPoint(v) : null); break;
      case 'inspect': {
        const p = padPoint(v.selection.joint);
        framing.set(p && right ? 'inspect' : 'board', p && right ? p : null);
        break;
      }
      case 'test': case 'done': if (v.side === 'top') framing.include(scene.loadPoints(v)); framing.set('board', null); break;
      default: {
        // The socket that waits for its chip, or the part that the failed test names.
        checking = null;
        wide = false;
        looked = placeFocus(v);
        if (v.side === 'top' && looked.length) lookAt([]); else framing.set('board', null);
      }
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
    if (v.phase === 'place' && (a.type === 'place' || a.type === 'turn' || a.type === 'unplace') && !refused) {
      wide = false;
      checking = a.type !== 'unplace' && hasDirection(v, a.ref) ? a.ref : null;
      if (a.type !== 'unplace') touched = a.ref;
      return lookAt([a.ref]);
    }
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
  /** A press on a control of the board in the test step, for example a switch, moves it. The place on the screen counts, because the part stands above the board. */
  function pressPart(x: number, y: number): boolean {
    const v = view();
    if (v.phase !== 'test' || v.side !== 'top') return false;
    const reach = input.kind === 'touch' ? 12 : 4;
    const hit = project.inputs?.find((i) => {
      const s = board.slots.find((q) => q.ref === i.ref);
      if (!s || !v.placed[i.ref]) return false;
      const b = slotBox(board, s);
      const at = [b.x0 - 1.8, b.x1 + 1.8].flatMap((px) => [b.z0 - 2.2, b.z1 + 2.2].flatMap((z) => [0, INPUT_H].map((h) => stage.project({ x: px, z }, h))));
      const xs = at.map((p) => p.x), ys = at.map((p) => p.y);
      return x > Math.min(...xs) - reach && x < Math.max(...xs) + reach && y > Math.min(...ys) - reach && y < Math.max(...ys) + reach;
    });
    if (!hit) return false;
    dispatch({ type: 'input', ref: hit.ref, value: v.inputs?.[hit.ref] ? 0 : 1 });
    return true;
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
  cleanup.push(() => panel?.destroy());
  function mountPanel(phase: Phase): void {
    if (phase === panelPhase) return;
    reopened = phase === 'solder' && panelPhase === 'done';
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
      case 'done': panel = createResult(root, dispatch, { onReplay: o.onReplay, onNext: o.next(), onLevels: o.onLevels }); break;
    }
    shell.setPanelOpen(!!panel);
    panel?.update(view());
    root.scrollTop = 0;
    // The keyboard goes on from the new panel, or from the board.
    (panel ? root : shell.canvas).focus({ preventScroll: true });
  }

  let inspected = false;
  /** Joint under the iron without braid, and the time of the contact. */
  let rested: { joint: string; at: number } | null = null;
  /** A bad tip can keep the joint too cold for the wire. No solder freezes then, so the card shows after the lift. */
  function showColdTip(): void {
    const w = view().world, from = rested;
    rested = null;
    if (!from || !w || feedback.quiet || view().phase !== 'solder' || w.time - from.at < COLD_TIP_S || w.joints[from.joint].phase !== 'none') return;
    const report = w.report(from.joint);
    if (report.defect !== 'no-solder' || !/^The tip was/.test(report.cause)) return;
    feedback.say(verdict.show(board.pads.find((p) => p.id === from.joint)!, report), 'verdict');
    updateVerdict();
    clearCard();
  }
  const offEvents = session.on((e) => {
    if (e.type === 'contact') {
      verdict.hide();
      dropAdvice();
      const { world } = view();
      rested = e.joint && world && !world.iron.onBraid && world.joints[e.joint].hasLead ? { joint: e.joint, at: world.time } : null;
    } else if (e.type === 'lift') showColdTip();
    else if (e.type === 'flux' || e.type === 'braid') leaveCard(e.joint);
    else if (e.type === 'snip') updateVerdict();
    // The tip is ready again, so the card about a joint with no solder is out of date.
    else if (e.type === 'tin') { if (verdict.joint && view().world?.joints[verdict.joint].phase === 'none') verdict.hide(); }
    else if (e.type === 'phase') {
      const v = view();
      input.forget();
      verdict.hide();
      dropAdvice();
      if (e.phase === 'done' && v.score) o.onFinish(v.score, v.habits);
      // The parts side is up after a test. Show the joints again.
      const again = e.phase === 'inspect' || (e.phase === 'solder' && inspected);
      if (again && v.side !== board.solderSide) pending.push({ type: 'flip' });
      // A chip goes into its socket on the parts side, and a wrong part shows there.
      if (e.phase === 'place' && v.side !== 'top' && placeFocus(v).length) pending.push({ type: 'flip' });
      if (e.phase === 'inspect') inspected = true;
      mountPanel(e.phase);
      hud.update(shownView());
      frameView();
      const fault = e.phase === 'solder' ? faultPad(v) : null;
      if (fault) later.push(() => { dispatch({ type: 'select', joint: fault }); if (view().side === board.solderSide) framing.set('close', padPoint(fault)); });
    } else if (e.type === 'flipped') {
      stage.setSide(e.side, still());
      input.cancel();
      frameView();
    } else if (e.type === 'battery') {
      framing.include(scene.loadPoints(view()));
    } else if (e.type === 'power' && e.on) {
      // The lights and the fan are on the parts side.
      const v = view();
      const liquid = Object.values(v.world?.joints ?? {}).some((j) => j.phase === 'liquid');
      if (v.side === 'bottom' && !liquid && e.result?.outputs.some((x) => x.kind !== 'text')) pending.push({ type: 'flip' });
    }
  });

  cleanup.push(offEvents);

  // ----------------------------------------------------------------- loop

  const heatOn = (v: SessionView) => project.help.heatView === 'live' && settings.heatView && v.phase === 'solder';

  type Advice = SessionView['coach'];
  /** Advice of the session that the result card hides, and the time that it can still show after the card, s. */
  let waiting: Advice = null, waitLeft = 0;
  /** Advice that is out of date for the player, although the session still sends it. */
  let dropped: Advice = null;
  function dropAdvice(): void { waiting = null; dropped = null; }
  /** The advice bubble and the card use the same room. Advice that arrives behind the card shows after it. */
  function advice(): Advice {
    const { coach } = view();
    if (coach && coach.id === dropped?.id) return null;
    if (verdict.joint) {
      // The card itself says why the joint is not good.
      if (coach && project.coach.find((c) => c.id === coach.id)?.when === 'first-bad-joint') dropped = coach;
      else if (coach) { waiting = coach; waitLeft = ADVICE_S; }
      return null;
    }
    if (coach) { if (coach.id !== waiting?.id) waiting = null; return coach; }
    return waitLeft > 0 ? waiting : null;
  }
  /** Time passes for the player and not for the bench. */
  function tickCard(dt: number): void {
    if (!verdict.joint && waiting && (waitLeft -= dt) <= 0) waiting = null;
    verdict.tick(dt);
  }

  /** The view for the HUD. The prompt of the session does not know the camera and the kind of input. */
  function shownView(): SessionView {
    const card = project.help.freeRetry && verdict.joint && verdict.grade !== 'good' ? verdict.joint : null;
    const v: SessionView = { ...view(), coach: advice(), card }, solder = v.phase === 'solder' && v.side === board.solderSide;
    if (away && liftedAway) return { ...v, prompt: AWAY_TEXT };
    if (solder && input.dragging) {
      return { ...v, prompt: v.hand === 'iron' ? 'The tip rests at the mark when you lift your finger.' : 'The tool works above your finger. Lift your finger to use it.' };
    }
    if (solder && framing.view === 'board' && input.mode === 'pointer' && !ironDown() && v.tool !== 'meter') {
      // The care of the tip and the buttons of the bar do not need a joint.
      const act = promptedAct(v, { far: true });
      const named = !!mainAction(v) && !!nextStep(v).main?.ready;
      return act === 'wipe' || act === 'tin' || named ? v : { ...v, prompt: 'Choose a joint to move closer to it.' };
    }
    if (turnShow) return { ...v, mainAction: 'rest', prompt: `${turnShow.ref} ${turnShow.done ? 'is turned by 180 degrees.' : 'turns by 180 degrees now.'}` };
    if (v.phase === 'place' && v.side === 'top') {
      if (picked && !checking && openFor(picked).length) return { ...v, focusPart: null, prompt: 'Choose a place on the board.' };
      if (checking && hasDirection(v, checking)) {
        const rule = directionCheck(checking, getPart(v.placed[checking].partId));
        // The rule stays until the board is flipped or the player picks the next part.
        return { ...v, focusPart: checking, prompt: v.prompt.includes(rule) ? v.prompt : `Check the direction of ${checking}. ${rule}` };
      }
    }
    return v;
  }
  function toolAim(v: SessionView): Pt | null {
    if (v.phase !== 'solder' && !(v.phase === 'test' && v.tool === 'meter')) return null;
    if (v.phase === 'solder' && v.side !== board.solderSide) return null;
    // The meter works only with the power off, and the probe would hide the part that the player looks at.
    if (v.phase === 'test' && (v.power.on || v.power.battery)) return null;
    if (v.aim) return v.aim;
    return input.mode === 'keys' && v.tool !== 'solder' ? padPoint(v.selection.joint) : null;
  }

  function updateUi(): void {
    const v = shownView();
    hud.update(v);
    panel?.update(v);
    const right = v.side === board.solderSide, down = v.phase === 'solder' && ironDown();
    // While the iron is on the board, both buttons can only refuse, and a finger needs the room.
    const canZoom = !down && ((v.phase === 'solder' && right) || (v.phase === 'place' && v.side === 'top')
      || (v.phase === 'inspect' && right && (framing.near || !!v.selection.joint)));
    const canFlip = !down && (v.phase === 'solder' || v.phase === 'test');
    setHidden(zoomBtn, !canZoom);
    setHidden(flipBtn, !canFlip);
    const canCheck = v.phase === 'place' && board.slots.some((s) => hasDirection(v, s.ref));
    setHidden(checkBtn, !canCheck);
    setHidden(viewBtns, !canZoom && !canFlip && !canCheck);
    updateVerdict();
    // A repair board has its solder from the start, so there is nothing to count.
    const n = v.phase === 'solder' && right && v.tool !== 'meter' && !project.preset && !(down && shell.compact) ? v.progress : undefined;
    setHidden(count, !n?.total);
    if (n?.total) {
      const redo = [...jointMarks().values()].filter((m) => m === 'rework').length;
      setText(count, `${n.done < n.total ? `Joint ${n.done + 1} of ${n.total}` : `All ${n.total} joints have solder`}${redo ? `, ${redo} to rework` : ''}`);
    }
    stage.setDim(scene.glow && (v.power.on || !!v.power.battery) && (v.phase === 'test' || v.phase === 'done') ? DIM[isDark() ? 'dark' : 'light'] : 0);
    if (framing.near) zoomView.name('Whole board', 'Board'); else zoomView.name('Close view', 'Closer');
    const text = inputHint(v, input.kind, { far: v.phase === 'solder' && right && !framing.near && v.tool !== 'meter' });
    setText(hint, text);
    // A short message stands in place of the prompt.
    setHidden(hint, !text || !!hint.closest('[data-notice]'));
    goOn();
    keepFocus();
    framing.measure();
    if (!count.hidden) {
      const at = `translate(${Math.round(framing.free.x + 10)}px, ${Math.round(framing.free.y + 8)}px)`;
      if (count.style.transform !== at) count.style.transform = at;
    }
  }

  /** A key pressed a button of the solder step. When its action is done, the focus goes on. `prompt`: wait while the prompt is this one. */
  let moveOn: { prompt: string | null } | null = null;
  /** The focus goes to the control that the prompt names, or to the board, so that a second Enter does the next step and nothing else. */
  function goOn(): void {
    const v = shownView();
    if (!moveOn || v.prompt === moveOn.prompt) return;
    moveOn = null;
    if (v.phase !== 'solder' || paused()) return;
    const act = promptedAct(v, { far: !framing.near });
    const care = act === 'wipe' ? 'W' : act === 'tin' ? 'T' : null;
    // A button that leaves the step does not take the focus, because the next Enter can come at once.
    const leaves = nextStep(v).main?.action.type === 'phase';
    const next = care ? shellEl.querySelector<HTMLElement>(`.sb-act[aria-keyshortcuts="${care}"]`) : leaves ? null : shellEl.querySelector<HTMLElement>('.sb-main.main');
    if (next && isShown(next)) next.focus({ preventScroll: true }); else toBoard();
  }
  const ONE_SHOT = '.sb-act, .sb-tool, .sb-main, .sb-extra, .sba-view-btn, .sba-verdict-btn';
  const onKeyPress = (e: MouseEvent) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (e.detail > 0 || view().phase !== 'solder' || !b?.matches(ONE_SHOT) || b.getAttribute('aria-disabled') === 'true') return;
    // The tip is in the wool or takes solder for a moment.
    moveOn = { prompt: b.matches('.sb-act:not(.sb-act-lift)') ? view().prompt : null };
    wake();
  };
  shellEl.addEventListener('click', onKeyPress);
  cleanup.push(() => shellEl.removeEventListener('click', onKeyPress));

  /** Last control of the game that had the focus. */
  let focused: HTMLElement | null = null;
  const onFocus = (e: FocusEvent) => { focused = e.target as HTMLElement; };
  shellEl.addEventListener('focusin', onFocus);
  cleanup.push(() => shellEl.removeEventListener('focusin', onFocus));
  /** When the control with the focus goes away, the focus goes to the board and not to the page. */
  function keepFocus(): void {
    const on = document.activeElement as HTMLElement | null;
    if (!focused || (on && on !== document.body && on !== focused) || paused()) return;
    if (isShown(focused)) return;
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
  cleanup.push(() => cancelAnimationFrame(raf));
  function tick(t: number): void {
    raf = 0;
    if (destroyed || document.hidden || lost) return;
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    now += dt;
    const stopped = paused() || away;
    if (stopped && !wasStopped) { input.cancel(); feedback.hush(); }
    wasStopped = stopped;
    if (realtime && !stopped) { session.step(settings.slow ? dt / 2 : dt); tickCard(dt); }
    if (pending.length) { const list = pending; pending = []; list.forEach((a) => session.dispatch(a)); }
    const v = view();
    updateGhost(v);
    updateUi();
    // Messages, sounds and the feed time wait with the clock.
    if (!stopped) feedback.tick(dt);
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
    queueMicrotask(() => { if (!destroyed) markers.update(view(), { keys: input.mode === 'keys', heat: heatOn(v), touch: input.kind === 'touch', slots: slotMarks, marks: jointMarks(), dragging: input.dragging, feed: promptedAct(view(), { far: false }) === 'feed' }); });
  });

  cleanup.push(offFrame);

  const input = createInput({
    canvas: shell.canvas, panel: shell.panel, shell: shellEl, stage, framing, session, dispatch, zoom, placeAt, pressPart, notify,
    onInput(gesture) { if (gesture) sfx.unlock(); wake(); },
    verdict: () => verdict.act(),
    next: nextJoint,
    finished(id) {
      const v = view(), w = v.world;
      return !!w && !!v.seen?.includes(id) && !v.removing && w.joints[id].phase === 'solid' && w.report(id).defects.every((d) => d === 'untrimmed');
    },
    blocked: () => lost || paused(),
    turning: () => stage.turning,
    // The clock stops only when the iron was down. Else there is nothing that the player can lose.
    interrupted: () => { if (ironDown()) goAway(); },
  });
  cleanup.push(() => input.destroy());

  // --------------------------------------------------------------- window

  /** Add a listener that goes away with the game. */
  function listen(target: EventTarget, type: string, fn: (e: any) => void, capture = false): void {
    target.addEventListener(type, fn, capture);
    cleanup.push(() => target.removeEventListener(type, fn, capture));
  }
  /** The player cannot control the iron now. Stop the wire first, then lift the iron, so that the joint stays clean. */
  function goAway(): void {
    const down = ironDown();
    input.cancel();
    if (down) { dispatch({ type: 'lift' }); liftedAway = true; notify(AWAY_TEXT); }
    away = true;
    feedback.hush();
  }
  function comeBack(): void {
    if (!away) return;
    away = false;
    if (liftedAway) notify(BACK_TEXT);
    liftedAway = false;
    wake();
  }
  const onVisible = () => {
    if (document.hidden) {
      goAway();
      stage.setContinuous(false);
      cancelAnimationFrame(raf);
      raf = 0;
      sfx.setMuted(true);
    } else {
      sfx.setMuted(!settings.sound);
      if (document.hasFocus()) comeBack();
      wake();
    }
  };
  // A real modal window, so that the keyboard cannot reach the controls behind it.
  const lostCard = el('dialog', { class: 'sb-modal sba-lost', 'aria-label': 'The 3D view stopped' },
    el('div', { class: 'sba-cover-card', role: 'alert' },
      el('h2', {}, 'The 3D view stopped'),
      el('p', {}, 'The browser took the graphics memory away. Reload the page to go on. Finished projects are saved, but this board is not.'),
      el('button', { type: 'button', class: 'btn main', onclick: () => location.reload() }, 'Reload the page')));
  shellEl.append(lostCard);
  const showLost = () => {
    if (lostCard.open) return;
    lostCard.showModal();
    lostCard.querySelector('button')!.focus();
  };
  // Escape does not close it. Some browsers close it at the second Escape without a question.
  listen(lostCard, 'cancel', (e: Event) => e.preventDefault());
  listen(lostCard, 'close', () => { if (lost && !destroyed) showLost(); });
  listen(shell.canvas, 'webglcontextlost', () => { goAway(); lost = true; showLost(); });
  listen(shell.canvas, 'webglcontextrestored', () => {
    lost = false;
    lostCard.close();
    // The browser gives the focus back to the last control. When that one is not there any more, the board gets it.
    const on = document.activeElement as HTMLElement | null;
    if (!paused() && !(on && shellEl.contains(on) && isShown(on))) shell.canvas.focus({ preventScroll: true });
    if (document.hasFocus()) comeBack();
    wake();
  });
  // Touches on a button while another finger is on the canvas do not make a click. The Lift button must work then, and at once.
  let endSwallow = () => {};
  listen(shellEl, 'pointerdown', (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || e.isPrimary) return;
    const b = (e.target as Element).closest<HTMLElement>('.sb-act-lift');
    if (!b) return;
    endSwallow();
    b.click();
    // Some browsers send a click later. Only one of the two may count.
    const swallow = (c: Event) => { if (c.isTrusted) { c.stopImmediatePropagation(); c.preventDefault(); } };
    b.addEventListener('click', swallow, true);
    const timer = setTimeout(() => endSwallow(), 500);
    endSwallow = () => { clearTimeout(timer); b.removeEventListener('click', swallow, true); };
  });
  cleanup.push(() => endSwallow());
  const theme = new MutationObserver(() => stage.setTheme(isDark()));
  cleanup.push(() => theme.disconnect());
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  listen(matchMedia('(prefers-color-scheme: dark)'), 'change', () => stage.setTheme(isDark()));
  const sizes = new ResizeObserver(() => { framing.measure(); wake(); });
  cleanup.push(() => sizes.disconnect());
  sizes.observe(shell.canvas);
  sizes.observe(shell.panel);

  listen(document, 'visibilitychange', onVisible);
  listen(window, 'blur', goAway);
  listen(window, 'focus', comeBack);
  // Before the handlers of the board, so that the input that ends the pause also counts.
  listen(window, 'pointerdown', comeBack, true);
  listen(window, 'keydown', comeBack, true);

  // ---------------------------------------------------------------- start

  sfx.setMuted(!settings.sound);
  // A failed start must also stop the loop.
  cleanup.push(() => { destroyed = true; });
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
      tickCard(seconds);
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
      release(cleanup);
      return left;
    },
  };
}
