/**
 * The physical state of one board while the player solders it.
 *
 * Each joint has two temperature nodes (pad and lead). Pads on a copper plane share one more
 * node per net. The iron tip is one node with a heater. All heat flows are linear conductances,
 * integrated with fixed explicit steps, so the result does not depend on the frame rate.
 */
import {
  AMBIENT_C, LIQUIDUS,
  type Alloy, type BoardDef, type BridgeState, type Electrical, type FeedState, type IronState, type IWorld,
  type JointReport, type JointState, type PackageId, type PadDef, type PartHeat, type PartType, type Pt, type SimEvent,
  type TipKind, type TipState, type TraceSample, type WorldInit,
} from '../contract';
import { contactAt, feedTargetAt, padGap, sideContactAt, solderTarget, type FeedSurface } from './geometry';
import { electricalState, GRADE, gradeJoint, type JointRecord } from './grade';
import { createRng } from './rng';
import { TUNE as T } from './thermal';

/** Packages with long leads. The other through-hole packages have short pins that need no cut. */
const LONG_LEADS: ReadonlySet<PackageId> = new Set<PackageId>(['axial', 'led-5mm', 'radial-cap', 'disc-cap', 'to-92', 'to-220', 'wire-pair']);

export function needsTrim(pkg: PackageId): boolean {
  return LONG_LEADS.has(pkg);
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number) => clamp(v, 0, 1);
const finite = (p: Pt) => Number.isFinite(p.x) && Number.isFinite(p.z);

/** The state of a joint with all of its history. */
type State = Required<JointRecord>;

/** Data of a joint that the contract does not expose. */
interface Inner {
  pad: PadDef;
  s: State;
  part: PartType | null;
  padCap: number;
  leadCap: number;
  padLoss: number;
  leadLoss: number;
  padLead: number;
  plane: Plane | null;
  needsTrim: boolean;
  /** Set when the next flow of solder starts a new heating, so that the peaks start again. */
  newHeat: boolean;
  flowed: boolean;
  charred: boolean;
  /** Time with pad and lead above the liquidus that is left before a movement is repaired, s. */
  settle: number;
  /** After a freeze and until the next contact, the lead can still become warmer. */
  cooling: boolean;
  /** The present heating: contact time, s, highest pad temperature, and the charred residue that it made. */
  heatS: number;
  heatC: number;
  heatBurn: number;
  /** The largest heatBurn of one heating so far. */
  worstBurn: number;
  samples: TraceSample[];
  /** Highest pad and lead temperature since the latest sample, so that the graph shows the same peak as the report. */
  topPadC: number;
  topLeadC: number;
  /** Condition of the tip, and its weaker coupling to pad and lead, at the start of the latest contact. */
  tipAt: { tipOxide: number; tipTinned: number; tipK: number; tipKind: TipKind };
  /** The joint is above the liquidus, or did not cool much since. */
  hot: boolean;
  padHotSaid: boolean;
  /** Heat dose of the part at this lead, s. */
  dose: number;
}
interface Plane { c: number }
interface HeatedPart { ref: string; limitC: number; limitS: number; leads: Inner[]; /** The dose that the world wrote last. */ dose: number; hotSaid: boolean }
interface Pair { a: Inner; b: Inner; gap: number; tht: boolean; fine: boolean; retract: number }

class World implements IWorld {
  readonly board: BoardDef;
  readonly alloy: Alloy;
  readonly tip: TipState = { kind: 'conical', setC: 350, tempC: 350, oxide: 0, tinned: 1, blob: 0, blobFlux: 0 };
  readonly iron: IronState = { where: 'stand', x: 0, z: 0, joint: null, padK: 0, leadK: 0, onBraid: false };
  readonly feed: FeedState = { active: false, x: 0, z: 0, target: 'board', jointId: null, melting: false, usedMm: 0 };
  readonly joints: Record<string, JointState> = {};
  readonly bridges: BridgeState[] = [];
  readonly partHeat: Record<string, PartHeat> = {};

  private readonly melt: number;
  private readonly inner = new Map<string, Inner>();
  private readonly list: Inner[] = [];
  private readonly planes: Plane[] = [];
  private readonly pairs: Pair[] = [];
  private readonly parts: HeatedPart[] = [];
  private readonly otherTip: Record<TipKind, { oxide: number; tinned: number }>;
  private events: SimEvent[] = [];
  private ticks = 0;
  private rest = 0;
  private braid: string | null = null;
  private wicking = false;
  /** Time that the iron stayed on the braid after the braid had nothing more to clear, s. */
  private wickRestS = 0;
  /** Close neighbours that the side of the tip also touches, with the coupling 0..1. */
  private readonly side = new Map<string, number>();
  private readonly help: WorldInit['help'];
  /** Solder that can still move from the tip to the joint in this contact, mm³. */
  private share = 0;
  /** Part of the joint that the wire end touches. */
  private feedOn: FeedSurface = 'both';
  private coldFor = 0;
  private coldSaid = false;

