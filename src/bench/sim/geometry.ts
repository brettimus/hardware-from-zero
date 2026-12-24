/**
 * Contact and feed geometry. Pure functions of the board and a point.
 *
 * Through-hole pad: the lead stands at the pad centre. The tip touches only the lead when it
 * sits on the centre, only the pad when it sits far out, and both in between.
 * Surface pad: the part terminal covers the inner part of the pad (the part nearest to the
 * middle of the component). The outer part is bare.
 */
import type { BoardDef, IronState, PadDef, Pt, SlotDef, Spot, TipKind } from '../contract';

/** Radius of the area that the tip touches, mm. */
export const TIP_RADIUS: Record<TipKind, number> = { conical: 0.5, chisel: 1.2 };
/** Wire that ends closer than this to the centre of the tip melts on the tip, mm. */
export const TIP_FEED_RADIUS: Record<TipKind, number> = { conical: 0.4, chisel: 0.5 };
/** Wire that ends this far outside a pad still touches the joint, mm. */
export const FEED_MARGIN = 0.3;
/** The side of the wire end reaches a lead or terminal that is closer than this, mm. */
const WIRE_REACH = 0.45;
/** What the wire end touches on a joint. */
export type FeedSurface = 'pad' | 'lead' | 'both';
/** Distance over which a contact changes from none to full, as a fraction of the tip radius. */
const RAMP = 0.6;
/** Distance from the lead-only place to full pad contact, mm. */
const PAD_RAMP: Record<TipKind, number> = { conical: 0.3, chisel: 0.25 };
/** Fraction of a surface pad that the terminal covers, measured from the inner edge. */
const COVER: Record<'smd' | 'edge', number> = { smd: 0.45, edge: 0.32 };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function padById(board: BoardDef, id: string): PadDef {
  const pad = board.pads.find((p) => p.id === id);
  if (!pad) throw new Error(`Unknown pad: ${id}`);
  return pad;
}

/** Signed distance from a point to the pad edge. Negative inside the pad. */
export function padDistance(pad: PadDef, p: Pt): number {
  if (pad.shape === 'round') return Math.hypot(p.x - pad.x, p.z - pad.z) - pad.w / 2;
  const dx = Math.abs(p.x - pad.x) - pad.w / 2;
  const dz = Math.abs(p.z - pad.z) - pad.h / 2;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
}

/** Free distance between the edges of two pads. */
export function padGap(a: PadDef, b: PadDef): number {
  if (a.shape === 'round') return Math.max(0, padDistance(b, a) - a.w / 2);
  if (b.shape === 'round') return Math.max(0, padDistance(a, b) - b.w / 2);
  const dx = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
  const dz = Math.abs(a.z - b.z) - (a.h + b.h) / 2;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
}

export const holeRadius = (pad: PadDef) => (pad.hole ?? Math.min(pad.w, pad.h) * 0.5) / 2;
/** Radius of the lead in a through hole. */
export const leadRadius = (pad: PadDef) => holeRadius(pad) * 0.65;

/** Unit direction from the covered part of a surface pad to its bare part. */
export function padOutward(board: BoardDef, pad: PadDef): Pt {
  const slot: SlotDef | undefined = board.slots.find((s) => s.ref === pad.slot);
  const dx = pad.x - (slot?.x ?? 0);
  const dz = pad.z - (slot?.z ?? 0);
  // Gull-wing and castellated pads are longer along the lead. Chip pads are wide across it.
  let alongX = Math.abs(dx) >= Math.abs(dz);
  if (slot?.package !== '0805' && Math.max(pad.w, pad.h) > 1.1 * Math.min(pad.w, pad.h)) alongX = pad.w > pad.h;
  const d = alongX ? dx : dz;
  let sign = d < 0 ? -1 : 1;
  // Pads in one row through the slot centre: the component extends to the back (-z at rot 0).
  if (Math.abs(d) < 0.05) sign = slot?.rot === 180 || slot?.rot === 270 ? -1 : 1;
  return alongX ? { x: sign, z: 0 } : { x: 0, z: sign };
}

interface SurfaceFrame { out: Pt; len: number; cover: number }
function surfaceFrame(board: BoardDef, pad: PadDef): SurfaceFrame {
  const out = padOutward(board, pad);
  const len = out.x !== 0 ? pad.w : pad.h;
  return { out, len, cover: COVER[pad.kind === 'edge' ? 'edge' : 'smd'] * len };
}
/** Position along the pad: 0 at the covered inner edge, len at the bare outer edge. */
const along = (pad: PadDef, f: SurfaceFrame, p: Pt) => (p.x - pad.x) * f.out.x + (p.z - pad.z) * f.out.z + f.len / 2;

