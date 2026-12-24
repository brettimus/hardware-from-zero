/**
 * Mouse, touch and keyboard. Turns them into session actions.
 *
 * Mouse: move = aim, left button = press and release, right button = lift.
 * Touch: a finger that stays near its first place acts there when it goes up, after any time. With the iron in hand, a touch
 *   on a pad goes to the usual place on that joint, because a finger cannot aim to a few pixels. A finger that moves far
 *   enough (see isDrag) aims: the aim point goes TOUCH_OFFSET pixels above the finger, and the tool acts there when the finger goes up.
 *   While the wire is in hand, a touch feeds until the finger goes up. Two fingers move the view and zoom.
 * Keyboard: see KEYS. The first key after the pointer removes the aim point, because the aim has priority over
 *   the keyboard selection in the session.
 */
import type { Action, ISession, PadDef, Pt, SessionView, ToolId } from '../contract';
import type { Stage } from '../render/api';
import { padDistance } from '../sim/geometry';
import type { Framing } from './framing';
import type { InputKind } from './words';

/** Distance between the finger and the point that it aims at, px. */
export const TOUCH_OFFSET = 60;
/** A touch becomes an aim drag when it moves more than this, px. A finger rolls by about 10 to 20 px in a normal tap. */
const DRAG_PX = 24;
/** A slow finger aims sooner: after this time in ms, this distance in px is enough. */
const SLOW_MS = 250, SLOW_PX = 10;
export const isDrag = (px: number, ms: number): boolean => px > DRAG_PX || (ms > SLOW_MS && px > SLOW_PX);
/** A tap counts as on a pad when the pad edge is this near, mm. */
const NEAR_PAD = 0.7;
/** A finger that is this near to the joint under the iron feeds that joint, mm. */
const FEED_REACH = 3;
/** Part of the free area at each edge where the aim point moves the close view, and the time that it must stay there, s. */
const EDGE = 0.08, EDGE_WAIT = 0.4;
/** Speed of that move, px per second. */
const EDGE_SPEED = 420;

export const TOOL_ORDER: ToolId[] = ['solder', 'flux', 'braid', 'cutters', 'meter'];

/** Rows for the help window. */
export const KEYS: [key: string, does: string][] = [
  ['Arrows', 'Select the next joint in that direction'],
  ['[ and ]', 'Select the joint before or after this one'],
  ['A, S, D', 'Rest the tip on the pad, on both, or on the lead (the metal leg of a part)'],
  ['Enter', 'Rest the iron, or use the tool in your hand'],
  ['F', 'Hold to feed solder'],
  ['G', 'Feed the joint or the tip'],
  ['Space', 'Lift the iron. This also works when a button has the focus.'],
  ['R', 'Try the last joint again, or show its details'],
  ['N', 'Go to the next joint that has no solder'],
  ['W', 'Wipe the tip'],
  ['T', 'Tin the tip'],
  ['\u2212 and +', 'Lower or raise the temperature'],
  ['1 to 5', 'Take a tool in your other hand'],
  ['Z', 'Zoom in or out'],
  ['B', 'Flip the board'],
  ['I', 'Inspect the joints'],
  ['Esc', 'Go back to the board from a button. On the board: show the whole board.'],
  ['Mouse', 'Left button: rest the iron, or hold to feed. Right button: lift. Wheel: zoom.'],
];

export interface InputHost {
  canvas: HTMLCanvasElement;
  panel: HTMLElement;
  /** The whole game area with its controls. */
  shell: HTMLElement;
  stage: Stage;
  framing: Framing;
  session: ISession;
  dispatch(a: Action): void;
  /** Change between the board view and the close view. Without a point, the view stays at its focus. */
  zoom(to: 'board' | 'close', at?: Pt): void;
  /** The player pressed on the board in the place phase. */
  placeAt(p: Pt): void;
  /** The player pressed at this place of the window in the test step. Returns true when a control of the board is there and moves. */
  pressPart(x: number, y: number): boolean;
  notify(text: string): void;
  /** Press the button of the result card. Returns false when there is none. */
  verdict(): boolean;
  /** Select the next joint that has no solder, and move the view to it. */
  next(): void;
  /** The player saw that this joint is good, and it needs no more work. */
  finished(joint: string): boolean;
  /** Any input: wakes the loop and unlocks the sound. */
  onInput(gesture: boolean): void;
  /** True while a window is open or the game is paused. */
  blocked(): boolean;
  /** True while the board turns over. The picture and the board points do not agree then. */
  turning(): boolean;
  /** The browser took the pointer away in the middle of a press. */
  interrupted(): void;
}