  constructor(init: WorldInit) {
    this.board = init.board;
    this.alloy = init.alloy;
    this.melt = LIQUIDUS[init.alloy];
    // The player used neither tip before the project, so both have the same condition.
    const start = { oxide: clamp01(init.tip?.oxide ?? 0), tinned: clamp01(init.tip?.tinned ?? 1) };
    Object.assign(this.tip, start);
    this.otherTip = { conical: { ...start }, chisel: { ...start } };
    this.help = init.help;
    const rng = createRng(init.seed);
    const byRef = new Map(init.parts.map((p) => [p.placed.ref, p]));
    const planeOf = new Map<string, Plane>();

    for (const p of init.parts) this.partHeat[p.placed.ref] = { dose: 0, damaged: false, frac: 0 };
    for (const pad of init.board.pads) {
      const slot = init.board.slots.find((s) => s.ref === pad.slot);
      const part = slot && slot.mount === 'solder' ? byRef.get(slot.ref)?.type ?? null : null;
      const small = pad.kind !== 'tht';
      const spread = 1 + (rng() * 2 - 1) * T.spread;
      const mass = part?.props?.leadMass ?? 1;
      let plane: Plane | null = null;
      if (pad.plane) {
        plane = planeOf.get(pad.net) ?? null;
        if (!plane) {
          plane = { c: AMBIENT_C };
          planeOf.set(pad.net, plane);
          this.planes.push(plane);
        }
      }
      const trim = pad.kind === 'tht' && part !== null && needsTrim(part.package);
      const j: Inner = {
        pad, part, plane, needsTrim: trim,
        padCap: T.padC * spread * (small ? T.smdC : 1),
        leadCap: T.leadC * spread * mass * (small ? T.smdC : 1),
        padLoss: T.padLoss * (small ? T.smdLoss : 1),
        leadLoss: T.leadLoss * Math.sqrt(mass) * (small ? T.smdLoss : 1),
        padLead: T.padLead * (small ? T.smdLoss : 1),
        newHeat: true, flowed: false, charred: false, settle: 0, cooling: false, ...NO_HEAT, worstBurn: 0, samples: [], topPadC: 0, topLeadC: 0,
        tipAt: { ...CLEAN_CONTACT }, hot: false, padHotSaid: false, dose: 0,
        s: freshJoint(pad, part !== null, solderTarget(pad, init.board.thickness), !trim && pad.kind === 'tht'),
      };
      const preset = init.preset?.joints?.[pad.id];
      if (preset) {
        Object.assign(j.s, preset, { id: pad.id });
        if (preset.phase === undefined) j.s.phase = j.s.solder > 0 ? 'solid' : 'none';
        if (preset.trimmed === undefined && j.s.solder > 0 && pad.kind === 'tht') j.s.trimmed = true;
        j.charred = j.s.burnt >= 0.45;
        if (j.s.burntPadC > 0) j.worstBurn = j.s.burnt;
        // A joint of unknown history is joined as far as the solder wets both sides.
        const known: Partial<JointRecord> = preset;
        if (known.fused === undefined && j.s.solder > 0) j.s.fused = Math.min(j.s.wetPad, j.s.wetLead);
        if (j.s.disturbed) j.settle = T.settleS;
        // A copy of a joint of an earlier world has a history. A joint without one was soldered before the project.
        if (known.arrived === undefined) j.s.arrived = j.s.solder > 0 && known.fused === undefined && known.contactS === undefined;
        j.padHotSaid = j.s.damage >= T.padHot;
      }
      this.joints[pad.id] = j.s;
      this.inner.set(pad.id, j);
      this.list.push(j);
    }
    for (const { placed: { ref }, type: { props } } of init.parts) {
      if (props?.heatLimitC === undefined || props.heatLimitS === undefined) continue;
      this.parts.push({ ref, limitC: props.heatLimitC, limitS: props.heatLimitS, leads: this.list.filter((j) => j.part && j.pad.slot === ref), dose: 0, hotSaid: false });
    }
    for (let i = 0; i < this.list.length; i++) {
      for (let k = i + 1; k < this.list.length; k++) {
        const a = this.list[i];
        const b = this.list[k];
        if (a.pad.side !== b.pad.side) continue;
        const gap = padGap(a.pad, b.pad);
        if (gap > T.bridgeMaxGap) continue;
        const fine = a.pad.kind !== 'tht' && b.pad.kind !== 'tht' && Math.hypot(a.pad.x - b.pad.x, a.pad.z - b.pad.z) <= T.finePitch;
        this.pairs.push({ a, b, gap, fine, tht: a.pad.kind === 'tht' && b.pad.kind === 'tht', retract: 0 });
      }
    }
    for (const b of init.preset?.bridges ?? []) this.bridges.push({ ...b });
  }

  get time(): number { return this.ticks * T.step; }
  get braidOn(): string | null { return this.braid; }

  // ---------------------------------------------------------------- commands

  step(dt: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.rest += dt;
    const n = Math.floor(this.rest / T.step + 1e-6);
    this.rest = Math.max(0, this.rest - n * T.step);
    for (let i = 0; i < n; i++) this.tick(T.step);
  }

  takeEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  ironHover(p: Pt): void {
    if (this.iron.where === 'down' || !finite(p)) return;
    this.iron.where = 'air';
    this.iron.x = p.x;
    this.iron.z = p.z;
    this.aimFeed();
  }

  ironDown(p: Pt): void {
    if (!finite(p)) return;
    const was = this.iron.where === 'down' ? this.iron.joint : undefined;
    const c = contactAt(this.board, p, this.tip.kind);
    this.iron.where = 'down';
    this.iron.x = p.x;
    this.iron.z = p.z;
    this.iron.joint = c.joint;
    this.iron.padK = c.padK;
    this.iron.leadK = c.leadK;
    this.coverWithBraid();
    this.findSide();
    if (was !== c.joint) {
      this.share = this.tip.blob * T.blobShare;
      this.startWick();
      const j = c.joint === null ? undefined : this.inner.get(c.joint);
      if (j) {
        j.tipAt = { tipOxide: this.tip.oxide, tipTinned: this.tip.tinned, tipK: Math.min(c.padK, j.s.hasLead ? c.leadK : 1), tipKind: this.tip.kind };
        // With no solder there is no flow, so the report describes the latest contact.
        if (j.s.solder < GRADE.noSolder * j.s.target) Object.assign(j.s, j.tipAt, { heatPadC: 0 });
      }
      if (j && j.s.phase !== 'liquid') Object.assign(j, { newHeat: true, cooling: false, ...NO_HEAT });
      this.events.push({ type: 'contact', joint: c.joint });
    }
    this.aimFeed();
  }

