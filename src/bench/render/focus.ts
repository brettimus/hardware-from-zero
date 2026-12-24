/**
 * Where the visible joint of a pad is. The camera (camera.ts) and the marks of the interface use it.
 * Pure functions of the board. No Three.js.
 */
import type { BoardDef, PadDef } from '../contract';
import { padOutward } from '../sim/geometry';
import { type Terminal, terminal } from './parts/leads';

export interface JointFocus {
  /** Board point of the middle of the visible joint. */
  x: number;
  z: number;
  /** Height of that point above the board surface, mm. Pass it to Stage.project(point, lift). */
  lift: number;
  /** Size of the visible joint along board x and board z, mm. */
  w: number;
  h: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface SurfacePad {
  /** Unit direction from the part to the bare end of the pad. */
  u: { x: number; z: number };
  /** Half the pad size along u and across it. */
  half: number;
  wide: number;
  term: Terminal;
  /** Outer end of the terminal, as a distance along u from the pad centre. */
  faceAt: number;
}

/** Sizes of a surface pad and of the terminal on it. */
export function surfacePad(board: BoardDef, pad: PadDef): SurfacePad {
  const slot = board.slots.find((s) => s.ref === pad.slot), u = padOutward(board, pad), alongX = Math.abs(u.x) > 0.5;
  const half = (alongX ? pad.w : pad.h) / 2, wide = (alongX ? pad.h : pad.w) / 2;
  const term = terminal(slot?.package ?? '0805', slot ? slot.given ?? slot.answer : '', slot ? Math.abs((pad.x - slot.x) * u.x + (pad.z - slot.z) * u.z) : 1.15, half * 2);
  return { u, half, wide, term, faceAt: clamp(term.face, -half * 0.7, half - 0.2) };
}

/**
 * The middle of the visible joint. Lead in a hole: on the pad centre, at half the height of a good joint.
 * Surface pad: between the terminal of the part and the bare end of the pad.
 */
export function jointFocusPoint(board: BoardDef, padId: string): JointFocus {
  const pad = board.pads.find((p) => p.id === padId);
  if (!pad) throw new Error(`Unknown pad: ${padId}`);
  if (pad.kind === 'tht') return { x: pad.x, z: pad.z, lift: 0.45, w: pad.w, h: pad.h };
  const { u, half, wide, term, faceAt } = surfacePad(board, pad);
  // A formed lead has solder on all sides of its foot, so the joint starts at the inner end of the foot.
  const from = term.back !== undefined ? Math.max(-half, term.back - 0.1) : faceAt, mid = (from + half) / 2, len = half - from, alongX = Math.abs(u.x) > 0.5;
  return { x: pad.x + u.x * mid, z: pad.z + u.z * mid, lift: Math.min(0.4, term.h / 2), w: alongX ? len : wide * 2, h: alongX ? wide * 2 : len };
}
