/**
 * The next step of the player. The action bar and the panels use the same answer, so that the blue button is always the
 * action that the prompt asks for. A step with ready: false has a quiet button: it skips work that is still open.
 */
import type { Action, ProjectDef, SessionView, SlotDef } from '../contract';
import { getPart } from '../data/parts';
import { fits } from '../game/market';
import { GRADE } from '../sim/grade';

/** `view.mainAction` in two parts, for example 'turn' and 'D1'. Null when the session does not say it. */
export function mainAction(view: SessionView): { kind: string; ref: string | null } | null {
  const code = view.mainAction;
  if (!code) return null;
  const at = code.indexOf(':');
  return at < 0 ? { kind: code, ref: null } : { kind: code.slice(0, at), ref: code.slice(at + 1) };
}
export const focusPart = (view: SessionView): string | null => view.focusPart ?? null;

export interface Step { label: string; action: Action; ready: boolean; /** Key that does the same. */ key?: string }
export interface Next { main: Step | null; /** A useful second button. */ extra: Step | null }

/** What the inspection still waits for. The panel of the inspection writes it. */
export const inspection = new WeakMap<ProjectDef, { /** Joints that the player must still look at or judge. */ open: number }>();

/** The parts at the latest time when the joints and the parts agreed. A change in the place step makes a joint out of date. */
const built = new WeakMap<ProjectDef, SessionView['placed']>();
/** Call it with each new view. */
export function remember(view: SessionView): void {
  if (view.phase !== 'place') built.set(view.project, view.placed);
}

const has = (view: SessionView, ref: string) => !!view.placed[ref];
const inBag = (view: SessionView, slot: SlotDef) => Object.keys(view.inventory).filter((id) => {
  if (!(view.inventory[id] > 0)) return false;
  try { return fits(getPart(id), slot); } catch { return false; }
});

/** Joints with a lead and no solder. The session uses the same limit. */
export const openJoints = (view: SessionView): string[] =>
  Object.values(view.world?.joints ?? {}).filter((j) => j.hasLead && !(j.solder >= GRADE.noSolder * j.target)).map((j) => j.id);
/** Leads that the player can cut now. */
export const longLeads = (view: SessionView): string[] => (view.project.tools.includes('cutters') && view.untrimmed) || [];

/** True when all joints exist and no part changed after the soldering. */
export function isSoldered(view: SessionView): boolean {
  const old = built.get(view.project);
  const joints = Object.values(view.world?.joints ?? {});
  return !!old && joints.length > 0 && openJoints(view).length === 0 && view.project.board.slots.every((x) => {
    const p = view.placed[x.ref], o = old[x.ref];
    return x.mount === 'plug' || (!!p && !!o && p.partId === o.partId && p.flipped === o.flipped);
  });
}

// ------------------------------------------------------------------- supply

export interface Place { id: string; label: string; net: string }
const isGround = (net: string) => /^(gnd|vss|0v|bat-)$/i.test(net);
const isSupply = (net: string) => /^(vcc|vdd|vin|vbus|vbat|bat\+|v\+|v\d+|\+?\d+v\d*|\+?\d+\.\d+v)$/i.test(net);
/** Two places for the check for a short circuit, or null when the board has no supply. */
export function supplyPair(project: ProjectDef): { supply: Place; ground: Place } | null {
  const { board } = project;
  const all: Place[] = [...board.probes, ...board.slots.flatMap((x) => board.pads.filter((p) => p.slot === x.ref).sort((a, b) => a.index - b.index)
    .map((p) => ({ id: p.id, label: `${p.slot} pad ${p.index}`, net: p.net })))].map(({ id, label, net }) => ({ id, label, net }));
  const supply = all.find((p) => isSupply(p.net)), ground = all.find((p) => isGround(p.net));
  return supply && ground ? { supply, ground } : null;
}
/** A label can have a longer name, for example "VCC test point". The button has room for the name only. */
const brief = (p: Place) => p.label.replace(/ (test point|pad)$/i, '');
export const pairName = (pair: { supply: Place; ground: Place }): string => `${brief(pair.supply)} to ${brief(pair.ground)}`;