  ironUp(): void {
    if (this.iron.where !== 'down') return;
    if (this.iron.onBraid) this.braid = null;
    Object.assign(this.iron, { where: 'air', joint: null, padK: 0, leadK: 0, onBraid: false });
    this.share = 0;
    this.wicking = false;
    this.side.clear();
    this.events.push({ type: 'lift' });
    this.aimFeed();
  }

  ironHome(): void {
    this.ironUp();
    this.iron.where = 'stand';
    this.aimFeed();
  }

  setTemp(c: number): void {
    if (Number.isFinite(c)) this.tip.setC = clamp(c, T.setMin, T.setMax);
  }

  setTip(kind: TipKind): void {
    if (kind === this.tip.kind) return;
    this.ironUp();
    this.otherTip[this.tip.kind] = { oxide: this.tip.oxide, tinned: this.tip.tinned };
    Object.assign(this.tip, { kind, blob: 0, blobFlux: 0 }, this.otherTip[kind]);
    this.aimFeed();
  }

  wipe(): void {
    this.ironUp();
    this.tip.blob = 0;
    this.tip.blobFlux = 0;
    this.tip.oxide *= T.wipeOxide;
    this.tip.tinned *= T.wipeTin;
    this.tip.tempC = Math.max(AMBIENT_C, this.tip.tempC - T.wipeCool);
  }

  tin(): void {
    if (this.tip.tempC < this.melt) {
      this.events.push({ type: 'wire-cold', joint: null });
      return;
    }
    this.tip.oxide *= this.tip.oxide < T.tinLight ? T.tinOxideLight : T.tinOxide;
    // Solder does not stick to heavy oxide, so a black tip must be wiped first.
    this.tip.tinned = Math.max(this.tip.tinned, clamp01(1.1 - this.tip.oxide));
    this.feed.usedMm += T.tinWire;
  }

  feedAt(p: Pt | null): void {
    if (p === null) {
      if (this.feed.melting) this.events.push({ type: 'melt-stop' });
      this.feed.active = false;
      this.feed.melting = false;
      return;
    }
    if (!finite(p)) return;
    if (!this.feed.active) {
      this.coldFor = 0;
      this.coldSaid = false;
    }
    this.feed.active = true;
    this.feed.x = p.x;
    this.feed.z = p.z;
    this.aimFeed();
  }

  applyFlux(jointId: string): void {
    const { s } = this.need(jointId);
    s.flux = 1;
    s.pen = 1;
  }

  layBraid(jointId: string | null): void {
    if (jointId !== null) this.need(jointId);
    this.braid = jointId;
    if (this.iron.where === 'down') {
      const c = contactAt(this.board, this.iron, this.tip.kind);
      this.iron.padK = c.padK;
      this.iron.leadK = c.leadK;
      this.coverWithBraid();
      this.findSide();
    }
    this.startWick();
  }

  trim(jointId: string): void {
    const j = this.need(jointId);
    if (j.pad.kind === 'tht' && j.s.hasLead && j.s.phase !== 'liquid') j.s.trimmed = true;
  }

  nudge(ref: string | null): void {
    for (const j of this.list) {
      if (j.s.phase !== 'liquid' || (ref !== null && j.pad.slot !== ref)) continue;
      this.disturb(j);
    }
  }

  resetJoint(jointId: string): void {
    const j = this.need(jointId);
    for (let i = this.bridges.length - 1; i >= 0; i--) {
      const b = this.bridges[i];
      if (b.a === jointId || b.b === jointId) this.removeBridge(i);
    }
    Object.assign(j.s, freshJoint(j.pad, j.s.hasLead, j.s.target, !j.needsTrim && j.pad.kind === 'tht'));
    Object.assign(j, { newHeat: true, flowed: false, charred: false, settle: 0, cooling: false, ...NO_HEAT, worstBurn: 0, samples: [], tipAt: { ...CLEAN_CONTACT }, hot: false, padHotSaid: false });
    const heat = this.partHeat[j.pad.slot];
    if (heat && j.part) Object.assign(heat, { dose: 0, damaged: false, frac: 0 });
  }

  // ----------------------------------------------------------------- queries

  report(jointId: string): JointReport {
    const j = this.need(jointId);
    return gradeJoint(j.s, {
      alloy: this.alloy,
      tht: j.pad.kind === 'tht',
      plane: j.pad.plane === true,
      needsTrim: j.needsTrim,
      damagedPart: j.part && this.partHeat[j.pad.slot]?.damaged ? j.pad.slot : null,
      label: `${j.pad.slot} pad ${j.pad.index}`,
      help: this.help,
      smallBridge: this.pairs.some((p) => p.fine && (p.a === j || p.b === j) && this.bridgeOf(p) >= 0 && this.isSmall(p, this.bridges[this.bridgeOf(p)])),
      bridgedTo: this.bridges.filter((b) => b.a === jointId || b.b === jointId).map((b) => {
        const other = this.inner.get(b.a === jointId ? b.b : b.a)?.pad;
        return other ? `${other.slot} pad ${other.index}` : 'the next pad';
      }),
    });
  }

  reports(): JointReport[] { return this.list.map((j) => this.report(j.s.id)); }
  electrical(jointId: string): Electrical { return electricalState(this.need(jointId).s); }
  trace(jointId: string): TraceSample[] { return this.need(jointId).samples.slice(); }

  // ----------------------------------------------------------------- helpers

  private need(id: string): Inner {
    const j = this.inner.get(id);
    if (!j) throw new Error(`Unknown joint: ${id}`);
    return j;
  }

  /** The braid spreads the heat over the whole joint. */
  private coverWithBraid(): void {
    const i = this.iron;
    i.onBraid = i.joint !== null && i.joint === this.braid;
    if (i.onBraid) i.padK = i.leadK = Math.max(i.padK, i.leadK) * T.braidContact;
  }

