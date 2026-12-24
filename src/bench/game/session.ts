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
 * - A meter reading between supply and ground counts until the solder or a part changes.
 */
import {
  LIQUIDUS,
  type Action, type GameEvent, type ISession, type IWorld, type JointState, type PadDef, type PartType, type Phase, type PlacedPart,
  type ProjectDef, type Pt, type Score, type SessionView, type Side, type SimEvent, type SlotDef, type TestResult, type ToolId,
  type TipKind, type TipState, type TraceSample, type WorldInit,
} from '../contract';
import { createCircuit, meterRead, type CircuitWorld } from '../sim/circuit';
import { contactAt, feedPoint, feedTargetAt, nearestJoint, padDistance, spotPoint } from '../sim/geometry';
import type { JointRecord } from '../sim/grade';
import { createWorld } from '../sim/world';
import { closePads, createCoach, tipIsDirty } from './coach';
import { createHabits, isSupplyPair } from './habits';
import { fits, needList } from './market';
import { computeScore } from './score';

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
/** From this fill on the prompt says that the joint has enough solder. */
const ENOUGH = 0.9;

const ORDER: Phase[] = ['brief', 'shop', 'place', 'solder', 'inspect', 'test', 'done'];
const at = (p: Phase) => ORDER.indexOf(p);

type Pressing = { mode: 'aim' | 'keys' | 'stuck'; p: Pt | null };

