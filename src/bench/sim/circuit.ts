/**
 * The assembled board as a circuit: what evaluate() can ask, and what the meter shows.
 */
import type {
  BoardDef, CircuitCtx, Electrical, IWorld, MeterReading, OutputState, PartType, PinRef, PlacedPart, SlotDef, Symptom,
  TestResult,
} from '../contract';
import { mergedNets, padOfPin, pinNumber } from './netlist';

/** The part of IWorld that this file reads. */
export type CircuitWorld = Pick<IWorld, 'joints' | 'bridges' | 'partHeat' | 'electrical'>;
/** Placed parts, as a list or keyed by slot reference. */
export type PlacedParts = readonly PlacedPart[] | Readonly<Record<string, PlacedPart>>;
export type GetPart = (id: string) => PartType | null | undefined;

const OK_OHMS = 0.02;
const BRIDGE_OHMS = 0.05;
const SWITCH_OHMS = 0.1;
/** The meter beeps below this resistance. */
export const BEEP_OHMS = 50;

/** Seeded generator, 0 <= x < 1. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resistance of a weak joint, 5 Ω to 50 Ω. The same seed and pad always give the same value. */
export function weakJointOhms(seed: number, padId: string): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < padId.length; i++) h = Math.imul(h ^ padId.charCodeAt(i), 0x01000193) >>> 0;
  return 5 + 45 * mulberry32(h)();
}

function placedByRef(placed: PlacedParts): Map<string, PlacedPart> {
  const list: readonly PlacedPart[] = Array.isArray(placed) ? placed : Object.values(placed);
  return new Map(list.map((p) => [p.ref, p]));
}

// ------------------------------------------------------------------ context

export interface CircuitInit {
  board: BoardDef;
  world: CircuitWorld;
  placed: PlacedParts;
  getPart: GetPart;
  supply: { volts: number; limitMa: number };
  seed: number;
  /** Positions of ProjectDef.inputs, by slot reference. A control that is not here is at 0. */
  inputs?: Readonly<Record<string, 0 | 1>>;
}

/**
 * Build the context for ProjectDef.evaluate(). It is a snapshot: create a new one after the board changes.
 *
 * A part in a 'plug' slot has no joints of its own. Its pins use the joints of the socket below it,
 * and they are open while the socket is missing. A pin name that the placed part does not have is
 * also open, because the player can put a different part in the slot.
 */
export function createCircuit({ board, world, placed, getPart, supply, seed, inputs = {} }: CircuitInit): CircuitCtx {
  const parts = placedByRef(placed);
  const slots = new Map(board.slots.map((s) => [s.ref, s]));
  const pads = new Map(board.pads.map((p) => [p.id, p]));
  const state = new Map(board.pads.map((p) => [p.id, world.electrical(p.id)]));
  const damaged = new Set(Object.keys(world.partHeat).filter((ref) => world.partHeat[ref].damaged));
  const find = mergedNets(board, world.bridges);

  function partIn(ref: string): { slot: SlotDef; put: PlacedPart; type: PartType } | null {
    const slot = slots.get(ref);
    const put = parts.get(ref);
    const type = put && getPart(put.partId);
    return slot && put && type ? { slot, put, type } : null;
  }

  function padId(ref: string, pin: number | string): string | null {
    const f = partIn(ref);
    if (!f) return null;
    let k: number;
    try {
      k = padOfPin(f.slot.package, f.type.pins, f.put.flipped, pinNumber(f.type, pin));
    } catch {
      return null;
    }
    if (f.slot.mount === 'solder') return f.slot.pads[k - 1] ?? null;
    const socket = f.slot.into === undefined ? null : partIn(f.slot.into);
    return socket?.slot.pads[k - 1] ?? null;
  }

  const joint = (ref: string, pin: number | string): Electrical => {
    const id = padId(ref, pin);
    return id === null ? 'open' : state.get(id) ?? 'open';
  };
  const net = (ref: string, pin: number | string): string | null => {
    const id = padId(ref, pin);
    if (id === null || (state.get(id) ?? 'open') === 'open') return null;
    return find(pads.get(id)!.net);
  };

  return {
    supply: { volts: supply.volts, limitMa: supply.limitMa },
    part(ref) {
      const f = partIn(ref);
      return f && { type: f.type, flipped: f.put.flipped, damaged: damaged.has(ref) };
    },
    joint,
    net,
    same(a, b) {
      const na = net(...a);
      return na !== null && na === net(...b);
    },
    on(a, name) {
      const na = net(...a);
      return na !== null && na === find(name);
    },
    shorted: (a, b) => a !== b && find(a) === find(b),
    weak: (...pins) => pins.some((p) => joint(...p) === 'weak'),
    rng: mulberry32(seed),
    input: (ref) => inputs[ref] ?? 0,
  };
}