/** Result of the check between supply and ground: 'short', 'ok', or null when the player has not done it for this board. */
export function supplyCheck(view: SessionView): 'short' | 'ok' | null {
  const pair = supplyPair(view.project), { a, b, reading } = view.meter;
  if (pair && reading) {
    const net = (id: string | null) => [...view.project.board.probes, ...view.project.board.pads].find((p) => p.id === id)?.net;
    const nets = [net(a), net(b)];
    if (nets.includes(pair.supply.net) && nets.includes(pair.ground.net)) return reading.beep ? 'short' : 'ok';
  }
  if (/found a short/i.test(view.prompt)) return 'short';
  if (/^measure\b/i.test(view.prompt)) return null;
  return view.habits.checkedShorts ? 'ok' : null;
}

// -------------------------------------------------------------------- repair

/** After a failed test: true when a joint of the named parts does not conduct or has a bridge, false when the part itself is the probable cause. */
export function faultInJoint(view: SessionView): boolean {
  const w = view.world, refs = view.repair?.refs ?? view.power.last?.symptoms[0]?.refs ?? [];
  if (!w) return false;
  const ids = view.project.board.pads.filter((p) => refs.includes(p.id) || refs.includes(p.slot)).map((p) => p.id);
  return ids.some((id) => w.joints[id]?.hasLead && (w.electrical(id) === 'open' || w.bridges.some((b) => b.a === id || b.b === id)));
}

// ---------------------------------------------------------------------- step

const go = (label: string, phase: SessionView['phase'], ready = true, key?: string): Step => ({ label, action: { type: 'phase', phase }, ready, key });
/** One name for this step everywhere. */
export const TO_TEST = 'Go to the test';
const CHANGE = 'Change or turn a part';
const CUT: Step = { label: 'Cut all leads', action: { type: 'trim-all' }, ready: true };
const SOLDER = go('Back to soldering', 'solder');
/** A chip is still out of its socket. While `view.plug` is null, the socket needs work first. */
const chipOut = (view: SessionView) => view.project.board.slots.find((x) => x.mount === 'plug' && !has(view, x.ref));
const push = (ref: string): string => `Push ${ref} into its socket`;

const turnStep = (ref: string, ready: boolean): Step => ({ label: `Turn ${ref}`, action: { type: 'turn', ref }, ready });
/** The same part when it is on the board, has a direction, and still works. */
export function turnable(view: SessionView, ref: string | null): string | null {
  const slot = view.project.board.slots.find((x) => x.ref === ref);
  return ref && slot?.polarized && has(view, ref) && !damaged(view).includes(ref) ? ref : null;
}

function placeNext(view: SessionView): Next {
  const { board, shop } = view.project;
  const wrong = view.side !== board.solderSide;
  const flip = (ready: boolean): Step => (wrong
    ? { label: 'Flip board to solder', action: { type: 'flip' }, ready, key: 'B' }
    : go('Start soldering', 'solder', ready));
  const turn = turnable(view, focusPart(view));
  const extra: Step | null = !wrong && view.side === 'bottom' ? { label: 'Show parts side', action: { type: 'flip' }, ready: true, key: 'B' }
    : view.side === 'top' && turn ? turnStep(turn, false) : null;

  const empty = board.slots.filter((x) => x.mount !== 'plug' && !has(view, x.ref));
  if (empty.length) {
    // Without a part that fits, the only way on is the shop.
    if (shop && empty.some((x) => !inBag(view, x).length)) return { main: go('Go to the shop', 'shop'), extra };
    return { main: flip(false), extra };
  }
  if (view.plug) {
    const { ref } = view.plug, slot = board.slots.find((x) => x.ref === ref)!, ids = inBag(view, slot);
    if (!ids.length && shop) return { main: go('Go to the shop', 'shop'), extra };
    // With two kinds of chip in the bag, the player chooses one in the list.
    return { main: { label: push(ref), action: { type: 'place', ref, partId: ids[0] ?? slot.answer }, ready: ids.length === 1 }, extra };
  }
  if (isSoldered(view) && chipOut(view)) return { main: SOLDER, extra };
  if (isSoldered(view)) return { main: go(TO_TEST, 'test', !view.repair && !view.removing && !damaged(view).length), extra };
  return { main: flip(!damaged(view).length), extra };
}

/** Places with a destroyed part. */
export const damaged = (view: SessionView): string[] =>
  Object.keys(view.placed).filter((ref) => view.world?.partHeat?.[ref]?.damaged);

