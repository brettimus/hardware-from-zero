/**
 * Camera framing for the game. The stage moves the camera between its presets. This file adds a shift and a
 * zoom, so that the subject is in the middle of the part of the canvas that no overlay covers.
 * Nothing here moves while the iron is on the board, except after a change of the canvas size.
 */
import { Vector3 } from 'three';
import type { BoardDef, PadDef, Pt } from '../contract';
import type { Stage, ViewId } from '../render/api';
import { BOARD_CLEARANCE } from '../render/benchProps';
import { framePose } from '../render/camera';
import { padOutward } from '../sim/geometry';
import type { Shell } from '../ui/shell';

export interface Angles { yaw: number; pitch: number }
/** Free part of the canvas, in canvas pixels. */
export interface FreeRect { x: number; y: number; w: number; h: number }

export interface Framing {
  readonly view: ViewId;
  readonly focus: Pt;
  readonly free: FreeRect;
  /** Pixels per millimetre at the focus, after the last frame. */
  readonly scale: number;
  /** True when the picture shows single joints or one part, and not the whole board. */
  readonly near: boolean;
  /**
   * `area`: world points that the board view shows in place of the whole board.
   * `above`: look at the area from almost straight above, so that the outline on the board shows round the part.
   */
  set(view: ViewId, focus?: Pt | null, area?: Vector3[] | null, above?: Pt | null): void;
  /** True when a board point is in the free part of the canvas. */
  shows(p: Pt): boolean;
  /** Move the close view so that these board points stand above a line, in canvas pixels. */
  clear(points: Pt[], line: number): void;
  /** Size in pixels of an area of w x h mm on the board. The camera can stand on any side of the board. */
  box(w: number, h: number): { w: number; h: number };
  /** More things to show in the board view, as world points. */
  include(points: Vector3[]): void;
  /** Read the overlays again. Call it after a change of the interface. */
  measure(): void;
  /** Follow the motion setting. */
  setStill(on: boolean): void;
  /** Move by a distance in canvas pixels. Only for the close view. */
  pan(dx: number, dy: number): void;
  /** Advance the shift and the zoom. Returns true while they still move. */
  step(dt: number): boolean;
}

/** Width and height of board, in mm, that the free area must show in the near views. */
const NEAR = { close: { w: 12.5, h: 8.2 }, inspect: { w: 8.5, h: 6.4 } };
/** The near views never show less than this many pixels per millimetre, so that a finger can aim. */
const MIN_NEAR_SCALE = 30;
/**
 * Room for the advice bubble and the result card, px. It is free all the time, so that the view does not move when one of them
 * appears.
 */
const MESSAGE = { compact: 46, desk: 70 };
/** Most zoom for one part in the board view. */
const MAX_PART_ZOOM = 7;
/** Pitch of the view from above, degrees. At 90 the direction of the picture would not be fixed. */
const ABOVE = 78;
/** Surface parts whose body is so high that it hides its own pads from the front. */
const TALL = new Set(['jst-ph-2']);
/** Smaller changes of the free area do not move the camera, px. */
const SLACK = 28;

