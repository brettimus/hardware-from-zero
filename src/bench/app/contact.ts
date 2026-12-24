/** What the tip and the wire will touch, for the marks over the board. Pure functions. */
import type { BoardDef, IronState, Pt, SlotDef, TipKind } from '../contract';
import { feedTargetAt } from '../sim/geometry';

/** What the wire end will touch at p. 'other': a joint that the iron does not heat. */
export function wireAt(board: BoardDef, p: Pt, iron: IronState, tip: TipKind): 'joint' | 'tip' | 'board' | 'other' {
  const f = feedTargetAt(board, p, iron, tip);
  return f.target === 'joint' && f.jointId !== iron.joint ? 'other' : f.target;
}

/** Area of the pads of a slot. A part in a socket has the pads of the socket. */
export function slotBox(board: BoardDef, s: SlotDef): { x0: number; x1: number; z0: number; z1: number } {
  const src = s.mount === 'plug' ? board.slots.find((x) => x.ref === s.into) ?? s : s;
  const pads = board.pads.filter((p) => src.pads.includes(p.id));
  const xs = pads.map((p) => p.x), zs = pads.map((p) => p.z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
export function slotDistance(board: BoardDef, s: SlotDef, p: Pt): number {
  const b = slotBox(board, s);
  return Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1));
}