function solderNext(view: SessionView): Next {
  const { board } = view.project, cutters = view.tool === 'cutters';
  if (view.side !== board.solderSide) return { main: { label: 'Flip board to solder', action: { type: 'flip' }, ready: true, key: 'B' }, extra: null };
  const cut = longLeads(view).length > 0;
  const inspect = (ready: boolean) => go('Inspect joints', 'inspect', ready, 'I');
  // The player took the solder off a part. The next step is to turn it or to take it out.
  if (/go to the place step/i.test(view.prompt)) return { main: go(CHANGE, 'place'), extra: inspect(false) };
  if (openJoints(view).length) return cut && cutters ? { main: { ...CUT, ready: false }, extra: inspect(false) } : { main: inspect(false), extra: null };
  if (cut) return { main: CUT, extra: inspect(false) };
  if (view.plug) return { main: go(push(view.plug.ref), 'place'), extra: inspect(false) };
  return { main: inspect(!view.repair && !view.removing && !damaged(view).length), extra: null };
}

function inspectNext(view: SessionView): Next {
  const test = (ready: boolean) => go(TO_TEST, 'test', ready);
  if (openJoints(view).length) return { main: SOLDER, extra: test(false) };
  if (longLeads(view).length) return { main: CUT, extra: test(false) };
  if (inspection.get(view.project)?.open) return { main: test(false), extra: null };
  if (view.plug) return { main: go(push(view.plug.ref), 'place'), extra: null };
  if (chipOut(view)) return { main: SOLDER, extra: null };
  return { main: test(true), extra: null };
}

/**
 * The control that the test still waits for, for example a switch that is off. The control can be in the correct position already:
 * a move with the power off does not test the board.
 */
export function waitingInput(view: SessionView): NonNullable<ProjectDef['inputs']>[number] | null {
  const r = view.power.result ?? view.power.last;
  // At its first position the board can only show that it does nothing wrong. It has no symptom then, and it does not work yet.
  if (!r || r.symptoms.length || r.works) return null;
  const list = view.project.inputs ?? [];
  return list.find((i) => !view.inputs?.[i.ref]) ?? list[0] ?? null;
}

function testNext(view: SessionView): Next {
  const { power, project } = view;
  const only = (main: Step): Next => ({ main, extra: null });
  const finish = only({ label: 'Finish', action: { type: 'finish' }, ready: true });
  const switchPower = (on: boolean) => only({ label: on ? 'Power on' : 'Power off', action: { type: 'power', on }, ready: true });
  const result = power.result ?? power.last;
  const input = waitingInput(view);
  if (power.on) {
    if (input) return only({ label: `Slide ${input.ref} to ${input.states[1]}`, action: { type: 'input', ref: input.ref, value: 1 }, ready: true });
    // The tap test can open a weak joint of a board that still works.
    const opened = /switch the power off/i.test(view.prompt);
    return result?.works && !opened && (!project.battery || power.battery) ? finish : switchPower(false);
  }
  if (result?.works) return project.battery && !power.battery ? only({ label: 'Plug in the battery', action: { type: 'battery' }, ready: true }) : finish;
  const chip = chipOut(view), empty = project.board.slots.find((x) => !has(view, x.ref));
  if (view.plug) return only(go(push(view.plug.ref), 'place'));
  if (chip) return only(SOLDER);
  if (empty) return only(go('Back to the parts', 'place'));
  // No symptom: the board waits for a test with its control in the other position.
  if (input || (result && !result.symptoms.length)) return switchPower(true);
  if (result) return only(faultInJoint(view) ? SOLDER : go(CHANGE, 'place'));
  const check = supplyCheck(view), pair = supplyPair(project);
  if (check === 'short') return only(SOLDER);
  if (check === null && pair && project.tools.includes('meter')) {
    return only({ label: `Measure ${pairName(pair)}`, action: { type: 'probe', a: pair.supply.id, b: pair.ground.id }, ready: true });
  }
  return switchPower(true);
}