/** Below this position the tip rests on the lead or terminal and does not reach the pad. */
const padStartTht = (pad: PadDef, tip: TipKind) => Math.max(holeRadius(pad) - TIP_RADIUS[tip], 0.1);
const padStartSurface = (f: SurfaceFrame, tip: TipKind) => Math.max(f.cover - TIP_RADIUS[tip], 0);

function coupling(board: BoardDef, pad: PadDef, p: Pt, tip: TipKind): { padK: number; leadK: number } {
  const r = TIP_RADIUS[tip];
  const reach = clamp01((r - padDistance(pad, p)) / (RAMP * r));
  if (pad.kind === 'tht') {
    const d = Math.hypot(p.x - pad.x, p.z - pad.z);
    return {
      padK: Math.min(reach, clamp01((d - padStartTht(pad, tip)) / PAD_RAMP[tip])),
      leadK: clamp01((leadRadius(pad) + r - d) / (RAMP * r)),
    };
  }
  const f = surfaceFrame(board, pad);
  const u = along(pad, f, p);
  return {
    padK: Math.min(reach, clamp01((u - padStartSurface(f, tip)) / PAD_RAMP[tip])),
    leadK: Math.min(reach, clamp01((f.cover + r - u) / (RAMP * r))),
  };
}

/** Joint whose pad is nearest to p, when the pad edge is within maxDist. A point on the pad has distance 0. */
export function nearestJoint(board: BoardDef, p: Pt, maxDist: number): string | null {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  let best: string | null = null;
  let bestD = Infinity;
  let bestC = Infinity;
  for (const pad of board.pads) {
    const d = Math.max(0, padDistance(pad, p));
    const c = Math.hypot(p.x - pad.x, p.z - pad.z);
    if (d > maxDist || d > bestD + 1e-9 || (d > bestD - 1e-9 && c >= bestC)) continue;
    best = pad.id;
    bestD = d;
    bestC = c;
  }
  return best;
}

/** What the tip touches when it rests at p, and how well (0..1) it touches the pad and the lead. */
export function contactAt(board: BoardDef, p: Pt, tip: TipKind): { joint: string | null; padK: number; leadK: number } {
  const id = nearestJoint(board, p, TIP_RADIUS[tip]);
  if (id === null) return { joint: null, padK: 0, leadK: 0 };
  const k = coupling(board, padById(board, id), p, tip);
  if (k.padK + k.leadK < 0.02) return { joint: null, padK: 0, leadK: 0 };
  return { joint: id, ...k };
}

/** Coupling from which a clean tip at 350 °C brings a normal pad or lead above 217 °C within about 2.5 s. The chisel tip has more area. */
export const GOOD_CONTACT: Record<TipKind, number> = { conical: 0.4, chisel: 0.2 };

/** What the tip would heat well if it rested at p. For the marker that the interface shows before a press. */
export function contactPreview(board: BoardDef, p: Pt, tip: TipKind): { joint: string | null; pad: boolean; lead: boolean } {
  const c = contactAt(board, p, tip);
  return { joint: c.joint, pad: c.padK >= GOOD_CONTACT[tip], lead: c.leadK >= GOOD_CONTACT[tip] };
}

/** How well (0..1) the side of a tip at p touches the pad of a joint that is not its main contact. */
export function sideContactAt(board: BoardDef, p: Pt, tip: TipKind, jointId: string): number {
  const pad = padById(board, jointId);
  return clamp01((TIP_RADIUS[tip] - padDistance(pad, p)) / (RAMP * TIP_RADIUS[tip]));
}

function clearance(board: BoardDef, pad: PadDef, p: Pt): number {
  let min = 5;
  for (const other of board.pads) if (other !== pad) min = Math.min(min, padDistance(other, p));
  return min;
}

const DIRS: Pt[] = [0, 4, 2, 6, 1, 3, 5, 7].map((i) => ({
  x: Math.round(Math.sin((i * Math.PI) / 4) * 1e6) / 1e6,
  z: Math.round(Math.cos((i * Math.PI) / 4) * 1e6) / 1e6,
}));