// -------------------------------------------------------------------- meter

export interface MeterInit {
  board: BoardDef;
  world: CircuitWorld;
  placed: PlacedParts;
  getPart: GetPart;
  /** Selects the resistance of weak joints. Default 1. */
  seed?: number;
  /** Which outer pin a slide switch connects to its middle pin, or 'off'. Default 1. */
  switches?: Readonly<Record<string, 1 | 3 | 'off'>>;
  /**
   * Positions of ProjectDef.inputs. At 1 the lever is at pad 1 of the switch, and at 0 it is at pad 3. The lever moves on
   * the board, so the pad counts and not the pin. This wins over `switches`.
   */
  inputs?: Readonly<Record<string, 0 | 1>>;
}

type EdgeKind = 'joint' | 'weak' | 'bridge' | 'resistor' | 'switch';
interface Edge { a: string; b: string; ohms: number; kind: EdgeKind; ref?: string }

/** Lowest-resistance path from a to b. Null when nothing connects them. */
function bestPath(edges: readonly Edge[], a: string, b: string): { ohms: number; used: Edge[] } | null {
  const near = new Map<string, Edge[]>();
  const add = (n: string, e: Edge) => { const l = near.get(n); if (l) l.push(e); else near.set(n, [e]); };
  for (const e of edges) { add(e.a, e); add(e.b, e); }
  const dist = new Map<string, number>([[a, 0]]);
  const via = new Map<string, Edge>();
  const done = new Set<string>();
  for (;;) {
    let n: string | null = null;
    for (const [k, d] of dist) if (!done.has(k) && (n === null || d < dist.get(n)!)) n = k;
    if (n === null) return null;
    if (n === b) break;
    done.add(n);
    for (const e of near.get(n) ?? []) {
      const m = e.a === n ? e.b : e.a;
      const d = dist.get(n)! + e.ohms;
      if (d < (dist.get(m) ?? Infinity)) { dist.set(m, d); via.set(m, e); }
    }
  }
  const used: Edge[] = [];
  for (let n = b; n !== a;) {
    const e = via.get(n)!;
    used.push(e);
    n = e.a === n ? e.b : e.a;
  }
  return { ohms: dist.get(b)!, used };
}

/** Resistance as text: '0.1 Ω', '220 Ω', '4.7 kΩ'. */
export function formatOhms(ohms: number): string {
  if (!Number.isFinite(ohms)) return 'open';
  const [v, unit] = ohms >= 999_500 ? [ohms / 1e6, 'MΩ'] : ohms >= 999.5 ? [ohms / 1e3, 'kΩ'] : [ohms, 'Ω'];
  const text = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  return `${text.includes('.') ? text.replace(/\.?0+$/, '') : text} ${unit}`;
}

const isGround = (net: string) => /^(gnd|vss|0v)$/i.test(net);
const isSupply = (net: string) => /^(vcc|vdd|vin|vbus|vbat|\d+v\d*)$/i.test(net) && !isGround(net);
const isSupplyPair = (a: string, b: string) => (isSupply(a) && isGround(b)) || (isSupply(b) && isGround(a));
/**
 * Name of a net for the player: the name of its test point, the same as on the button for the measurement ('5 V input', 'VCC').
 * A net with no test point: '3V3' -> '3.3 V', '5V' -> '5 V'.
 */
const netName = (board: BoardDef, net: string) => board.probes.find((p) => p.net === net)?.label.replace(/ (test point|pad)$/i, '') ?? net.replace(/^(\d+)V(\d*)$/i, (_, a: string, b: string) => `${a}${b ? `.${b}` : ''} V`);

/**
 * Continuity reading between two probe places. A pad id is the part lead at that joint, or the bare pad
 * when no lead is there. A ProbePoint id is the copper of its net.
 */
