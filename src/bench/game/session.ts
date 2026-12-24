/**
 * One play-through of one project: phases, wallet, parts, tools, meter, power, habits and score.
 * Pure logic. The world (sim/world.ts) holds the physical state of the board, and this file moves the hands.
 *
 * Rules that callers need to know:
 * - The aim has priority over the keyboard selection. An input layer that changes from pointer to keyboard
 *   must send { type: 'aim', p: null }.
 * - A refused action changes nothing. It emits 'refused' and shows the reason as the prompt for a short time.
 * - The world runs in the solder phase. In the other phases it runs only until the board is cool, so the tip
 *   does not age while the player reads.
 * - In the solder phase with the wrong side up, a press flips the board.
 * - Lifting the iron while the wire touches the joint or melts leaves the wire at that place until release.
 *   A wire that touches nothing hot at that moment is taken away.
 * - Power-on and finish first let the board cool, so the test and the score come from the same final state.
 * - A meter reading between supply and ground counts until the solder or a soldered part changes.
 * - A polarized part that comes with no direction lands in a direction that depends on the seed. See startsFlipped().
 * - A part that pushes into a socket goes in after the socket is soldered. The power stays off until it is there.
 * - The result of the last test stays until the solder or a part changes, also after power-off and in the other phases.
 * - A project with controls (ProjectDef.inputs) works only after the player saw it pass with each control at position 1.
 * - With rules.desolderFirst, a soldered part turns or comes out only when each of its joints is nearly empty. Such a part
 *   also turns in the solder step.
 * - After a braid job is done, the hand takes the solder wire again.
 * - A part that burns out at power-on stays damaged until the player removes it. A damaged part goes in the bin.
 */
import {
  LIQUIDUS,
  type Action, type Defect, type GameEvent, type ISession, type IWorld, type JointState, type PadDef, type PartType, type Phase, type PlacedPart,
  type ProjectDef, type Pt, type Score, type SessionView, type Side, type SimEvent, type SlotDef, type TestResult, type ToolId,
  type TipKind, type TipState, type TraceSample, type WorldInit,
} from '../contract';
import { createCircuit, meterRead, mulberry32, type CircuitWorld } from '../sim/circuit';
import { contactAt, feedPoint, feedTargetAt, nearestJoint, padDistance, spotPoint } from '../sim/geometry';
import { GRADE, type JointRecord } from '../sim/grade';
import { TUNE } from '../sim/thermal';
import { createWorld } from '../sim/world';
import { closePads, createCoach, tipGetsDark, tipIsDirty, type CoachCondition } from './coach';
import { directionCheck } from './direction';
import { createHabits, isSupplyPair } from './habits';
import { fits, needList } from './market';
import { computeScore, nameList } from './score';

export interface SessionOptions {
  seed: number;
  getPart(id: string): PartType;
  /** Half speed for everything on the bench. */
  slow?: boolean;
}

/** Time that a wipe or a tinning keeps the iron busy, s. */
export const TIP_CARE_S = 0.6;
/** A refusal or a note replaces the prompt for this time, s. */
export const NOTICE_S = 4;
/** Longest step of the session loop, s. The world has its own smaller fixed step. */
const CHUNK = 1 / 60;
/** Flux pen, cutters and braid act on a joint whose pad edge is this near to the aim point, mm. */
const TOOL_REACH = 1.5;
/** The same for meter probes, mm. */
const PROBE_REACH = 2;
/** A board is cool below this temperature, °C. */
const COOL_C = 40;
/** Longest time that the board gets to cool before a test, s. All boards need much less. */
const COOL_MAX_S = 600;
/** With live heat, a joint that has less than this part of its solder gets the advice to feed more. A joint counts as good above GRADE.starved. */
const ENOUGH = 0.65;
/** With live heat, the advice to stop the feed comes at this part of the ideal amount. The player needs 0.3 s to 0.5 s to react. */
const STOP_AT = 0.7;
/** The notice about too much heat comes at this part of the limits that lower the grade. */
const WARN_AT = 0.6;
/** Pad and lead are ready for the wire at this distance above the melting point, K. */
const READY_K = 8;
/** Below this coupling the tip does not really touch the pad or the lead. */
const NO_TOUCH_K = 0.2;
/** From this coupling on, the tip rests well on the pad and on the lead. */
const GOOD_TOUCH_K = 0.5;
/** A joint that is not hot after this time needs another position, tip or temperature, s. */
const HEAT_LIMIT_S = 3.5;
/** With less flux than this, old solder does not flow again. */
const LIVE_FLUX = TUNE.fluxMin;
/** Solder that freezes with less flux than TUNE.grainFlux gets a rough surface. This limit gives the player 1 s to lift the iron. */
const LOW_FLUX = TUNE.grainFlux + 0.06;
/** A finished joint that stays hot longer than this loses its flux, s. */
const LONG_S = 4;
/** With rules.desolderFirst, a joint with less than this part of its target solder lets the part go. */
export const DESOLDERED = 0.2;
/** Numbers of heatings after which the player hears that the bond of an old pad is weaker. */
const REHEAT_NOTICE: readonly number[] = [3, 5];

const ORDER: Phase[] = ['brief', 'shop', 'place', 'solder', 'inspect', 'test', 'done'];
const at = (p: Phase) => ORDER.indexOf(p);

/** Text of the prompt, and the code of the action that it asks for. */
interface Say { text: string; act?: string }
const say = (text: string, act?: string): Say => ({ text, act });

/** Order of the solder work: low parts, then parts of middle height, then tall parts. A tall part keeps the board from lying flat. */
const HEIGHT: Partial<Record<SlotDef['package'], number>> = { axial: 0, '0805': 0, 'sot-23': 0, 'sot-23-5': 0, 'dip-8': 1, 'module-edge': 1, 'breakout-4': 1 };
const height = (slot: SlotDef) => HEIGHT[slot.package] ?? 2;

type Pressing = { mode: 'aim' | 'keys' | 'stuck'; p: Pt | null };

/**
 * Direction of a polarized part that the player puts down without a decision: true for reversed.
 * About half of all places give a reversed part. The same seed and place always give the same direction.
 */
export function startsFlipped(seed: number, ref: string): boolean {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < ref.length; i++) h = Math.imul(h ^ ref.charCodeAt(i), 0x01000193) >>> 0;
  return mulberry32(h)() < 0.5;
}

const padName = (pad: PadDef) => `${pad.slot} pad ${pad.index}`;

/**
 * State of one contact of the iron with a joint. had: solder at the start, as a part of the target. burnt: burnt flux at the start.
 * bridged: the joint had a bridge at the start. lifted: its pad was off the board at the start. late: the joint was done, and the heat now harms it.
 */
const freshContact = (joint: string | null, o: { had?: number; burnt?: number; bridged?: boolean; lifted?: boolean } = {}) => (
  { joint, s: 0, ready: false, cleared: false, padHot: false, fed: false, had: 0, burnt: 0, bridged: false, lifted: false, late: false, ...o });

