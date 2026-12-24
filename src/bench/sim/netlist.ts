/**
 * Pins, pads and copper nets.
 *
 * A pad has a fixed place on the board. A pin belongs to a part. The two numbers are
 * equal in the reference orientation and differ when the part is turned 180 degrees.
 */
import type { BoardDef, BridgeState, PackageId, PartKind, PartType } from '../contract';

/** Packages where a half turn moves each pin to the opposite row. */
const TWO_ROWS: ReadonlySet<PackageId> = new Set<PackageId>(['dip-8', 'module-edge']);

function checkIndex(what: string, k: number, pins: number): void {
  if (!Number.isInteger(k) || k < 1 || k > pins) throw new Error(`${what} ${k} is outside 1..${pins}`);
}

/** The pin (1-based) that sits on a pad (1-based). */
export function pinAtPad(pkg: PackageId, pins: number, flipped: boolean, padIndex: number): number {
  checkIndex('Pad index', padIndex, pins);
  if (!flipped) return padIndex;
  return TWO_ROWS.has(pkg) ? ((padIndex - 1 + pins / 2) % pins) + 1 : pins + 1 - padIndex;
}

/** The pad (1-based) that holds a pin (1-based). A half turn is its own inverse, so the rule is the same. */
export function padOfPin(pkg: PackageId, pins: number, flipped: boolean, pin: number): number {
  checkIndex('Pin', pin, pins);
  return pinAtPad(pkg, pins, flipped, pin);
}

/** Pin names for two-lead parts whose catalogue entry has no pinNames. */
const DEFAULT_NAMES: Partial<Record<PartKind, string[]>> = {
  led: ['A', 'K'],
  diode: ['A', 'K'],
  capacitor: ['+', '-'],
};

const ALIASES: Record<string, string> = {
  ANODE: 'A', CATHODE: 'K', C: 'K', POS: '+', PLUS: '+', NEG: '-', MINUS: '-', '−': '-',
};

/**
 * Resolve a pin number or a pin name to a 1-based pin number.
 * Names ignore case. When several pins share a name, the first one is returned.
 * Throws when the part has no such pin.
 */
export function pinNumber(type: PartType, pin: number | string): number {
  if (typeof pin === 'number') {
    checkIndex(`${type.id}: pin`, pin, type.pins);
    return pin;
  }
  const want = pin.trim().toUpperCase();
  const names = (type.props?.pinNames ?? DEFAULT_NAMES[type.kind] ?? []).slice(0, type.pins).map((n) => n.trim().toUpperCase());
  let i = names.indexOf(want);
  if (i < 0) {
    const canon = (s: string) => ALIASES[s] ?? s;
    i = names.findIndex((n) => canon(n) === canon(want));
  }
  if (i >= 0) return i + 1;
  if (/^\d+$/.test(want)) return pinNumber(type, Number(want));
  throw new Error(`${type.id} has no pin named "${pin}"`);
}

/**
 * Join the nets that solder bridges connect. The returned function maps a net to the
 * representative of its group: the net of that group that appears first on the board.
 * A net that no bridge touches, or that the board does not have, maps to itself.
 */
export function mergedNets(board: Pick<BoardDef, 'pads'>, bridges: readonly BridgeState[]): (net: string) => string {
  const order = new Map<string, number>();
  const netOf = new Map<string, string>();
  for (const p of board.pads) {
    netOf.set(p.id, p.net);
    if (!order.has(p.net)) order.set(p.net, order.size);
  }
  const parent = new Map<string, string>();
  const find = (net: string): string => {
    let n = net;
    for (let up = parent.get(n); up !== undefined; up = parent.get(n)) n = up;
    return n;
  };
  for (const { a, b } of bridges) {
    const na = netOf.get(a);
    const nb = netOf.get(b);
    if (na === undefined || nb === undefined) continue;
    const ra = find(na);
    const rb = find(nb);
    if (ra === rb) continue;
    if (order.get(ra)! < order.get(rb)!) parent.set(rb, ra);
    else parent.set(ra, rb);
  }
  return find;
}
