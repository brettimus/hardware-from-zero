/**
 * Footprints (pad patterns) for every package, and a builder that project authors use to make a BoardDef.
 *
 * Conventions, seen from the TOP side with +x to the right and +z toward the player:
 * - Pads are listed in pad order. Positions are relative to the slot centre at rot 0.
 * - The slot centre is the middle of the pad pattern, so a half turn of the part maps pads onto pads.
 * - A positive rotation is counter-clockwise, the same as rotation.y in Three.js.
 * - Rows run along x with pad 1 on the left. Two-row packages stand upright: pad 1 is at the back left,
 *   and the numbers run counter-clockwise (down the left side, then up the right side).
 * - All pad positions name the same place on both sides of the board.
 */
import type {
  BoardDef, PackageId, PadDef, ProbePoint, Pt, Side, SilkDef, SlotDef, TraceDef,
} from '../contract';

export type Rot = 0 | 90 | 180 | 270;

export interface FootprintPad {
  dx: number;
  dz: number;
  kind: 'tht' | 'smd' | 'edge';
  shape: 'round' | 'rect';
  w: number;
  h: number;
  hole?: number;
}

export interface Footprint {
  pads: FootprintPad[];
  /** Outline of the part body at rot 0. dx and dz move its centre away from the slot centre (default 0). */
  body: { w: number; h: number; dx?: number; dz?: number };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

/** Turn a point about the slot centre. */
export function rotate(p: Pt, rot: Rot): Pt {
  switch (rot) {
    case 0: return { x: p.x, z: p.z };
    case 90: return { x: p.z, z: -p.x + 0 };
    case 180: return { x: -p.x + 0, z: -p.z + 0 };
    case 270: return { x: -p.z + 0, z: p.x };
  }
}

// --------------------------------------------------------------- footprints

const FIXED_PINS: Partial<Record<PackageId, number>> = {
  axial: 2, 'led-5mm': 2, 'radial-cap': 2, 'disc-cap': 2, 'dip-8': 8, 'to-92': 3, 'to-220': 3, 'coin-holder': 2,
  'slide-switch': 3, 'terminal-2': 2, 'wire-pair': 2, '0805': 2, 'sot-23': 3, 'sot-23-5': 5, 'jst-ph-2': 2, 'breakout-4': 4,
};

const tht = (dx: number, dz: number, d: number, hole: number, shape: 'round' | 'rect' = 'round'): FootprintPad =>
  ({ dx: r3(dx), dz: r3(dz), kind: 'tht', shape, w: d, h: d, hole });
const flat = (kind: 'smd' | 'edge', dx: number, dz: number, w: number, h: number): FootprintPad =>
  ({ dx: r3(dx), dz: r3(dz), kind, shape: 'rect', w, h });
/** n places along a line, centred on 0. */
const spread = (n: number, pitch: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);
const row = (n: number, pitch: number, d: number, hole: number) => spread(n, pitch).map((x) => tht(x, 0, d, hole));

export function footprint(pkg: PackageId, pins: number): Footprint {
  const need = FIXED_PINS[pkg];
  if (!Number.isInteger(pins) || pins < 1 || (need !== undefined && pins !== need)) {
    throw new Error(`Package ${pkg} ${need === undefined ? 'needs a whole number of pins' : `has ${need} pins`}, not ${pins}`);
  }
  switch (pkg) {
    case 'axial': return { pads: row(2, 10.16, 2, 0.9), body: { w: 6.3, h: 2.5 } };
    case 'led-5mm': return { pads: row(2, 2.54, 1.8, 0.9), body: { w: 5.8, h: 5.8 } };
    case 'radial-cap': return { pads: row(2, 2.54, 1.7, 0.8), body: { w: 6.3, h: 6.3 } };
    case 'disc-cap': return { pads: row(2, 5.08, 1.8, 0.8), body: { w: 5.6, h: 2.6 } };
    case 'dip-8': return {
      // Pad 1 is square, as on real boards, so that it can also be found from the solder side.
      pads: spread(8, 1).map((_, i) => tht(i < 4 ? -3.81 : 3.81, (i < 4 ? i - 1.5 : 5.5 - i) * 2.54, 1.6, 0.8, i === 0 ? 'rect' : 'round')),
      body: { w: 6.4, h: 9.8 },
    };
    case 'header': return {
      pads: spread(pins, 2.54).map((x, i) => tht(x, 0, 1.7, 1, i === 0 ? 'rect' : 'round')),
      body: { w: r3(pins * 2.54), h: 2.54 },
    };
    case 'to-92': return { pads: row(3, 2.54, 1.6, 0.8), body: { w: 4.8, h: 3.8 } };
    // The metal tab is at the back (-z).
    case 'to-220': return { pads: row(3, 2.54, 1.8, 1.1), body: { w: 10.2, h: 4.6, dz: -0.8 } };
    case 'coin-holder': return { pads: row(2, 20.5, 2.6, 1.3), body: { w: 23.5, h: 21 } };
    case 'slide-switch': return { pads: row(3, 2.54, 1.7, 0.9), body: { w: 8.6, h: 4.4 } };
    case 'terminal-2': return { pads: row(2, 5.08, 2.4, 1.3), body: { w: 10.2, h: 8 } };
    case 'wire-pair': return { pads: row(2, 5.08, 2.2, 1.2), body: { w: 7.4, h: 2.4 } };
    // Longer than the machine-assembly pattern, so that an iron tip can touch the pad beside the part.
    case '0805': return { pads: spread(2, 2.3).map((x) => flat('smd', x, 0, 1.5, 1.4)), body: { w: 2, h: 1.25 } };
    case 'sot-23': return {
      pads: [flat('smd', -1.4, -0.95, 1.5, 0.8), flat('smd', -1.4, 0.95, 1.5, 0.8), flat('smd', 1.4, 0, 1.5, 0.8)],
      body: { w: 1.3, h: 2.9 },
    };
    case 'sot-23-5': return {
      pads: [[-1, -0.95], [-1, 0], [-1, 0.95], [1, 0.95], [1, -0.95]].map(([s, z]) => flat('smd', s * 1.5, z, 1.5, 0.6)),
      body: { w: 1.6, h: 2.9 },
    };
    case 'jst-ph-2': return { pads: spread(2, 2).map((x) => flat('smd', x, 0, 1, 3)), body: { w: 7.9, h: 7.6, dz: -4.3 } };
    case 'module-edge': {
      if (pins % 2 !== 0) throw new Error(`Package module-edge needs an even number of pins, not ${pins}`);
      const side = pins / 2;
      const z = spread(side, 1.27);
      const w = 10;
      const x = w / 2 + 0.4;
      return {
        pads: [...z.map((dz) => flat('edge', -x, dz, 2, 0.8)), ...z.map((dz) => flat('edge', x, -dz, 2, 0.8))],
        body: { w, h: r3((side - 1) * 1.27 + 5) },
      };
    }
    // The pads are along the front edge of the sensor board, and the sensor board extends to the back (-z).
    case 'breakout-4': return { pads: spread(4, 2.54).map((x) => flat('edge', x, 0, 1.5, 2.4)), body: { w: 12, h: 10, dz: -5.5 } };
  }
}

// ----------------------------------------------------------------- geometry

interface Box { x0: number; z0: number; x1: number; z1: number }
type PadShape = Pick<PadDef, 'x' | 'z' | 'w' | 'h' | 'shape'>;

const boxOf = (p: { x: number; z: number; w: number; h: number }): Box =>
  ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.h / 2, z1: p.z + p.h / 2 });