/** The canonical place for the tip on a joint. The place points away from neighbour pads. */
export function spotPoint(board: BoardDef, jointId: string, spot: Spot, tip: TipKind): Pt {
  const pad = padById(board, jointId);
  const r = TIP_RADIUS[tip];
  if (pad.kind === 'tht') {
    if (spot === 'lead') return { x: pad.x, z: pad.z };
    const lead = leadRadius(pad);
    const d = spot === 'pad'
      ? lead + r + 0.03
      : Math.min((padStartTht(pad, tip) + PAD_RAMP[tip] + lead + (1 - RAMP) * r) / 2, Math.min(pad.w, pad.h) / 2);
    let best = { x: pad.x, z: pad.z + d };
    let bestC = -Infinity;
    for (const dir of DIRS) {
      const p = { x: pad.x + dir.x * d, z: pad.z + dir.z * d };
      const c = clearance(board, pad, p);
      if (c > bestC + 1e-6) { best = p; bestC = c; }
    }
    return best;
  }
  const f = surfaceFrame(board, pad);
  const start = padStartSurface(f, tip);
  const u = spot === 'lead' ? start
    : spot === 'pad' ? f.cover + r + 0.03
    : (start + PAD_RAMP[tip] + f.cover + (1 - RAMP) * r) / 2;
  const s = Math.min(u, spot === 'both' ? f.len : Infinity) - f.len / 2;
  return { x: pad.x + f.out.x * s, z: pad.z + f.out.z * s };
}

/** A point where pad and lead meet, on the far side from the iron. The wire touches both there. With ironAt null, the iron is assumed at the 'both' place. */
export function feedPoint(board: BoardDef, jointId: string, ironAt: Pt | null): Pt {
  const pad = padById(board, jointId);
  const iron = ironAt ?? spotPoint(board, jointId, 'both', 'conical');
  const options: Pt[] = [];
  if (pad.kind === 'tht') {
    const d = Math.min(leadRadius(pad) + 0.35, Math.min(pad.w, pad.h) / 2 - 0.1);
    for (const dir of DIRS) options.push({ x: pad.x + dir.x * d, z: pad.z + dir.z * d });
  } else {
    // Near the edge of the terminal, at the two sides of the pad.
    const f = surfaceFrame(board, pad);
    const side = (f.out.x !== 0 ? pad.h : pad.w) / 2 - 0.05;
    for (const du of [0, WIRE_REACH - 0.01, 0.01 - WIRE_REACH]) for (const v of [side, -side]) {
      const u = Math.max(0.05, Math.min(f.len - 0.05, f.cover + du)) - f.len / 2;
      options.push({ x: pad.x + f.out.x * u + f.out.z * v, z: pad.z + f.out.z * u + f.out.x * v });
    }
  }
  let best = options[0];
  let bestS = -Infinity;
  for (const p of options) {
    const s = Math.min(Math.hypot(p.x - iron.x, p.z - iron.z), 1.6) + 0.4 * Math.min(clearance(board, pad, p), 0.6);
    if (s > bestS + 1e-6) { best = p; bestS = s; }
  }
  return best;
}

/** What the end of the solder wire touches at p. For a joint, `surface` says which part of it. */
export function feedTargetAt(
  board: BoardDef, p: Pt, iron: IronState, tip: TipKind,
): { target: 'joint' | 'tip' | 'board'; jointId: string | null; surface?: FeedSurface } {
  if (iron.where !== 'stand' && Math.hypot(p.x - iron.x, p.z - iron.z) <= TIP_FEED_RADIUS[tip]) return { target: 'tip', jointId: null };
  const jointId = nearestJoint(board, p, FEED_MARGIN);
  if (jointId === null) return { target: 'board', jointId: null };
  return { target: 'joint', jointId, surface: feedSurface(padById(board, jointId), p, board) };
}

/**
 * Which surface the wire touches on a joint: only the lead when it stands on the lead, only the pad when
 * it is too far from the lead, and both in between. A surface pad needs the board to find its terminal;
 * without the board the result for a surface pad is 'both'.
 */
export function feedSurface(pad: PadDef, p: Pt, board?: BoardDef): FeedSurface {
  if (pad.kind === 'tht') {
    const d = Math.hypot(p.x - pad.x, p.z - pad.z);
    const lead = leadRadius(pad);
    return d < lead * 0.8 ? 'lead' : d > lead + WIRE_REACH ? 'pad' : 'both';
  }
  if (!board) return 'both';
  const f = surfaceFrame(board, pad);
  const u = along(pad, f, p) - f.cover;
  return u < -WIRE_REACH ? 'lead' : u > WIRE_REACH ? 'pad' : 'both';
}

/** Solder volume that makes an ideal joint on this pad, mm³. */
export function solderTarget(pad: PadDef, thickness: number): number {
  if (pad.kind !== 'tht') return Math.max(0.3, pad.w * pad.h * 0.3);
  const hole = holeRadius(pad);
  const lead = leadRadius(pad);
  const ring = pad.shape === 'round' ? (Math.PI * pad.w * pad.w) / 4 : pad.w * pad.h;
  const barrel = Math.PI * (hole * hole - lead * lead) * thickness;
  const fillet = 0.33 * (ring - Math.PI * lead * lead);
  return barrel + fillet;
}