export function meterRead({ board, world, placed, getPart, seed = 1, switches = {}, inputs = {} }: MeterInit, a: string, b: string): MeterReading {
  const parts = placedByRef(placed);
  const pads = new Map(board.pads.map((p) => [p.id, p]));
  const copper = (net: string) => `net:${net}`;
  const lead = (id: string) => `lead:${id}`;
  const hasLead = (id: string) => parts.has(pads.get(id)!.slot) && world.joints[id]?.hasLead !== false;

  const resolve = (id: string): { node: string; net: string; pad: string | null } | null => {
    const pad = pads.get(id);
    if (pad) return hasLead(id) ? { node: lead(id), net: pad.net, pad: id } : { node: copper(pad.net), net: pad.net, pad: null };
    const probe = board.probes.find((p) => p.id === id);
    return probe ? { node: copper(probe.net), net: probe.net, pad: null } : null;
  };
  const read = (ohms: number, note: string): MeterReading => ({ mode: 'continuity', ohms, beep: ohms < BEEP_OHMS, note });

  const pa = resolve(a);
  const pb = resolve(b);
  if (!pa || !pb) return read(Infinity, 'A probe does not touch metal, so there is no reading.');
  if (a === b) return read(0, 'Both probes touch the same place. The beep shows that the meter works.');

  const edges: Edge[] = [];
  /** The same board with every open joint repaired. It tells an open joint from two places that nothing connects. */
  const repaired: Edge[] = [];
  const push = (e: Edge) => { edges.push(e); repaired.push(e); };
  for (const p of board.pads) {
    if (!hasLead(p.id)) continue;
    const at = { a: lead(p.id), b: copper(p.net) };
    const el = world.electrical(p.id);
    if (el === 'ok') push({ ...at, ohms: OK_OHMS, kind: 'joint' });
    else if (el === 'weak') push({ ...at, ohms: weakJointOhms(seed, p.id), kind: 'weak' });
    else repaired.push({ ...at, ohms: OK_OHMS, kind: 'joint' });
  }
  for (const br of world.bridges) {
    const x = pads.get(br.a);
    const y = pads.get(br.b);
    if (x && y && x.net !== y.net) push({ a: copper(x.net), b: copper(y.net), ohms: BRIDGE_OHMS, kind: 'bridge' });
  }
  for (const slot of board.slots) {
    const put = parts.get(slot.ref);
    const type = put && getPart(put.partId);
    if (!put || !type || slot.mount !== 'solder') continue;
    const link = (i: number, j: number, ohms: number, kind: EdgeKind) => {
      const x = slot.pads[i - 1];
      const y = slot.pads[j - 1];
      if (x && y && hasLead(x) && hasLead(y)) push({ a: lead(x), b: lead(y), ohms, kind, ref: slot.ref });
    };
    if (type.kind === 'resistor' && type.value !== undefined) link(1, 2, type.value, 'resistor');
    if (type.kind === 'switch') {
      const to = switches[slot.ref] ?? 1;
      const at = inputs[slot.ref];
      if (at !== undefined) link(2, at === 1 ? 1 : 3, SWITCH_OHMS, 'switch');
      else if (to !== 'off') link(padOfPin(slot.package, type.pins, put.flipped, 2), padOfPin(slot.package, type.pins, put.flipped, to), SWITCH_OHMS, 'switch');
    }
  }

  const path = bestPath(edges, pa.node, pb.node);
  if (!path) {
    const ownJoint = pa.net === pb.net && (pa.pad === null) !== (pb.pad === null);
    if (ownJoint) return read(Infinity, 'No connection. The lead does not connect to the copper, so this joint is open.');
    if (bestPath(repaired, pa.node, pb.node)) {
      return read(Infinity, pa.net === pb.net
        ? 'No connection. The copper joins these two places, so at least one of the two joints is open.'
        : 'No connection. A part and the copper must join these two places, so a joint between them is open.');
    }
    // An open lead says nothing about the copper, so both probes must reach their own net.
    const onNet = (p: { node: string; net: string }) => p.node === copper(p.net) || bestPath(edges, p.node, copper(p.net)) !== null;
    if (isSupplyPair(pa.net, pb.net) && onNet(pa) && onNet(pb)) {
      return read(Infinity, `No connection between ${netName(board, pa.net)} and ${netName(board, pb.net)}. That is correct.`);
    }
    const link = (kinds: string[]) => board.slots.find((s) => {
      const type = parts.has(s.ref) ? getPart(parts.get(s.ref)!.partId) : null;
      const nets = s.pads.map((id) => pads.get(id)!.net);
      return type && kinds.includes(type.kind) && nets.includes(pa.net) && nets.includes(pb.net);
    });
    const open = link(['switch']);
    if (open) return read(Infinity, `No connection. The switch ${open.ref} does not join these two places in its present position.`);
    const between = link(['led', 'diode', 'capacitor']);
    return read(Infinity, between
      ? `No connection. ${between.ref} is between these two places, and this meter mode does not measure through it.`
      : 'No connection. These two places are on different copper, and nothing joins them.');
  }

  const ohms = Math.round(path.ohms * 1000) / 1000;
  const used = (kind: EdgeKind) => path.used.filter((e) => e.kind === kind);
  const value = formatOhms(ohms);
  const refs = [...new Set(used('resistor').map((e) => e.ref!))];
  if (refs.length > 0) {
    const via = `The path goes through ${refs.join(' and ')}, so the meter shows ${value}.`;
    return read(ohms, used('bridge').length > 0 ? `${via} It also goes through a solder bridge.` : via);
  }
  if (used('bridge').length > 0) {
    return read(ohms, `Solder joins two pieces of copper that must stay apart. Look for a bridge. The path has ${value}.`);
  }
  if (used('weak').length > 0) {
    return read(ohms, `The path has ${value}. Good joints have much less than 1 Ω, so a joint here is weak.`);
  }
  const sw = used('switch')[0];
  if (sw) return read(ohms, `The switch ${sw.ref} is closed and joins these two places.`);
  if (used('joint').length > 0) {
    return read(ohms, pa.pad !== null && pb.pad !== null
      ? 'The same copper joins these two places, and both joints conduct.'
      : 'The lead connects to the copper, so this joint conducts.');
  }
  return read(ohms, 'These two places share the same copper.');
}