const join = (a: Box, b: Box): Box =>
  ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) });
const boxOverlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));

/** Distance from a point to the copper of a pad. Negative or 0 inside. */
function padDist(p: PadShape, x: number, z: number): number {
  if (p.shape === 'round') return Math.hypot(x - p.x, z - p.z) - p.w / 2;
  return Math.hypot(Math.max(0, Math.abs(x - p.x) - p.w / 2), Math.max(0, Math.abs(z - p.z) - p.h / 2));
}

/** Width of the bare board between two pads. 0 or less when they touch. */
export function padGap(a: PadShape, b: PadShape): number {
  if (b.shape === 'round') return padDist(a, b.x, b.z) - b.w / 2;
  if (a.shape === 'round') return padDist(b, a.x, a.z) - a.w / 2;
  return Math.hypot(
    Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2),
    Math.max(0, Math.abs(a.z - b.z) - (a.h + b.h) / 2),
  );
}

function segDist(a: Pt, b: Pt, x: number, z: number): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
  return Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
}

// ------------------------------------------------------------------ builder

/** Smallest gap between two pads that a board maker can produce. */
export const MIN_PAD_GAP = 0.15;
/** Clearance between a trace drawn by autoTraces() and other copper. */
const TRACE_GAP = 0.2;
const EDGE_GAP = 0.4;

const POLARIZED: ReadonlySet<PackageId> = new Set<PackageId>([
  'led-5mm', 'radial-cap', 'dip-8', 'to-92', 'to-220', 'coin-holder', 'wire-pair', 'sot-23', 'sot-23-5', 'jst-ph-2',
  'module-edge', 'breakout-4',
]);

export interface BoardOptions {
  w: number;
  h: number;
  /** Default 1.6. */
  thickness?: number;
  color: BoardDef['color'];
  solderSide: Side;
}

export interface SlotOptions {
  /** Slot centre. A 'plug' slot can leave out x, z and rot: it takes them from its socket. */
  x?: number;
  z?: number;
  rot?: Rot;
  /** Net of each pad, in pad order. Not used for mount 'plug'. */
  nets?: string[];
  want: string;
  answer: string;
  given?: string;
  /** Default: true for packages that only work one way round, false for axial, disc-cap, 0805, header, slide-switch and terminal-2. */
  polarized?: boolean;
  /** Pad indexes (from 1) on a large copper plane. */
  plane?: number[];
  mount?: 'solder' | 'plug';
  /** Reference of the socket slot, for mount 'plug'. */
  into?: string;
  /**
   * Pad that the polarity mark in silkscreen points at: the cathode of an LED or a diode (default 2),
   * or the plus pad of a capacitor, a holder, a wire pair or a battery connector (default 1).
   */
  mark?: 1 | 2;
  /** Place of the reference text on the top side. Default: the free place nearest to the part. */
  label?: Pt;
}