const padName = (pad: PadDef) => `${pad.slot} pad ${pad.index}`;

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
  let emergency = false;
  let threwAway = false;
  let cuts = 0;
  let notice: { text: string; left: number } | null = null;
  let busy: { kind: 'wipe' | 'tin'; left: number } | null = null;
  /** Solder went into the joint during the present contact of the iron. */
  let fedContact = false;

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

  const habits = createHabits(board);
  const coach = createCoach(project.coach, (s) => emit({ type: 'coach', ...s }));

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

  const emptySlots = () => board.slots.filter((s) => !placed[s.ref]);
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

  /** The solder or a part changed, so an earlier check for shorts says nothing about the board now. */
  function boardChanged(): void {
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
        const damage: Partial<JointRecord> = { damage: s.damage, lifted: s.lifted, maxPadC: s.maxPadC, contactS: s.contactS };
        joints[p.id] = sameAsWorld(p.slot) ? { ...s } : damage;
      }
      const kept = (id: string) => sameAsWorld(pads.get(id)!.slot);
      preset = { joints, bridges: old.bridges.filter((b) => kept(b.a) && kept(b.b)) };
    }
    const next = createWorld({
      board, alloy: project.alloy, seed, preset,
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
    if (old) {
      boardChanged();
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
      for (const p of board.pads) if (!sameAsWorld(p.slot)) loose.delete(p.id);
    }
    world = next;
    worldParts = { ...placed };
    removed.clear();
  }

  /** Take the events of the world, update coach and state, and pass them on. */
  function pump(): void {
    for (const e of world?.takeEvents() ?? []) {
      onSim(e);
      emit(e);
    }
  }
  function onSim(e: SimEvent): void {
    switch (e.type) {
      case 'contact':
        if (e.joint === null) break;
        coach.fire('first-contact');
        if (pads.get(e.joint)?.plane) coach.fire('plane-pad');
        if (crowded.has(e.joint)) coach.fire('close-pads');
        break;
      case 'melt-start':
        if (e.target === 'joint') {
          fedContact = true;
          boardChanged();
          habits.jointMelt();
          coach.fire('first-feed');
        } else coach.fire('fed-tip');
        break;
      case 'flow': case 'wicked': case 'bridge': case 'bridge-cleared': case 'pad-lifted':
        boardChanged();
        break;
      case 'freeze':
        loose.delete(e.joint);
        coach.fire('first-freeze');
        if (world!.report(e.joint).defects.some((d) => d !== 'untrimmed')) coach.fire('first-bad-joint');
        break;
    }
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
    if (phase === 'done') return refuse('This project is finished. Start it again to change it.');
    if (target === 'done') return finish();
    if (target === 'shop' && !project.shop) {
      if (phase !== 'brief') return refuse('All parts are supplied, so there is no shop.');
      target = 'place';
    }
    const empty = emptySlots();
    if (at(target) > at('place') && at(target) > at(phase) && empty.length > 0) {
      return refuse(`Put a part in every place first. Empty: ${empty.map((s) => s.ref).join(', ')}.`);
    }

    if (phase === 'solder') {
      lift();
      release();
      world?.ironHome();
      pump();
      busy = null;
      if (at(target) >= at('inspect')) habits.ironReturned();
    }
    if (phase === 'test') {
      powerOff();
      if (at(target) < at('inspect')) lastResult = null;
      tool = benchTool;
    }
    meter = { a: null, b: null, reading: null };
    phase = target;
    if (at(phase) >= at('solder')) {
      buildWorld();
      pump();
    }
    if (phase === 'solder' || phase === 'place') lastResult = null;
    if (phase === 'test') {
      benchTool = tool;
      if (project.tools.includes('meter')) tool = 'meter';
    }
    coach.newPhase();
    emit({ type: 'phase', phase });
    if (phase === 'solder') {
      moveIron();
      coach.fire('start-solder');
    } else if (phase === 'inspect') coach.fire('first-inspect');
    else if (phase === 'test') coach.fire('before-power');
  }

  // ------------------------------------------------------------------- shop

  /** Slots whose correct part is not in the bag and not on the board. */
  function lacks(partId: string): boolean {
    const need = needList(project).filter((s) => s.answer === partId).length;
    const used = Object.values(placed).filter((p) => p.partId === partId).length;
    return need > (inventory[partId] ?? 0) + used;
  }
  function giveFree(partId: string): void {
    emergency = true;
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
      note(`You changed ${ref}, so its old solder comes off. Solder ${ref} again.`);
    }
  }

  function place(ref: string, partId: string, flipped: boolean): void {
    const slot = slots.get(ref);
    if (phase !== 'place') return refuse('Go back to the place step to change parts.');
    if (!slot) return refuse(`There is no place ${ref} on this board.`);
    if (placed[ref]) return refuse(`${ref} already has a part. Remove that part first.`);
    if (!((inventory[partId] ?? 0) > 0)) return refuse('This part is not in your bag.');
    const part = getPart(partId);
    if (!fits(part, slot)) return refuse(`This part does not fit at ${ref}. The pads are for a different package.`);
    if (slot.mount === 'plug' && slot.into && !placed[slot.into]) return refuse(`${ref} pushes into the socket ${slot.into}. Place the socket first.`);
    addPart(partId, -1);
    placed = { ...placed, [ref]: { ref, partId, flipped } };
    emit({ type: 'placed', ref });
    if (emptySlots().length === 0) coach.fire('placed-all');
  }

  function turn(ref: string): void {
    if (phase !== 'place') return refuse('Go back to the place step to turn a part.');
    const p = placed[ref];
    if (!p) return refuse(`${ref} has no part to turn.`);
    placed = { ...placed, [ref]: { ...p, flipped: !p.flipped } };
    warnJoints(ref);
  }

  function unplace(ref: string): void {
    if (phase !== 'place') return refuse('Go back to the place step to remove a part.');
    const p = placed[ref];
    if (!p) return refuse(`${ref} has no part to remove.`);
    const above = board.slots.find((s) => s.mount === 'plug' && s.into === ref && placed[s.ref]);
    if (above) return refuse(`${above.ref} is in this socket. Remove ${above.ref} first.`);
    const { [ref]: _gone, ...rest } = placed;
    placed = rest;
    const broken = !removed.has(ref) && !!world?.partHeat[ref]?.damaged;
    removed.add(ref);
    const kit = kitPart(slots.get(ref)!);
    if (broken) {
      // A part that heat destroyed goes in the bin. The kit has a spare for each part that it supplied.
      threwAway = true;
      if (kit !== null) addPart(kit, 1);
    } else addPart(p.partId, 1);
    emit({ type: 'unplaced', ref });
    warnJoints(ref);
    if (broken) note(kit !== null ? `Heat destroyed ${ref}. You have a new part for it.` : `Heat destroyed ${ref}, so it goes in the bin. Use a spare, or go back to the shop.`);
  }

  function flip(): void {
    if (at(phase) < at('place') || phase === 'done') return refuse('There is no board on the bench yet.');
    if (ironDown()) return refuse('Lift the iron before you flip the board.');
    release();
    takeBraidOff();
    side = side === 'top' ? 'bottom' : 'top';
    aim = null;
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
      if (id) selection = { ...selection, joint: id };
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

  function restIron(w: IWorld): void {
    if (busy) return refuse(busyText());
    const p = restPoint();
    if (!p) return refuse('Point at a joint first, or select one with the keyboard.');
    if (Math.abs(p.x) > board.w / 2 || Math.abs(p.z) > board.h / 2) return refuse('Point at the board first.');
    w.ironDown(p);
    fedContact = false;
    // Braid spreads the heat, so a contact through braid says nothing about where the tip rests.
    if (w.iron.joint !== null && !w.iron.onBraid) habits.contact(w.iron.joint, w.iron.padK, w.iron.leadK, tipIsDirty(w.tip));
    pump();
  }

  function pressFlux(w: IWorld): void {
    const id = toolJoint();
    if (!id) return refuse('Point at a joint first.');
    w.applyFlux(id);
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
  const untrimmed = () => world?.reports().filter((r) => r.defects.includes('untrimmed')).length ?? 0;

  function pressCutters(w: IWorld): void {
    const id = toolJoint();
    if (!id) return refuse('Point at a joint first.');
    const problem = cutProblem(w, id);
    if (problem) return refuse(problem);
    cut(w, id);
    if (untrimmed() === 0) habits.leads(0, cuts);
  }

  function trimAll(): void {
    if (!world || (phase !== 'solder' && phase !== 'inspect')) return refuse('You can cut leads after you solder them.');
    const ids = board.pads.map((p) => p.id).filter((id) => world!.joints[id].phase === 'solid' && cutProblem(world!, id) === null);
    if (ids.length === 0) return refuse('No soldered lead needs a cut.');
    for (const id of ids) cut(world, id);
    if (untrimmed() === 0) habits.leads(0, cuts);
  }

  function pressBraid(w: IWorld): void {
    if (w.braidOn && !ironDown()) return restIron(w);
    const id = toolJoint();
    if (!id) return refuse('Point at a joint first.');
    if (w.braidOn === id) return refuse('The braid is on this joint already. Lift the iron to take it away.');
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

  function lift(): void {
    if (!world) return;
    const braided = world.braidOn !== null;
    if (ironDown()) {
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
      pump();
      if (joint !== null) coach.fire('first-lift');
    }
    if (braided && !world.braidOn) emit({ type: 'braid', joint: null });
    takeBraidOff();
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
    const melt = LIQUIDUS[project.alloy];
    if (tipIsDirty(w.tip)) habits.tipDirty();
    if (kind === 'tin' && w.tip.tempC < melt) return refuse(`The tip is at ${Math.round(w.tip.tempC)} °C. This solder melts at ${melt} °C.`);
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
    if (!pads.has(id)) return refuse('Select a joint first.');
    if (ironDown()) return refuse('Lift the iron before you retry a joint.');
    release();
    world.resetJoint(id);
    loose.delete(id);
    boardChanged();
    lastResult = null;
    selection = { ...selection, joint: id };
    pump();
  }

  // ------------------------------------------------------------------- test

  function pressMeter(): void {
    if (tool !== 'meter') return refuse('Take the meter first, or switch the power on.');
    const id = probePlace();
    if (!id) return refuse('Point at a pad or a test point first.');
    if (meter.a === null || meter.reading) {
      if (power.on) return refuse('Switch the power off before you use the meter.');
      meter = { a: id, b: null, reading: null };
    } else probe(meter.a, id);
  }

  function probe(a: string, b: string): void {
    if (!world || at(phase) < at('solder') || phase === 'done') return refuse('Place all parts before you measure.');
    if (power.on) return refuse('Switch the power off before you use the meter.');
    const reading = meterRead({ board, world: testWorld(world), placed, getPart, seed }, a, b);
    meter = { a, b, reading };
    const nets = [netOf(a), netOf(b)];
    if (nets[0] !== null && nets[1] !== null && isSupplyPair(nets[0], nets[1])) {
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

  function evaluate(): void {
    const ctx = createCircuit({ board, world: testWorld(world!), placed, getPart, supply: project.supply, seed });
    const result = project.evaluate(ctx);
    // A player who switches off to measure keeps the hints for the same symptom.
    const key = result.symptoms.map((s) => s.text).join('\n');
    if (key !== hintMemory.key) hintMemory = { key, level: 0 };
    lastResult = result;
    power = { on: true, result, hintLevel: hintMemory.level };
    emit({ type: 'power', on: true, result });
    coach.fire(result.works ? 'power-ok' : 'power-fail');
  }

  function powerOff(): void {
    const was = power.on;
    power = { on: false, result: null, hintLevel: 0 };
    if (was) emit({ type: 'power', on: false, result: null });
  }

  function setPower(on: boolean): void {
    if (!on) return powerOff();
    if (phase !== 'test' || !world) return refuse('You can switch the power on in the test step.');
    if (power.on) return;
    settle(world);
    habits.powered(supplyChecks.size > 0);
    meter = { a: null, b: null, reading: null };
    evaluate();
  }

  function tap(): void {
    if (!power.on || !world) return refuse('Switch the power on before you tap the board.');
    for (const p of board.pads) if (world.electrical(p.id) === 'weak') loose.add(p.id);
    evaluate();
  }

  function hint(): void {
    if (!power.result || power.result.symptoms.length === 0) return refuse('There is no fault to explain. Switch the power on first.');
    const level = Math.min(3, power.hintLevel + 1) as 1 | 2 | 3;
    hintMemory.level = level;
    power = { ...power, hintLevel: level };
  }

  function finish(): void {
    if (phase !== 'test' || !world) return refuse('Test the board before you finish.');
    if (!lastResult) return refuse('Switch the power on once before you finish.');
    // The power-on let the board cool. If it became hot after that, the old result is out of date.
    if (settle(world)) evaluate();
    habits.leads(untrimmed(), cuts);
    score = computeScore({
      works: lastResult.works, reports: world.reports(), spentFen: spent(), budgetFen: project.shop?.budgetFen ?? null,
      emergency, damaged: threwAway || Object.values(world.partHeat).some((h) => h.damaged),
    });
    if (!power.on) power = { ...power, result: lastResult };
    phase = 'done';
    coach.newPhase();
    emit({ type: 'phase', phase });
  }

  const spent = () => (project.shop?.budgetFen ?? 0) - walletFen;

  // ----------------------------------------------------------------- prompt

  function prompt(): string {
    if (notice) return notice.text;
    switch (phase) {
      case 'brief': return project.shop ? 'Read the order. Then go to the shop.' : 'Read the order. Then go to the board.';
      case 'shop': {
        const missing = needList(project).some((s) => !placed[s.ref] && !Object.keys(inventory).some((id) => fits(getPart(id), s)));
        return missing ? 'Buy a part for each line of the list. Then go to the board.' : 'You have a part for each line. Check the values, and then go to the board.';
      }
      case 'place': return placePrompt();
      case 'solder': return solderPrompt(world!);
      case 'inspect': return 'Press on a joint to read its report.';
      case 'test': return testPrompt();
      case 'done': return score?.works ? 'The project is complete.' : 'The project ended. The board does not work yet.';
    }
  }

  function placePrompt(): string {
    const empty = emptySlots();
    if (empty.length > 0) {
      const lost = empty.find((s) => !Object.keys(inventory).some((id) => fits(getPart(id), s)));
      if (lost && project.shop) return `You have no part that fits at ${lost.ref}. Go back to the shop.`;
      return 'Pick a part, and then pick a place on the board.';
    }
    return wrongSide() ? 'All parts are in place. Flip the board to its solder side.' : 'All parts are in place. Start to solder.';
  }

  function solderPrompt(w: IWorld): string {
    if (tool === 'meter') return meterPrompt();
    if (wrongSide()) return 'Press to flip the board to its solder side.';
    if (pressing) return feedingPrompt(w);
    if (tool === 'flux') {
      const id = toolJoint();
      return id ? `Press to put flux on ${nameOf(id)}.` : 'Point at a joint. Then press to put flux on it.';
    }
    if (tool === 'cutters') {
      const id = toolJoint();
      return id ? cutProblem(w, id) ?? `Press to cut the lead of ${nameOf(id)}.` : 'Point at a joint. Then press to cut its lead.';
    }
    if (tool === 'braid') return braidPrompt(w);
    return ironDown() ? wirePrompt(w) : ironPrompt(w);
  }

  function ironPrompt(w: IWorld): string {
    if (busy) return busyText();
    const p = restPoint();
    if (!p) return 'Point at a joint. Then press to rest the tip on it.';
    const c = contactAt(board, p, w.tip.kind);
    if (c.joint === null) return 'A press rests the tip on bare board here. Point at a joint.';
    const name = nameOf(c.joint);
    if (project.help.heatView !== 'live') return `Press to rest the tip on ${name}.`;
    // The first project also says what the tip touches.
    const lead = pads.get(c.joint)!.kind === 'tht' ? 'lead' : 'terminal';
    if (c.padK > 0.5 && c.leadK > 0.5) return `Press to rest the tip on the pad and the ${lead} of ${name}.`;
    return c.padK > c.leadK
      ? `Press to rest the tip on ${name}. The tip touches mostly the pad here.`
      : `Press to rest the tip on ${name}. The tip touches mostly the ${lead} here.`;
  }

  function wirePrompt(w: IWorld): string {
    if (w.iron.joint === null) return 'The tip is on bare board. Lift the iron, and rest it on a joint.';
    if (w.iron.onBraid) return 'The braid draws up the liquid solder. Lift the iron to take both away.';
    const p = aim ?? keyFeedPoint();
    const f = p ? feedTargetAt(board, p, w.iron, w.tip.kind) : null;
    if (!f || f.target === 'board') return 'Point at the joint. Then hold to feed solder.';
    if (f.target === 'tip') return 'Hold to melt solder on the tip. Point at the joint to feed the joint.';
    if (f.jointId !== w.iron.joint) return `Hold to push the wire at ${nameOf(f.jointId!)}. The iron heats ${nameOf(w.iron.joint)}.`;
    const j = w.joints[w.iron.joint];
    if (project.help.heatView === 'live' && j.solder >= ENOUGH * j.target) return 'This joint has enough solder. Lift the iron. A press feeds more.';
    return 'Hold to feed solder into the joint.';
  }

  function feedingPrompt(w: IWorld): string {
    if (pressing!.mode === 'stuck' && w.feed.target === 'tip') return 'The iron is up, but the wire still touches the tip. Release the wire.';
    if (pressing!.mode === 'stuck') return 'The iron is up, but the wire is still in the joint. Release the wire.';
    if (!w.feed.active || w.feed.target === 'board') return 'The wire touches bare board. Move it to the joint.';
    if (!w.feed.melting) return 'The wire does not melt yet. Release, and let the joint get hotter.';
    return w.feed.target === 'tip' ? 'Solder melts on the tip, not in the joint. Move the wire to the joint.' : 'Solder flows into the joint. Release to stop.';
  }

  function braidPrompt(w: IWorld): string {
    if (w.iron.onBraid) return 'The braid draws up the liquid solder. Lift the iron to take both away.';
    if (w.braidOn && !ironDown()) {
      if (busy) return busyText();
      const p = restPoint();
      const joint = p && contactAt(board, p, w.tip.kind).joint;
      if (joint === w.braidOn) return `Press to rest the iron on the braid at ${nameOf(joint)}.`;
      return joint ? `Press to rest the iron on ${nameOf(joint)}. The braid is on ${nameOf(w.braidOn)}.` : `Point at the braid on ${nameOf(w.braidOn)}. Then press to rest the iron on it.`;
    }
    const id = toolJoint();
    return id ? `Press to lay the braid on ${nameOf(id)}.` : 'Point at a joint. Then press to lay the braid on it.';
  }

  function meterPrompt(): string {
    const id = probePlace();
    if (meter.reading) return id ? `${meter.reading.note} Press to start a new reading at ${placeName(id)}.` : meter.reading.note;
    const which = meter.a === null ? 'first' : 'second';
    return id ? `Press to put the ${which} probe on ${placeName(id)}.` : `Point at a pad or a test point. Then press to put the ${which} probe on it.`;
  }

  function testPrompt(): string {
    if (power.on) return power.result?.works ? 'The board works. Tap it to check for weak joints, or finish.' : 'The board does not work yet. Read the symptom, and then switch the power off.';
    if (tool === 'meter' && meter.a !== null && !meter.reading) return meterPrompt();
    if ([...supplyChecks.values()].includes(true)) return 'The meter found a short between supply and ground. Find it and remove it before you switch the power on.';
    if (tool === 'meter' && (meter.a !== null || aim)) return meterPrompt();
    return supplyChecks.size > 0 ? 'Switch the power on when you are ready.' : 'Measure between supply and ground first. Then switch the power on.';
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
    habits.tick(dt, feed.active && feed.melting && feed.target === 'tip', iron.where === 'down' && !iron.onBraid && !feed.active);
    const j = iron.where === 'down' && iron.joint !== null ? world.joints[iron.joint] : null;
    const melt = LIQUIDUS[project.alloy];
    if (j && j.hasLead && j.padC > melt && j.leadC > melt) coach.fire('both-hot');
    if (j?.phase === 'liquid') {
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
      case 'buy': return buy(a.partId, a.qty);
      case 'unbuy': return unbuy(a.partId, a.qty);
      case 'place': return place(a.ref, a.partId, a.flipped ?? false);
      case 'turn': return turn(a.ref);
      case 'unplace': return unplace(a.ref);
      case 'flip': return flip();
      case 'aim': aim = a.p && { x: a.p.x, z: a.p.z }; return moveIron();
      case 'press': return press();
      case 'release': return release();
      case 'select':
        if (!pads.has(a.joint)) return refuse('There is no such joint on this board.');
        selection = { ...selection, joint: a.joint };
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
        if (w) { w.setTip(a.kind); moveIron(); }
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
    view: () => ({
      project, phase, world, side, tool, hand: hand(), aim, selection, walletFen, spentFen: spent(), inventory, placed, meter, power,
      prompt: prompt(), coach: coach.current, habits: { ...habits.habits }, score,
    }),
    dispatch(action) {
      const before = notice;
      coach.moment();
      handle(action);
      // The pointer moves all the time, and a release follows each press. They do not remove a notice.
      if (notice === before && action.type !== 'aim' && action.type !== 'release') notice = null;
    },
    step(dt) {
      for (let left = dt; left > 1e-9; left -= CHUNK) {
        const h = Math.min(left, CHUNK);
        coach.tick(h);
        if (notice && (notice.left -= h) <= 0) notice = null;
        stepBench(opts.slow ? h / 2 : h);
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