export function createSession(project: ProjectDef, opts: SessionOptions): ISession {
  const { board } = project;
  const { getPart, seed } = opts;
  const pads = new Map(board.pads.map((p) => [p.id, p]));
  const slots = new Map(board.slots.map((s) => [s.ref, s]));
  const crowded = closePads(board);
  const listeners = new Set<(e: GameEvent) => void>();
  const emit = (e: GameEvent) => { for (const l of [...listeners]) l(e); };

  // ------------------------------------------------------------------ state

  let phase: Phase = 'brief';
  let side: Side = 'top';
  let tool: ToolId = project.tools.includes('solder') ? 'solder' : project.tools[0] ?? 'solder';
  /** Tool that comes back when the player returns from the test. */
  let benchTool = tool;
  let aim: Pt | null = null;
  let pressing: Pressing | null = null;
  let selection: SessionView['selection'] = { joint: null, spot: 'both', feedTarget: 'joint' };
  let walletFen = project.shop?.budgetFen ?? 0;
  let inventory: Record<string, number> = {};
  /** Pieces that the player paid for and did not return. */
  const paid: Record<string, number> = {};
  let placed: Record<string, PlacedPart> = {};
  let meter: SessionView['meter'] = { a: null, b: null, reading: null };
  let power: SessionView['power'] = { on: false, result: null, hintLevel: 0 };
  /** Last test of the board in its present state. It counts for the score when the power is off again. */
  let lastResult: TestResult | null = null;
  let hintMemory = { key: '', level: 0 as 0 | 1 | 2 | 3 };
  let score: Score | null = null;
  /** Slots whose part came from the emergency drawer. */
  const emergency: string[] = [];
  /** One sentence for each destroyed part that went in the bin. */
  const threwAway: string[] = [];
  let cuts = 0;
  let notice: { text: string; left: number } | null = null;
  let busy: { kind: 'wipe' | 'tin'; left: number } | null = null;
  /** Solder went into the joint during the present contact of the iron. */
  let fedContact = false;
  /** The present or latest contact of the iron: its joint, its time in s, pad and lead are hot enough for the wire, a bridge went away, the pad is too hot, and wire melted. */
  let contact = freshContact(null);
  /** Joints that lost solder to the braid and got no new solder. */
  const wicked = new Set<string>();
  /** Joint that became solid last. */
  let lastFrozen: string | null = null;
  /** Joint that the player used last. The next joint is near it. */
  let here: string | null = null;
  /** Joints whose result card the player saw after their latest heating. */
  const seen = new Set<string>();
  /** Joints that left `seen` because a bridge came. When the bridge goes away and the joint did not melt, the player knows the joint again. */
  const seenBefore = new Set<string>();
  /** Joint that the advice about old solder with no flux is about. */
  let oldJoint: string | null = null;
  /** Parts that are near their heat limit. */
  const hotParts = new Set<string>();
  /** Highest number of heatings of each old joint that the player heard about. */
  const saidReheats = new Map<string, number>();
  /** The notice about these heatings. It waits for the lift, because the instruction must stay in view while the iron is on the joint. */
  let reheatText: string | null = null;
  /** The last contact did not get hot enough because of the tip, although the tip is not dark yet. */
  let weakTip = false;
  /** Part that the player wants to take off. Its solder comes off first. */
  let wantOff: string | null = null;
  /** The player wants to take that part out, not to turn it. */
  let wantOut = false;
  /** Part that the player put down or turned last in this step. */
  let touched: string | null = null;
  /** Part that lost its solder because the player changed it. It needs new joints. */
  let resolder: string | null = null;
  /** The player heard that the part must come out of its socket first. */
  let saidSocket = false;
  /** The advice about the start of the work appeared while the tip was dark. */
  let startedDirty = false;
  const inputs: Record<string, 0 | 1> = Object.fromEntries((project.inputs ?? []).map((i) => [i.ref, 0]));
  /** The player saw the present board under power with every input at position 1. */
  let sawOn = false;
  /** Result of the present board with every input at position 1. */
  let onResult: TestResult | null = null;
  let battery = false;
  /** Polarized part that the player put down last. Its direction needs a check. */
  let unchecked: string | null = null;
  /** Weak joints that opened in the tap test of this power-on. Null before the tap test. */
  let tapOpened: number | null = null;
  /** Parts that burned out at power-on. world.partHeat shows them as damaged, but their joints are not to blame. */
  const burned = new Set<string>();

  let world: IWorld | null = null;
  /** Parts as they were when the world was made, and slots whose part was taken out since then. */
  let worldParts: Record<string, PlacedPart> = {};
  const removed = new Set<string>();
  /** Weak joints that opened in the tap test. They stay open until the solder flows again. */
  const loose = new Set<string>();
  /** Condition of each tip when it last left the iron. The world remembers only a part of it, and only for its own life. */
  const tips: Partial<Record<TipKind, Pick<TipState, 'oxide' | 'tinned' | 'blob' | 'blobFlux'>>> = {};
  /** Latest reading of each supply and ground pair on the board as it is now: true for a short. */
  const supplyChecks = new Map<string, boolean>();

  const melt = LIQUIDUS[project.alloy];
  const habits = createHabits(board);
  const coach = createCoach(project.coach, (s) => {
    if (world && project.coach.some((c) => c.id === s.id && c.when === 'old-joint-no-flux')) oldJoint = atOldJoint(world);
    startedDirty = !!world && tipIsDirty(world.tip);
    emit({ type: 'coach', ...s });
  }, stillTrue);

  const addPart = (id: string, n: number) => {
    const next = { ...inventory, [id]: (inventory[id] ?? 0) + n };
    if (next[id] <= 0) delete next[id];
    inventory = next;
  };
  /** Part that the kit supplies for this slot, or null when the player must buy it. */
  const kitPart = (slot: SlotDef): string | null => slot.given ?? (project.shop ? null : slot.answer);

  for (const p of project.preset?.placed ?? []) placed[p.ref] = { ...p };
  for (const s of board.slots) {
    const id = kitPart(s);
    if (id !== null && !placed[s.ref]) addPart(id, 1);
  }
  if (project.preset) buildWorld();

  // ---------------------------------------------------------------- helpers

  function refuse(reason: string): void {
    note(reason);
    emit({ type: 'refused', reason });
  }
  function note(text: string): void { notice = { text, left: NOTICE_S }; }

  const tell = (text: string) => emit({ type: 'notice', text });

  const emptySlots = () => board.slots.filter((s) => !placed[s.ref]);
  const plugsIn = (s: SlotDef) => s.mount === 'plug';
  const isDamaged = (ref: string) => !removed.has(ref) && !!world?.partHeat[ref]?.damaged;
  /** Joints that need solder and have none. A lifted pad also takes solder, but its joint stays weak. */
  const openJoints = (w: IWorld) => board.pads.filter((p) => { const j = w.joints[p.id]; return j.hasLead && j.solder < GRADE.noSolder * j.target; });
  const bridgesAt = (w: IWorld, id: string) => w.bridges.filter((b) => b.a === id || b.b === id);
  const wrongSide = () => side !== board.solderSide;
  const ironDown = () => world?.iron.where === 'down';
  const nameOf = (id: string) => { const p = pads.get(id); return p ? padName(p) : id; };

  /** Which hand the pointer moves. It follows from the state, so it can never disagree with what a press does. */
  function hand(): 'iron' | 'tool' {
    if (phase === 'test') return 'tool';
    if (ironDown()) return 'tool';
    return tool === 'solder' || (tool === 'braid' && !!world?.braidOn) ? 'iron' : 'tool';
  }

  /** Joint for a tool that acts on one joint: near the aim point, or the selection when there is no aim. */
  const toolJoint = (): string | null => (aim ? nearestJoint(board, aim, TOOL_REACH) : selection.joint);

  function restPoint(): Pt | null {
    if (aim) return aim;
    return selection.joint ? spotPoint(board, selection.joint, selection.spot, world?.tip.kind ?? 'conical') : null;
  }
  function wirePoint(joint: string): Pt {
    const iron = world?.iron;
    if (iron && iron.where === 'down') return feedPoint(board, joint, { x: iron.x, z: iron.z });
    return feedPoint(board, joint, spotPoint(board, joint, selection.spot, world?.tip.kind ?? 'conical'));
  }
  function keyFeedPoint(): Pt | null {
    if (selection.feedTarget === 'tip' && world) return { x: world.iron.x, z: world.iron.z };
    const joint = selection.joint ?? world?.iron.joint ?? null;
    return joint === null ? null : wirePoint(joint);
  }

  function probePlace(): string | null {
    if (!aim) return selection.joint;
    let best: string | null = null;
    let bestD = PROBE_REACH;
    for (const p of board.pads) {
      if (p.kind !== 'tht' && p.side !== side) continue;
      const d = Math.max(0, padDistance(p, aim));
      if (d < bestD) { best = p.id; bestD = d; }
    }
    for (const p of board.probes) {
      const d = Math.hypot(p.x - aim.x, p.z - aim.z);
      if (p.side === side && d < bestD) { best = p.id; bestD = d; }
    }
    return best;
  }
  const placeName = (id: string) => board.probes.find((p) => p.id === id)?.label ?? nameOf(id);
  const netOf = (id: string) => pads.get(id)?.net ?? board.probes.find((p) => p.id === id)?.net ?? null;

  /** The board for the meter and the circuit: joints that broke in the tap test are open. */
  const testWorld = (w: IWorld): CircuitWorld => ({
    joints: w.joints, bridges: w.bridges, partHeat: w.partHeat, electrical: (id) => (loose.has(id) ? 'open' : w.electrical(id)),
  });

  /** The board is not the one of the last test any more. */
  function forgetTest(): void {
    lastResult = null;
    onResult = null;
    sawOn = false;
    battery = false;
  }
  /** The solder or a soldered part changed, so an earlier check for shorts also says nothing about the board now. */
  function boardChanged(): void {
    forgetTest();
    supplyChecks.clear();
    habits.boardChanged();
  }

  // ------------------------------------------------------------------ world

  const sameAsWorld = (ref: string): boolean => {
    const a = worldParts[ref];
    const b = placed[ref];
    return !removed.has(ref) && a?.partId === b?.partId && a?.flipped === b?.flipped;
  };

  /** Make the world from the placed parts. Joints of parts that did not change keep their state. */
  function buildWorld(): void {
    const old = world;
    if (old && board.slots.every((s) => sameAsWorld(s.ref))) return;
    let preset: WorldInit['preset'] = project.preset;
    if (old) {
      const joints: Record<string, Partial<JointState>> = {};
      for (const p of board.pads) {
        const s: JointRecord = old.joints[p.id];
        // Heat damage belongs to the board, so it stays with its history when a new part comes in.
        const damage: Partial<JointRecord> = { damage: s.damage, lifted: s.lifted, maxPadC: s.maxPadC, contactS: s.contactS, arrived: s.arrived, reheats: s.reheats };
        joints[p.id] = sameAsWorld(p.slot) ? { ...s } : damage;
      }
      const kept = (id: string) => sameAsWorld(pads.get(id)!.slot);
      preset = { joints, bridges: old.bridges.filter((b) => kept(b.a) && kept(b.b)) };
    }
    const next = createWorld({
      board, alloy: project.alloy, seed, preset, tip: project.startTip, help: { tools: project.tools, freeRetry: project.help.freeRetry },
      parts: board.slots.flatMap((s) => (placed[s.ref] ? [{ placed: { ...placed[s.ref] }, type: getPart(placed[s.ref].partId) }] : [])),
    });
    const setTip = next.setTip.bind(next);
    next.setTip = (kind) => {
      const { kind: was, oxide, tinned, blob, blobFlux } = next.tip;
      if (kind === was) return;
      tips[was] = { oxide, tinned, blob, blobFlux };
      setTip(kind);
      Object.assign(next.tip, tips[kind]);
    };
    const report = next.report.bind(next);
    next.report = (id) => {
      const heat = next.partHeat[pads.get(id)?.slot ?? ''];
      if (!heat?.damaged || !burned.has(pads.get(id)!.slot)) return report(id);
      // The current destroyed this part, not the heat of the iron.
      heat.damaged = false;
      try { return report(id); } finally { heat.damaged = true; }
    };
    const resetJoint = next.resetJoint.bind(next);
    next.resetJoint = (id) => {
      resetJoint(id);
      const { slot } = pads.get(id)!;
      if (burned.has(slot)) next.partHeat[slot].damaged = true;
    };
    if (old) {
      // A part in a socket adds no solder, so an earlier check for shorts is still true.
      if (board.slots.some((s) => s.mount === 'solder' && !sameAsWorld(s.ref))) boardChanged();
      Object.assign(next.tip, old.tip);
      next.feed.usedMm = old.feed.usedMm;
      // A turned part keeps its heat damage. Only a new part starts fresh.
      for (const ref of Object.keys(next.partHeat)) {
        if (!removed.has(ref) && old.partHeat[ref]) Object.assign(next.partHeat[ref], old.partHeat[ref]);
      }
      // The heat record of a joint stays available until the joint gets a new one.
      const records = new Map<string, TraceSample[]>(board.pads.filter((p) => sameAsWorld(p.slot)).map((p) => [p.id, old.trace(p.id)]));
      const fresh = next.trace.bind(next);
      const reset = next.resetJoint.bind(next);
      next.trace = (id) => { const t = fresh(id); return t.length > 0 ? t : (records.get(id) ?? []).slice(); };
      next.resetJoint = (id) => { records.delete(id); reset(id); };
      for (const p of board.pads) if (!sameAsWorld(p.slot)) { loose.delete(p.id); wicked.delete(p.id); seen.delete(p.id); seenBefore.delete(p.id); }
      const again = board.slots.find((s) => placed[s.ref] && !sameAsWorld(s.ref) && s.pads.some((id) => old.joints[id].solder > 0));
      if (again) {
        resolder = again.ref;
        [here] = again.pads;
        selection = { ...selection, joint: here };
        if (tool === 'braid' || tool === 'flux') tool = 'solder';
      }
    }
    world = next;
    worldParts = { ...placed };
    removed.clear();
  }

  /** Take the events of the world, update coach and state, and pass them on. */
  function pump(): void {
    let frozen: string | null = null;
    for (const e of world?.takeEvents() ?? []) {
      onSim(e);
      emit(e);
      if (e.type === 'freeze') frozen = e.joint;
    }
    // The result card shows in the solder step only, and one card replaces another.
    if (frozen !== null && phase === 'solder') seen.add(frozen);
  }
  function onSim(e: SimEvent): void {
    switch (e.type) {
      case 'contact':
        for (const when of ['first-contact', 'plane-pad', 'close-pads'] as const) if (stillTrue(when)) coach.fire(when);
        break;
      case 'melt-start':
        if (e.target === 'joint') {
          fedContact = contact.fed = true;
          if (e.joint !== null) {
            wicked.delete(e.joint);
            if (wantOff === pads.get(e.joint)?.slot) wantOff = null;
          }
          boardChanged();
          habits.jointMelt();
          coach.fire('first-feed');
        } else coach.fire('fed-tip');
        break;
      case 'wicked':
        wicked.add(e.joint);
        boardChanged();
        break;
      case 'flow':
        boardChanged();
        break;
      case 'bridge':
        boardChanged();
        for (const id of [e.a, e.b]) if (seen.delete(id)) seenBefore.add(id);
        break;
      case 'bridge-cleared': {
        boardChanged();
        for (const id of [e.a, e.b]) {
          seen.delete(id);
          if (bridgesAt(world!, id).length === 0 && seenBefore.delete(id)) seen.add(id);
        }
        dropOldAdvice([e.a, e.b]);
        const { iron } = world!;
        // A free retry also removes bridges, but there the player asked for it.
        if (iron.where !== 'down' || iron.joint === null) break;
        const left = bridgesAt(world!, iron.joint);
        contact.cleared = left.length === 0;
        tell(contact.cleared ? `The bridge is gone. ${liftText()}` : `One bridge is gone. ${bridgeText(left[0])}`);
        break;
      }
      case 'pad-lifted':
        boardChanged();
        tell('The pad lifted from the board. It was heated too long.');
        break;
      case 'part-damaged':
        hotParts.delete(e.ref);
        tell(`${e.ref} was hot for too long, and it is damaged. Fit a new part.`);
        break;
      case 'part-hot':
        hotParts.add(e.ref);
        tell(ironDown() ? hotText(e.ref) : `${e.ref} is hot. Let it cool for 10 seconds.`);
        break;
      case 'pad-hot':
        if (!ironDown()) break;
        if (e.joint === contact.joint) contact.padHot = true;
        tell('This pad is too hot. Lift the iron.');
        break;
      case 'freeze':
        loose.delete(e.joint);
        lastFrozen = e.joint;
        coach.fire('first-freeze');
        if (stillTrue('first-bad-joint')) coach.fire('first-bad-joint');
        break;
    }
  }
  const LATE = 'Lift the iron now. The flux burns off.';
  /** The solder is where it must be, and the heat comes near to the limits that lower the grade. */
  const tooLong = (j: JointRecord) => j.phase === 'liquid' && j.solder >= GRADE.noSolder * j.target
    && ((j.burnt >= WARN_AT * GRADE.burnt && j.burnt > contact.burnt + 0.01) || (j.flux <= LOW_FLUX && (contact.fed || contact.s > HEAT_LIMIT_S) && j.solder >= GRADE.starved * j.target && Math.min(j.wetPad, j.hasLead ? j.wetLead : 1) >= GRADE.wetGood));
  /** The IC in the socket that this joint belongs to. */
  const icAbove = (id: string) => pluggedInto(pads.get(id)!.slot)?.ref ?? null;
  const takeOutText = (ref: string) => `Take ${ref} out of its socket before you heat this joint.`;
  const hotText = (ref: string) => `${ref} is hot. Lift the iron and let it cool for 10 seconds.`;
  const liftText = () => (world?.iron.onBraid ? 'Lift the braid and the iron together.' : 'Lift the iron.');
  /** The player put flux on the joint of this advice, or its bridge is gone. */
  function dropOldAdvice(ids: string[]): void {
    if (oldJoint !== null && ids.includes(oldJoint)) coach.drop('old-joint-no-flux');
  }
  const bridgeText = (b: { a: string; b: string }) => `Solder still joins ${nameOf(b.a)} and ${nameOf(b.b)}.`;

  /** Is this advice true now? The coach asks at the moment that it shows a step. */
  function stillTrue(when: CoachCondition): boolean {
    const w = world;
    const id = w?.iron.where === 'down' ? w.iron.joint : null;
    const j = w && id !== null ? w.joints[id] : null;
    switch (when) {
      case 'flipped': return !wrongSide();
      // On a dirty tip the advice to clean it comes first.
      case 'start-solder': return !w || !tipIsDirty(w.tip) || !project.coach.some((c) => c.when === 'tip-dirty');
      case 'tip-dirty': return !!w && tipIsDirty(w.tip);
      // A player who put flux on old solder did the correct thing. A tip on one side only must move, so "keep the iron still" is wrong there.
      case 'first-contact': return !!j && !(j.solder > 0 && j.flux > LIVE_FLUX) && Math.min(w!.iron.padK, w!.iron.leadK) >= NO_TOUCH_K;
      case 'old-joint-no-flux': return !!w && atOldJoint(w) !== null;
      // These wait for the lift, so they are about the present or the latest contact.
      case 'plane-pad': return contact.joint !== null && !!pads.get(contact.joint)?.plane;
      case 'close-pads': return contact.joint !== null && crowded.has(contact.joint);
      case 'both-hot': return !!j && j.hasLead && contact.ready && j.solder < ENOUGH * j.target && !w!.iron.onBraid;
      case 'first-feed': return contact.fed;
      case 'first-lift': return !!w && id === null && anyLiquid(w);
      case 'first-bad-joint': return !!w && lastFrozen !== null && !takesOff(lastFrozen) && w.report(lastFrozen).defects.some((d) => d !== 'untrimmed');
      case 'long-leads': return canCut().length > 0;
      case 'before-power': return !power.on && supplyChecks.size === 0;
      case 'power-ok': return power.on && !!power.result?.works;
      case 'power-fail': return power.on && !!power.result && power.result.symptoms.length > 0;
      default: return true;
    }
  }
  /** The player did what the advice says, or its reason went away. */
  function adviceDone(when: CoachCondition | null): boolean {
    const tip = world?.tip, clean = !!tip && !tipIsDirty(tip) && tip.tinned >= GRADE.tipDry;
    switch (when) {
      case 'tip-dirty': return clean;
      case 'start-solder': return startedDirty ? clean : ironDown();
      case 'flipped': return wrongSide();
      case 'placed-all': return board.solderSide === 'bottom' && !wrongSide();
      case 'fed-tip': return ironDown() && !!world?.feed.melting && world.feed.target === 'joint';
      case 'first-bad-joint': return ironDown();
      case 'long-leads': case 'before-power': return !stillTrue(when);
      case 'power-ok': case 'power-fail': return !power.on;
      default: return false;
    }
  }
  function endAdvice(): void {
    const { when } = coach;
    if (when !== null && adviceDone(when)) coach.drop(when);
  }

  const anyLiquid = (w: IWorld) => board.pads.some((p) => w.joints[p.id].phase === 'liquid');
  /** The joint with solid solder and no live flux that the iron or the braid is about to touch, or null. */
  function atOldJoint(w: IWorld): string | null {
    if (phase !== 'solder' || wrongSide() || ironDown() || (tool !== 'solder' && tool !== 'braid')) return null;
    const p = tool === 'solder' ? restPoint() : null;
    const id = tool === 'braid' ? w.braidOn ?? toolJoint() : p && contactAt(board, p, w.tip.kind).joint;
    const j = id ? w.joints[id] : null;
    return j && j.phase === 'solid' && j.solder > 0 && j.flux <= LIVE_FLUX ? j.id : null;
  }

  function takeBraidOff(): void {
    if (!world?.braidOn) return;
    world.layBraid(null);
    emit({ type: 'braid', joint: null });
  }

  /** With the iron up, the iron follows the aim or waits at the selected joint. It is in the stand while the other hand works. */
  function moveIron(): void {
    if (!world || phase !== 'solder' || ironDown() || busy || pressing || wrongSide()) return;
    if (hand() === 'tool') {
      if (world.iron.where !== 'stand') world.ironHome();
      return;
    }
    const p = restPoint();
    if (p) world.ironHover(p);
  }

  // ----------------------------------------------------------------- phases

  function goTo(target: Phase): void {
    if (target === phase) return;
    if (phase === 'done' && !canReopen()) return refuse('This project is finished. Start it again to change it.');
    if (target === 'done') return finish();
    if (target === 'shop' && !project.shop) {
      if (phase !== 'brief') return refuse('All parts are supplied, so there is no shop.');
      target = 'place';
    }
    // A part that pushes into a socket comes after the solder.
    const empty = emptySlots().filter((s) => !plugsIn(s));
    if (at(target) > at('place') && at(target) > at(phase) && empty.length > 0) {
      return refuse(`Put a part in every place first. Empty: ${empty.map((s) => s.ref).join(', ')}.`);
    }

    if (phase === 'solder') {
      lift(true);
      release();
      world?.ironHome();
      pump();
      busy = null;
    }
    if (phase === 'test' || phase === 'done') {
      score = null;
      powerOff();
      if (at(target) < at('inspect')) battery = false;
      tool = benchTool;
    }
    meter = { a: null, b: null, reading: null };
    unchecked = null;
    touched = null;
    phase = target;
    if (at(phase) >= at('solder')) {
      buildWorld();
      pump();
    }
    if (phase === 'test') {
      benchTool = tool;
      if (project.tools.includes('meter')) tool = 'meter';
    }
    coach.newPhase();
    emit({ type: 'phase', phase });
    if (phase === 'solder') {
      // The failed test names a joint. The work starts there.
      const fault = repairInfo()?.refs.find((id) => pads.has(id));
      if (fault !== undefined) {
        here = fault;
        selection = { ...selection, joint: fault };
      }
      moveIron();
      if (tipIsDirty(world!.tip)) coach.fire('tip-dirty');
      if (stillTrue('start-solder')) coach.fire('start-solder');
    } else if (phase === 'inspect') {
      coach.fire('first-inspect');
      if (canCut().length > 0) coach.fire('long-leads');
    }
    else if (phase === 'test') coach.fire('before-power');
  }

  // ------------------------------------------------------------------- shop

  /** Slots whose correct part is not in the bag and not on the board. */
  function lacks(partId: string): boolean {
    const need = needList(project).filter((s) => s.answer === partId).length;
    const used = Object.values(placed).filter((p) => p.partId === partId && !isDamaged(p.ref)).length;
    return need > (inventory[partId] ?? 0) + used;
  }
  function giveFree(partId: string): void {
    const slot = needList(project).find((s) => s.answer === partId && !emergency.includes(s.ref));
    if (slot) emergency.push(slot.ref);
    addPart(partId, 1);
    emit({ type: 'bought', partId });
  }

  function buy(partId: string, qty: number): void {
    if (phase !== 'shop' || !project.shop) return refuse('You can buy parts only in the shop.');
    // Quantity 0 comes from the emergency drawer. See emergencyAction() in market.ts.
    if (qty === 0) return lacks(partId) ? giveFree(partId) : refuse('You do not need this part from the emergency drawer.');
    const sold = project.shop.stalls.some((s) => s.items.some((i) => i.partId === partId));
    if (!sold && !lacks(partId)) return refuse('No stall sells this part.');
    const part = getPart(partId);
    if (!Number.isInteger(qty) || qty < 0) return refuse('Choose a whole number of pieces.');
    const cost = part.priceFen * qty;
    if (lacks(partId) && (!sold || part.priceFen * part.minQty > walletFen)) return giveFree(partId);
    if (qty < part.minQty) return refuse(`This stall sells at least ${part.minQty} pieces of this part.`);
    if (cost > walletFen) return refuse('You do not have enough money for this.');
    walletFen -= cost;
    paid[partId] = (paid[partId] ?? 0) + qty;
    addPart(partId, qty);
    emit({ type: 'bought', partId });
  }

  function unbuy(partId: string, qty: number): void {
    if (phase !== 'shop') return refuse('You can return parts only in the shop.');
    const have = inventory[partId] ?? 0;
    if (have <= 0) return refuse('This part is not in your bag.');
    const n = Math.min(Number.isInteger(qty) ? qty : 0, have, paid[partId] ?? 0);
    if (n <= 0) return refuse('You did not pay for this part, so a stall does not take it back.');
    paid[partId] -= n;
    walletFen += getPart(partId).priceFen * n;
    addPart(partId, -n);
  }

  // ------------------------------------------------------------------ place

  /** Tell the player when a change removes finished joints. */
  function warnJoints(ref: string): void {
    if (world && worldParts[ref] && slots.get(ref)!.pads.some((id) => world!.joints[id].solder > 0) && !sameAsWorld(ref)) {
      const next = placed[ref] ? `Solder ${ref} again.` : `Choose a new part for ${ref}.`;
      note(project.rules?.desolderFirst ? `You changed ${ref}. ${placed[ref] ? 'Solder it again.' : next}` : `You changed ${ref}, so its old solder comes off. ${next}`);
    }
  }

  const damageText = (ref: string) => `${ref} is ${burned.has(ref) ? 'destroyed' : 'damaged'}.`;
  const damageLine = (ref: string) => (burned.has(ref) ? `The current destroyed ${ref}.` : `Too much heat damaged ${ref}.`);
  /** Joints that hold a part on the board in a project where the solder comes off first. A lifted pad holds nothing. */
  function heldBy(ref: string): string[] {
    if (!project.rules?.desolderFirst || !world || !sameAsWorld(ref)) return [];
    return slots.get(ref)!.pads.filter((id) => !world!.joints[id].lifted && world!.joints[id].solder >= DESOLDERED * world!.joints[id].target);
  }
  function solderOffText(ref: string): string {
    const ids = heldBy(ref), all = slots.get(ref)!.pads.length;
    const where = ids.length === 1 ? nameOf(ids[0]) : ids.length < all ? `${ids.length} joints of ${ref}` : `${all === 2 ? 'both' : `all ${all}`} joints of ${ref}`;
    return `Remove the solder from ${where} first: flux, braid, iron.`;
  }
  /** Refuse to move a part that solder holds, and select its first joint. */
  function held(ref: string, out = false): boolean {
    const [first] = heldBy(ref);
    if (first === undefined) return false;
    wantOff = ref;
    wantOut = out;
    here = first;
    selection = { ...selection, joint: first };
    refuse(solderOffText(ref));
    return true;
  }

  /** Every joint of this socket is solid, so its part can go in. */
  function socketReady(ref: string): boolean {
    return !!world && sameAsWorld(ref) && slots.get(ref)!.pads.every((id) => world!.joints[id].phase === 'solid' && world!.joints[id].solder > 0);
  }

  function place(ref: string, partId: string, direction?: boolean): void {
    const slot = slots.get(ref);
    if (phase !== 'place') return refuse('Go back to the place step to change parts.');
    if (!slot) return refuse(`There is no place ${ref} on this board.`);
    if (placed[ref]) return refuse(`${ref} already has a part. Remove that part first.`);
    if (!((inventory[partId] ?? 0) > 0)) return refuse('This part is not in your bag.');
    const part = getPart(partId);
    if (!fits(part, slot)) return refuse(`This part does not fit at ${ref}. The pads are for a different package.`);
    if (slot.mount === 'plug' && slot.into && !placed[slot.into]) return refuse(`${ref} pushes into the socket ${slot.into}. Place the socket first.`);
    if (slot.mount === 'plug' && slot.into && !socketReady(slot.into)) return refuse('Solder the socket first. Push the IC in when the joints are cold.');
    addPart(partId, -1);
    forgetTest();
    placed = { ...placed, [ref]: { ref, partId, flipped: direction ?? (slot.polarized && startsFlipped(seed, ref)) } };
    // A part with no direction in a place that has one, for example a ceramic capacitor in the place of an LED, needs no check.
    unchecked = slot.polarized && part.polarized ? ref : null;
    touched = ref;
    emit({ type: 'placed', ref });
    if (emptySlots().every(plugsIn)) coach.fire('placed-all');
  }

  const pluggedInto = (ref: string) => board.slots.find((s) => plugsIn(s) && s.into === ref && placed[s.ref]);

  function turn(ref: string): void {
    const bench = phase === 'solder' && !!project.rules?.desolderFirst;
    if (phase !== 'place' && !bench) return refuse('Go back to the place step to turn a part.');
    if (bench && ironDown()) return refuse('Lift the iron before you turn a part.');
    if (bench && busy) return refuse(busyText());
    const p = placed[ref];
    if (!p) return refuse(`${ref} has no part to turn.`);
    const above = pluggedInto(ref);
    if (above) return refuse(`${above.ref} is in this socket. Remove ${above.ref} first.`);
    if (held(ref)) return;
    // The rule for the direction stays in view until the board flips, so that the player can compare again.
    if (slots.get(ref)!.polarized && getPart(p.partId).polarized) unchecked = ref;
    touched = ref;
    if (wantOff === ref) wantOff = null;
    forgetTest();
    placed = { ...placed, [ref]: { ...p, flipped: !p.flipped } };
    if (bench) {
      release();
      takeBraidOff();
      contact = freshContact(null);
      buildWorld();
      pump();
      return moveIron();
    }
    if (isDamaged(ref)) note(`${damageText(ref)} Fit a new part.`);
    else warnJoints(ref);
  }

  function unplace(ref: string): void {
    if (phase !== 'place') return refuse('Go back to the place step to remove a part.');
    const p = placed[ref];
    if (!p) return refuse(`${ref} has no part to remove.`);
    const above = pluggedInto(ref);
    if (above) return refuse(`${above.ref} is in this socket. Remove ${above.ref} first.`);
    if (held(ref, true)) return;
    const broken = isDamaged(ref);
    if (broken) threwAway.push(damageLine(ref)); // A damaged part goes in the bin.
    const { [ref]: _gone, ...rest } = placed;
    placed = rest;
    forgetTest();
    hotParts.delete(ref);
    if (plugsIn(slots.get(ref)!)) saidSocket = false;
    if (touched === ref) touched = null;
    if (unchecked === ref) unchecked = null;
    if (wantOff === ref) wantOff = null;
    const cause = burned.delete(ref) ? 'The current' : 'Heat';
    if (broken) Object.assign(world!.partHeat[ref], { dose: 0, damaged: false }); // The next part here is a new one.
    removed.add(ref);
    const kit = kitPart(slots.get(ref)!);
    if (broken) {
      // The kit has a spare for each part that it supplied.
      if (kit !== null) addPart(kit, 1);
    } else addPart(p.partId, 1);
    emit({ type: 'unplaced', ref });
    warnJoints(ref);
    if (broken) note(kit !== null ? `${cause} destroyed ${ref}. You have a new part for it.` : `${cause} destroyed ${ref}, so it goes in the bin. Use a spare, or go back to the shop.`);
  }

  function flip(): void {
    if (at(phase) < at('place') || phase === 'done') return refuse('There is no board on the bench yet.');
    if (ironDown()) return refuse('Lift the iron before you flip the board.');
    release();
    takeBraidOff();
    side = side === 'top' ? 'bottom' : 'top';
    aim = null;
    unchecked = null;
    if (world?.iron.where === 'air') world.ironHome();
    world?.nudge(null);
    pump();
    emit({ type: 'flipped', side });
    if (!wrongSide()) coach.fire('flipped');
  }

  // ----------------------------------------------------------------- solder

  function press(): void {
    if (phase === 'test') return pressMeter();
    if (phase === 'inspect') {
      const id = aim ? nearestJoint(board, aim, TOOL_REACH) : null;
      if (id) { selection = { ...selection, joint: id }; here = id; }
      return;
    }
    if (phase !== 'solder' || !world) return;
    if (tool === 'meter') return pressMeter();
    if (wrongSide()) return flip();
    if (pressing) return;
    if (tool === 'flux') return pressFlux(world);
    if (tool === 'cutters') return pressCutters(world);
    if (tool === 'braid') return pressBraid(world);
    if (!ironDown()) return restIron(world);
    pressing = { mode: aim ? 'aim' : 'keys', p: null };
    pushWire();
    pump();
  }

  /** The player works on this joint. It stays selected, because a finger leaves no aim point when it goes up. */
  function workAt(id: string): void {
    here = id;
    if (selection.joint !== id) selection = { ...selection, joint: id };
  }

  function restIron(w: IWorld): void {
    if (busy) return refuse(busyText());
    const p = restPoint();
    if (!p) return refuse('Choose a joint first.');
    if (Math.abs(p.x) > board.w / 2 || Math.abs(p.z) > board.h / 2) return refuse('The tip is not above the board. Choose a joint first.');
    fedContact = false;
    w.ironDown(p);
    const on = w.iron.joint === null ? null : w.joints[w.iron.joint];
    contact = freshContact(w.iron.joint, on ? { had: on.solder / on.target, burnt: on.burnt, bridged: bridgesAt(w, on.id).length > 0, lifted: on.lifted } : {});
    if (contact.joint !== null) workAt(contact.joint);
    const ic = contact.joint !== null && icAbove(contact.joint);
    if (ic && !saidSocket) {
      saidSocket = true;
      tell(takeOutText(ic));
    }
    coach.hold(true);
    // Braid spreads the heat, so a contact through braid says nothing about where the tip rests.
    if (w.iron.joint !== null && !w.iron.onBraid) habits.contact(w.iron.joint, w.iron.padK, w.iron.leadK, tipIsDirty(w.tip));
    pump();
  }

  function pressFlux(w: IWorld): void {
    const id = toolJoint();
    if (!id) return refuse('Choose a joint first.');
    w.applyFlux(id);
    workAt(id);
    dropOldAdvice([id]);
    emit({ type: 'flux', joint: id });
    pump();
  }

  /** Reason why the cutters cannot cut at this joint, or null. */
  function cutProblem(w: IWorld, id: string): string | null {
    const j = w.joints[id];
    if (pads.get(id)!.kind !== 'tht' || !j.hasLead) return `${nameOf(id)} has no long lead to cut.`;
    if (j.trimmed) return `The lead of ${nameOf(id)} is short already.`;
    if (j.phase === 'liquid') return 'The solder is still liquid. Wait until it is solid.';
    if (j.phase === 'none') return `Solder ${nameOf(id)} before you cut its lead.`;
    return null;
  }
  function cut(w: IWorld, id: string): void {
    w.trim(id);
    cuts++;
    emit({ type: 'snip', joint: id });
  }
  /** Leads that are still long and can be cut. A short pin is already marked as cut. */
  const untrimmed = (): string[] => (world ? board.pads.filter((p) => world!.joints[p.id].solder >= GRADE.noSolder * world!.joints[p.id].target && cutProblem(world!, p.id) === null).map((p) => p.id) : []);
  const leadsLeft = () => world?.reports().filter((r) => r.defects.includes('untrimmed')).length ?? 0;

  function pressCutters(w: IWorld): void {
    const id = toolJoint();
    if (!id) return refuse('Choose a joint first.');
    const problem = cutProblem(w, id);
    if (problem) return refuse(problem);
    cut(w, id);
    if (leadsLeft() === 0) habits.leads(0, cuts);
  }

  function trimAll(): void {
    if (!world || (phase !== 'solder' && phase !== 'inspect')) return refuse('You can cut leads after you solder them.');
    const ids = board.pads.map((p) => p.id).filter((id) => world!.joints[id].phase === 'solid' && cutProblem(world!, id) === null);
    if (ids.length === 0) return refuse('No soldered lead needs a cut.');
    for (const id of ids) cut(world, id);
    if (leadsLeft() === 0) habits.leads(0, cuts);
  }

  function pressBraid(w: IWorld): void {
    if (w.braidOn && !ironDown()) return restIron(w);
    const id = toolJoint();
    if (!id) return refuse('Choose a joint first.');
    if (w.braidOn === id) return refuse('The braid is on this joint already. Lift the iron to take it away.');
    workAt(id);
    w.layBraid(id);
    emit({ type: 'braid', joint: id });
    pump();
    moveIron();
  }

  function pushWire(): void {
    if (!pressing || !world) return;
    if (pressing.mode === 'aim') pressing.p = aim;
    else if (pressing.mode === 'keys') pressing.p = keyFeedPoint();
    world.feedAt(pressing.p);
  }

  function release(): void {
    if (!pressing) return;
    pressing = null;
    world?.feedAt(null);
    pump();
  }

  /** leaving: the player leaves the solder step, so no new advice starts. */
  function lift(leaving = false): void {
    if (!world) return;
    const braided = world.braidOn !== null;
    let done = false;
    if (ironDown()) {
      const wicking = world.iron.onBraid;
      const cold = contact.s > HEAT_LIMIT_S && contact.joint !== null && (wicking ? tooColdForBraid(world.joints[contact.joint]) : !contact.ready);
      weakTip = cold && tipBlocks(world);
      // The aim can change after the last step, so move the wire first.
      pushWire();
      const { feed } = world;
      const joint = world.iron.joint;
      const feeding = feed.active && (feed.melting || (feed.target === 'joint' && feed.jointId === joint));
      if (feeding && pressing) pressing.mode = 'stuck'; // The other hand holds the wire there until release.
      else release();
      world.ironUp();
      habits.lifted(fedContact, feeding);
      fedContact = false;
      // This advice is about the contact that ended.
      for (const when of ['first-contact', 'both-hot'] as const) coach.drop(when);
      pump();
      if (reheatText !== null && !world.joints[contact.joint!].lifted) tell(reheatText);
      reheatText = null;
      const slot = contact.joint === null ? null : slots.get(pads.get(contact.joint)!.slot)!;
      if (wicking && slot) {
        const j = world.joints[contact.joint!], fill = j.solder / j.target;
        done = bridgesAt(world, j.id).length === 0 && (contact.cleared || fill < DESOLDERED || (contact.had > TUNE.wickExcess && fill <= TUNE.wickExcess));
        // A two-pin part with a direction and a joint that braid emptied: the player takes it off. Braid on a joint that was empty before says nothing.
        // Braid on a bridge or on too much solder is a repair, also when it takes all the solder.
        if (project.rules?.desolderFirst && !contact.bridged && contact.had <= TUNE.wickEmpty && slot.polarized && slot.pads.length === 2 && fill < DESOLDERED && contact.had >= DESOLDERED && wantOff !== slot.ref) {
          wantOff = slot.ref;
          wantOut = false;
        }
      }
      if (!leaving) {
        if (stillTrue('first-lift')) coach.fire('first-lift', true);
        coach.hold(false);
      }
    }
    if (braided && !world.braidOn) emit({ type: 'braid', joint: null });
    takeBraidOff();
    if (done && tool === 'braid') {
      tool = 'solder';
      moveIron();
    }
  }

  const busyText = () => (busy?.kind === 'tin' ? 'The tip takes fresh solder now. Wait a moment.' : 'The tip is in the brass wool now. Wait a moment.');

  /** Checks that wipe, tin and tip change share. Returns the world when the iron is free. */
  function freeIron(what: string): IWorld | null {
    if (phase !== 'solder' || !world) refuse('The iron is in its stand. Go to the solder step to use it.');
    else if (ironDown()) refuse(`Lift the iron before you ${what}.`);
    else if (busy) refuse(busyText());
    else return world;
    return null;
  }

  function care(kind: 'wipe' | 'tin'): void {
    const w = freeIron(kind === 'wipe' ? 'wipe the tip' : 'tin the tip');
    if (!w) return;
    if (tipIsDirty(w.tip)) habits.tipDirty();
    if (kind === 'tin' && w.tip.tempC < melt) return refuse(`The tip is at ${Math.round(w.tip.tempC)} °C. This solder melts at ${melt} °C.`);
    weakTip = false;
    if (kind === 'wipe') { w.wipe(); habits.wiped(); } else { w.tin(); habits.tinned(); }
    busy = { kind, left: TIP_CARE_S };
    pump();
    emit({ type: kind });
  }

  function chooseTool(next: ToolId): void {
    if (!project.tools.includes(next)) return refuse('This project does not have that tool.');
    if (phase !== 'solder' && !(phase === 'test' && next === 'meter')) return refuse('You can use this tool in the solder step.');
    if (next === tool) return;
    release();
    if (!ironDown()) takeBraidOff();
    tool = next;
    moveIron();
  }

  function retry(id: string): void {
    if (!project.help.freeRetry) return refuse('This project has no free retry. Use flux and braid to repair the joint.');
    if (!world || (phase !== 'solder' && phase !== 'inspect')) return refuse('You can retry a joint in the solder step or the inspect step.');
    if (!pads.has(id)) return refuse('Choose a joint first.');
    if (ironDown()) return refuse('Lift the iron before you retry a joint.');
    release();
    world.resetJoint(id);
    loose.delete(id);
    seen.delete(id);
    seenBefore.delete(id);
    boardChanged();
    coach.drop('first-bad-joint');
    here = id;
    if (lastFrozen === id) lastFrozen = null;
    if (contact.joint === id) contact = freshContact(null);
    selection = { ...selection, joint: id };
    pump();
  }

  // ------------------------------------------------------------------- test

  function pressMeter(): void {
    if (tool !== 'meter') return refuse('Choose the meter first, or switch the power on.');
    const id = probePlace();
    if (!id) return refuse('Choose a pad or a test point first.');
    if (meter.a === null || meter.reading) {
      if (power.on) return refuse('Switch the power off before you use the meter.');
      meter = { a: id, b: null, reading: null };
    } else probe(meter.a, id);
  }

  function probe(a: string, b: string): void {
    if (!world || at(phase) < at('solder') || phase === 'done') return refuse('Place all parts before you measure.');
    if (power.on) return refuse('Switch the power off before you use the meter.');
    if (battery) return refuse('The battery is connected, so the board has power. Do not use this meter mode now.');
    let reading = meterRead({ board, world: testWorld(world), placed, getPart, seed, inputs }, a, b);
    const nets = [netOf(a), netOf(b)];
    const supply = nets[0] !== null && nets[1] !== null && isSupplyPair(nets[0], nets[1]);
    if (supply && /That is correct\.$/.test(reading.note) && phase === 'test' && emptySlots().length === 0) reading = { ...reading, note: `${reading.note} You can switch the power on.` };
    meter = { a, b, reading };
    if (supply) {
      supplyChecks.set(nets.sort().join(' '), reading.beep);
      habits.checkedSupply();
    }
    emit({ type: 'probe', reading });
  }

  const isWarm = (w: IWorld) => board.pads.some((p) => { const j = w.joints[p.id]; return j.phase === 'liquid' || j.padC > COOL_C || j.leadC > COOL_C; });

  /** Let a hot board cool, so that solder and parts are in their final state. Returns true when it was hot. */
  function settle(w: IWorld): boolean {
    if (!isWarm(w)) return false;
    for (let t = 0; t < COOL_MAX_S && isWarm(w); t += CHUNK) w.step(CHUNK);
    pump();
    return true;
  }

  const passes = (r: TestResult) => r.symptoms.length === 0;
  /** Test the board. With inputs, it works only when each position passes and the player saw it pass at position 1. */
  function testBoard(): TestResult {
    const run = (at: Record<string, 0 | 1>) => project.evaluate(createCircuit({ board, world: testWorld(world!), placed, getPart, supply: project.supply, seed, inputs: at }));
    const result = run({ ...inputs });
    const list = project.inputs ?? [];
    if (list.length === 0) return result;
    const isOn = list.every((i) => inputs[i.ref] === 1);
    const others = ([0, 1] as const).filter((v) => !list.every((i) => inputs[i.ref] === v)).map((v) => run(Object.fromEntries(list.map((i) => [i.ref, v]))));
    const fault = [result, ...others].find((r) => !passes(r));
    if (isOn) sawOn = true;
    // A fault of the other position stays unknown until the player moved the control. After that it stays known.
    if (fault && sawOn) return { ...result, works: false, symptoms: fault.symptoms, summary: '' };
    return { ...result, works: passes(result) && sawOn };
  }
  /** The board passed so far, but a control must move before the test is complete. */
  function waitsFor(result: TestResult | null): string | null {
    if (!result || result.works || !passes(result)) return null;
    const i = project.inputs?.find((x) => inputs[x.ref] === 0);
    if (!i) return null;
    return `${i.ref} is ${i.states[0].toLowerCase()}. Slide ${i.ref} to ${i.states[1].toLowerCase()} to test the ${loadName(result)}.`;
  }
  const loadName = (result: TestResult | null) => (result?.outputs.some((o) => o.kind === 'motor') ? 'fan' : 'board');

  function evaluate(): void {
    const result = testBoard();
    // A player who switches off to measure keeps the hints for the same symptom.
    const key = result.symptoms.map((s) => s.text).join('\n');
    if (key !== hintMemory.key) hintMemory = { key, level: 0 };
    for (const o of result.outputs) {
      const heat = o.kind === 'smoke' || (o.kind === 'led' && o.burnt) ? world!.partHeat[o.ref] : undefined;
      if (heat && !heat.damaged) {
        burned.add(o.ref);
        heat.damaged = true;
      }
    }
    const list = project.inputs ?? [];
    if (list.length > 0 && list.every((i) => inputs[i.ref] === 1)) onResult = result;
    else if (!result.works) onResult = null;
    lastResult = result;
    power = { on: true, result, hintLevel: hintMemory.level };
    emit({ type: 'power', on: true, result });
    if (result.works) coach.fire('power-ok');
    else if (!passes(result)) coach.fire('power-fail');
  }

  function powerOff(): void {
    const was = power.on;
    tapOpened = null;
    coach.drop('power-ok');
    power = { on: false, result: null, hintLevel: 0 };
    if (was) emit({ type: 'power', on: false, result: null });
  }

  function setPower(on: boolean): void {
    if (!on) return powerOff();
    if (phase !== 'test' || !world) return refuse('You can switch the power on in the test step.');
    if (power.on) return;
    if (battery) return refuse('The battery gives the board its power now. Leave the supply off.');
    const empty = emptySlots();
    if (empty.length > 0) return refuse(`Push ${empty[0].ref} into its socket before you switch the power on. Go back to the place step.`);
    settle(world);
    habits.powered(supplyChecks.size > 0);
    meter = { a: null, b: null, reading: null };
    evaluate();
  }

  function tap(): void {
    if (!power.on || !world) return refuse('Switch the power on before the tap test.');
    const w = world;
    const weak = board.pads.filter((p) => !loose.has(p.id) && w.electrical(p.id) === 'weak');
    for (const p of weak) loose.add(p.id);
    tapOpened = (tapOpened ?? 0) + weak.length;
    coach.drop('power-ok');
    evaluate();
    if (weak.length > 0) tell(`${weak.length === 1 ? '1 weak joint' : `${weak.length} weak joints`} opened in the tap test: ${weak.map(padName).join(', ')}.`);
    else tell(board.pads.some((p) => testWorld(w).electrical(p.id) === 'open') ? 'Nothing changed. No more joints opened.' : 'Nothing changed. Every joint held.');
  }

  function hint(): void {
    // The hints stay after power-off, because the repair starts then.
    if (!lastResult || passes(lastResult)) return refuse('There is no fault to explain. Switch the power on first.');
    const level = Math.min(3, hintMemory.level + 1) as 1 | 2 | 3;
    hintMemory.level = level;
    if (power.on) power = { ...power, hintLevel: level };
  }

  function moveInput(ref: string, value: 0 | 1): void {
    if (!(ref in inputs) || (value !== 0 && value !== 1)) return refuse('This board has no such control.');
    if (phase !== 'test') return refuse(`You can move ${ref} in the test step.`);
    if (inputs[ref] === value) return;
    inputs[ref] = value;
    // The meter reading was for the other position.
    meter = { a: null, b: null, reading: null };
    emit({ type: 'input', ref, value });
    if (power.on) evaluate();
  }

  function plugBattery(): void {
    if (!project.battery) return refuse('This project has no battery to plug in.');
    if (phase !== 'test' || !world) return refuse('You can plug the battery in at the end of the test step.');
    if (battery) return;
    if (power.on) return refuse('Switch the power off before you plug the battery in.');
    if (!lastResult?.works) return refuse('Test the board first. Plug the battery in only when the board works.');
    battery = true;
    meter = { a: null, b: null, reading: null };
    coach.drop('power-ok');
    emit({ type: 'battery' });
  }

  function finish(): void {
    if (phase !== 'test' || !world) return refuse('Test the board before you finish.');
    if (!lastResult) return refuse('Switch the power on once before you finish.');
    // The power-on let the board cool. If it became hot after that, the old result is out of date.
    if (settle(world)) evaluate();
    // A board that passed with its control at position 1 passes, wherever the control is now.
    if (onResult && passes(onResult)) lastResult = onResult;
    const idle = waitsFor(lastResult) === null ? null : project.inputs!.find((i) => inputs[i.ref] === 0)!;
    if (idle) return refuse(`Slide ${idle.ref} to ${idle.states[1].toLowerCase()} and test the ${loadName(lastResult)} first.`);
    // The control moved while the power was off, so the last test was not at its present position.
    if (!lastResult.works && passes(lastResult)) return refuse(`Switch the power on with ${project.inputs!.map((i) => `${i.ref} at ${i.states[1].toLowerCase()}`).join(' and ')} first.`);
    habits.leads(leadsLeft(), cuts);
    score = computeScore({
      works: lastResult.works, symptom: lastResult.symptoms[0]?.text,
      reports: world.reports(), untrimmed: untrimmed(), nameOf, spentFen: spent(), budgetFen: project.shop?.budgetFen ?? null,
      emergency, damaged: [...new Set([...threwAway, ...board.slots.filter((x) => placed[x.ref] && isDamaged(x.ref)).map((x) => damageLine(x.ref))])],
    });
    power = { ...power, result: lastResult };
    phase = 'done';
    coach.newPhase();
    emit({ type: 'phase', phase });
  }

  /** The result keeps the board on the bench, so a player with a missing star can repair it and finish again. */
  const canReopen = () => phase === 'done' && !!score && score.stars < 3;

  const spent = () => (project.shop?.budgetFen ?? 0) - walletFen;

  // ----------------------------------------------------------------- prompt

  function prompt(): Say {
    switch (phase) {
      case 'brief': return project.shop ? say('Read the order. Then go to the shop.', 'shop') : say('Read the order. Then go to the board.', 'place');
      case 'shop': {
        const missing = needList(project).some((s) => !placed[s.ref] && !Object.keys(inventory).some((id) => fits(getPart(id), s)));
        return missing ? say('Buy a part for each line of the list. Then go to the board.') : say('You have a part for each line. Check the values, and then go to the board.', 'place');
      }
      case 'place': return placePrompt();
      case 'solder': return solderPrompt(world!);
      case 'inspect': return inspectPrompt(world!);
      case 'test': return testPrompt();
      case 'done': return say(score?.works ? 'The project is complete.' : 'The project ended. The board does not work yet.');
    }
  }

  function focusPart(): string | null {
    const first = repairInfo()?.refs[0];
    return brokenPart() ?? (wantOff && placed[wantOff] ? wantOff : null) ?? touched ?? (first === undefined ? null : pads.get(first)?.slot ?? (slots.has(first) ? first : null));
  }

  /** Parts and pads of the first symptom of a failed test. Null when the board changed since. */
  function repairInfo(): SessionView['repair'] {
    const first = lastResult?.symptoms[0];
    return first ? { refs: first.refs, text: first.text } : null;
  }
  /** The symptom, and the place to look at. The word "here" is for a part: the player compares it with the board. */
  function repairSay({ refs, text }: { refs: string[]; text: string }): Say {
    const w = world!;
    const ids = refs.filter((id) => pads.has(id));
    const where = refs.length === 0 ? text : `${text} Check ${nameList(refs.map(nameOf), 'more', 3)}${ids.length > 0 ? '' : ' here'}.`;
    const ic = phase === 'place' && ids.length > 0 ? icAbove(ids[0]) : null;
    if (ic) return say(`${where} Take ${ic} out of its socket first.`, `remove:${ic}`);
    if (phase !== 'solder' && phase !== 'inspect') return say(where, inJoint(refs) ? 'solder' : phase === 'place' ? undefined : 'place'); // In the place step the player finds the fault.
    if (ids.length > 0) {
      const used = ids.filter((id) => w.joints[id].solder > 0);
      if (used.length === 0) return say(where, phase === 'solder' ? 'next-joint' : 'solder');
      if (!project.help.freeRetry) return say(where, phase === 'solder' ? 'flux' : 'solder');
      return say(`${where} Try ${used.length === 1 ? 'this joint' : 'these joints'} again.`, retryAct(used));
    }
    return say(where, phase === 'solder' ? undefined : inJoint(refs) ? 'solder' : 'place');
  }
  /** The cause of the failed test is a joint: the test names it, or a joint of a named part is open or has a bridge. */
  const inJoint = (refs: string[]) => refs.some((id) => pads.has(id)) || (!!world && board.pads.some((p) => refs.includes(p.slot) && world!.joints[p.id].hasLead
    && (testWorld(world!).electrical(p.id) === 'open' || bridgesAt(world!, p.id).length > 0)));
  /** The button "Try again" acts on the selected joint first. It must not reset a joint that the prompt does not name. */
  const retryAct = (ids: string[]) => {
    const { joint } = selection;
    return joint === null || ids.includes(joint) || !(world!.joints[joint]?.solder > 0) ? 'retry' : 'next-joint';
  };

  /** The part that goes into a socket, when the soldering is complete. */
  function plug(): NonNullable<SessionView['plug']> | null {
    const slot = board.slots.find((x) => plugsIn(x) && !placed[x.ref]);
    if (!slot?.into || !world || !socketReady(slot.into)) return null;
    if (anyLiquid(world) || openJoints(world).length > 0 || board.slots.some((x) => !plugsIn(x) && !sameAsWorld(x.ref))) return null;
    return socketFault(slot.into) ? null : { ref: slot.ref, into: slot.into };
  }
  /** A joint of the socket that still needs heat. In a repair job the player must find a bad joint, so only a bridge counts there. */
  function socketFault(ref: string): string | null {
    const w = world!;
    return slots.get(ref)!.pads.find((id) => bridgesAt(w, id).length > 0 || (!project.preset && !w.joints[id].lifted && w.report(id).grade === 'rework')) ?? null;
  }
  const plugSay = (ref: string) => say(`Push ${ref} into its socket.`, `plug:${ref}`);
  /** The soldering is complete, but the socket needs a repair before its part goes in. */
  function socketText(): string | null {
    const slot = board.slots.find((x) => plugsIn(x) && !placed[x.ref]);
    if (!slot?.into || !world || !socketReady(slot.into)) return null;
    const id = socketFault(slot.into);
    return id && `Repair ${project.preset ? `the socket ${slot.into}` : nameOf(id)} before ${slot.ref} goes into the socket.`;
  }
  const cutText = (ids: string[]) => (ids.length === 1 ? `Cut the long lead of ${nameOf(ids[0])}.` : `Cut the ${ids.length} long leads.`);
  const canCut = () => (project.tools.includes('cutters') ? untrimmed() : []);

  /** Joints with solid solder, joints in total, and the next joint: first the same part, then the low parts, and then the nearest. */
  function progress(): SessionView['progress'] {
    if (!world) return undefined;
    const { joints } = world;
    const all = board.pads.filter((p) => joints[p.id].hasLead);
    const done = all.filter((p) => joints[p.id].phase === 'solid' && joints[p.id].solder >= GRADE.noSolder * joints[p.id].target).length;
    const from = here === null ? null : pads.get(here)!;
    let next: string | null = null;
    let best = Infinity;
    for (const p of openJoints(world)) {
      if (joints[p.id].phase === 'liquid') continue;
      const d = (p.slot === from?.slot ? 0 : 1e4 * (1 + height(slots.get(p.slot)!))) + (from ? Math.hypot(p.x - from.x, p.z - from.z) : 0);
      if (d < best - 1e-6) { best = d; next = p.id; }
    }
    return { done, total: all.length, next };
  }

  /** What a destroyed part needs. */
  function brokenSay(ref: string): Say {
    if (heldBy(ref).length > 0) return say(`${damageText(ref)} ${solderOffText(ref)}`, phase === 'solder' ? 'flux' : 'solder');
    return say(`${damageText(ref)} Fit a new part.`, `replace:${ref}`);
  }
  const brokenPart = () => board.slots.find((x) => placed[x.ref] && isDamaged(x.ref))?.ref ?? null;
  /** The solder of this part is off. */
  const freeSay = (ref: string) => (wantOut ? say(`${ref} is free of solder. Take ${ref} out.`, `remove:${ref}`) : say(`${ref} is free of solder. Turn ${ref}.`, `turn:${ref}`));

  function placePrompt(): Say {
    const broken = brokenPart();
    if (broken) return brokenSay(broken);
    if (wantOff && placed[wantOff]) return heldBy(wantOff).length > 0 ? say(solderOffText(wantOff), 'solder') : freeSay(wantOff);
    const repair = repairInfo();
    if (repair) return repairSay(repair);
    const next = placeNext();
    if (unchecked === null) return next;
    const check = `Check the direction of ${unchecked}. ${directionCheck(unchecked, getPart(placed[unchecked].partId))} Turn it if needed.`;
    return emptySlots().some((s) => !plugsIn(s)) ? say(check, next.act) : say(`${check} ${next.text.replace('All parts are in place. ', '')}`, next.act);
  }

  function placeNext(): Say {
    const empty = emptySlots();
    const fitting = (s: SlotDef) => Object.keys(inventory).some((id) => fits(getPart(id), s));
    const lost = empty.find((s) => !fitting(s));
    if (lost && project.shop) {
      return say(needList(project).every((s) => !placed[s.ref] && !fitting(s)) ? 'You have no parts yet. Go to the shop.' : `You have no part that fits at ${lost.ref}. Go back to the shop.`, 'shop');
    }
    if (empty.some((s) => !plugsIn(s))) return say('Choose a part, and then choose a place on the board.', 'place');
    const [out] = empty;
    const ready = plug();
    if (ready) return plugSay(ready.ref);
    const changed = !world || board.slots.some((s) => !plugsIn(s) && !sameAsWorld(s.ref));
    const open = !world || changed ? [] : openJoints(world);
    if (!changed && open.length === 0) {
      const socket = out && socketText();
      return socket ? say(socket, 'solder') : say('All parts are in place. Go to the test.', 'test');
    }
    const act = wrongSide() ? 'flip' : 'solder';
    const flipText = wrongSide() ? 'Flip the board to its solder side.' : 'Start to solder.';
    if (!world || !out) return say(`All parts are in place. ${flipText}${out ? ` Leave ${out.ref} out until its socket is soldered.` : ''}`, act);
    // Some joints exist. Name the parts that still need solder.
    const refs = board.slots.filter((s) => !plugsIn(s) && (!sameAsWorld(s.ref) || open.some((p) => p.slot === s.ref))).map((s) => s.ref);
    return say(`${wrongSide() ? 'Flip the board, and solder' : 'Solder'} ${nameList(refs)}. Leave ${out.ref} out for now.`, act);
  }

  function inspectPrompt(w: IWorld): Say {
    const broken = brokenPart();
    if (broken) return brokenSay(broken);
    const open = openJoints(w);
    if (open.length > 0) return say(`${open.length === 1 ? `${padName(open[0])} has` : `${open.length} joints have`} no solder. Go back to the solder step.`, 'solder');
    const repair = repairInfo();
    if (repair) return repairSay(repair);
    const bad = seenBad(w);
    if (bad) return say(`${nameOf(bad)} ${tooFull(w, bad) ? 'has too much solder' : 'needs a repair'}. Go back to the solder step.`, 'solder');
    const long = canCut();
    if (long.length > 0) return say(cutText(long), 'cut-all');
    const read = 'Choose a joint to read its report.';
    const ready = plug();
    if (ready) return say(`${read} Then push ${ready.ref} into its socket.`, `plug:${ready.ref}`);
    // The part can go in when the solder is solid.
    if (emptySlots().length > 0 && anyLiquid(w)) return say(read);
    if (emptySlots().length > 0) return say(`${read} ${socketText() ?? ''}`.trim(), 'solder');
    return say(`${read} Then go to the test.`, 'test');
  }

  function solderPrompt(w: IWorld): Say {
    if (tool === 'meter') return meterPrompt();
    if (wrongSide()) return say('Flip the board to its solder side.', 'flip');
    if (pressing) return feedingPrompt(w);
    if (tool === 'flux') return fluxPrompt(w);
    if (tool === 'cutters') {
      const id = toolJoint();
      const long = untrimmed();
      const act = long.length > 0 && openJoints(w).length === 0 ? 'cut-all' : undefined;
      if (id) return say(cutProblem(w, id) ?? `Cut the lead of ${nameOf(id)}.`, act);
      return say(act ? cutText(long) : 'Choose a joint to cut its lead.', act);
    }
    if (ironDown()) return w.iron.onBraid ? wickPrompt(w) : wirePrompt(w);
    if (busy) return say(busyText());
    if (anyLiquid(w)) return say('Keep the board still while the solder freezes.');
    return tool === 'braid' ? braidPrompt(w) : ironPrompt(w);
  }

  /** The player removes the solder of this joint to take its part off. */
  const takesOff = (id: string) => wantOff !== null && pads.get(id)?.slot === wantOff;
  /** The next action to take the part off that solder holds. */
  function takeOffSay(ref: string): Say {
    const [id] = heldBy(ref);
    if (id === undefined) return freeSay(ref);
    // The flux can be there already, for example after a tap, which leaves no joint selected.
    if (world!.joints[id].flux > 0.9) return say(`${nameOf(id)} has fresh flux. Lay the braid on it next.`, 'braid');
    return say(`Put flux on ${nameOf(id)}, and then lay the braid on it.`, 'flux');
  }
  const refillSay = (id: string) => say(`${nameOf(id)} needs more solder now. Add flux, and then heat the joint and feed solder wire.`, 'flux');
  /** An IC in its socket: heat on the joints of the socket goes into the IC. */
  const outSay = (id: string) => say(takeOutText(icAbove(id)!), `remove:${icAbove(id)}`);
  /** This joint has a bridge, and the player has braid for it. */
  const bridgeWork = (w: IWorld, id: string) => project.tools.includes('braid') && !w.joints[id].lifted && bridgesAt(w, id).length > 0;
  const bridgeSay = (w: IWorld, id: string) => (w.joints[id].flux > LIVE_FLUX ? say(`${bridgeText(bridgesAt(w, id)[0])} Lay the braid on ${nameOf(id)}.`, 'braid')
    : say(`${bridgeText(bridgesAt(w, id)[0])} Put flux on ${nameOf(id)}, and then lay the braid on it.`, 'flux'));
  const needsRefill = (w: IWorld, id: string) => wicked.has(id) && !takesOff(id) && w.report(id).defects.some((d) => d === 'starved' || d === 'no-solder');
  /** This joint has nothing for the flux or the braid to do. */
  const isGood = (w: IWorld, id: string) => !takesOff(id) && w.joints[id].phase === 'solid' && bridgesAt(w, id).length === 0 && !w.report(id).defects.some((d) => d !== 'untrimmed');
  /** Braid is the repair of this joint: too much solder is its main defect. */
  const tooFull = (w: IWorld, id: string) => project.tools.includes('braid') && w.joints[id].phase === 'solid' && !w.joints[id].lifted && w.report(id).defect === 'excess';
  const excessSay = (w: IWorld, id: string) => (w.joints[id].flux > LIVE_FLUX ? say(`${nameOf(id)} has too much solder. Lay the braid on it.`, 'braid')
    : say(`${nameOf(id)} has too much solder. Put flux on it, and then lay the braid on it.`, 'flux'));
  /**
   * In a project with no free retry: a joint whose result card asked for a repair. It gets the repair before the inspection and the test.
   * A small defect does not count, and a pad with a weak bond must not get more heat for a joint that conducts.
   */
  function seenBad(w: IWorld): string | null {
    if (project.help.freeRetry || !project.tools.includes('flux')) return null;
    const bad = (id: string) => {
      const j = w.joints[id];
      if (j.phase !== 'solid' || j.lifted || isDamaged(pads.get(id)!.slot)) return false;
      return w.report(id).grade === 'rework' || (tooFull(w, id) && j.damage <= GRADE.damage);
    };
    return [...seen].find(bad) ?? null;
  }
  function redoSay(w: IWorld, id: string): Say {
    if (icAbove(id)) return outSay(id);
    if (bridgeWork(w, id)) return bridgeSay(w, id);
    if (tooFull(w, id)) return excessSay(w, id);
    if (w.joints[id].flux > LIVE_FLUX) return say(`${nameOf(id)} needs a repair. Rest the iron on its pad and its lead.`, 'rest');
    return needsRefill(w, id) ? refillSay(id) : say(`${nameOf(id)} needs a repair. Add flux, and then heat the pad and the lead together.`, 'flux');
  }
  /** One instruction for a lifted pad in all steps: it takes solder, and its joint stays weak. */
  function liftedSay(w: IWorld, id: string, open: boolean): Say {
    if (project.help.freeRetry) return say('This pad is lost. Try this joint again to get a new pad.', retryAct([id]));
    if (w.joints[id].solder < GRADE.noSolder * w.joints[id].target) {
      return careSay(w) ?? say(`The pad of ${nameOf(id)} lifted. You can solder it, but the joint stays weak. For a new board, start again from Levels.`, 'rest');
    }
    // A test opened the joint again.
    if (loose.has(id)) {
      const text = `${nameOf(id)} opened, because its pad lifted.`;
      return w.joints[id].flux > LIVE_FLUX ? careSay(w) ?? say(`${text} Rest the iron on it to solder it again.`, 'rest') : say(`${text} Add flux, and solder it again. The joint stays weak.`, 'flux');
    }
    const bad = open ? null : seenBad(w);
    if (bad) return redoSay(w, bad);
    return say(`The pad of ${nameOf(id)} lifted, so the joint stays weak. ${open ? 'Go to the next joint.' : 'Inspect your joints.'}`, open ? 'next-joint' : 'inspect');
  }
  /** The tip needs care before the next heating. `first`: a sentence that goes before the advice. */
  function careSay(w: IWorld, first: string | null = null): Say | null {
    if (tipIsDirty(w.tip)) return say(first ? `${first} Wipe the tip first, and then tin it.` : 'The tip is dark with oxide. Wipe the tip, and then tin it.', 'wipe');
    if (w.tip.tinned < GRADE.tipDry) return say(first ? `${first} Tin the tip first.` : 'The tip is dry. Tin the tip.', 'tin');
    return weakTip ? say(first ? `${first} Wipe the tip first, and then tin it.` : 'The tip is getting dark. Wipe the tip, and then tin it.', 'wipe') : null;
  }
  /** The hand holds flux or braid, and the joint does not need it. */
  function wireSay(w: IWorld, id: string): Say {
    const rest = openJoints(w).length > 0;
    const bad = rest ? null : seenBad(w);
    if (bad) return redoSay(w, bad);
    return say(`${nameOf(id)} is good. Take the solder wire${rest ? ' for the next joint' : ', or inspect your joints'}.`, rest ? 'next-joint' : 'inspect');
  }

  function fluxPrompt(w: IWorld): Say {
    const id = toolJoint();
    if (wantOff && placed[wantOff] && (id === null || (takesOff(id) && !heldBy(wantOff).includes(id)))) return takeOffSay(wantOff);
    if (!id) return say('Choose a joint to put flux on.', 'flux');
    if (isGood(w, id)) return wireSay(w, id);
    if (w.joints[id].flux > 0.9) {
      return takesOff(id) || bridgeWork(w, id) || tooFull(w, id) ? say(`${nameOf(id)} has fresh flux. Lay the braid on it next.`, 'braid') : say(`${nameOf(id)} has fresh flux. Take the solder wire to heat it, or put flux on another joint.`, 'rest');
    }
    return say(`Put flux on ${nameOf(id)}.`, 'flux');
  }

  /** The iron is up and no solder is liquid. */
  function ironPrompt(w: IWorld): Say {
    const open = openJoints(w);
    const p = restPoint();
    const c = p && contactAt(board, p, w.tip.kind);
    const id = c?.joint ?? null;
    /** The joint of the pointer, or the joint that the iron left. */
    const near = id ?? contact.joint;
    const slot = near && pads.get(near)!.slot;
    const broken = brokenPart();
    if (broken) return brokenSay(broken);
    if (wantOff && placed[wantOff] && (id === null || takesOff(id))) return takeOffSay(wantOff);
    if (id !== null && w.joints[id].solder > 0 && icAbove(id) && !needsRefill(w, id) && w.report(id).grade !== 'good') return outSay(id);
    if (id !== null && bridgeWork(w, id)) return bridgeSay(w, id);
    if (id !== null && !w.joints[id].lifted && needsRefill(w, id) && w.joints[id].flux <= LIVE_FLUX) return refillSay(id);
    if (id !== null && tooFull(w, id) && w.joints[id].flux > LIVE_FLUX) return excessSay(w, id);
    if (near !== null && w.joints[near].lifted) return liftedSay(w, near, open.length > 0);
    if (slot && hotParts.has(slot)) return say(`${slot} is hot. Let it cool for 10 seconds.`);
    const again = resolder !== null && open.some((q) => q.slot === resolder) && (id === null || slot === resolder) ? `Solder ${resolder} again.` : null;
    const fluxed = id !== null && w.joints[id].flux > LIVE_FLUX;
    const repair = repairInfo();
    if (fluxed || (open.length > 0 && !(repair && id === null))) {
      const care = careSay(w, again);
      if (care) return care;
    }
    if (again) return say(again, 'rest');
    if (c && id !== null && (fluxed || open.some((q) => q.id === id))) return say(restText(c), 'rest');
    if (repair && (id === null || !repair.refs.some((x) => x === id || x === slot))) return repairSay(repair);
    // Heat on a joint that has solder and no live flux only does harm.
    if (open.length === 0) {
      const old = id !== null && project.preset ? `${nameOf(id)} has solder. Add flux before you heat it again` : null;
      if (repair) return old ? say(`${old}.`, 'flux') : repairSay(repair);
      const bad = seenBad(w);
      if (bad) return redoSay(w, bad);
      const long = canCut();
      if (long.length > 0) return say(cutText(long), 'cut-all');
      const ready = plug();
      if (ready) return plugSay(ready.ref);
      const socket = emptySlots().length > 0 ? socketText() : null;
      if (socket) return old ? say(`${old}.`, 'flux') : say(`${socket} Inspect your joints.`, 'inspect');
      if (!project.preset) return say('All joints have solder. Inspect your joints.', 'inspect');
      return say(old ? `${old}, or inspect your joints.` : 'Choose a joint to repair, or inspect your joints.', 'inspect');
    }
    if (lastFrozen !== null && (id === null || id === lastFrozen) && w.joints[lastFrozen].phase === 'solid' && w.report(lastFrozen).grade !== 'good') {
      return project.help.freeRetry ? say('Try this joint again, or go to the next joint.', retryAct([lastFrozen])) : say('Repair this joint, or go to the next joint.', 'next-joint');
    }
    if (board.pads.some((q) => w.joints[q.id].solder > 0)) return say('Rest the iron on the next joint, or inspect your joints.', 'next-joint');
    return say(p ? 'There is only bare board here. Choose a joint.' : 'Choose a joint. Rest the tip on the pad and the lead (the metal leg of a part).', 'next-joint');
  }

  function restText({ joint, padK, leadK }: { joint: string | null; padK: number; leadK: number }): string {
    const name = nameOf(joint!);
    if (project.help.heatView !== 'live') return `Rest the tip on the pad and the lead of ${name}.`;
    // The first project also says what the tip touches.
    if (padK > 0.5 && leadK > 0.5) return `Rest the tip on the pad and the lead of ${name}.`;
    return `The tip is mostly above the ${padK > leadK ? 'pad' : 'lead'} of ${name}. Move it to the place where the pad and the lead meet.`;
  }

  /** The tip touches the joint well, or the braid spreads its heat, and oxide or a dry surface holds the heat back. */
  const tipBlocks = (w: IWorld) => (tipGetsDark(w.tip) || w.tip.tinned < GRADE.tipDry) && Math.min(w.iron.padK, w.iron.leadK) >= GOOD_TOUCH_K;
  /** The solder under the braid does not melt. */
  const tooColdForBraid = (j: JointState) => j.phase !== 'liquid' && Math.max(j.padC, j.leadC) < melt;
  /** Why a joint is still too cold after HEAT_LIMIT_S, or null when the iron and its tip are not the reason. */
  function coldCause(w: IWorld, j: JointState): string | null {
    if (tipIsDirty(w.tip)) return 'The tip is dark with oxide and passes little heat. Lift the iron, and wipe the tip.';
    if (w.tip.setC < melt + 60) return `The iron is set to ${Math.round(w.tip.setC)} °C, which is too low. Lift the iron, and set a higher temperature.`;
    if (pads.get(j.id)!.plane && w.tip.kind === 'conical' && project.tips.includes('chisel')) return 'This pad joins a large copper area and stays too cold. Lift the iron, and use the chisel tip.';
    if (!tipBlocks(w)) return null;
    return w.tip.tinned < GRADE.tipDry ? 'The tip is dry and passes little heat. Lift the iron, and tin the tip.' : 'The tip is getting dark and passes little heat. Lift the iron, and wipe the tip.';
  }

  /** What to do while the joint under the tip is not hot enough for the wire. */
  function heatPrompt(w: IWorld, j: JointState): string {
    const { padK, leadK } = w.iron;
    const live = project.help.heatView === 'live';
    const cold = (c: number) => c <= melt + READY_K;
    if (live && cold(j.leadC) && leadK < NO_TOUCH_K) return 'The tip heats only the pad. Lift the iron, and rest it where the pad and the lead meet.';
    if (live && cold(j.padC) && padK < NO_TOUCH_K) return 'The tip heats only the lead. Lift the iron, and rest it where the pad and the lead meet.';
    if (contact.s > HEAT_LIMIT_S) {
      return coldCause(w, j) ?? 'The joint does not get hot enough. Lift the iron, and rest it where the pad and the lead meet.';
    }
    if (!live) return 'Wait about one second for the pad and the lead to heat.';
    if (cold(j.padC) && cold(j.leadC)) return 'Wait. The pad and the lead are still too cold.';
    return `Wait. The ${cold(j.leadC) ? 'lead' : 'pad'} is still too cold.`;
  }

  /** The iron is down on a joint, and the wire is not pushed in. */
  function wirePrompt(w: IWorld): Say {
    const id = w.iron.joint;
    if (tool === 'braid' && w.braidOn && id !== w.braidOn) return say(`The iron is not on the braid. Lift the iron, and rest it on ${nameOf(w.braidOn)}.`, 'lift');
    if (id === null) return say('The tip is on bare board. Lift the iron, and rest it on a joint.', 'lift');
    const j = w.joints[id];
    if (j.lifted && !contact.lifted) return say('The pad of this joint lifted from the board. Lift the iron.', 'lift');
    const { slot } = pads.get(id)!;
    if (isDamaged(slot) && !burned.has(slot)) return say(`${slot} is damaged. Lift the iron.`, 'lift');
    if (contact.cleared) return say('The bridge is gone. Lift the iron.', 'lift');
    if (hotParts.has(slot)) return say(hotText(slot), 'lift');
    if (contact.padHot) return say('This pad is too hot. Lift the iron.', 'lift');
    if (!contact.ready) { const text = heatPrompt(w, j); return say(text, /Lift the iron/.test(text) ? 'lift' : undefined); }
    const [bridge] = bridgesAt(w, id);
    if (bridge) {
      if (j.flux >= TUNE.unbridgeFlux && contact.s < HEAT_LIMIT_S) return say(`${bridgeText(bridge)} Wait while the flux and the hot tip draw it back.`);
      return say(`${bridgeText(bridge)} Lift the iron${project.tools.includes('braid') ? ', and then use flux and braid' : ''}.`, 'lift');
    }
    const { defects } = w.report(id);
    const has = (...list: Defect[]) => list.some((d) => defects.includes(d));
    if (has('no-solder', 'starved') || (project.help.heatView === 'live' && j.solder < ENOUGH * j.target)) {
      const p = aim ?? keyFeedPoint();
      const f = p ? feedTargetAt(board, p, w.iron, w.tip.kind) : null;
      if (f?.target === 'joint' && f.jointId === id) return say('Hold to feed solder wire into the joint.', 'feed');
      if (f?.target === 'tip') return say('The solder wire points at the tip. Move the wire to the joint.', 'feed');
      return say('Move the solder wire to the joint. Then hold to feed it.', 'feed');
    }
    if (has('cold-pad', 'cold-lead', 'disturbed') && j.flux > LIVE_FLUX) return say('Wait. The solder still spreads on the pad and the lead.');
    if (contact.s > LONG_S && j.flux <= LIVE_FLUX) return say('Lift the iron now. The flux is used up, and more heat only damages the joint.', 'lift');
    if (contact.late) return say(LATE, 'lift');
    if (has('excess')) return say('The joint has too much solder. Lift the iron.', 'lift');
    return say(defects.some((d) => d !== 'untrimmed') ? 'Lift the iron.' : 'The joint is done. Lift the iron.', 'lift');
  }

  /** The wire is pushed in. The code is for the action that follows: more wire, or the lift. */
  function feedingPrompt(w: IWorld): Say {
    const text = feedingText(w);
    return say(text, pressing!.mode === 'stuck' ? undefined : /^(Enough|Too much|The pad of this joint lifted)|lift the iron/.test(text) ? 'lift' : 'feed');
  }
  function feedingText(w: IWorld): string {
    const { feed, iron } = w;
    if (pressing!.mode === 'stuck') return `The iron is up, but the wire ${feed.target === 'tip' ? 'still touches the tip' : 'is still in the joint'}. Release the wire.`;
    if (!feed.active || feed.target === 'board') return 'The wire touches bare board. Move it to the joint.';
    if (feed.target === 'tip') return `Solder ${feed.melting ? 'melts' : 'does not belong'} on the tip, not in the joint. Release the wire, and move it to the joint.`;
    if (feed.jointId !== iron.joint) return `The wire touches ${nameOf(feed.jointId!)}, but the iron ${iron.joint === null ? 'is on bare board' : `heats ${nameOf(iron.joint)}`}. Release the wire.`;
    const j = w.joints[feed.jointId!];
    if (j.lifted && !contact.lifted) return 'The pad of this joint lifted from the board. Release the wire.';
    const { slot } = pads.get(j.id)!;
    if (hotParts.has(slot) || contact.padHot) return `${hotParts.has(slot) ? slot : 'This pad'} is too hot. Release the wire, and lift the iron.`;
    if (!feed.melting && !contact.ready) return 'The wire does not melt yet. Release it, and let the joint get hotter.';
    const [bridge] = bridgesAt(w, j.id);
    if (bridge) return `${bridgeText(bridge)} Release the wire.`;
    const live = project.help.heatView === 'live';
    if (!contact.ready) {
      const limit = melt + READY_K;
      const cold = !live || (j.padC <= limit && j.leadC <= limit) ? 'joint' : j.leadC <= limit ? 'lead' : 'pad';
      return `The ${cold} is still too cold. Release the wire.`;
    }
    if (live && j.solder > GRADE.excess * j.target) return 'Too much solder. Release.';
    if (live && j.solder >= STOP_AT * j.target) return 'Enough solder. Release.';
    return 'Solder flows into the joint.';
  }

  /** The iron rests on the braid. */
  function wickPrompt(w: IWorld): Say {
    const text = wickText(w);
    return say(text, / Lift the (iron|braid and the iron together)(\.$|, and )/.test(text) ? 'lift' : undefined);
  }
  function wickText(w: IWorld): string {
    const j = w.joints[w.iron.joint!];
    if (j.lifted) return 'The pad of this joint lifted from the board. Lift the iron.';
    if (contact.cleared) return `The bridge is gone. ${liftText()}`;
    const bridged = bridgesAt(w, j.id).length > 0;
    const off = !bridged && takesOff(j.id);
    if (off && j.solder < DESOLDERED * j.target) return `${nameOf(j.id)} is free of solder. ${liftText()}`;
    if (!bridged && !off && j.solder <= j.target) return `The joint has no extra solder now. ${liftText()}`;
    if (tooColdForBraid(j)) return (contact.s > HEAT_LIMIT_S ? coldCause(w, j) : null) ?? 'Wait. The braid and the solder are still too cold.';
    if (off) return 'Keep the iron on the braid until the joint is empty.';
    return `The braid draws up the liquid solder. Lift the braid and the iron together when ${bridged ? 'the bridge' : 'the extra solder'} is gone.`;
  }

  /** The braid is in the hand or on a joint, and the iron is up. */
  function braidPrompt(w: IWorld): Say {
    const next = braidNext(w);
    // A tip in bad condition cannot melt the solder under the braid.
    return ['rest', 'braid', 'flux'].includes(next.act ?? '') && !/\btake the solder wire\b/i.test(next.text) ? careSay(w) ?? next : next;
  }
  function braidNext(w: IWorld): Say {
    const on = w.braidOn;
    if (on) {
      const p = restPoint();
      const joint = p && contactAt(board, p, w.tip.kind).joint;
      return say(joint && joint !== on ? `The braid is on ${nameOf(on)}, and the iron is above ${nameOf(joint)}. Move the iron to the braid.` : `Rest the iron on the braid at ${nameOf(on)}.`, 'rest');
    }
    const id = toolJoint();
    if (id && needsRefill(w, id)) return refillSay(id);
    if (wantOff && placed[wantOff] && (id === null || (takesOff(id) && !heldBy(wantOff).includes(id)))) return takeOffSay(wantOff);
    // The flux of the first pass burned off, and braid takes little solder without it.
    if (id && bridgeWork(w, id) && atOldJoint(w) === id) return bridgeSay(w, id);
    if (id && takesOff(id) && atOldJoint(w) === id) return say(`Put flux on ${nameOf(id)}, and then lay the braid on it.`, 'flux');
    if (id && bridgesAt(w, id).length === 0 && w.joints[id].solder < DESOLDERED * w.joints[id].target) return say(`${nameOf(id)} has no solder to remove. Take the solder wire.`, 'rest');
    if (id && isGood(w, id)) return wireSay(w, id);
    return say(id ? `Lay the braid on ${nameOf(id)}.` : 'Choose a joint to lay the braid on.', 'braid');
  }

  function meterPrompt(): Say {
    const id = probePlace();
    if (meter.reading) return say(/That is correct\./.test(meter.reading.note) ? meter.reading.note : `${meter.reading.note} Tap a place to start a new reading.`);
    const which = meter.a === null ? 'first' : 'second';
    return say(id ? `Put the ${which} probe on ${placeName(id)}.` : `Choose a pad or a test point for the ${which} probe.`, phase === 'test' ? 'measure' : undefined);
  }

  function testPrompt(): Say {
    if (battery) return say(`${project.battery!.text} Finish the project.`, 'finish');
    const waits = waitsFor(lastResult);
    if (power.on) {
      const { works } = power.result!;
      if (waits) return say(waits, `input:${project.inputs!.find((i) => inputs[i.ref] === 0)!.ref}`);
      if (!works) return say('The board does not work yet. Read the symptom, and then switch the power off.', 'power-off');
      const last = project.battery ? 'Then switch the power off, and plug in the battery.' : null;
      if (tapOpened === null) return last ? say(`The board works. Do the tap test to find weak joints. ${last}`, 'power-off') : say('The board works. Do the tap test to find weak joints, or finish the project.', 'finish');
      if (tapOpened > 0) return say('The board still works, but weak joints opened. Switch the power off, and solder them again.', 'power-off');
      return last ? say('The board still works after the tap test. Switch the power off, and plug in the battery.', 'power-off') : say('The board still works after the tap test. Finish the project.', 'finish');
    }
    if (tool === 'meter' && meter.a !== null && !meter.reading) return meterPrompt();
    if ([...supplyChecks.values()].includes(true)) return say('The meter found a short between supply and ground. Find it and remove it before you switch the power on.', 'solder');
    const [out] = emptySlots();
    if (out) {
      const next = plug() ? plugSay(out.ref) : say(`${socketText() ?? 'Some joints need solder.'} Go back to the solder step.`, 'solder');
      return tool === 'meter' && meter.reading ? say(`${meter.reading.note} ${next.text}`, next.act) : next;
    }
    const next = testNext(waits);
    if (tool !== 'meter' || (meter.a === null && !aim)) return next;
    const probes = meterPrompt();
    return say(probes.text, probes.act ?? next.act);
  }

  /** The power is off, and no measurement is in progress. */
  function testNext(waits: string | null): Say {
    if (waits) return say(`Switch the power on. ${waits}`, 'power-on');
    if (lastResult?.works) return project.battery ? say('The board works. Plug in the battery.', 'battery') : say('The board works. Finish the project.', 'finish');
    if (lastResult && passes(lastResult)) return say('Switch the power on to test the board again.', 'power-on');
    if (lastResult) {
      const broken = brokenPart();
      if (broken) {
        const { text, act } = brokenSay(broken);
        return say(`The board does not work yet. ${text}`, act);
      }
      return say('The board does not work yet. Go back and repair it, or measure to find the fault.', repairSay(repairInfo()!).act);
    }
    return supplyChecks.size > 0 ? say('Switch the power on when you are ready.', 'power-on') : say('Measure between supply and ground first. Then switch the power on.', project.tools.includes('meter') ? 'measure' : 'power-on');
  }

  // ------------------------------------------------------------------- step

  function stepBench(dt: number): void {
    if (!world) return;
    if (phase !== 'solder') {
      if (!isWarm(world)) return;
      world.step(dt);
      return pump();
    }
    if (busy) {
      busy.left -= dt;
      if (busy.left <= 1e-9) { busy = null; moveIron(); }
    }
    pushWire();
    world.step(dt);
    pump();
    const { iron, feed, tip } = world;
    habits.tick(dt, feed.active && feed.melting && feed.target === 'tip');
    const j = iron.where === 'down' && iron.joint !== null ? world.joints[iron.joint] : null;
    if (j) {
      const low = Math.min(j.padC, j.hasLead ? j.leadC : j.padC);
      contact.s += dt;
      contact.ready = low > melt + READY_K || (contact.ready && low > melt - TUNE.undercool);
      if (!contact.late && !iron.onBraid && !feed.active && tooLong(j)) {
        contact.late = true;
        tell(LATE);
      }
      const n = j.reheats ?? 0;
      if (n > (saidReheats.get(j.id) ?? 0)) {
        saidReheats.set(j.id, n);
        if (REHEAT_NOTICE.includes(n)) reheatText = `Heated ${n} times. The bond of this pad is weaker.`;
      }
    }
    if (stillTrue('both-hot')) coach.fire('both-hot');
    if (stillTrue('old-joint-no-flux')) coach.fire('old-joint-no-flux');
    for (const ref of hotParts) if ((world.partHeat[ref]?.frac ?? 0) < TUNE.partCool) hotParts.delete(ref);
    if (!j && !tipIsDirty(tip) && world.time > 0) coach.fire('start-solder');
    if (j?.phase === 'liquid') {
      seen.delete(j.id);
      seenBefore.delete(j.id);
      // Heat alone also changes a joint that has solder.
      boardChanged();
      if (!iron.onBraid) habits.jointMade();
    }
    if (tipIsDirty(tip)) {
      habits.tipDirty();
      coach.fire('tip-dirty');
    }
  }

  // --------------------------------------------------------------- dispatch

  function handle(a: Action): void {
    switch (a.type) {
      case 'phase': return goTo(a.phase);
      case 'input': return moveInput(a.ref, a.value);
      case 'battery': return plugBattery();
      case 'buy': return buy(a.partId, a.qty);
      case 'unbuy': return unbuy(a.partId, a.qty);
      case 'place': return place(a.ref, a.partId, a.flipped);
      case 'turn': return turn(a.ref);
      case 'unplace': return unplace(a.ref);
      case 'flip': return flip();
      case 'aim': aim = a.p && { x: a.p.x, z: a.p.z }; return moveIron();
      case 'press': return press();
      case 'release': return release();
      case 'select':
        if (!pads.has(a.joint)) return refuse('There is no such joint on this board.');
        selection = { ...selection, joint: a.joint };
        here = a.joint;
        // "Next joint" goes to a joint with no solder. Braid has no work there.
        if (tool === 'braid' && phase === 'solder' && world && !world.braidOn && !ironDown() && openJoints(world).some((p) => p.id === a.joint)
          && bridgesAt(world, a.joint).length === 0 && project.tools.includes('solder')) tool = 'solder';
        return moveIron();
      case 'spot': selection = { ...selection, spot: a.spot }; return moveIron();
      case 'feed-target': selection = { ...selection, feedTarget: a.target }; return;
      case 'lift': return lift();
      case 'wipe': case 'tin': return care(a.type);
      case 'temp':
        if (phase !== 'solder' || !world) return refuse('Go to the solder step to set the temperature.');
        return world.setTemp(a.c);
      case 'tip': {
        if (!project.tips.includes(a.kind)) return refuse('This project does not have that tip.');
        const w = freeIron('change the tip');
        if (w) { w.setTip(a.kind); weakTip = false; moveIron(); }
        return;
      }
      case 'tool': return chooseTool(a.tool);
      case 'retry': return retry(a.joint);
      case 'trim-all': return trimAll();
      case 'probe': return probe(a.a, a.b);
      case 'power': return setPower(a.on);
      case 'tap': return tap();
      case 'hint': return hint();
      case 'finish': return finish();
    }
  }

  return {
    view: (): SessionView => { const now = prompt(); return ({
      project, phase, world, side, tool, hand: hand(), aim, selection, walletFen, spentFen: spent(), inventory, placed, meter,
      power: { ...power, last: lastResult, hintLevel: power.on ? power.hintLevel : lastResult && !passes(lastResult) ? hintMemory.level : 0, ...(project.battery && { battery }) },
      inputs: { ...inputs }, repair: repairInfo(), progress: progress(), plug: plug(), untrimmed: untrimmed(),
      removing: wantOff && placed[wantOff] ? { ref: wantOff, left: heldBy(wantOff) } : null, seen: [...seen],
      prompt: notice?.text ?? now.text, mainAction: now.act, focusPart: focusPart(), coach: coach.current, habits: { ...habits.habits }, score, canReopen: canReopen(),
    }); },
    dispatch(action) {
      const before = notice;
      coach.moment();
      handle(action);
      // The pointer moves all the time, and a release follows each press. They do not remove a notice.
      if (notice === before && action.type !== 'aim' && action.type !== 'release') notice = null;
      endAdvice();
    },
    step(dt) {
      for (let left = dt; left > 1e-9; left -= CHUNK) {
        const h = Math.min(left, CHUNK);
        coach.tick(h);
        if (notice && (notice.left -= h) <= 0) notice = null;
        stepBench(opts.slow ? h / 2 : h);
        endAdvice();
      }
    },
    on(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    spotPoint: (joint, spot) => spotPoint(board, joint, spot, world?.tip.kind ?? 'conical'),
    feedPoint: (joint) => wirePoint(joint),
  };
}