export interface BoardBuilder {
  slot(ref: string, pkg: PackageId, pins: number, opts: SlotOptions): BoardBuilder;
  /** Copper track. Default width 0.5 mm on the solder side. */
  trace(net: string, pts: Pt[], width?: number, side?: Side): BoardBuilder;
  /**
   * Draw a right-angled route between the pads of each net that trace() has not joined yet. For looks only.
   * Routes keep clear of other copper. They use `side` (default: the solder side) and move to the other side when they must.
   */
  autoTraces(side?: Side): BoardBuilder;
  /** Silkscreen text. `size` is the letter height in mm. Default 1.3 on the top side. */
  text(text: string, x: number, z: number, size?: number, side?: Side, rot?: number): BoardBuilder;
  line(pts: Pt[], width?: number, side?: Side): BoardBuilder;
  rect(x: number, z: number, w: number, h: number, side?: Side): BoardBuilder;
  circle(x: number, z: number, r: number, filled?: boolean, side?: Side): BoardBuilder;
  /** A named place for a meter probe. Default: the solder side. */
  probe(id: string, label: string, x: number, z: number, net: string, side?: Side): BoardBuilder;
  /** Check the board and return it. Throws one error that lists every problem. */
  build(): BoardDef;
  /** After build(): nets that autoTraces() could not join completely. */
  readonly unrouted: readonly string[];
}

export function boardBuilder({ w, h, thickness = 1.6, color, solderSide }: BoardOptions): BoardBuilder {
  const pads: PadDef[] = [];
  const slots: SlotDef[] = [];
  const marks = new Map<string, 1 | 2>();
  const labels = new Map<string, Pt>();
  const traces: TraceDef[] = [];
  const silk: SilkDef[] = [];
  const probes: ProbePoint[] = [];
  const problems: string[] = [];
  const unrouted: string[] = [];
  let auto: Side | null = null;

  const api: BoardBuilder = {
    unrouted,
    slot(ref, pkg, pins, o) {
      const fail = (msg: string) => { problems.push(`${ref}: ${msg}`); return api; };
      const mount = o.mount ?? 'solder';
      if (slots.some((s) => s.ref === ref)) return fail('this reference is used twice');
      let fp: Footprint;
      try { fp = footprint(pkg, pins); } catch (e) { return fail((e as Error).message); }

      const slot: SlotDef = {
        ref, package: pkg, pins, x: r3(o.x ?? 0), z: r3(o.z ?? 0), rot: o.rot ?? 0, mount, pads: [],
        polarized: o.polarized ?? POLARIZED.has(pkg), want: o.want, answer: o.answer,
      };
      if (o.given !== undefined) slot.given = o.given;
      if (o.into !== undefined) slot.into = o.into;
      slots.push(slot);

      if (mount === 'plug') {
        const socket = slots.find((s) => s.ref === o.into && s.mount === 'solder');
        if (!socket) return fail(`mount 'plug' needs 'into' with the reference of a socket that is already on the board`);
        if (socket.package !== pkg || socket.pins !== pins) return fail(`${pkg} with ${pins} pins does not fit the socket ${socket.ref}`);
        slot.x = r3(o.x ?? socket.x);
        slot.z = r3(o.z ?? socket.z);
        slot.rot = o.rot ?? socket.rot;
        return api;
      }
      if (o.x === undefined || o.z === undefined) return fail('x and z are missing');
      if (![0, 90, 180, 270].includes(slot.rot)) return fail(`rot must be 0, 90, 180 or 270, not ${slot.rot}`);
      const nets = o.nets ?? [];
      if (nets.length !== pins) return fail(`${pins} pads need ${pins} nets, not ${nets.length}`);
      for (const k of o.plane ?? []) if (!Number.isInteger(k) || k < 1 || k > pins) fail(`plane pad ${k} is outside 1..${pins}`);
      if (solderSide === 'bottom' && fp.pads[0].kind !== 'tht') fail(`${pkg} is a surface-mount package, so the solder side must be 'top'`);

      if (o.mark) marks.set(ref, o.mark);
      if (o.label) labels.set(ref, o.label);
      const turned = slot.rot === 90 || slot.rot === 270;
      fp.pads.forEach((f, i) => {
        const d = rotate({ x: f.dx, z: f.dz }, slot.rot);
        const pad: PadDef = {
          id: `${ref}.${i + 1}`, x: r3(slot.x + d.x), z: r3(slot.z + d.z), side: solderSide, kind: f.kind, shape: f.shape,
          w: turned ? f.h : f.w, h: turned ? f.w : f.h, net: nets[i], slot: ref, index: i + 1,
        };
        if (f.hole !== undefined) pad.hole = f.hole;
        if (o.plane?.includes(i + 1)) pad.plane = true;
        pads.push(pad);
        slot.pads.push(pad.id);
      });
      return api;
    },
    trace(net, pts, width = 0.5, side = solderSide) {
      if (pts.length < 2) problems.push(`trace on ${net}: needs at least 2 points`);
      traces.push({ net, side, width, pts: pts.map((p) => ({ x: p.x, z: p.z })) });
      return api;
    },
    autoTraces(side = solderSide) { auto = side; return api; },
    text(text, x, z, size = 1.3, side = 'top', rot) {
      silk.push({ kind: 'text', side, x, z, text, size, ...(rot === undefined ? {} : { rot }) });
      return api;
    },
    line(pts, width, side = 'top') {
      silk.push({ kind: 'line', side, pts: pts.map((p) => ({ x: p.x, z: p.z })), ...(width === undefined ? {} : { width }) });
      return api;
    },
    rect(x, z, rw, rh, side = 'top') { silk.push({ kind: 'rect', side, x, z, w: rw, h: rh }); return api; },
    circle(x, z, r, filled, side = 'top') {
      silk.push({ kind: 'circle', side, x, z, r, ...(filled === undefined ? {} : { filled }) });
      return api;
    },
    probe(id, label, x, z, net, side = solderSide) { probes.push({ id, label, x, z, side, net }); return api; },
    build() {
      const found = [...problems, ...checkBoard(w, h, pads, traces, probes)];
      if (found.length > 0) throw new Error(`The board has ${found.length} problem(s):\n- ${found.join('\n- ')}`);
      const routes = auto ? route(w, h, pads, traces, auto) : { traces: [], failed: [] };
      unrouted.splice(0, unrouted.length, ...routes.failed);
      return {
        w, h, thickness, color, solderSide,
        pads: pads.map((p) => ({ ...p })),
        slots: slots.map((s) => ({ ...s, pads: [...s.pads] })),
        traces: [...traces, ...routes.traces].map((t) => ({ ...t, pts: t.pts.map((p) => ({ ...p })) })),
        silk: [...outlines(w, h, slots, pads, marks, labels, silk), ...silk].map((s) => ({ ...s })),
        probes: probes.map((p) => ({ ...p })),
      };
    },
  };
  return api;
}

