/**
 * Bench habits. The session reports what the player does, and this file decides which habits the player
 * showed (true) or broke (false). A habit that did not come up stays undefined.
 */
import type { BoardDef, Habits } from '../contract';
import { needsTrim } from '../sim/world';

/** Time that the wire can melt on the tip before the habit "feed the joint" is broken, s. */
export const TIP_FEED_LIMIT_S = 0.3;
/** Time that the iron can rest on the board with no feed before the habit "return the iron" is broken, s. */
export const IRON_REST_LIMIT_S = 10;
/** Both couplings must be above this value to count as heating the pad and the lead together. */
const BOTH_K = 0.5;

const isGround = (net: string) => /^(a?gnd|vss|0v|bat+-|v-)$/i.test(net);
const isSupply = (net: string) => /^(vcc|vdd|vin|vbus|vbat|vsys|bat+\+?|v\+|v?\+?\d+(\.\d+)?v\d*|v\d+)$/i.test(net) && !isGround(net);

/** True when one net is a supply and the other is ground. */
export function isSupplyPair(a: string, b: string): boolean {
  return (isSupply(a) && isGround(b)) || (isSupply(b) && isGround(a));
}

export interface HabitTracker {
  readonly habits: Habits;
  wiped(): void;
  tinned(): void;
  /** The tip has much oxide now. */
  tipDirty(): void;
  /** The tip came down on a joint. padK and leadK are the couplings of that contact. dirty: the tip has much oxide. */
  contact(joint: string, padK: number, leadK: number, dirty: boolean): void;
  /** The solder of the joint under the tip is liquid, so this contact makes or changes a joint. */
  jointMade(): void;
  /** The iron went up. fed: this contact got solder. feeding: the wire still melts or touches the joint. */
  lifted(fed: boolean, feeding: boolean): void;
  jointMelt(): void;
  /** Time passed. tipMelt: the wire melts on the tip. idleRest: the iron rests on the board and does no work. */
  tick(dt: number, tipMelt: boolean, idleRest: boolean): void;
  /** The player measured between a supply net and a ground net. */
  checkedSupply(): void;
  /** Solder or a part changed, so the player must check for shorts again. */
  boardChanged(): void;
  /** checked: the player checked the board in its present state. */
  powered(checked: boolean): void;
  /** untrimmed: soldered joints that still have a long lead. cut: joints that the player trimmed. */
  leads(untrimmed: number, cut: number): void;
  ironReturned(): void;
}

export function createHabits(board: BoardDef): HabitTracker {
  const habits: Habits = {};
  const nets = [...new Set(board.pads.map((p) => p.net))];
  const hasPair = nets.some((a) => nets.some((b) => isSupplyPair(a, b)));
  /** A surface-mount part or a stiff pin has no long lead, so the habit cannot come up there. */
  const canTrim = board.slots.some((s) => s.mount === 'solder' && needsTrim(s.package));
  const touched = new Set<string>();
  let touchedBoth = 0;
  /** No joint yet, or the tip became dirty after the last joint. Care of the tip counts then. */
  let careCounts = true;
  let dirtyContact = false;
  let powered = false;
  let tipMeltS = 0;
  let restS = 0;

  return {
    habits,
    wiped() { if (careCounts) habits.wipedTip ??= true; },
    tinned() { if (careCounts) habits.tinnedTip ??= true; },
    tipDirty() { careCounts = true; },
    contact(joint, padK, leadK, dirty) {
      dirtyContact = dirty;
      if (touched.has(joint)) return;
      touched.add(joint);
      if (padK > BOTH_K && leadK > BOTH_K) touchedBoth++;
      // One slip of the hand does not break the habit: most first contacts must be good.
      habits.heatedBoth = touchedBoth * 2 > touched.size;
    },
    jointMade() {
      careCounts = false;
      if (dirtyContact) habits.wipedTip = habits.tinnedTip = false;
    },
    lifted(fed, feeding) {
      if (feeding) habits.solderOffFirst = false;
      else if (fed) habits.solderOffFirst ??= true;
    },
    jointMelt() { habits.fedJoint ??= true; },
    tick(dt, tipMelt, idleRest) {
      if (tipMelt) {
        tipMeltS += dt;
        if (tipMeltS > TIP_FEED_LIMIT_S) habits.fedJoint = false;
      }
      restS = idleRest ? restS + dt : 0;
      if (restS > IRON_REST_LIMIT_S) habits.ironHome = false;
    },
    checkedSupply() {
      // On a board that already had power, a check comes too late.
      if (!powered) habits.checkedShorts ??= true;
    },
    boardChanged() {
      powered = false;
      if (habits.checkedShorts) delete habits.checkedShorts;
    },
    powered(checked) {
      powered = true;
      if (hasPair && !checked) habits.checkedShorts = false;
    },
    leads(untrimmed, cut) {
      if (!canTrim) return;
      if (untrimmed > 0) habits.trimmedLeads = false;
      else if (cut > 0) habits.trimmedLeads = true;
    },
    ironReturned() { if (touched.size > 0) habits.ironHome ??= true; },
  };
}