// --------------------------------------------------- helpers for evaluate()

/** Current through an LED and its series resistor, in mA. 0 below the forward voltage. Infinity with no resistance. */
export function ledCurrentMa(volts: number, vf: number, ohms: number): number {
  if (volts <= vf) return 0;
  return ohms > 0 ? ((volts - vf) / ohms) * 1000 : Infinity;
}

/** Brightness 0..1 for OutputState. The square root follows how the eye judges light. fullMa gives 1. */
export function ledBrightness(ma: number, fullMa = 10): number {
  return Math.sqrt(Math.min(1, Math.max(0, ma / fullMa)));
}

/** A place on a series path: a pin of a part, or the name of a board net. */
export type PathPoint = PinRef | string;

export interface PathCheck {
  ok: boolean;
  /** True when a joint on the path is weak. */
  weak: boolean;
  /**
   * First reason why the path fails, or null.
   * missing-part: a slot is empty. open-joint: a pin does not reach its pad.
   * reversed: the path works if the parts in `refs` are turned round. wrong-net: the pins are on different nets.
   */
  reason: 'missing-part' | 'open-joint' | 'reversed' | 'wrong-net' | null;
  /** Slots involved in the failure. */
  refs: string[];
}

/**
 * Check a series path, for example ['VCC', ['R1', 1], ['R1', 2], ['D1', 'A'], ['D1', 'K'], 'GND'].
 * Two neighbours on the list with the same ref mean "through this part". All other neighbours must
 * share a net. A two-pin part that is not polarized can sit either way round.
 */