function checkBoard(w: number, h: number, pads: PadDef[], traces: TraceDef[], probes: ProbePoint[]): string[] {
  const out: string[] = [];
  const outside = (b: Box) => b.x0 < -w / 2 || b.x1 > w / 2 || b.z0 < -h / 2 || b.z1 > h / 2;
  for (const p of pads) if (outside(boxOf(p))) out.push(`pad ${p.id} is outside the board`);
  for (let i = 0; i < pads.length; i++) {
    for (let j = i + 1; j < pads.length; j++) {
      const gap = padGap(pads[i], pads[j]);
      if (gap < MIN_PAD_GAP - 1e-6) {
        out.push(`pads ${pads[i].id} and ${pads[j].id} are too close: the gap is ${gap.toFixed(2)} mm and must be ${MIN_PAD_GAP} mm or more`);
      }
    }
  }
  const nets = new Set(pads.map((p) => p.net));
  for (const t of traces) {
    if (!nets.has(t.net)) out.push(`trace on ${t.net}: no pad has this net`);
    if (t.pts.some((p) => outside({ x0: p.x, x1: p.x, z0: p.z, z1: p.z }))) out.push(`trace on ${t.net}: a point is outside the board`);
  }
  const ids = new Set(pads.map((p) => p.id));
  for (const p of probes) {
    if (ids.has(p.id)) out.push(`probe ${p.id}: this id is used twice`);
    ids.add(p.id);
    if (!nets.has(p.net)) out.push(`probe ${p.id}: no pad has the net ${p.net}`);
    if (outside({ x0: p.x, x1: p.x, z0: p.z, z1: p.z })) out.push(`probe ${p.id} is outside the board`);
  }
  return out;
}

// --------------------------------------------------------------- silkscreen

const SILK_W = 0.15;
const SILK_GAP = 0.2;

function bodyBox(slot: SlotDef, grow = 0): Box {
  const { body } = footprint(slot.package, slot.pins);
  const c = rotate({ x: body.dx ?? 0, z: body.dz ?? 0 }, slot.rot);
  const turned = slot.rot === 90 || slot.rot === 270;
  return boxOf({ x: slot.x + c.x, z: slot.z + c.z, w: (turned ? body.h : body.w) + 2 * grow, h: (turned ? body.w : body.h) + 2 * grow });
}

/** Cut a line where it would cross bare pads or leave the board. Returns the pieces that remain. */
function clip(pts: Pt[], pads: PadDef[], w: number, h: number): Pt[][] {
  const off = (p: Pt) => Math.abs(p.x) > w / 2 - SILK_GAP || Math.abs(p.z) > h / 2 - SILK_GAP;
  const near = pads.filter((p) => pts.some((_, i) => i > 0 && segDist(pts[i - 1], pts[i], p.x, p.z) < Math.hypot(p.w, p.h) / 2 + 1));
  if (near.length === 0 && !pts.some(off)) return [pts];
  const out: Pt[][] = [];
  let run: Pt[] = [];
  const end = () => { if (run.length > 1) out.push(run); run = []; };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const p = { x: r3(a.x + ((b.x - a.x) * k) / n), z: r3(a.z + ((b.z - a.z) * k) / n) };
      if (off(p) || near.some((q) => padDist(q, p.x, p.z) < SILK_GAP + SILK_W / 2)) { end(); continue; }
      // Keep only the ends of a straight run.
      const m = run.length;
      if (m > 1 && k > 1) run[m - 1] = p;
      else run.push(p);
    }
  }
  end();
  return out;
}

/**
 * Seen from above, the space that a fitted part covers at rot 0, mm. Direction marks must lie outside it, or the part hides them.
 * It is the size of the picture of the part (render/parts), which can be larger than the outline in the print.
 */
export function partCover(pkg: PackageId, pins: number): Box {
  const { body } = footprint(pkg, pins);
  const size = ({
    'led-5mm': [6.2, 6.2], 'radial-cap': [8, 8], 'dip-8': [10.2, 10.2], 'coin-holder': [24.4, 23],
  } as Partial<Record<PackageId, [number, number]>>)[pkg] ?? [body.w, body.h];
  return boxOf({ x: body.dx ?? 0, z: body.dz ?? 0, w: size[0], h: size[1] });
}

/** A print that shows the direction of a part. Its place is relative to the slot centre at rot 0. */
export interface DirectionMark { kind: 'plus' | 'minus' | 'dot' | 'bar'; x: number; z: number; /** Half size, mm. */ s: number; side: Side }

