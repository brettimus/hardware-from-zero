/**
 * Coach steps: short advice at the first moment that it applies.
 *
 * A project lists steps with a condition name in `when`. The session calls fire(name) when the
 * condition is true. Each step shows once, in order of occurrence. A step can wait behind another one, so
 * the session is asked again at the moment that the step shows. If the condition is not true any more, the
 * step is dropped, and it can show at a later time when the condition is true again.
 *
 * No step starts while the iron is down, because the player has no time to read then. Steps wait for the lift.
 * So 'first-contact' and 'both-hot', which are true only during the contact, do not show. The prompt line says the same.
 *
 *   placed-all      every part that gets soldered is in place (a part that goes in a socket comes later)
 *   flipped         the solder side came to face the player
 *   start-solder    the solder phase started
 *   tip-dirty       the tip is dark with oxide
 *   first-contact   the tip rests on a joint (not on old solder that has live flux)
 *   old-joint-no-flux  the player points at or selects a joint with old solder and no live flux, with the iron
 *                   or the braid in the hand, before the iron touches it
 *   plane-pad       the tip rests on a pad that joins a large copper area
 *   close-pads      the tip rests on a pad with another pad 1 mm away or less
 *   both-hot        pad and lead are both above the melting point, and the joint needs solder
 *   first-feed      the wire melted on a joint in the latest contact
 *   fed-tip         the wire melts on the tip
 *   first-lift      the iron went up from a joint, and the solder is liquid
 *   first-freeze    a joint became solid
 *   first-bad-joint a joint became solid and has a defect (a long lead does not count)
 *   first-inspect   the inspect phase started
 *   long-leads      the inspect phase started, and a lead is still long
 *   before-power    the test phase started
 *   power-ok        the board works with power on
 *   power-fail      the board does not work with power on
 */
import type { BoardDef, CoachStep, TipState } from '../contract';
import { padGap } from '../sim/geometry';

export const COACH_CONDITIONS = [
  'placed-all', 'flipped', 'start-solder', 'tip-dirty', 'first-contact', 'old-joint-no-flux', 'plane-pad', 'close-pads', 'both-hot', 'first-feed',
  'fed-tip', 'first-lift', 'first-freeze', 'first-bad-joint', 'first-inspect', 'long-leads', 'before-power', 'power-ok', 'power-fail',
] as const;
export type CoachCondition = (typeof COACH_CONDITIONS)[number];

/** A step leaves the screen after this time, s. */
export const COACH_SHOW_S = 8;
/** When several conditions become true in the same moment, each step stays at least this long, s. */
export const COACH_MIN_S = 2;
/** Largest free distance between two pads that counts as close, mm. */
const CLOSE_GAP = 1;

/**
 * The same oxide limit as the tip card in ui/ironCard.ts, so that the advice agrees with the picture.
 * A tip without tin does not count: each tip is like that after a wipe, and the advice would be wrong.
 */
export function tipIsDirty(tip: TipState): boolean {
  return tip.oxide > 0.45;
}
/** The tip still works, but it needs care soon. On a pad that needs much heat it can be too weak already. */
export const tipGetsDark = (tip: TipState): boolean => tip.oxide > 0.25;

/** Pads that have a neighbour at a free distance of 1 mm or less. */
export function closePads(board: BoardDef): ReadonlySet<string> {
  return new Set(board.pads
    .filter((a) => board.pads.some((b) => b !== a && b.side === a.side && padGap(a, b) <= CLOSE_GAP))
    .map((p) => p.id));
}

export interface Coach {
  readonly current: { id: string; text: string } | null;
  /** Condition of the present step. */
  readonly when: CoachCondition | null;
  /** first: show this step before the steps that wait. */
  fire(when: CoachCondition, first?: boolean): void;
  /** A new moment starts, for example a player action. The next step can replace the present one immediately. */
  moment(): void;
  tick(dt: number): void;
  /** True while the iron is down: steps wait. False: the first step that waits shows now. */
  hold(on: boolean): void;
  /** The phase changed. The advice on the screen and the advice that waits are out of date. */
  newPhase(): void;
  /** Remove the advice of this condition: the player did what it says, or it does not apply now. */
  drop(when: CoachCondition): void;
}

export function createCoach(
  steps: readonly CoachStep[],
  onShow: (step: { id: string; text: string }) => void,
  /** Is the condition of a step still true? */
  holds: (when: CoachCondition) => boolean = () => true,
): Coach {
  const fired = new Set<CoachCondition>();
  const seen = new Set<CoachStep>();
  let queue: CoachStep[] = [];
  let current: CoachStep | null = null;
  let shown: { id: string; text: string } | null = null;
  let age = 0;
  /** The present step appeared in this same moment. */
  let fresh = false;
  let held = false;

  function show(step: CoachStep | null): void {
    current = step;
    shown = step && { id: step.id, text: step.text };
    age = 0;
    fresh = step !== null;
    if (step) seen.add(step);
    if (shown) onShow(shown);
  }
  /** Show the first step that still applies. */
  function next(): void {
    while (queue.length > 0) {
      const step = queue.shift()!;
      const when = step.when as CoachCondition;
      if (holds(when)) return show(step);
      fired.delete(when);
    }
  }
  return {
    get current() { return shown; },
    get when() { return current && current.when as CoachCondition; },
    fire(when, first = false) {
      if (fired.has(when)) return;
      fired.add(when);
      const waiting = queue.length > 0;
      const add = steps.filter((s) => s.when === when && !seen.has(s));
      queue = first ? [...add, ...queue] : [...queue, ...add];
      if (queue.length > 0 && !waiting && !held && (!current || !fresh)) next();
    },
    moment() { fresh = false; },
    tick(dt) {
      fresh = false;
      if (current) age += dt;
      if (!held && (!current || (queue.length > 0 && age >= COACH_MIN_S))) next();
      if (current && age >= COACH_SHOW_S) show(null);
    },
    hold(on) {
      const was = held;
      held = on;
      if (was && !on && queue.length > 0 && (!current || !fresh)) next();
    },
    newPhase() {
      held = false;
      // A step that nobody saw can show when its condition is true again.
      for (const s of queue) fired.delete(s.when as CoachCondition);
      queue = [];
      show(null);
    },
    drop(when) {
      queue = queue.filter((s) => s.when !== when);
      fired.delete(when);
      if (current?.when === when) show(null);
    },
  };
}