export function seriesPath(ctx: CircuitCtx, path: readonly PathPoint[]): PathCheck {
  const pins = path.filter((p): p is PinRef => typeof p !== 'string');
  const weak = ctx.weak(...pins);
  const refsWhere = (test: (p: PinRef) => boolean) => [...new Set(pins.filter(test).map((p) => p[0]))];

  const missing = refsWhere(([ref]) => ctx.part(ref) === null);
  if (missing.length > 0) return { ok: false, weak, reason: 'missing-part', refs: missing };
  const open = refsWhere((p) => ctx.joint(...p) === 'open');
  if (open.length > 0) return { ok: false, weak, reason: 'open-joint', refs: open };

  // Positions i where path[i] and path[i + 1] are the two pins of one two-pin part.
  const turns: { i: number; ref: string; polarized: boolean }[] = [];
  const through = new Set<number>();
  for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i];
    const q = path[i + 1];
    if (typeof p === 'string' || typeof q === 'string' || p[0] !== q[0]) continue;
    through.add(i);
    const { type } = ctx.part(p[0])!;
    if (type.pins === 2) turns.push({ i, ref: p[0], polarized: type.polarized === true });
    i++; // the next point starts a new link
  }

  const joined = (p: PathPoint, q: PathPoint): boolean => {
    if (typeof p === 'string') return typeof q === 'string' ? p === q || ctx.shorted(p, q) : ctx.on(q, p);
    return typeof q === 'string' ? ctx.on(p, q) : ctx.same(p, q);
  };
  const firstBreak = (points: readonly PathPoint[]): number => {
    for (let i = 0; i + 1 < points.length; i++) if (!through.has(i) && !joined(points[i], points[i + 1])) return i;
    return -1;
  };

  let bestTurned: string[] | null = null;
  let breakAt = -1;
  for (let mask = 0; mask < 1 << turns.length; mask++) {
    const points = [...path];
    const turned: string[] = [];
    turns.forEach(({ i, ref, polarized }, k) => {
      if (!(mask & (1 << k))) return;
      [points[i], points[i + 1]] = [points[i + 1], points[i]];
      if (polarized) turned.push(ref);
    });
    const at = firstBreak(points);
    if (at < 0) {
      if (turned.length === 0) return { ok: true, weak, reason: null, refs: [] };
      if (!bestTurned || turned.length < bestTurned.length) bestTurned = turned;
    } else if (turned.length === 0) {
      breakAt = Math.max(breakAt, at);
    }
  }
  if (bestTurned) return { ok: false, weak, reason: 'reversed', refs: bestTurned };
  const ends = [path[breakAt], path[breakAt + 1]].filter((p): p is PinRef => typeof p !== 'string');
  return { ok: false, weak, reason: 'wrong-net', refs: [...new Set(ends.map((p) => p[0]))] };
}

/** Output voltage of a bench supply in current limit when solder joins its two sides. */
export const SHORT_VOLTS = 0.5;
/** The same when the current goes through an IC that has its supply the wrong way round. */
export const REVERSED_VOLTS = 1.5;

export interface ResultHelpers {
  /** The board works. */
  ok(summary: string, outputs: OutputState[], ma: number): TestResult;
  /**
   * The board does not work. The current never reads above the supply limit; reaching the limit sets `limited`.
   * In current limit a bench supply lowers its voltage. `limitVolts` is that voltage. Without it, a known current gives
   * the voltage, and a short gives SHORT_VOLTS. The test panel explains the low voltage.
   */
  fail(symptoms: Symptom[], outputs: OutputState[], ma: number, limited?: boolean, limitVolts?: number): TestResult;
}

/** Builders for TestResult that fill in the supply data from the context: const { ok, fail } = results(ctx). */
export function results(ctx: Pick<CircuitCtx, 'supply'>): ResultHelpers {
  const { volts, limitMa } = ctx.supply;
  const round = (n: number) => Math.round(n * 10) / 10;
  /** A current below 1 mA keeps two decimals, or a dim LED would read as 0 mA. */
  const mA = (n: number) => (n < 1 ? Math.round(n * 100) / 100 : round(n));
  return {
    ok: (summary, outputs, ma) => ({ works: true, supply: { volts, ma: mA(ma), limited: false }, outputs, symptoms: [], summary }),
    fail(symptoms, outputs, ma, limited = false, limitVolts) {
      if (symptoms.length === 0) throw new Error('fail() needs at least one symptom');
      if (!limited && ma < limitMa) return { works: false, supply: { volts, ma: mA(ma), limited: false }, outputs, symptoms, summary: '' };
      const low = round(Math.min(volts, limitVolts ?? (limited || !Number.isFinite(ma) ? SHORT_VOLTS : (volts * limitMa) / ma)));
      return { works: false, supply: { volts: low, ma: limitMa, limited: true }, outputs, symptoms, summary: '' };
    },
  };
}