export function createFraming(stage: Stage, shell: Shell, board: BoardDef, opts: { still: boolean; frozen(): boolean }): Framing {
  let view: ViewId = 'bench';
  let focus: Pt = { x: 0, z: 0 };
  let extra: Vector3[] = [];
  let area: Vector3[] | null = null;
  /** The view that the stage has. The view from above uses the camera of the close view. */
  let posed: ViewId = 'bench';
  let angles: Angles | undefined;
  let still = opts.still;
  /** Calls of measure() that can still move the close view. After them, only a change of the window size or of the view moves it. */
  let grace = 0;
  let free: FreeRect = { x: 0, y: 0, w: 1, h: 1 };
  /** Free area that the camera uses now. */
  let used: FreeRect = free;
  let size = '';
  const goal = { x: 0, y: 0, zoom: 1 };
  const now = { x: 0, y: 0, zoom: 1 };
  let applied = '';
  let fresh = true;
  const { canvas } = shell;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const xs = board.pads.map((p) => p.x), zs = board.pads.map((p) => p.z);
  /** The close view stays over the pads. */
  const range = { x0: Math.min(...xs) - 1, x1: Math.max(...xs) + 1, z0: Math.min(...zs) - 1, z1: Math.max(...zs) + 1 };

  /** The side of the camera from which a tall part stands behind its pads. */
  function sideOf(at: Pt): Angles | undefined {
    let near: PadDef | undefined, best = 1.8;
    for (const p of board.pads) { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < best) { best = d; near = p; } }
    if (!near || near.kind === 'tht' || !TALL.has(board.slots.find((s) => s.ref === near.slot)?.package ?? '')) return undefined;
    const u = padOutward(board, near), d = stage.toWorld({ x: near.x + u.x, z: near.z + u.z }).sub(stage.toWorld(near));
    return { yaw: Math.round((Math.atan2(d.x, d.z) * 180) / Math.PI), pitch: 50 };
  }

  function measure(): void {
    const c = canvas.getBoundingClientRect();
    if (!c.width || !c.height) return;
    const inset = shell.insets();
    let left = inset.left, right = inset.right;
    const { top } = inset;
    const { compact } = shell;
    if (!compact) {
      // The tool tray and the iron card stand beside the free area.
      const edge = (n: HTMLElement) => { const r = n.getBoundingClientRect(); return r.width ? r : null; };
      const tray = shell.left.querySelector<HTMLElement>('.sb-tray');
      const a = tray && edge(tray), b = edge(shell.right);
      if (a) left = Math.max(left, a.right - c.left);
      if (b) right = Math.max(right, c.right - b.left);
    }
    let bottom = inset.bottom;
    // The compact insets count the advice while it shows.
    if (compact) bottom -= shell.bottom.querySelector('.sb-coach')?.getBoundingClientRect().height ?? 0;
    if (view !== 'bench') bottom += compact ? MESSAGE.compact : MESSAGE.desk;
    free = { x: left, y: top, w: Math.max(40, c.width - left - right), h: Math.max(40, c.height - top - bottom) };
    const key = `${c.width}x${c.height}`;
    const resized = key !== size;
    size = key;
    const moved = Math.max(Math.abs(free.x - used.x), Math.abs(free.y - used.y), Math.abs(free.w - used.w), Math.abs(free.h - used.h));
    if (resized || (!opts.frozen() && moved > SLACK && (view !== 'close' || grace > 0))) { used = free; aim(); }
    if (grace > 0) grace--;
  }

  /** Work out the shift and the zoom for the present view. The stage pose is computed again here, because the camera can still be on its way. */
  function aim(): void {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const y = BOARD_CLEARANCE + board.thickness;
    const f = stage.toWorld(focus);
    const pose = framePose(posed, W / H, { w: board.w, h: board.h, y, focus: f, angles });
    const cx = used.x + used.w / 2, cy = used.y + used.h / 2;
    let zoom = 1, bx = W / 2, by = H / 2;
    if (view === 'board') {
      const { target, yaw, pitch, dist, fov } = pose;
      const back = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = back.clone().cross(side);
      const k = H / 2 / Math.tan((fov * Math.PI) / 360);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new Vector3((sx * board.w) / 2, y, (sz * board.h) / 2)));
      for (const p of area ?? [...corners, ...extra]) {
        const q = p.clone().sub(target), d = dist - q.dot(back);
        const px = W / 2 + (q.dot(side) / d) * k, py = H / 2 - (q.dot(up) / d) * k;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      zoom = Math.min((used.w * 0.88) / (x1 - x0), (used.h * 0.82) / (y1 - y0), posed === 'close' ? 1.5 : area ? MAX_PART_ZOOM : 1.3);
      bx = (x0 + x1) / 2; by = (y0 + y1) / 2;
    } else if (view !== 'bench') {
      const near = NEAR[view];
      const present = H / 2 / Math.tan((pose.fov * Math.PI) / 360) / pose.dist;
      zoom = Math.max(MIN_NEAR_SCALE, Math.min(used.w / near.w, used.h / near.h)) / present;
    } else zoom = Math.max(0.8, Math.min(1, used.h / (H * 0.72)));
    goal.zoom = zoom;
    goal.x = W / 2 + (bx - W / 2) * zoom - cx;
    goal.y = H / 2 + (by - H / 2) * zoom - cy;
    // Without motion the picture is correct at once, also for a click before the next frame.
    if (still) { Object.assign(now, goal); apply(); }
    stage.invalidate();
  }

  function apply(): void {
    const W = canvas.clientWidth, H = canvas.clientHeight, cam = stage.camera;
    const key = `${W},${H},${now.x.toFixed(2)},${now.y.toFixed(2)},${now.zoom.toFixed(4)}`;
    if (key === applied || !W || !H) return;
    applied = key;
    cam.zoom = now.zoom;
    cam.setViewOffset(W, H, now.x, now.y, W, H);
  }

  /** Movement in pixels for 1 mm along board x and along board z, at the focus. */
  function axes(): [ax: number, ay: number, bx: number, by: number] {
    const o = stage.project(focus), a = stage.project({ x: focus.x + 1, z: focus.z }), b = stage.project({ x: focus.x, z: focus.z + 1 });
    return [a.x - o.x, a.y - o.y, b.x - o.x, b.y - o.y];
  }

  /** Move the close view by a distance in pixels. `past`: how far the focus can go past the pads, mm. */
  function shift(dx: number, dy: number, past: number): void {
    if (view !== 'close') return;
    const [ax, ay, bx, by] = axes(), det = ax * by - ay * bx;
    if (Math.abs(det) < 1) return;
    focus = {
      x: clamp(focus.x + (dx * by - dy * bx) / det, range.x0 - past, range.x1 + past),
      z: clamp(focus.z + (dy * ax - dx * ay) / det, range.z0 - past, range.z1 + past),
    };
    // The camera stays on its side of the board while the view moves.
    stage.setView(view, focus, still, true);
  }

  return {
    get view() { return view; },
    get focus() { return focus; },
    get free() { return free; },
    get scale() {
      const [ax, ay, bx, by] = axes();
      return Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)) || 1;
    },
    get near() { return view !== 'board' || !!area; },
    box(w, h) {
      const [ax, ay, bx, by] = axes();
      return { w: Math.abs(ax) * w + Math.abs(bx) * h, h: Math.abs(ay) * w + Math.abs(by) * h };
    },
    setStill(on) { still = on; },
    shows(p) {
      const q = stage.project(p), c = canvas.getBoundingClientRect(), x = q.x - c.left, y = q.y - c.top, m = 14;
      return x > free.x + m && x < free.x + free.w - m && y > free.y + m && y < free.y + free.h + m;
    },
    clear(points, line) {
      if (view !== 'close' || opts.frozen() || !points.length) return;
      const c = canvas.getBoundingClientRect(), ys = points.map((p) => stage.project(p).y - c.top);
      // The highest point stays in the picture.
      const over = Math.min(Math.max(...ys) - line, Math.min(...ys) - free.y - 20);
      if (over > 1) shift(0, over, 5);
    },
    set(next, at, part = null, above = null) {
      const key = (l: Vector3[] | null) => (l ? l.map((p) => `${p.x},${p.y},${p.z}`).join(' ') : '');
      const same = next === view && (at === undefined || (at !== null && at.x === focus.x && at.z === focus.z)) && key(part) === key(area) && !!above === (posed !== view);
      view = next;
      area = part;
      if (at !== undefined) focus = at ? { x: at.x, z: at.z } : { x: 0, z: 0 };
      if (same) return;
      posed = view;
      angles = view === 'close' ? sideOf(focus) : undefined;
      if (above) { posed = 'close'; focus = { x: above.x, z: above.z }; angles = { yaw: 0, pitch: ABOVE }; }
      stage.setAngles(angles ?? null);
      stage.setView(posed, focus, still);
      grace = 6;
      measure();
      used = free;
      aim();
    },
    include(points) { extra = points; aim(); },
    measure,
    pan: (dx, dy) => shift(dx, dy, 0),
    step(dt) {
      // The same speed as the camera moves of the stage.
      const k = still || fresh ? 1 : 1 - Math.exp(-dt * 7);
      fresh = false;
      let moving = false;
      for (const a of ['x', 'y', 'zoom'] as const) {
        const d = goal[a] - now[a];
        if (Math.abs(d) < (a === 'zoom' ? 0.0005 : 0.1)) now[a] = goal[a];
        else { now[a] += d * k; moving = true; }
      }
      apply();
      return moving;
    },
  };
}