/** The button for the action that the session names. Null: the action belongs to the board, the iron card, the tools or the result card. */
function named(view: SessionView, phase: SessionView['phase'], base: Next): Step | null {
  const { kind, ref } = mainAction(view)!, { board } = view.project;
  const slot = board.slots.find((x) => x.ref === ref);
  switch (kind) {
    case 'cut-all': return CUT;
    case 'retry': {
      if (phase !== 'solder' && phase !== 'inspect') return SOLDER;
      const refs = [view.selection.joint, ...(view.repair?.refs ?? [])], joint = refs.find((id) => { const j = id ? view.world?.joints[id] : null; return !!j && (j.solder > 0 || j.lifted); });
      // The card of this joint has the same button.
      return joint && view.card !== joint ? { label: 'Try again', action: { type: 'retry', joint }, ready: true } : null;
    }
    case 'turn': return !ref ? null : phase === 'place' || phase === 'solder' ? turnStep(ref, true) : go(CHANGE, 'place');
    case 'remove': return ref ? (phase === 'place' ? { label: `Remove ${ref}`, action: { type: 'unplace', ref }, ready: true } : go(`Take ${ref} out`, 'place')) : null;
    case 'replace': return ref ? (phase === 'place' ? { label: `Remove ${ref}`, action: { type: 'unplace', ref }, ready: true } : go(`Change ${ref}`, 'place')) : null;
    case 'place': return phase === 'place' ? null : go(view.repair || view.power.last?.symptoms.length ? CHANGE : 'Back to the parts', 'place');
    case 'plug': {
      if (!ref || !slot) return null;
      if (phase !== 'place') return go(push(ref), 'place');
      const ids = inBag(view, slot);
      return ids.length === 1 ? { label: push(ref), action: { type: 'place', ref, partId: ids[0] }, ready: true } : null;
    }
    case 'flip': return { label: view.side === board.solderSide ? 'Show parts side' : 'Flip board to solder', action: { type: 'flip' }, ready: true, key: 'B' };
    case 'solder': return phase === 'solder' ? null : go(phase === 'place' && !Object.values(view.world?.joints ?? {}).some((j) => j.solder > 0) ? 'Start soldering' : 'Back to soldering', 'solder');
    case 'inspect': return phase === 'inspect' ? null : go('Inspect joints', 'inspect', true, phase === 'solder' ? 'I' : undefined);
    case 'test': return phase === 'test' ? null : go(TO_TEST, 'test');
    case 'measure': {
      const pair = supplyPair(view.project);
      return pair && phase === 'test' ? { label: `Measure ${pairName(pair)}`, action: { type: 'probe', a: pair.supply.id, b: pair.ground.id }, ready: true } : null;
    }
    case 'power-on': case 'power-off': return { label: kind === 'power-on' ? 'Power on' : 'Power off', action: { type: 'power', on: kind === 'power-on' }, ready: true };
    case 'input': {
      const input = view.project.inputs?.find((i) => i.ref === ref), to = view.inputs?.[ref ?? ''] ? 0 : 1;
      return input ? { label: `Slide ${input.ref} to ${input.states[to]}`, action: { type: 'input', ref: input.ref, value: to }, ready: true } : null;
    }
    case 'battery': return { label: 'Plug in the battery', action: { type: 'battery' }, ready: true };
    case 'finish': return { label: 'Finish', action: { type: 'finish' }, ready: true };
    case 'shop': return go('Go to the shop', 'shop');
    // An unknown code keeps the present button.
    default: return ON_BOARD.has(kind) ? null : base.main;
  }
}
/** Actions with a control that is not in the action bar. */
const ON_BOARD = new Set(['wipe', 'tin', 'rest', 'feed', 'lift', 'next-joint', 'flux', 'braid']);

/** A panel passes its own phase. The action that the session names has the only blue button. */
export function nextStep(view: SessionView, phase = view.phase): Next {
  const base = ruleStep(view, phase);
  const quiet = (x: Step | null): Step | null => (x?.ready ? { ...x, ready: false } : x);
  if (phase === 'brief' || phase === 'shop' || phase === 'done') return base;
  // At the joints, no named action means that the player must wait. Then no button is blue.
  if (!mainAction(view)) return phase === 'solder' || phase === 'inspect' ? { main: quiet(base.main), extra: quiet(base.extra) } : base;
  const same = (a: Step | null, b: Step | null) => !!a && !!b && a.label === b.label;
  const main = named(view, phase, base);
  if (!main) return { main: quiet(base.main), extra: quiet(base.extra) };
  // The usual button of the step stays as the second one, so that the player can still go on.
  const second = [base.main, base.extra].find((x) => x && !same(x, main)) ?? null;
  return { main, extra: phase === 'solder' || phase === 'place' ? quiet(second) : quiet(same(base.extra, main) ? null : base.extra) };
}
/** The next step from the state of the board, for a session that does not name the action. */
function ruleStep(view: SessionView, phase: SessionView['phase']): Next {
  switch (phase) {
    case 'place': return placeNext(view);
    case 'solder': return solderNext(view);
    case 'inspect': return inspectNext(view);
    case 'test': return testNext(view);
    default: return { main: null, extra: null };
  }
}