/** The direction prints of a polarized slot. `mark`: see SlotOptions.mark. */
export function directionMarks(pkg: PackageId, pins: number, mark?: 1 | 2): DirectionMark[] {
  const { pads, body } = footprint(pkg, pins);
  /** -1 when the marked pad is on the left, +1 when it is on the right. */
  const toCathode = (mark ?? 2) === 1 ? -1 : 1;
  const toPlus = (mark ?? 1) === 1 ? -1 : 1;
  const top = (kind: DirectionMark['kind'], x: number, z: number, s = 0.6): DirectionMark => ({ kind, x, z, s, side: 'top' });
  /** The player solders on the other side, so the plus sign is there too, next to the plus pad. */
  const below = (dir: number): DirectionMark => ({ kind: 'plus', x: dir * (Math.abs(pads[0].dx) + pads[0].w / 2 + 1), z: 0, s: 0.6, side: 'bottom' });
  switch (pkg) {
    case 'axial': return [top('bar', toCathode * (body.w / 2 + 0.45), 0, 1.7)];
    case 'led-5mm': return [top('plus', -toCathode * 4, 0), below(-toCathode)];
    case 'radial-cap': return [top('plus', toPlus * 5, 0), below(toPlus)];
    // Next to pin 1, at the end with the notch.
    case 'dip-8': return [top('dot', -3.81, -7.4, 0.5)];
    case 'coin-holder': return [top('plus', toPlus * 15.2, 0, 0.8), below(toPlus)];
    case 'wire-pair': return [top('plus', toPlus * 2.54, -2), top('minus', -toPlus * 2.54, -2)];
    case '0805': return [top('bar', toCathode * 2.35, 0, 1.05), top('plus', -toCathode * 2.6, 0, 0.45)];
    case 'sot-23': case 'sot-23-5': return [top('dot', -2.1, -1.85, 0.35)];
    // Behind the pads, where the housing does not stand.
    case 'jst-ph-2': return [top('plus', toPlus * 1.05, 2.5), top('minus', -toPlus * 1.05, 2.5)];
    case 'module-edge': return [top('dot', -body.w / 2 - 1.7, -((pins / 2 - 1) * 1.27) / 2 - 1.1, 0.45)];
    case 'breakout-4': return [top('dot', -5.3, 0.4, 0.35)];
    default: return [];
  }
}

/**
 * Outline, polarity marks and reference text of every soldered slot. Parts sit on the top side, so the print is there too.
 * The plus sign of an LED or an electrolytic capacitor is on both sides, because the player solders on the other side.
 */