export interface Input {
  /** Last kind of input. */
  readonly mode: 'pointer' | 'keys';
  /** The same with mouse and touch apart, for the hints. */
  readonly kind: InputKind;
  /** True while a finger aims with the point above it. */
  readonly dragging: boolean;
  /** Board point under the pointer, or null. */
  readonly hover: Pt | null;
  /** Aim again at the last pointer place. Call it on each frame, because the camera can move under the pointer. */
  refresh(dt: number): void;
  /** Stop feeding and forget any press, for example when a window opens. The release of that press then does nothing. */
  cancel(): void;
  /** The same, and forget the pointer place, for example after a change of phase. */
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
  /** Pointer that holds the left mouse button (or a pen) down on the board, or null. */
  let mouseId: number | null = null;
  let kind: InputKind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
  /** Time that the aim point has been at the edge of the free area, s. */
  let edgeFor = 0;

  interface Touch {
    id: number; x: number; y: number; x0: number; y0: number; t0: number; lift: number;
    /** tap: the finger did not move, and the tool acts at the finger. drag: the finger aims with the point above it. feed: the wire is pushed in. */
    act: 'tap' | 'drag' | 'feed';
    /** The point above the finger is used. In other steps the finger points directly. */
    offset: boolean;
  }
  let touch: Touch | null = null;
  /** Fingers that went down on the board and still count. A finger that is not in this list does nothing when it goes up. */
  const fingers = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; x: number; y: number } | null = null;

  const view = () => session.view();
  const ironDown = (v: SessionView) => v.world?.iron.where === 'down';
  /** Steps with a close view and a view of the whole board. */
  const zooms = (v: SessionView) => v.phase === 'solder' || v.phase === 'place' || v.phase === 'inspect';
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
    setAim(host.turning() ? null : stage.pick(x, y));
  }

  // ------------------------------------------------------------------ mouse

  function mousePress(): void {
    const v = view();
    if (v.phase === 'place') { if (hover) host.placeAt(hover); return; }
    if (v.phase === 'test' && at && host.pressPart(at.x, at.y)) return;
    if (mustZoom(v)) { if (hover) host.zoom('close', hover); return; }
    dispatch({ type: 'press' });
  }

  // ------------------------------------------------------------------ touch

  const nearPad = (p: Pt): PadDef | null => {
    let best: PadDef | null = null, bestD = NEAR_PAD;
    for (const pad of board.pads) {
      const d = padDistance(pad, p);
      if (d < bestD) { best = pad; bestD = d; }
    }
    return best;
  };
  /** Place where a tap puts the tool. */
  function tapPoint(p: Pt | null): Pt | null {
    const v = view();
    if (!p || !touch?.offset || v.hand !== 'iron') return p;
    const pad = nearPad(p);
    return pad ? session.spotPoint(pad.id, 'both') : p;
  }
  /** Place where the wire goes for a finger at p. The finger hides the wire, so near the joint the wire goes to the usual feed point. */
  function fingerFeed(p: Pt | null): Pt | null {
    const id = view().world?.iron.joint, pad = board.pads.find((b) => b.id === id);
    return p && pad && padDistance(pad, p) < FEED_REACH ? session.feedPoint(pad.id) : p;
  }
  function aimTouch(t: Touch): void {
    mode = 'pointer';
    // A tap counts where the finger went down.
    at = t.act === 'tap' && t.offset ? { x: t.x0, y: t.y0 } : { x: t.x, y: t.y - t.lift };
    const p = stage.pick(at.x, at.y);
    setAim(t.act === 'feed' ? fingerFeed(p) : t.act === 'tap' ? tapPoint(p) : p);
  }

  function touchDown(e: PointerEvent): void {
    const v = view(), offset = ready(v) && !mustZoom(v);
    const feed = offset && ironDown(v) && v.tool === 'solder';
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, lift: 0, act: feed ? 'feed' : 'tap', offset };
    aimTouch(touch);
    if (feed) dispatch({ type: 'press' });
  }
  function touchMove(t: Touch, now: number): void {
    if (t.act === 'tap' && t.offset && isDrag(Math.hypot(t.x - t.x0, t.y - t.y0), now - t.t0)) t.act = 'drag';
    aimTouch(t);
  }
  function touchUp(t: Touch): void {
    // The point above the finger can still be on its way up.
    if (t.act === 'drag') { t.lift = TOUCH_OFFSET; aimTouch(t); }
    touch = null;
    if (t.act !== 'feed') mousePress();
    dispatch({ type: 'release' });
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
    if (!zooms(v) || ironDown(v)) return;
    const k = n.d / pinch.d;
    if (k > 1.18 && !framing.near) { host.zoom('close', stage.pick(n.x, n.y) ?? undefined); pinch = n; }
    else if (k < 0.8 && framing.near) { host.zoom('board'); pinch = n; }
    else if (framing.view === 'close') { framing.pan(pinch.x - n.x, pinch.y - n.y); pinch = { d: pinch.d, x: n.x, y: n.y }; }
  }

  // ----------------------------------------------------------------- events

  const lift = () => dispatch({ type: 'lift' });

  function onDown(e: PointerEvent): void {
    if (host.blocked()) return;
    host.onInput(true);
    // The iron is up while the board turns, so there is nothing to lift.
    if (host.turning()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* The pointer is gone already. */ }
    if (e.pointerType === 'touch') {
      kind = 'touch';
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) touchDown(e);
      else { dropTouch(); if (fingers.size === 2) pinch = pinchState(); }
      return;
    }
    kind = 'mouse';
    aimAt(e.clientX, e.clientY);
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) return lift();
    if (e.button === 0) { mouseId = e.pointerId; mousePress(); }
  }
  function onMove(e: PointerEvent): void {
    if (host.blocked()) return;
    host.onInput(false);
    if (e.pointerType === 'touch') {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      f.x = e.clientX; f.y = e.clientY;
      if (pinch) return pinchMove();
      if (touch?.id === e.pointerId) { touch.x = f.x; touch.y = f.y; touchMove(touch, e.timeStamp); }
      return;
    }
    kind = 'mouse';
    aimAt(e.clientX, e.clientY);
    // A second mouse button does not send pointerdown while the first one is down.
    if (e.button === 2 && e.buttons & 2) lift();
    if (mouseId !== null && !(e.buttons & 1)) releaseMouse();
    if (mouseId === null && e.button === 0 && e.buttons & 1 && !host.turning()) { mouseId = e.pointerId; mousePress(); }
  }
  function releaseMouse(): void {
    if (mouseId === null) return;
    mouseId = null;
    dispatch({ type: 'release' });
  }
  /** A pointer that is down on the board went up or was cancelled, anywhere in the window. */
  function onUp(e: PointerEvent): void {
    if (e.pointerId !== mouseId && !fingers.has(e.pointerId)) return;
    host.onInput(e.type === 'pointerup');
    if (e.type === 'pointercancel') { cancel(); return host.interrupted(); }
    // A window opened after the press. The release only clears the press.
    if (host.blocked()) return cancel();
    if (fingers.delete(e.pointerId)) {
      if (pinch) { if (fingers.size === 0) pinch = null; return; }
      if (touch?.id !== e.pointerId) return;
      // Without the pointer capture, a finger can go up over another control. That is not a press on the board.
      if (touch.act !== 'feed' && e.target !== canvas) return dropTouch();
      touch.x = e.clientX; touch.y = e.clientY;
      if (touch.act !== 'feed') touchMove(touch, e.timeStamp);
      return touchUp(touch);
    }
    if (!(e.buttons & 1)) releaseMouse();
  }
  /** After a normal release the pointer is not in the lists any more. Else the browser took the capture away, and the release may never arrive. */
  function onLostCapture(e: PointerEvent): void {
    if (e.pointerId === mouseId) releaseMouse();
    if (!fingers.delete(e.pointerId)) return;
    if (touch?.id === e.pointerId) dropTouch();
    if (fingers.size === 0) pinch = null;
  }
  function onLeave(e: PointerEvent): void {
    // The iron and the tool stay where they are when the mouse goes to a button.
    if (e.pointerType !== 'touch' && mouseId === null) { at = null; hover = null; }
  }
  let wheel = 0, wheelAt = 0;
  function onWheel(e: WheelEvent): void {
    e.preventDefault();
    if (host.blocked() || host.turning()) return;
    host.onInput(false);
    const v = view();
    if (!zooms(v) || ironDown(v)) return;
    if (e.timeStamp - wheelAt > 250) wheel = 0;
    wheelAt = e.timeStamp;
    wheel += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    if (wheel < -40 && !framing.near) { wheel = 0; host.zoom('close', stage.pick(e.clientX, e.clientY) ?? undefined); }
    if (wheel > 40 && framing.near) { wheel = 0; host.zoom('board'); }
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
  let swallowSpace = false;
  const stopFeed = () => { if (feeding) { feeding = false; dispatch({ type: 'release' }); } };

  function onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || host.blocked()) return;
    const on = document.activeElement;
    if (isFormControl(on)) return;
    // The keys belong to the game only when no control of the site has the focus.
    if (on && on !== document.body && !host.shell.contains(on)) return;
    kind = 'keys';
    const v = view();
    if (e.key === 'Escape') {
      if (!on || on === canvas || on === document.body) {
        if (!zooms(v) || !framing.near) return;
        e.preventDefault();
        host.onInput(true);
        return host.zoom('board');
      }
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      return;
    }
    // Enter and Space belong to a button that has the focus. A hot iron on the board comes first: Space always lifts it.
    if (e.key === 'Enter' && isPressable(on)) return;
    if (e.key === ' ' && isPressable(on)) {
      if (v.phase !== 'solder' || !ironDown(v)) return;
      // The button must not react when the key goes up.
      swallowSpace = true;
    }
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
        if (host.turning()) return;
        if (solder && v.tool === 'solder' && ironDown(v)) return host.notify('The iron is on the board. Hold F to feed solder, or press Space to lift.');
        if (!v.selection.joint && v.side === board.solderSide) selectNext(1);
        // Heat only harms a joint that is good. Enter then goes on to the joint that the prompt asks for.
        const id = view().selection.joint;
        if (solder && v.tool === 'solder' && id && v.side === board.solderSide && host.finished(id)) {
          if (v.progress?.next) return host.next();
          return host.notify('This joint is good already.');
        }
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
      case 'z': if (zooms(v)) run = () => host.zoom(framing.near ? 'board' : 'close'); break;
      case 'r': if (solder) run = () => { host.verdict(); }; break;
      case 'n': if (solder) run = () => host.next(); break;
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
    if (e.key === ' ' && swallowSpace) { swallowSpace = false; e.preventDefault(); }
  }

  function cancel(): void {
    stopFeed();
    releaseMouse();
    dropTouch();
    fingers.clear();
    pinch = null;
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('lostpointercapture', onLostCapture);
  // On the window, because the canvas does not get these events when the pointer capture fails.
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onUp, true);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', stop);
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKeyUp);

  return {
    get mode() { return mode; },
    get kind() { return kind; },
    get dragging() { return touch?.act === 'drag'; },
    get hover() { return hover; },
    refresh(dt) {
      if (host.blocked()) return cancel();
      if (touch) {
        aimTouch(touch);
        if (touch.act === 'drag' && touch.lift < TOUCH_OFFSET) touch.lift = Math.min(TOUCH_OFFSET, touch.lift + Math.max(dt, 1 / 60) * 500);
      }
      if (mode !== 'pointer' || !at) { edgeFor = 0; return; }
      const v = view();
      const aims = touch ? touch.act === 'drag' : mouseId === null;
      let px = 0, py = 0;
      if (aims && hover && ready(v) && framing.view === 'close' && !ironDown(v) && !host.turning()) {
        // The view moves when the aim point stays at the edge of the free area.
        const c = canvas.getBoundingClientRect(), f = framing.free;
        const push = (k: number) => (k < 0 || k > 1 ? 0 : k < EDGE ? k / EDGE - 1 : k > 1 - EDGE ? (k - 1) / EDGE + 1 : 0);
        px = push((at.x - c.left - f.x) / f.w); py = push((at.y - c.top - f.y) / f.h);
      }
      edgeFor = px || py ? edgeFor + dt : 0;
      if (edgeFor > EDGE_WAIT) framing.pan(px * EDGE_SPEED * dt, py * EDGE_SPEED * dt);
      if (!touch) setAim(host.turning() ? null : stage.pick(at.x, at.y));
    },
    cancel,
    forget() { cancel(); at = null; hover = null; setAim(null); },
    destroy() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('lostpointercapture', onLostCapture);
      removeEventListener('pointerup', onUp, true);
      removeEventListener('pointercancel', onUp, true);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', stop);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKeyUp);
    },
  };
}
