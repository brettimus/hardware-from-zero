/**
 * Mouse, touch and keyboard. Turns them into session actions.
 *
 * Mouse: move = aim, left button = press and release, right button = lift.
 * Touch: the finger aims TOUCH_OFFSET pixels above itself, so that the tool stays visible. A touch that starts
 *   on a pad, when no pad is at the offset point, aims at the finger itself. While the wire is in hand, a touch
 *   feeds until the finger goes up. For every other tool the finger first aims, and the tool acts when it goes up.
 *   Two fingers move the view and zoom.
 * Keyboard: see KEYS. The first key after the pointer removes the aim point, because the aim has priority over
 *   the keyboard selection in the session.
 */
import type { Action, ISession, PadDef, Pt, SessionView, ToolId } from '../contract';
import type { Stage } from '../render/api';
import { padDistance } from '../sim/geometry';
import type { Framing } from './framing';

/** Distance between the finger and the point that it aims at, px. */
export const TOUCH_OFFSET = 60;
/** True: with touch, a tool that acts once acts when the finger goes up. False: it acts as soon as the finger goes down. */
const ACT_ON_RELEASE = true;
/** A pad counts as touched when its edge is this near, mm. */
const NEAR_PAD = 0.7;
/** After this time a finger that covers its target moves the tool above itself, ms. */
const REVEAL_MS = 220;
/** Part of the free area at each edge where the mouse moves the close view. */
const EDGE = 0.1;
/** Speed of that move, px per second. */
const EDGE_SPEED = 420;

export const TOOL_ORDER: ToolId[] = ['solder', 'flux', 'braid', 'cutters', 'meter'];

/** Rows for the help window. */
export const KEYS: [key: string, does: string][] = [
  ['Arrows', 'Select the next joint in that direction'],
  ['[ and ]', 'Select the joint before or after this one'],
  ['A, S, D', 'Rest the tip on the pad, on both, or on the lead'],
  ['Enter', 'Rest the iron, or use the tool in your hand'],
  ['F', 'Hold to feed solder'],
  ['G', 'Feed the joint or the tip'],
  ['Space', 'Lift the iron'],
  ['W', 'Wipe the tip'],
  ['T', 'Tin the tip'],
  ['\u2212 and +', 'Lower or raise the temperature'],
  ['1 to 5', 'Take a tool in your other hand'],
  ['Z', 'Zoom in or out'],
  ['B', 'Flip the board'],
  ['I', 'Inspect the joints'],
  ['Mouse', 'Left button: rest the iron, or hold to feed. Right button: lift. Wheel: zoom.'],
];

export interface InputHost {
  canvas: HTMLCanvasElement;
  panel: HTMLElement;
  stage: Stage;
  framing: Framing;
  session: ISession;
  dispatch(a: Action): void;
  /** Change between the board view and the close view. Without a point, the view stays at its focus. */
  zoom(to: 'board' | 'close', at?: Pt): void;
  /** The player pressed on the board in the place phase. */
  placeAt(p: Pt): void;
  notify(text: string): void;
  /** Any input: wakes the loop and unlocks the sound. */
  onInput(gesture: boolean): void;
  /** True while a window is open or the game is paused. */
  blocked(): boolean;
}

export interface Input {
  /** Last kind of input. */
  readonly mode: 'pointer' | 'keys';
  /** Board point under the pointer, or null. */
  readonly hover: Pt | null;
  /** Aim again at the last pointer place. Call it on each frame, because the camera can move under the pointer. */
  refresh(dt: number): void;
  /** Stop feeding and forget any press, for example when the window loses the focus. */
  cancel(): void;
  /** Forget the pointer place, for example after a change of phase. */
  forget(): void;
  destroy(): void;
}

const isFormControl = (n: Element | null) => !!n?.closest('input, select, textarea, [contenteditable]:not([contenteditable="false"])');
const isPressable = (n: Element | null) => !!n?.closest('button, a[href], summary, [role="button"], [role="slider"]');