function outlines(w: number, h: number, slots: SlotDef[], pads: PadDef[], marks: Map<string, 1 | 2>, labels: Map<string, Pt>, own: SilkDef[]): SilkDef[] {
  const out: SilkDef[] = [];
  const soldered = slots.filter((s) => s.mount === 'solder');
  /** Places that text must avoid. */
  const busy: Box[] = [...pads.map(boxOf), ...soldered.map((s) => bodyBox(s, 0.2))];
  for (const s of own) if (s.kind === 'text' && s.side === 'top') busy.push(textBox(s.text, s.x, s.z, s.size));

  /** Letter height of a reference, mm. */
  const refSize = (slot: SlotDef) => (footprint(slot.package, slot.pins).pads[0].kind !== 'tht' ? 1 : 1.3);
  for (const s of soldered) { const p = labels.get(s.ref); if (p) busy.push(textBox(s.ref, p.x, p.z, refSize(s))); }

  for (const slot of soldered) {
    const fp = footprint(slot.package, slot.pins);
    const { body } = fp;
    const bx = body.dx ?? 0;
    const bz = body.dz ?? 0;
    const at = (x: number, z: number): Pt => {
      const p = rotate({ x, z }, slot.rot);
      return { x: r3(slot.x + p.x), z: r3(slot.z + p.z) };
    };
    /** Space that the part, its pads and its outline cover. */
    let extent = slot.pads.map((id) => boxOf(pads.find((p) => p.id === id)!)).reduce(join, bodyBox(slot, 0.2));
    const line = (pts: [number, number][], width = SILK_W) => {
      for (const piece of clip(pts.map(([x, z]) => at(x, z)), pads, w, h)) {
        out.push({ kind: 'line', side: 'top', pts: piece, width });
        for (const p of piece) extent = join(extent, { x0: p.x, x1: p.x, z0: p.z, z1: p.z });
      }
    };
    const box = (bw: number, bh: number, x = bx, z = bz) =>
      line([[x - bw / 2, z - bh / 2], [x + bw / 2, z - bh / 2], [x + bw / 2, z + bh / 2], [x - bw / 2, z + bh / 2], [x - bw / 2, z - bh / 2]]);
    /** Arc in degrees, 0 = +x, 90 = +z. */
    const arc = (cx: number, cz: number, r: number, from: number, to: number, close = false) => {
      const n = Math.max(6, Math.ceil(Math.abs(to - from) / 10));
      const pts = Array.from({ length: n + 1 }, (_, i): [number, number] => {
        const t = ((from + ((to - from) * i) / n) * Math.PI) / 180;
        return [cx + r * Math.cos(t), cz + r * Math.sin(t)];
      });
      line(close ? [...pts, pts[0]] : pts);
    };
    const dot = (x: number, z: number, r = 0.35) => {
      const p = at(x, z);
      out.push({ kind: 'circle', side: 'top', ...p, r, filled: true });
      busy.push(boxOf({ ...p, w: 2 * r, h: 2 * r }));
    };
    const sign = (char: '+' | '-', x: number, z: number, side: Side = 'top', s = 0.6) => {
      const p = at(x, z);
      const bar = (a: Pt, b: Pt) => out.push({ kind: 'line', side, pts: [a, b], width: 0.25 });
      bar({ x: r3(p.x - s), z: p.z }, { x: r3(p.x + s), z: p.z });
      if (char === '+') bar({ x: p.x, z: r3(p.z - s) }, { x: p.x, z: r3(p.z + s) });
      if (side === 'top') busy.push(boxOf({ ...p, w: 2 * s, h: 2 * s }));
    };
    const toCathode = marks.get(slot.ref) === 1 ? -1 : 1;
    const hw = body.w / 2;
    const hh = body.h / 2;

    if (slot.polarized) {
      for (const m of directionMarks(slot.package, slot.pins, marks.get(slot.ref))) {
        if (m.kind === 'dot') dot(m.x, m.z, m.s);
        else if (m.kind === 'bar') line([[m.x, m.z - m.s], [m.x, m.z + m.s]], slot.package === '0805' ? 0.3 : 0.5);
        else sign(m.kind === 'plus' ? '+' : '-', m.x, m.z, m.side, m.s);
      }
    }
    switch (slot.package) {
      case 'axial':
        box(body.w, body.h);
        line([[-hw - 0.6, 0], [-hw, 0]]);
        line([[hw, 0], [hw + 0.6, 0]]);
        break;
      case 'led-5mm': {
        // The flat side of the ring marks the cathode.
        const cut = 32;
        const mid = toCathode === 1 ? 0 : 180;
        arc(0, 0, hw, mid + cut, mid + 360 - cut, true);
        break;
      }
      case 'radial-cap':
        arc(0, 0, hw + 0.1, 0, 360);
        break;
      case 'dip-8': {
        // Between the pad rows, with the notch at the pin 1 end.
        const dw = 2.6;
        line([[-0.9, -hh], [-dw, -hh], [-dw, hh], [dw, hh], [dw, -hh], [0.9, -hh]]);
        arc(0, -hh, 0.9, 180, 0);
        break;
      }
      case 'header':
        box(body.w + 0.2, body.h + 0.3);
        dot(-hw - 0.8, 0);
        break;
      case 'to-92': // A flat front and a round back.
        arc(0, 0, 2.5, 145, 395, true);
        break;
      case 'to-220':
        box(body.w, body.h);
        line([[-hw, bz - hh + 1.3], [hw, bz - hh + 1.3]]);
        break;
      case 'coin-holder':
        box(body.w, body.h);
        arc(0, 0, 9, 0, 360);
        break;
      case 'wire-pair':
        line([[-hw, hh + 0.3], [hw, hh + 0.3]]);
        break;
      case 'terminal-2':
        box(body.w, body.h);
        line([[-hw, hh - 1.2], [hw, hh - 1.2]]);
        break;
      case '0805':
        line([[-1.9, -1.05], [1.9, -1.05]]);
        line([[-1.9, 1.05], [1.9, 1.05]]);
        break;
      case 'sot-23':
      case 'sot-23-5':
        line([[-hw, -hh - 0.15], [hw, -hh - 0.15]]);
        line([[-hw, hh + 0.15], [hw, hh + 0.15]]);
        break;
      default: // disc-cap, slide-switch, jst-ph-2, module-edge, breakout-4
        box(body.w, body.h);
    }

    // Reference text: the free place nearest to the part.
    const size = refSize(slot);
    const fixed = labels.get(slot.ref);
    if (fixed) {
      out.push({ kind: 'text', side: 'top', x: fixed.x, z: fixed.z, text: slot.ref, size });
      continue;
    }
    const b = extent;
    const tw = textBox(slot.ref, 0, 0, size).x1;
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    const up = b.z0 - size / 2 - 0.3;
    const down = b.z1 + size / 2 + 0.3;
    const left = b.x0 - tw - 0.3;
    const right = b.x1 + tw + 0.3;
    const spots: Pt[] = [
      { x: cx, z: up }, { x: cx, z: down }, { x: left, z: cz }, { x: right, z: cz },
      { x: b.x0 + tw, z: up }, { x: b.x1 - tw, z: up }, { x: b.x0 + tw, z: down }, { x: b.x1 - tw, z: down },
      { x: left, z: b.z0 + size / 2 }, { x: right, z: b.z0 + size / 2 }, { x: left, z: b.z1 - size / 2 }, { x: right, z: b.z1 - size / 2 },
      { x: cx, z: cz },
    ];
    let best = spots[0];
    let bestCost = Infinity;
    for (const s of spots) {
      const t = textBox(slot.ref, s.x, s.z, size);
      const off = (t.x1 - t.x0) * (t.z1 - t.z0) - boxOverlap(t, { x0: -w / 2 + 0.3, x1: w / 2 - 0.3, z0: -h / 2 + 0.3, z1: h / 2 - 0.3 });
      const cost = off * 10 + busy.reduce((sum, q) => sum + boxOverlap(t, q), 0);
      if (cost < bestCost - 1e-6) { best = s; bestCost = cost; }
    }
    out.push({ kind: 'text', side: 'top', x: r3(best.x), z: r3(best.z), text: slot.ref, size });
    busy.push(textBox(slot.ref, best.x, best.z, size));
  }
  return out;
}

function textBox(text: string, x: number, z: number, size: number): Box {
  return boxOf({ x, z, w: text.length * size * 0.7, h: size });
}

// ------------------------------------------------------------------ routing