  /** A new contact through braid. A joint with no extra solder is emptied at once: the player wants the solder off. */
  private startWick(): void {
    this.wicking = false;
    const { joint, onBraid } = this.iron;
    const s = joint !== null && onBraid ? this.need(joint).s : null;
    const linked = this.bridges.some((b) => b.a === joint || b.b === joint);
    this.wickRestS = s && !linked && s.solder <= T.wickEmpty * s.target ? T.wickHoldS : 0;
  }

  /** Only close surface-mount pads can touch the side of the tip. */
  private findSide(): void {
    this.side.clear();
    const { joint } = this.iron;
    if (joint === null || this.iron.onBraid) return;
    for (const p of this.pairs) {
      if (!p.fine || (p.a.s.id !== joint && p.b.s.id !== joint)) continue;
      const other = p.a.s.id === joint ? p.b.s.id : p.a.s.id;
      const k = sideContactAt(this.board, this.iron, this.tip.kind, other);
      if (k > T.sideMin) this.side.set(other, k);
    }
  }

  private bridgeOf(p: Pair): number {
    const a = p.a.s.id;
    const b = p.b.s.id;
    return this.bridges.findIndex((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  }

  private isSmall(p: Pair, bridge: BridgeState): boolean {
    const room = ({ s }: Inner) => s.target * (s.solder > 0 ? 1 : T.fineBareShare);
    return p.a.s.solder + p.b.s.solder + bridge.solder <= T.fineSmall * (room(p.a) + room(p.b));
  }

  private aimFeed(): void {
    if (!this.feed.active) return;
    const f = feedTargetAt(this.board, this.feed, this.iron, this.tip.kind);
    if (f.target !== this.feed.target || f.jointId !== this.feed.jointId) {
      if (this.feed.melting) this.events.push({ type: 'melt-stop' });
      this.feed.melting = false;
      this.coldFor = 0;
      this.coldSaid = false;
    }
    this.feed.target = f.target;
    this.feed.jointId = f.jointId;
    this.feedOn = f.surface ?? 'both';
  }

  /** True when pad and lead are both above the liquidus. */
  private bothHot(j: Inner): boolean {
    return j.s.padC > this.melt && (!j.s.hasLead || j.s.leadC > this.melt);
  }

  /** New solder dilutes the bond when it arrives while pad and lead are not hot together. */
  private addSolder(j: Inner, v: number): void {
    if (!this.bothHot(j)) j.s.fused *= j.s.solder / (j.s.solder + v);
    j.s.solder += v;
  }

  /** Solder that leaves a joint takes its share of each source with it. */
  private scaleHistory(s: State, left: number): void {
    s.tipFed *= left;
    s.lateFed *= left;
  }

  /** The part of the joint that melts the wire: a covered surface belongs to the liquid pool. */
  private feedNode(j: Inner): 'pad' | 'lead' {
    const s = j.s;
    if (!s.hasLead) return 'pad';
    const hotter = s.leadC > s.padC ? 'lead' : 'pad';
    if (this.feedOn === 'both') return hotter;
    const wet = this.feedOn === 'pad' ? s.wetPad : s.wetLead;
    return s.phase === 'liquid' && wet > T.blobWet ? hotter : this.feedOn;
  }

  private disturb(j: Inner): void {
    j.settle = T.settleS;
    j.s.grain = 1;
    if (j.s.disturbed) return;
    j.s.disturbed = true;
    this.events.push({ type: 'disturbed', joint: j.s.id });
  }

  private removeBridge(i: number): void {
    const [b] = this.bridges.splice(i, 1);
    this.events.push({ type: 'bridge-cleared', a: b.a, b: b.b });
  }

  // -------------------------------------------------------------- simulation

  private tick(h: number): void {
    this.ticks++;
    this.heat(h);
    this.pushWire(h);
    this.dropBlob(h);
    for (const j of this.list) this.updateJoint(j, h);
    if (this.iron.onBraid) this.wick(h);
    this.updateBridges(h);
    this.updateParts(h);
    this.updateTip(h);
    this.record();
  }

  private heat(h: number): void {
    const { tip, iron } = this;
    let quality = (T.dryContact + (1 - T.dryContact) * tip.tinned) * (1 - T.oxideBlock * tip.oxide);
    quality *= 1 + T.blobContact * Math.min(1, tip.blob);
    const area = T.tipArea[tip.kind] * quality;
    let load = 0;

    for (const b of this.bridges) {
      const a = this.inner.get(b.a);
      const c = this.inner.get(b.b);
      if (!a || !c) continue;
      const q = T.bridgeLink * (a.s.padC - c.s.padC) * h;
      a.s.padC -= q / a.padCap;
      c.s.padC += q / c.padCap;
    }
    for (const j of this.list) {
      const s = j.s;
      const touched = iron.where === 'down' && iron.joint === s.id;
      const side = this.side.get(s.id);
      if (!touched && side === undefined && s.padC < AMBIENT_C + 0.01 && s.leadC < AMBIENT_C + 0.01 && (!j.plane || j.plane.c < AMBIENT_C + 0.01)) continue;
      let qPad = -j.padLoss * (s.padC - AMBIENT_C);
      let qLead = 0;
      if (j.plane) {
        const q = T.padPlane * (s.padC - j.plane.c);
        qPad -= q;
        j.plane.c += (q * h) / T.planeC;
      }
      if (s.hasLead) {
        const wet = Math.min(s.wetPad, s.wetLead) * clamp01(s.solder / s.target / 0.6);
        const q = (j.padLead + T.solderLink * wet) * (s.padC - s.leadC);
        qPad -= q;
        qLead = q - j.leadLoss * (s.leadC - AMBIENT_C);
      }
      if (touched) {
        const qp = T.tipPad * area * iron.padK * (tip.tempC - s.padC);
        const ql = s.hasLead ? T.tipLead * area * iron.leadK * (tip.tempC - s.leadC) : 0;
        qPad += qp;
        qLead += ql;
        load += qp + ql;
      } else if (side !== undefined) {
        const q = T.tipPad * quality * T.sideContact * side * (tip.tempC - s.padC);
        qPad += q;
        load += q;
      }
      s.padC += (qPad * h) / j.padCap;
      // With no lead the value follows the pad, so that the display stays sensible.
      if (s.hasLead) s.leadC += (qLead * h) / j.leadCap;
      else s.leadC = s.padC;
    }
    for (const p of this.planes) p.c -= (T.planeLoss * (p.c - AMBIENT_C) * h) / T.planeC;

    const idle = T.tipLoss * (tip.setC - AMBIENT_C);
    const power = clamp(idle + T.heaterGain * (tip.setC - tip.tempC), 0, T.heaterMax);
    tip.tempC += ((power - T.tipLoss * (tip.tempC - AMBIENT_C) - load) * h) / T.tipC;
  }

  /** Take the melting heat from the surface that melts the wire. */
  private coolByMelt(j: Inner, node: 'pad' | 'lead', volume: number): void {
    const q = volume * T.meltHeat;
    if (node === 'lead') j.s.leadC -= q / j.leadCap;
    else j.s.padC -= q / j.padCap;
  }

  private notePeak(j: Inner): void {
    if (j.newHeat) {
      j.newHeat = false;
      j.s.peakPadC = 0;
      j.s.peakLeadC = 0;
      Object.assign(j.s, j.tipAt);
    }
    j.s.peakPadC = Math.max(j.s.peakPadC, j.s.padC);
    if (j.s.hasLead) j.s.peakLeadC = Math.max(j.s.peakLeadC, j.s.leadC);
  }

  private pushWire(h: number): void {
    const { feed, tip } = this;
    if (!feed.active) return;
    const j = feed.target === 'joint' && feed.jointId !== null ? this.inner.get(feed.jointId) ?? null : null;
    const node = j ? this.feedNode(j) : 'pad';
    const surface = feed.target === 'tip' ? tip.tempC : !j ? AMBIENT_C : node === 'lead' ? j.s.leadC : j.s.padC;
    const melting = surface > this.melt;
    if (melting !== feed.melting) {
      feed.melting = melting;
      this.events.push(melting ? { type: 'melt-start', target: feed.target === 'tip' ? 'tip' : 'joint', joint: feed.jointId } : { type: 'melt-stop' });
    }
    if (!melting) {
      this.coldFor += h;
      if (this.coldFor >= T.coldWireS && !this.coldSaid) {
        this.coldSaid = true;
        this.events.push({ type: 'wire-cold', joint: feed.jointId });
      }
      return;
    }
    const v = (j && j.pad.kind !== 'tht' ? T.feedSmd : T.feedTht) * clamp((surface - this.melt) / 15, 0.2, 1) * h;
    feed.usedMm += v / T.wireArea;
    if (j) {
      this.notePeak(j);
      this.addSolder(j, v);
      j.s.flux = Math.min(1, j.s.flux + (T.fluxPerTarget * v) / j.s.target);
      if (this.iron.joint !== j.s.id) {
        // The joint already cools, so the new solder does not flow smoothly.
        j.s.lateFed += v;
        j.s.grain = Math.min(1, j.s.grain + (T.lateGrain * v) / j.s.target);
      }
      this.coolByMelt(j, node, v);
      return;
    }
    const before = tip.blob;
    tip.blob = Math.min(T.blobMax, tip.blob + v);
    tip.blobFlux = (tip.blobFlux * before + v) / (before + v);
    tip.tinned = Math.min(1, tip.tinned + (1 - tip.oxide) * h);
    tip.tempC -= (v * T.meltHeat) / T.tipC;
    if (this.iron.joint !== null) this.share += (tip.blob - before) * T.blobShare;
    if (before < 0.25 && tip.blob >= 0.25) this.events.push({ type: 'tip-blob' });
  }

  /** Move part of the solder on the tip to the joint that it touches. */
  private dropBlob(h: number): void {
    const { iron, tip } = this;
    if (this.share <= 0 || iron.joint === null || iron.onBraid) return;
    const j = this.need(iron.joint);
    if (Math.max(j.s.padC, j.s.leadC) < this.melt) return;
    const v = Math.min(this.share, T.blobRate * h, tip.blob);
    this.share -= v;
    if (v <= 0) return;
    tip.blob -= v;
    this.addSolder(j, v);
    j.s.tipFed += v;
    const part = v / j.s.target;
    j.s.flux = Math.min(1, j.s.flux + T.fluxPerTarget * T.tipFlux * part * tip.blobFlux);
    if (j.s.padC > this.melt) j.s.wetPad = Math.max(j.s.wetPad, Math.min(T.blobWet, j.s.wetPad + part));
    if (j.s.hasLead && j.s.leadC > this.melt) j.s.wetLead = Math.max(j.s.wetLead, Math.min(T.blobWet, j.s.wetLead + part));
  }

  private updateJoint(j: Inner, h: number): void {
    const s = j.s;
    const hot = Math.max(s.padC, s.leadC);
    const heated = this.iron.joint === s.id;
    if (heated) {
      s.contactS += h;
      j.heatS += h;
      s.heatPadC = Math.max(s.heatPadC, s.padC);
    }
    j.heatC = Math.max(j.heatC, s.padC);
    s.maxPadC = Math.max(s.maxPadC, s.padC);
    if (hot < AMBIENT_C + 1 && s.phase !== 'liquid') return;

    if (s.phase !== 'liquid' && s.solder > 0 && hot >= this.melt) {
      s.phase = 'liquid';
      j.flowed = false;
      j.settle = T.settleS;
    } else if (s.phase === 'liquid' && hot < this.melt - T.undercool) {
      this.freeze(j);
    }
    if (hot >= this.melt && !j.hot) {
      j.hot = true;
      if (s.arrived) {
        s.reheats++;
        this.damagePad(j, T.reheatStep);
      }
    } else if (hot < this.melt - T.reheatCool) j.hot = false;
    const liquid = s.phase === 'liquid';
    if (liquid) this.notePeak(j);
    else if (j.cooling) {
      s.peakPadC = Math.max(s.peakPadC, s.padC);
      if (s.hasLead) s.peakLeadC = Math.max(s.peakLeadC, s.leadC);
    }

    // Flux is used up by heat. With no live flux, the residue chars.
    if (hot > T.fluxActiveC && s.flux > 0) {
      const left = Math.exp(-h / (T.fluxLife * 2 ** (-(hot - 250) / T.fluxHalfK)));
      s.flux *= left;
      s.pen *= left;
    }
    // A bare pad also has a thin residue that chars during a long preheat.
    if (hot > this.melt) {
      const burn = (s.solder > 0 ? 1 : T.burnBare) * (1 - s.burnt) * (1 - s.flux) ** 2 * T.burnRate * 2 ** ((hot - 300) / T.burnHalfK) * h;
      s.burnt += burn;
      j.heatBurn += burn;
      // The report describes the heating that made most of the residue, not the latest one.
      if (j.heatBurn > j.worstBurn) {
        j.worstBurn = j.heatBurn;
        s.burntPadC = j.heatC;
        s.burntS = j.heatS;
      }
      if (liquid) s.burnt -= s.burnt * Math.max(0, s.flux - T.fluxMin) * T.burnClean * h;
      if (!j.charred && s.burnt >= 0.45) {
        j.charred = true;
        this.events.push({ type: 'flux-burnt', joint: s.id });
      } else if (j.charred && s.burnt < 0.3) {
        // The residue is clean again, so an earlier heating no longer explains it.
        j.charred = false;
        j.worstBurn = 0;
        j.heatBurn = 0;
      }
    }

    if (liquid) {
      const active = clamp01((s.flux - T.fluxMin) / (T.fluxFull - T.fluxMin));
      const rate = T.wetRate * active * h;
      const limit = clamp01(0.55 + (s.solder / s.target) * 1.2);
      const wet = (w: number, c: number) => w + rate * clamp01((c - this.melt) / T.wetSpanK) * Math.max(0, limit - w);
      s.wetPad = wet(s.wetPad, s.padC);
      if (s.hasLead) s.wetLead = wet(s.wetLead, s.leadC);
      if (!j.flowed && Math.min(s.wetPad, s.hasLead ? s.wetLead : 1) > 0.5) {
        j.flowed = true;
        this.events.push({ type: 'flow', joint: s.id });
      }
      const together = this.bothHot(j);
      if (together) s.fused = Math.max(s.fused, Math.min(s.fused + T.fuseRate * h, s.wetPad, s.hasLead ? s.wetLead : 1));
      if (s.disturbed && heated) {
        j.settle = together ? j.settle - h : T.settleS;
        if (j.settle <= 0) s.disturbed = false;
      }
      if (!s.disturbed) {
        // Without the iron the surface can become rougher, but it does not become smooth again.
        const change = clamp01((T.grainFlux - s.flux) / T.grainFlux) - s.grain;
        if (heated || change > 0) s.grain += change * T.grainRate * h;
        if (heated && s.grain < 0.1) s.lateFed = 0;
      }
    }

    if (s.padC > T.damageMinC) this.damagePad(j, T.damageRate * (s.arrived ? T.reheatRate : 1) * 2 ** ((s.padC - T.damageRefC) / T.damageHalfK) * h);
  }

  private damagePad(j: Inner, amount: number): void {
    const s = j.s;
    if (s.lifted) return;
    s.damage = Math.min(1, s.damage + amount);
    if (s.damage >= T.padHot && !j.padHotSaid) {
      j.padHotSaid = true;
      this.events.push({ type: 'pad-hot', joint: s.id });
    }
    if (s.damage < 1) return;
    s.lifted = true;
    s.liftedPadC = s.maxPadC;
    s.liftedS = s.contactS;
    this.events.push({ type: 'pad-lifted', joint: s.id });
  }

  private freeze(j: Inner): void {
    const s = j.s;
    s.phase = 'solid';
    s.flux *= T.fluxAfterFreeze;
    s.pen *= T.fluxAfterFreeze;
    j.newHeat = true;
    j.cooling = true;
    this.events.push({ type: 'freeze', joint: s.id });
    if (this.feed.active && this.feed.target === 'joint' && this.feed.jointId === s.id) this.disturb(j);
  }

  private wick(h: number): void {
    if (this.iron.joint === null) return;
    const j = this.need(this.iron.joint);
    const s = j.s;
    // The braid heats one end of a bridge. That end melts even when the pad has no solder of its own.
    const bridgeLiquid = Math.max(s.padC, s.leadC) > this.melt + T.bridgeMeltK && this.bridges.some((b) => b.a === s.id || b.b === s.id);
    if (s.phase !== 'liquid' && !bridgeLiquid) return;
    const before = s.solder;
    const full = (T.wickBase + T.wickPerTarget * s.target) * h;
    const slow = clamp((s.solder / s.target - 1) / (T.wickSlowFrom - 1), T.wickSlow, 1);
    const linked = bridgeLiquid && this.bridges.some((b) => b.a === s.id || b.b === s.id);
    const keep = T.wickKeep * s.target;
    // With the bridge gone and little solder left, the braid waits before it takes the rest.
    const idle = !linked && s.solder <= keep + 1e-9;
    if (idle) this.wickRestS += h;
    const drain = this.wickRestS >= T.wickHoldS;
    if (idle && !drain) return;
    // Near the target the braid draws slowly, so that the player has time to lift it.
    // Dry solder flows badly into the braid.
    const wet = T.wickDry + (1 - T.wickDry) * clamp01((s.flux - T.fluxMin) / (T.fluxFull - T.fluxMin));
    let v = full * (linked ? 1 : drain ? wet : slow);
    const first = clamp(s.solder - T.wickExcess * s.target, 0, v);
    s.solder -= first;
    v -= first;
    for (let i = this.bridges.length - 1; i >= 0; i--) {
      const b = this.bridges[i];
      if (!bridgeLiquid || (b.a !== s.id && b.b !== s.id)) continue;
      const take = Math.min(v, b.solder);
      b.solder -= take;
      v -= take;
      if (b.solder <= 1e-6) this.removeBridge(i);
    }
    // While a bridge drains, the rest of the joint stays.
    if (linked) v = 0;
    const rest = drain ? T.wickRest * s.target : keep;
    s.solder = Math.max(Math.min(s.solder, rest), s.solder - v);
    if (before > 0) this.scaleHistory(s, s.solder / before);
    s.fused = Math.min(s.fused, clamp01(s.solder / s.target / T.fuseFill));
    s.burnt *= Math.exp(-h);
    if (!this.wicking && (linked || s.solder < before)) {
      this.wicking = true;
      this.events.push({ type: 'wicked', joint: s.id });
    }
  }

  /** How far the solder of a joint bulges past its pad, mm. */
  private bulge(j: Inner, tht: boolean, flux: number): number {
    const over = j.s.solder / j.s.target - 1;
    if (over <= 0) return 0;
    const change = tht ? T.bulgeFluxTht : T.bulgeFluxSmd;
    return (tht ? T.bulgeTht : T.bulgeSmd) * Math.cbrt(over) * (1 + change * (1 - 2 * flux));
  }

  private updateBridges(h: number): void {
    for (const p of this.pairs) {
      const { a, b } = p;
      if (a.s.phase !== 'liquid' && b.s.phase !== 'liquid') continue;
      if (p.fine) {
        this.updateFinePair(p, h);
        continue;
      }
      const i = this.bridgeOf(p);
      const flux = Math.max(a.s.phase === 'liquid' ? a.s.flux : 0, b.s.phase === 'liquid' ? b.s.flux : 0);
      const reach = this.bulge(a, p.tht, flux) + this.bulge(b, p.tht, flux);
      if (i < 0) {
        if (reach <= p.gap || (this.iron.onBraid && (this.iron.joint === a.s.id || this.iron.joint === b.s.id))) continue;
        this.addBridge(p);
        continue;
      }
      // A clean hot tip and live flux let surface tension pull the solder back to the pads.
      // The solder of the bridge must fit on the joints without a new bridge.
      const bridge = this.bridges[i];
      const touched = this.iron.joint === a.s.id ? a : this.iron.joint === b.s.id ? b : null;
      const fits = a.s.solder + b.s.solder + bridge.solder <= T.unbridgeFill * (a.s.target + b.s.target);
      if (!touched || touched.s.phase !== 'liquid' || touched.s.flux < T.unbridgeFlux || this.tip.oxide > 0.5 || !fits) continue;
      p.retract += h;
      if (p.retract < T.unbridgeS) continue;
      p.retract = 0;
      const room = (j: Inner) => Math.max(0.01, T.unbridgeFill * j.s.target - j.s.solder);
      const ra = room(a) / (room(a) + room(b));
      a.s.solder += bridge.solder * ra;
      b.s.solder += bridge.solder * (1 - ra);
      this.removeBridge(i);
    }
  }

  private addBridge(p: Pair): void {
    // Only molten solder moves into the bridge.
    let solder = 0;
    for (const j of [p.a, p.b]) {
      if (j.s.phase !== 'liquid') continue;
      const v = Math.min(j.s.solder, Math.max(T.bridgeMin * j.s.target, (j.s.solder - j.s.target) * T.bridgeShare));
      this.scaleHistory(j.s, 1 - v / j.s.solder);
      j.s.solder -= v;
      solder += v;
    }
    p.retract = 0;
    this.bridges.push({ a: p.a.s.id, b: p.b.s.id, solder });
    this.events.push({ type: 'bridge', a: p.a.s.id, b: p.b.s.id });
  }

  /** Close surface-mount pads: the amount of solder, pen flux and the tip decide whether solder joins them. */
  private updateFinePair(p: Pair, h: number): void {
    const { iron, tip } = this;
    const i = this.bridgeOf(p);
    const on = iron.joint === p.a.s.id ? p.a : iron.joint === p.b.s.id ? p.b : null;
    if (i < 0) {
      if (iron.onBraid && on) return;
      for (const [j, other] of [[p.a, p.b], [p.b, p.a]]) {
        if (j.s.phase !== 'liquid' || j.s.solder <= 0) continue;
        const live = clamp01((j.s.pen - T.penMin) / (T.penFull - T.penMin));
        const touch = on !== null && this.side.has(on === p.a ? p.b.s.id : p.a.s.id);
        const dry = touch ? T.fineDryTouch : T.fineDry;
        const ready = touch || other.s.solder > 0 || Math.max(other.s.padC, other.s.leadC) > this.melt;
        const limit = (dry + (T.fineFluxed - dry) * live) * (ready ? 1 : T.fineBare);
        if (j.s.solder <= limit * j.s.target) continue;
        this.addBridge(p);
        return;
      }
      return;
    }
    // Live flux and a clean hot tip: surface tension pulls a small bridge back to the pads.
    const bridge = this.bridges[i];
    const clean = tip.oxide < T.cleanOxide && tip.tinned > T.cleanTin && tip.blob < T.cleanBlob;
    if (!on || iron.onBraid || !clean || Math.max(p.a.s.pen, p.b.s.pen) < T.penFull || !this.isSmall(p, bridge)) return;
    if (Math.max(on.s.padC, on.s.leadC) < this.melt + T.bridgeMeltK) return;
    p.retract += h;
    if (p.retract < T.fineClearS) return;
    p.retract = 0;
    // The mounds of both joints are part of one pool with the bridge. Solder stays only where a joint holds or melts it,
    // at most fineLeave of the target. The tip carries the rest away.
    let pool = bridge.solder;
    for (const { s } of [p.a, p.b]) {
      const over = s.solder - T.fineLeave * s.target;
      if (over <= 0) continue;
      this.scaleHistory(s, 1 - over / s.solder);
      s.solder -= over;
      pool += over;
    }
    const homes = [p.a, p.b].filter((j) => j.s.solder > 0 || Math.max(j.s.padC, j.s.leadC) > this.melt);
    const room = homes.map((j) => T.fineLeave * j.s.target - j.s.solder);
    const space = room.reduce((n, v) => n + v, 0);
    const back = Math.min(pool, space);
    homes.forEach((j, k) => { if (back > 0) j.s.solder += (back * room[k]) / space; });
    tip.blob = Math.min(T.blobMax, tip.blob + pool - back);
    this.removeBridge(i);
  }

  private updateParts(h: number): void {
    const keep = Math.exp(-h / T.partRecoverS);
    for (const p of this.parts) {
      const heat = this.partHeat[p.ref];
      if (heat.damaged) continue;
      // The session can set the dose, for example to 0 for a new part.
      if (heat.dose !== p.dose) p.leads.forEach((j, i) => { j.dose = i === 0 ? heat.dose : 0; });
      let sum = 0;
      let max = 0;
      for (const j of p.leads) {
        const over = j.s.leadC - p.limitC;
        if (over > 0) j.dose += 2 ** (over / T.partHalfK) * h;
        else j.dose *= keep;
        sum += j.dose;
        max = Math.max(max, j.dose);
      }
      heat.dose = p.dose = max + T.partShare * (sum - max);
      heat.frac = heat.dose / p.limitS;
      if (heat.frac < T.partCool) p.hotSaid = false;
      else if (heat.frac >= T.partHot && !p.hotSaid) {
        p.hotSaid = true;
        this.events.push({ type: 'part-hot', ref: p.ref });
      }
      if (heat.frac > 1) {
        heat.damaged = true;
        this.events.push({ type: 'part-damaged', ref: p.ref });
      }
    }
  }

  private updateTip(h: number): void {
    const { tip } = this;
    const use = this.iron.where === 'stand' ? T.oxideStand : 1;
    const speed = use * 2 ** ((tip.tempC - 350) / T.oxideHalfK) * T.oxideHot ** (Math.max(0, tip.tempC - 400) / 50);
    // A drop of solder left on the tip protects it.
    const cover = Math.max(tip.tinned, Math.min(1, tip.blob / 0.5));
    tip.oxide = Math.min(1, tip.oxide + T.oxideRate * speed * (1 - T.tinProtect * cover) * (1 - tip.oxide) * h);
    if (tip.blob < 0.1) tip.tinned *= Math.exp((-h * speed) / T.tinLife);
    const j = this.iron.joint === null ? undefined : this.inner.get(this.iron.joint);
    if (j && j.s.phase === 'liquid' && j.s.flux > T.fluxMin) {
      tip.tinned = Math.max(tip.tinned, Math.min(1 - tip.oxide, tip.tinned + 0.6 * h));
    }
    if (tip.tempC > T.fluxActiveC) tip.blobFlux *= Math.exp(-h / T.blobFluxLife);
  }

  private record(): void {
    for (const j of this.list) {
      j.topPadC = Math.max(j.topPadC, j.s.padC);
      j.topLeadC = Math.max(j.topLeadC, j.s.leadC);
    }
    if (this.ticks % Math.round(1 / (T.step * T.traceHz)) !== 0) return;
    const max = T.traceHz * T.traceS;
    const { feed, iron, tip } = this;
    for (const j of this.list) {
      const s = j.s;
      const { topPadC, topLeadC } = j;
      j.topPadC = j.topLeadC = 0;
      const contact = iron.where === 'down' && iron.joint === s.id;
      if (!contact && s.padC <= T.hotC && s.leadC <= T.hotC) continue;
      const fed = !feed.melting ? 0 : feed.target === 'tip' ? (contact ? 2 : 0) : feed.jointId === s.id ? 1 : 0;
      j.samples.push({ t: this.time, padC: topPadC, leadC: topLeadC, tipC: tip.tempC, contact, feed: fed, solder: s.solder });
      if (j.samples.length > max) j.samples.splice(0, j.samples.length - max);
    }
  }
}

const NO_HEAT = { heatS: 0, heatC: 0, heatBurn: 0 };
const CLEAN_CONTACT = { tipOxide: 0, tipTinned: 1, tipK: 0, tipKind: 'conical' as TipKind };

function freshJoint(pad: PadDef, hasLead: boolean, target: number, trimmed: boolean): State {
  return {
    id: pad.id, hasLead, padC: AMBIENT_C, leadC: AMBIENT_C, solder: 0, target, phase: 'none', flux: 0, wetPad: 0, wetLead: 0,
    burnt: 0, grain: 0, disturbed: false, damage: 0, lifted: false, trimmed, peakPadC: 0, peakLeadC: 0,
    fused: 0, tipFed: 0, lateFed: 0, contactS: 0, maxPadC: 0,
    pen: 0, burntPadC: 0, burntS: 0, liftedPadC: 0, liftedS: 0,
    ...CLEAN_CONTACT, heatPadC: 0, arrived: false, reheats: 0,
  };
}

export function createWorld(init: WorldInit): IWorld {
  return new World(init);
}