export function createInput(host: InputHost): Input {
  const { canvas, stage, framing, session, dispatch } = host;
  const { board } = session.view().project;
  let mode: 'pointer' | 'keys' = 'pointer';
  /** Last pointer place in client pixels, or null when no pointer is over the canvas. */
  let at: { x: number; y: number } | null = null;
  let hover: Pt | null = null;
  let mouseDown = false;
  let mouseType = true;

  interface Touch { id: number; x: number; y: number; since: number; x0: number; y0: number; lift: number; direct: boolean; act: 'feed' | 'tap' | 'zoom' | 'none'; }
  let touch: Touch | null = null;
  const fingers = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; x: number; y: number } | null = null;

  const view = () => session.view();
  const ironDown = (v: SessionView) => v.world?.iron.where === 'down';
  const ready = (v: SessionView) => v.phase === 'solder' && v.side === board.solderSide;
  const mustZoom = (v: SessionView) => ready(v) && framing.view === 'board' && !ironDown(v) && v.tool !== 'meter';

  function setAim(p: Pt | null): void {
    hover = p;
    const v = view();
    if (v.phase === 'place') return;
    const a = v.aim;
    if (a === p || (a && p && Math.abs(a.x - p.x) < 1e-4 && Math.abs(a.z - p.z) < 1e-4)) return;
    dispatch({ type: 'aim', p });
  }
  function aimAt(x: number, y: number): void {
    mode = 'pointer';
    at = { x, y };
    setAim(stage.pick(x, y));
  }

  // ------------------------------------------------------------------ mouse

  function mousePress(): void {
    const v = view();
    if (v.phase === 'place') { if (hover) host.placeAt(hover); return; }
    if (mustZoom(v)) { if (hover) host.zoom('close', hover); return; }
    dispatch({ type: 'press' });
  }

  // ------------------------------------------------------------------ touch

  const touchPoint = (t: Touch) => ({ x: t.x, y: t.y - t.lift });
  const nearPad = (p: Pt | null, only?: string | null): PadDef | null => {
    if (!p) return null;
    let best: PadDef | null = null, bestD = NEAR_PAD;
    for (const pad of board.pads) {
      if (only && pad.id !== only) continue;
      const d = padDistance(pad, p);
      if (d < bestD) { best = pad; bestD = d; }
    }
    return best;
  };

  function touchDown(e: PointerEvent): void {
    const v = view();
    const t: Touch = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, since: performance.now(), lift: 0, direct: true, act: 'tap' };
    touch = t;
    if (v.phase === 'solder' && ready(v) && !mustZoom(v)) {
      const work = ironDown(v) ? v.world!.iron.joint : null;
      const above = stage.pick(t.x, t.y - TOUCH_OFFSET), under = stage.pick(t.x, t.y);
      t.direct = nearPad(above, work) ? false : !!nearPad(under, work);
      t.lift = t.direct ? 0 : TOUCH_OFFSET;
      if (ironDown(v) && v.tool === 'solder') t.act = 'feed';
    } else if (mustZoom(v)) t.act = 'zoom';
    const p = touchPoint(t);
    aimAt(p.x, p.y);
    if (t.act === 'feed') {
      // A finger on the joint hides the wire, so the wire goes to the usual feed point of that joint.
      if (t.direct && v.world?.iron.joint) setAim(session.feedPoint(v.world.iron.joint));
      dispatch({ type: 'press' });
    } else if (!ACT_ON_RELEASE && t.act === 'tap') { mousePress(); dispatch({ type: 'release' }); t.act = 'none'; }
  }
  function touchMove(t: Touch): void {
    if (t.act === 'feed' && t.direct && Math.hypot(t.x - t.x0, t.y - t.y0) < 14) return;
    const p = touchPoint(t);
    aimAt(p.x, p.y);
  }
  function touchUp(t: Touch): void {
    touch = null;
    if (t.act === 'feed') dispatch({ type: 'release' });
    else if (t.act === 'zoom' || t.act === 'tap') { mousePress(); dispatch({ type: 'release' }); }
    at = null;
    // Without a finger there is no aim point. The iron waits where it is.
    setAim(null);
  }
  function dropTouch(): void {
    if (!touch) return;
    if (touch.act === 'feed') dispatch({ type: 'release' });
    touch = null;
    at = null;
    setAim(null);
  }

  function pinchState() {
    const [a, b] = [...fingers.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  function pinchMove(): void {
    if (!pinch || fingers.size < 2) return;
    const v = view(), n = pinchState();
    if (v.phase !== 'solder' || ironDown(v)) return;
    const k = n.d / pinch.d;
    if (k > 1.18 && framing.view === 'board') { host.zoom('close', stage.pick(n.x, n.y) ?? undefined); pinch = n; }
    else if (k < 0.8 && framing.view === 'close') { host.zoom('board'); pinch = n; }
    else if (framing.view === 'close') { framing.pan(pinch.x - n.x, pinch.y - n.y); pinch = { d: pinch.d, x: n.x, y: n.y }; }
  }

  // ----------------------------------------------------------------- events

  const lift = () => dispatch({ type: 'lift' });

  function onDown(e: PointerEvent): void {
    if (host.blocked()) return;
    host.onInput(true);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* The pointer is gone already. */ }
    if (e.pointerType === 'touch') {
      mouseType = false;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) touchDown(e);
      else { dropTouch(); if (fingers.size === 2) pinch = pinchState(); }
      return;
    }
    mouseType = true;
    aimAt(e.clientX, e.clientY);
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) return lift();
    if (e.button === 0) { mouseDown = true; mousePress(); }
  }
  function onMove(e: PointerEvent): void {
    if (host.blocked()) return;
    host.onInput(false);
    if (e.pointerType === 'touch') {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      f.x = e.clientX; f.y = e.clientY;
      if (pinch) return pinchMove();
      if (touch?.id === e.pointerId) { touch.x = f.x; touch.y = f.y; touchMove(touch); }
      return;
    }
    mouseType = true;
    aimAt(e.clientX, e.clientY);
    // A second mouse button does not send pointerdown while the first one is down.
    if (e.button === 2 && e.buttons & 2) lift();
    if (mouseDown && !(e.buttons & 1)) { mouseDown = false; dispatch({ type: 'release' }); }
    if (!mouseDown && e.button === 0 && e.buttons & 1) { mouseDown = true; mousePress(); }
  }
  function onUp(e: PointerEvent): void {
    host.onInput(e.type === 'pointerup');
    if (e.pointerType === 'touch') {
      const known = fingers.delete(e.pointerId);
      if (!known) return;
      if (pinch) { if (fingers.size === 0) pinch = null; return; }
      if (touch?.id !== e.pointerId) return;
      if (e.type === 'pointercancel') return dropTouch();
      touch.x = e.clientX; touch.y = e.clientY;
      if (touch.act !== 'feed') touchMove(touch);
      return touchUp(touch);
    }
    if (mouseDown && (e.type === 'pointercancel' || !(e.buttons & 1))) { mouseDown = false; dispatch({ type: 'release' }); }
  }
  function onLeave(e: PointerEvent): void {
    // The iron and the tool stay where they are when the mouse goes to a button.
    if (e.pointerType !== 'touch' && !mouseDown) { at = null; hover = null; }
  }
  let wheel = 0, wheelAt = 0;
  function onWheel(e: WheelEvent): void {
    e.preventDefault();
    if (host.blocked()) return;
    host.onInput(false);
    const v = view();
    if (v.phase !== 'solder' || ironDown(v)) return;
    if (e.timeStamp - wheelAt > 250) wheel = 0;
    wheelAt = e.timeStamp;
    wheel += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    if (wheel < -40 && framing.view === 'board') { wheel = 0; host.zoom('close', stage.pick(e.clientX, e.clientY) ?? undefined); }
    if (wheel > 40 && framing.view === 'close') { wheel = 0; host.zoom('board'); }
  }
  const stop = (e: Event) => e.preventDefault();

  // --------------------------------------------------------------- keyboard

  /** Joints that a key can select in this phase. */
  function choices(v: SessionView): PadDef[] {
    return v.phase === 'solder' || v.phase === 'inspect' ? board.pads.filter((p) => !v.world || v.world.joints[p.id].hasLead) : board.pads;
  }
  function firstJoint(v: SessionView): PadDef | undefined {
    const all = choices(v);
    return v.phase === 'solder' ? all.find((p) => v.world!.joints[p.id].solder <= 0) ?? all[0] : all[0];
  }
  function selectToward(dx: number, dy: number): void {
    const v = view();
    const from = board.pads.find((p) => p.id === v.selection.joint);
    if (!from) { const first = firstJoint(v); if (first) dispatch({ type: 'select', joint: first.id }); return; }
    const a = stage.project(from);
    let best: PadDef | null = null, bestS = Infinity;
    for (const p of choices(v)) {
      if (p === from) continue;
      const b = stage.project(p), x = b.x - a.x, y = b.y - a.y;
      const along = x * dx + y * dy, across = Math.abs(x * dy - y * dx);
      if (along < 2 || across > along * 1.8) continue;
      const s = along + across * 2.2;
      if (s < bestS) { best = p; bestS = s; }
    }
    if (best) dispatch({ type: 'select', joint: best.id });
  }
  function selectNext(step: 1 | -1): void {
    const v = view(), all = choices(v);
    const i = all.findIndex((p) => p.id === v.selection.joint);
    const next = i < 0 ? firstJoint(v) : all[(i + step + all.length) % all.length];
    if (next) dispatch({ type: 'select', joint: next.id });
  }

  let feeding = false;
  const stopFeed = () => { if (feeding) { feeding = false; dispatch({ type: 'release' }); } };

  function onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || host.blocked()) return;
    const on = document.activeElement;
    if (isFormControl(on)) return;
    // Enter and Space belong to a button that has the focus.
    if ((e.key === 'Enter' || e.key === ' ') && isPressable(on)) return;
    const v = view();
    const inPanel = !!on && on !== host.panel && host.panel.contains(on);
    const pick = v.phase === 'solder' || v.phase === 'inspect' || v.phase === 'test';
    const solder = v.phase === 'solder';
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let run: (() => void) | null = null;
    let repeats = false;
    switch (key) {
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        if (!pick || inPanel) return;
        const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key]!;
        repeats = true;
        run = () => selectToward(dx, dy);
        break;
      }
      case '[': case ']': if (pick) { repeats = true; run = () => selectNext(key === ']' ? 1 : -1); } break;
      case 'a': if (solder) run = () => dispatch({ type: 'spot', spot: 'pad' }); break;
      case 's': if (solder) run = () => dispatch({ type: 'spot', spot: 'both' }); break;
      case 'd': if (solder) run = () => dispatch({ type: 'spot', spot: 'lead' }); break;
      case 'g': if (solder) run = () => {
        const target = v.selection.feedTarget === 'joint' ? 'tip' : 'joint';
        dispatch({ type: 'feed-target', target });
        host.notify(target === 'tip' ? 'F now feeds solder to the tip.' : 'F now feeds solder to the joint.');
      }; break;
      case 'Enter': if (solder || v.phase === 'test') run = () => {
        if (solder && v.tool === 'solder' && ironDown(v)) return host.notify('The iron is on the board. Hold F to feed solder, or press Space to lift.');
        if (!v.selection.joint && v.side === board.solderSide) selectNext(1);
        dispatch({ type: 'press' });
        dispatch({ type: 'release' });
      }; break;
      case 'f': if (solder) run = () => {
        if (v.tool !== 'solder') return host.notify('Take the solder first. Press 1.');
        if (!ironDown(v)) return host.notify('Rest the iron first. Press Enter.');
        feeding = true;
        dispatch({ type: 'press' });
      }; break;
      case ' ': if (solder) run = lift; else if (!inPanel) run = () => {}; break;
      case 'w': if (solder) run = () => dispatch({ type: 'wipe' }); break;
      case 't': if (solder) run = () => dispatch({ type: 'tin' }); break;
      case '-': case '_': case '=': case '+': if (solder && v.world) {
        repeats = true;
        const c = v.world.tip.setC + (key === '-' || key === '_' ? -10 : 10);
        run = () => { if (c >= 250 && c <= 450) dispatch({ type: 'temp', c }); };
      } break;
      case '1': case '2': case '3': case '4': case '5': if (solder || v.phase === 'test') run = () => dispatch({ type: 'tool', tool: TOOL_ORDER[+key - 1] }); break;
      case 'z': if (solder) run = () => host.zoom(framing.view === 'close' ? 'board' : 'close'); break;
      case 'b': if (v.phase === 'place' || solder || v.phase === 'test') run = () => dispatch({ type: 'flip' }); break;
      case 'i': if (solder) run = () => dispatch({ type: 'phase', phase: 'inspect' }); break;
    }
    if (!run) return;
    e.preventDefault();
    if (e.repeat && !repeats) return;
    host.onInput(true);
    if (mode !== 'keys') { mode = 'keys'; at = null; setAim(null); }
    run();
  }
  function onKeyUp(e: KeyboardEvent): void {
    if (e.key.toLowerCase() === 'f') stopFeed();
  }

  function cancel(): void {
    stopFeed();
    if (mouseDown) { mouseDown = false; dispatch({ type: 'release' }); }
    dropTouch();
    fingers.clear();
    pinch = null;
  }
  const onBlur = () => cancel();

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', stop);
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', onBlur);

  return {
    get mode() { return mode; },
    get hover() { return hover; },
    refresh(dt) {
      if (touch && touch.direct && touch.act === 'tap' && view().phase === 'solder' && performance.now() - touch.since > REVEAL_MS && touch.lift < TOUCH_OFFSET) {
        touch.lift = Math.min(TOUCH_OFFSET, touch.lift + Math.max(dt, 1 / 60) * 400);
        touchMove(touch);
      }
      if (mode !== 'pointer' || !at) return;
      const v = view();
      if (mouseType && !mouseDown && ready(v) && framing.view === 'close' && !ironDown(v) && !host.blocked()) {
        // At the edge of the free area the view moves with the pointer.
        const c = canvas.getBoundingClientRect(), f = framing.free;
        const x = (at.x - c.left - f.x) / f.w, y = (at.y - c.top - f.y) / f.h;
        const push = (k: number) => (k < 0 || k > 1 ? 0 : k < EDGE ? k / EDGE - 1 : k > 1 - EDGE ? (k - 1) / EDGE + 1 : 0);
        const px = push(x), py = push(y);
        if ((px || py) && hover) framing.pan(px * EDGE_SPEED * dt, py * EDGE_SPEED * dt);
      }
      if (!(touch?.act === 'feed' && touch.direct)) setAim(stage.pick(at.x, at.y));
    },
    cancel,
    forget() { at = null; hover = null; setAim(null); },
    destroy() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', stop);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('blur', onBlur);
    },
  };
}