/**
 * Join the pads of each net with right-angled tracks on a grid. The search is a shortest-path search with a
 * small cost for each corner. A track never touches copper of another net on its side. When a surface-mount pad
 * must be reached on the other side, the track ends below the pad, as if a plated hole were in it.
 */
function route(w: number, h: number, pads: PadDef[], fixed: TraceDef[], first: Side): { traces: TraceDef[]; failed: string[] } {
  const STEP = pads.some((p) => p.kind !== 'tht') ? 0.3175 : 0.635;
  const nx = Math.floor((w / 2 - EDGE_GAP) / STEP);
  const nz = Math.floor((h / 2 - EDGE_GAP) / STEP);
  const cols = 2 * nx + 1;
  const rows = 2 * nz + 1;
  const count = cols * rows;
  const X = (c: number) => ((c % cols) - nx) * STEP;
  const Z = (c: number) => (Math.floor(c / cols) - nz) * STEP;
  const cellAt = (x: number, z: number) =>
    Math.max(0, Math.min(rows - 1, Math.round(z / STEP) + nz)) * cols + Math.max(0, Math.min(cols - 1, Math.round(x / STEP) + nx));

  const sides: Side[] = first === 'top' ? ['top', 'bottom'] : ['bottom', 'top'];
  const made: TraceDef[] = [];
  const failed: string[] = [];

  /** Call visit for each cell whose centre is within `reach` of a shape. */
  const stamp = (box: Box, reach: number, dist: (x: number, z: number) => number, visit: (c: number) => void) => {
    const c0 = Math.max(0, Math.ceil((box.x0 - reach) / STEP) + nx);
    const c1 = Math.min(cols - 1, Math.floor((box.x1 + reach) / STEP) + nx);
    const q0 = Math.max(0, Math.ceil((box.z0 - reach) / STEP) + nz);
    const q1 = Math.min(rows - 1, Math.floor((box.z1 + reach) / STEP) + nz);
    for (let q = q0; q <= q1; q++) for (let c = c0; c <= c1; c++) {
      if (dist((c - nx) * STEP, (q - nz) * STEP) <= reach + 1e-9) visit(q * cols + c);
    }
  };
  const stampTrace = (t: TraceDef, reach: number, visit: (c: number) => void) => {
    for (let i = 1; i < t.pts.length; i++) {
      const [a, b] = [t.pts[i - 1], t.pts[i]];
      stamp({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) }, reach, (x, z) => segDist(a, b, x, z), visit);
    }
  };
  const onSide = (p: PadDef, side: Side) => p.kind === 'tht' || p.side === side;
  /** Shape of a pad on a side. On the far side, a flat pad is only a small spot for a plated hole. */
  const shapeOn = (p: PadDef, side: Side): PadShape => (onSide(p, side) ? p : { x: p.x, z: p.z, w: 0.6, h: 0.6, shape: 'round' });

  /** Groups of pads of one net that copper already joins. */
  const groupsOf = (mine: PadDef[], copper: TraceDef[]): PadDef[][] => {
    const items: { pad?: PadDef; trace?: TraceDef }[] = [...mine.map((pad) => ({ pad })), ...copper.map((trace) => ({ trace }))];
    const padTrace = (p: PadDef, t: TraceDef) => t.pts.some((q, i) => i > 0 && segDist(t.pts[i - 1], q, p.x, p.z) <= t.width / 2 + Math.min(p.w, p.h) / 2);
    const traceTrace = (a: TraceDef, b: TraceDef) => a.side === b.side && (
      a.pts.some((p) => b.pts.some((q, i) => i > 0 && segDist(b.pts[i - 1], q, p.x, p.z) <= (a.width + b.width) / 2))
      || b.pts.some((p) => a.pts.some((q, i) => i > 0 && segDist(a.pts[i - 1], q, p.x, p.z) <= (a.width + b.width) / 2)));
    const touch = (a: (typeof items)[number], b: (typeof items)[number]) =>
      a.pad && b.trace ? padTrace(a.pad, b.trace) : a.trace && b.pad ? padTrace(b.pad, a.trace) : a.trace && b.trace ? traceTrace(a.trace, b.trace) : false;
    const seen = new Set<number>();
    const out: PadDef[][] = [];
    for (let s = 0; s < mine.length; s++) {
      if (seen.has(s)) continue;
      const stack = [s];
      seen.add(s);
      const group: PadDef[] = [];
      while (stack.length > 0) {
        const i = stack.pop()!;
        if (items[i].pad) group.push(items[i].pad!);
        items.forEach((it, j) => { if (!seen.has(j) && touch(items[i], it)) { seen.add(j); stack.push(j); } });
      }
      out.push(group);
    }
    return out;
  };

  /** Shortest track from the pads of one group to any pad of another group. */
  const search = (net: string, from: PadDef[], to: PadDef[], side: Side, width: number): Pt[] | null => {
    const blocked = new Uint8Array(count);
    const block = (c: number) => { blocked[c] = 1; };
    for (const p of pads) {
      if (p.net === net) continue;
      const s = shapeOn(p, side);
      stamp(boxOf(s), TRACE_GAP + width / 2, (x, z) => padDist(s, x, z), block);
    }
    for (const t of [...fixed, ...made]) if (t.net !== net && t.side === side) stampTrace(t, TRACE_GAP + width / 2 + t.width / 2, block);

    const cost = new Float64Array(count).fill(Infinity);
    const prev = new Int32Array(count).fill(-1);
    const closed = new Uint8Array(count);
    const startPad = new Map<number, PadDef>();
    const goalPad = new Map<number, PadDef>();
    const enter = (list: PadDef[], map: Map<number, PadDef>) => {
      for (const p of list) {
        const c = cellAt(p.x, p.z);
        if (!blocked[c]) map.set(c, p);
      }
    };
    enter(from, startPad);
    enter(to, goalPad);
    if (startPad.size === 0 || goalPad.size === 0) return null;

    const heap = new Heap();
    for (const c of startPad.keys()) { cost[c] = 0; heap.push(c, 0); }
    for (let c = heap.pop(); c >= 0; c = heap.pop()) {
      if (closed[c]) continue;
      closed[c] = 1;
      const goal = goalPad.get(c);
      if (goal) {
        const cells = [c];
        while (prev[cells[cells.length - 1]] >= 0) cells.push(prev[cells[cells.length - 1]]);
        return joinCentres(cells.map((k) => ({ x: X(k), z: Z(k) })), goal, startPad.get(cells[cells.length - 1])!);
      }
      const col = c % cols;
      const came = prev[c] < 0 ? 0 : c - prev[c];
      for (const d of [1, -1, cols, -cols]) {
        if ((d === 1 && col === cols - 1) || (d === -1 && col === 0)) continue;
        const n = c + d;
        if (n < 0 || n >= count || blocked[n] || closed[n]) continue;
        const v = cost[c] + 1 + (came !== 0 && came !== d ? 3 : 0);
        if (v < cost[n]) { cost[n] = v; prev[n] = c; heap.push(n, v); }
      }
    }
    return null;
  };

  /** Order nets so that short ones are routed first and stay straight. */
  const nets = [...new Set(pads.map((p) => p.net))].map((net) => {
    const mine = pads.filter((p) => p.net === net);
    const xs = mine.map((p) => p.x);
    const zs = mine.map((p) => p.z);
    return { net, mine, span: Math.max(...xs) - Math.min(...xs) + Math.max(...zs) - Math.min(...zs) };
  }).filter((n) => n.mine.length > 1).sort((a, b) => a.span - b.span);

  for (const { net, mine } of nets) {
    const wide = mine.some((p) => p.plane) ? [1.4, 0.5] : [0.5];
    const thin = pads.some((p) => p.kind !== 'tht') ? [0.3] : [];
    for (let guard = mine.length; guard > 0; guard--) {
      const groups = groupsOf(mine, [...fixed, ...made].filter((t) => t.net === net));
      if (groups.length < 2) break;
      let done = false;
      // Try every group as the start, so that one enclosed pad does not stop the rest of the net.
      search: for (const side of sides) for (const width of [...wide, ...thin]) for (const g of groups) {
        const pts = search(net, g, groups.filter((o) => o !== g).flat(), side, width);
        if (!pts) continue;
        made.push({ net, side, width, pts });
        done = true;
        break search;
      }
      if (!done) { failed.push(net); break; }
    }
  }
  return { traces: made, failed };
}

