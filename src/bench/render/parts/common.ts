/** Shared context for the component model builders. */
import type { PartType } from '../../contract';
import type { Mats } from '../api';
import { CylinderGeometry } from 'three';
import { type Bag, type P3, PAD_T, box, can, merge, sweep } from './geo';

/** Lead length below the solder side of the board, in mm. */
export const OUT = { long: 3, rigid: 1.8, cut: 1 };

export interface Ctx {
  bag: Bag;
  type: PartType;
  mats: Mats;
  /** Pads in the part frame: x runs along the first pad row from pad 1; +z is the front of the part. Index 0 = pad 1. */
  lp: { x: number; z: number; w: number; h: number }[];
  /** Board thickness. */
  T: number;
  /** Height of the seating plane: 0 on the board, or the top of the socket for a plugged IC. */
  y0: number;
  /** True for a part that pushes into a socket. */
  plug: boolean;
}

/** Copper pad height: surface-mount terminals rest here. */
export const SEAT = PAD_T;

export const COLORS: Record<string, number> = {
  red: 0xe0201b, green: 0x18a83c, blue: 0x2456e8, yellow: 0xf2b90f, white: 0xf1f3f6, black: 0x17181a, orange: 0xf0701a,
};
export const GLOW: Record<string, number> = {
  red: 0xff0d06, green: 0x08e02c, blue: 0x1548ff, yellow: 0xffa404, white: 0xe6ecff, orange: 0xff5a06, black: 0xffffff,
};
export const BAND: Record<string, number> = {
  black: 0x111111, brown: 0x6a3410, red: 0xc8161b, orange: 0xf0761b, yellow: 0xf3cf16, green: 0x1a8a3a, blue: 0x1c4fc0,
  violet: 0x7b35a8, purple: 0x7b35a8, grey: 0x84868a, gray: 0x84868a, white: 0xf4f4f0, gold: 0xb98a2c, silver: 0xb4b8bc,
};

/** 1-based pin whose name matches, or the default. */
export function pinNamed(t: PartType, re: RegExp, dflt: number): number {
  const i = (t.props?.pinNames ?? []).findIndex((n) => re.test(n.trim()));
  return i >= 0 ? i + 1 : dflt;
}
export const isK = /^(k|c|cathode|kathode|-|−|neg.*)$/i;
export const isA = /^(a|anode|\+|pos.*)$/i;
/** Cathode pin of a diode or LED. Without pin names, pin 1 is the cathode. */
export function cathode(t: PartType): number {
  const k = pinNamed(t, isK, 0);
  if (k) return k;
  const a = pinNamed(t, isA, 0);
  return a ? 3 - a : 1;
}
/** Positive pin of a two-pin part. Without pin names, pin 1 is positive. */
export function positive(t: PartType): number {
  const p = pinNamed(t, /^(\+|a|anode|pos.*|v\+|vcc|vbat|bat\+?|red)$/i, 0);
  if (p) return p;
  const n = pinNamed(t, /^(-|−|k|neg.*|gnd|black)$/i, 0);
  return n ? 3 - n : 1;
}

/** Round wire lead of one pin: follows `path`, then goes down through the hole. The last part can be cut off. */
export function wireLead(c: Ctx, pin: number, path: P3[], r = 0.27, extra = 0): void {
  const p = c.lp[pin];
  const y1 = -c.T - OUT.cut, y2 = -c.T - OUT.long - extra;
  c.bag.add(c.mats.tin, 'lead', sweep([...path, [p.x, y1, p.z]], [0, 0, 1], { r, seg: 8 }));
  c.bag.tail(pin, c.mats.tin, can(r, y1 - y2, 0, p.x, y2, p.z, 8));
}

/** Stiff rectangular pin from y down through the hole, with a slightly narrower end. */
export function pinLead(c: Ctx, pin: number, yTop: number, w = 0.5, d = 0.5, mat = c.mats.tin, out = OUT.rigid): void {
  const p = c.lp[pin];
  const y1 = -c.T - OUT.cut, y2 = -c.T - out;
  c.bag.add(mat, 'lead', sweep([[p.x, yTop, p.z], [p.x, y1, p.z]], [1, 0, 0], { w, t: d }));
  const tip = Math.min(w, d) * 0.6;
  const end = new CylinderGeometry(0.5 * Math.SQRT2, 0.28 * Math.SQRT2, tip, 4, 1).toNonIndexed().rotateY(Math.PI / 4).scale(w, 1, d);
  end.computeVertexNormals();
  c.bag.tail(pin, mat, merge([box(w, y1 - y2 - tip, d, p.x, (y1 + y2 + tip) / 2, p.z), end.translate(p.x, y2 + tip / 2, p.z)]));
}