/** Add a short right-angled step from each end to its pad centre, and drop points on straight runs. The steps stay inside the pads. */
function joinCentres(cells: Pt[], first: Pt, last: Pt): Pt[] {
  const step = (end: Pt, next: Pt | undefined, c: Pt): Pt[] =>
    [{ x: c.x, z: c.z }, next && Math.abs(next.x - end.x) < 1e-9 ? { x: end.x, z: c.z } : { x: c.x, z: end.z }];
  const n = cells.length;
  const all = [...step(cells[0], cells[1], first), ...cells, ...step(cells[n - 1], cells[n - 2], last).reverse()];
  const out: Pt[] = [];
  for (const p of all) {
    const q = { x: r3(p.x), z: r3(p.z) };
    const k = out.length;
    if (k > 0 && out[k - 1].x === q.x && out[k - 1].z === q.z) continue;
    if (k > 1 && ((out[k - 2].x === out[k - 1].x && out[k - 1].x === q.x) || (out[k - 2].z === out[k - 1].z && out[k - 1].z === q.z))) out[k - 1] = q;
    else out.push(q);
  }
  return out;
}

/** Binary min-heap of cell numbers. Equal costs come out in cell order, so that routes are always the same. */
class Heap {
  private cells: number[] = [];
  private costs: number[] = [];
  private less(a: number, b: number): boolean {
    return this.costs[a] < this.costs[b] || (this.costs[a] === this.costs[b] && this.cells[a] < this.cells[b]);
  }
  private swap(a: number, b: number): void {
    const cell = this.cells[a];
    const cost = this.costs[a];
    this.cells[a] = this.cells[b];
    this.costs[a] = this.costs[b];
    this.cells[b] = cell;
    this.costs[b] = cost;
  }
  push(cell: number, cost: number): void {
    let i = this.cells.push(cell) - 1;
    this.costs.push(cost);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (!this.less(i, up)) break;
      this.swap(i, up);
      i = up;
    }
  }
  /** The cell with the lowest cost, or -1 when the heap is empty. */
  pop(): number {
    const n = this.cells.length;
    if (n === 0) return -1;
    this.swap(0, n - 1);
    const cell = this.cells.pop()!;
    this.costs.pop();
    for (let i = 0; ;) {
      let m = i;
      for (const k of [2 * i + 1, 2 * i + 2]) if (k < n - 1 && this.less(k, m)) m = k;
      if (m === i) return cell;
      this.swap(i, m);
      i = m;
    }
  }
}
