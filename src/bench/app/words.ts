/** Words that depend on the input: names of joints, spoken states, and the small hint beside the prompt. Pure functions. */
import type { JointState, PadDef, SessionView, Spot } from '../contract';

/** What the player used last. */
export type InputKind = 'mouse' | 'touch' | 'keys';

/** The one name of a joint everywhere in the game, for example "R1 pad 2". The word "lead" means only the metal leg of a part. */
export const jointName = (pad: PadDef): string => `${pad.slot} pad ${pad.index}`;

export const SPOT_TEXT: Record<Spot, string> = {
  pad: 'Tip position: pad only.', both: 'Tip position: pad and lead.', lead: 'Tip position: lead only.',
};

/** State of a joint for the spoken message. `mark` is a grade that the player saw before. Another grade is not said, because the inspection asks the player for it. */
export function jointStateText(j: JointState | undefined, mark: JointMark = null): string {
  if (!j?.hasLead) return 'no part';
  if (j.lifted) return 'the pad is lifted';
  if (j.phase === 'solid' && mark) return mark === 'rework' ? 'soldered, needs rework' : 'soldered, usable';
  return { none: 'no solder', liquid: 'the solder is liquid', solid: 'soldered' }[j.phase];
}
/** What the player already knows from the result card of a joint that is not good. */
export type JointMark = 'usable' | 'rework' | null;

type Act = 'select' | 'press' | 'feed' | 'release' | 'lift' | 'wipe' | 'tin' | 'flip' | 'closer' | 'flux' | 'braid';
const HINTS: Record<InputKind, Record<Act, string>> = {
  mouse: { select: 'click a joint', press: 'click', feed: 'hold the button', release: 'release the button', lift: 'right-click or Space', wipe: 'press Wipe', tin: 'press Tin', flip: 'press Flip board', closer: 'click a joint', flux: 'press Flux', braid: 'press Braid' },
  touch: { select: 'tap a joint', press: 'tap the joint', feed: 'hold just below the joint', release: 'lift your finger', lift: 'press Lift', wipe: 'press Wipe', tin: 'press Tin', flip: 'press Flip', closer: 'tap a joint', flux: 'press Flux', braid: 'press Braid' },
  keys: { select: 'arrow keys', press: 'Enter', feed: 'hold F', release: 'release F', lift: 'Space', wipe: 'W', tin: 'T', flip: 'B', closer: 'arrow keys', flux: '2', braid: '3' },
};

/** The action that the prompt asks for, or null. The words of the prompt decide, so that the hint never says something else. */
export function promptedAct(v: SessionView, o: { far: boolean }): Act | null {
  const w = v.world, text = v.prompt;
  if (v.phase === 'inspect') return v.selection.joint || !/^choose\b/i.test(text) ? null : 'select';
  if (v.phase !== 'solder' || !w) return null;
  if (/^flip/i.test(text)) return 'flip';
  if (w.feed.active) return /\brelease\b/i.test(text) ? 'release' : null;
  if (w.iron.where === 'down' && (v.tool === 'solder' || w.iron.onBraid)) {
    // The first of these words names the next action.
    const word = /\b(wait|lift|hold)\b/i.exec(text)?.[1].toLowerCase();
    return word === 'lift' ? 'lift' : word === 'hold' ? 'feed' : null;
  }
  // The main button cuts all leads. Only the cutters cut with a press on a joint.
  if (/^cut the (\d+ )?long\b/i.test(text) && v.tool !== 'cutters') return null;
  if (/\bwipe the tip\b/i.test(text)) return 'wipe';
  if (/\btin (the tip|it)\b/i.test(text)) return 'tin';
  // These two work also in the view of the whole board. All other actions need a joint that is near.
  if (o.far) return 'closer';
  // The tool comes first. A press on the joint with another tool in the hand does something else.
  if ((v.mainAction === 'flux' || v.mainAction === 'braid') && v.tool !== v.mainAction) return v.mainAction;
  if (/\b(choose|select) a\b|\bnext joint\b/i.test(text)) return 'select';
  return /^(rest|lay|put|cut|heat)\b/i.test(text) ? (v.selection.joint || v.aim ? 'press' : 'select') : null;
}

export function inputHint(v: SessionView, kind: InputKind, o: { far: boolean }): string {
  let act = promptedAct(v, o);
  if (!act) return '';
  // Keys work on the selected joint also in the view of the whole board.
  if (kind === 'keys' && act === 'closer' && v.selection.joint) act = 'press';
  if (v.tool === 'meter' && kind !== 'keys' && (act === 'press' || act === 'select')) return kind === 'touch' ? 'tap a pad' : 'click a pad';
  return HINTS[kind][act];
}

/** As many full sentences as fit in `max` characters, and at least one. */
export function shortText(text: string, max: number): string {
  let out = '';
  for (const s of text.trim().split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    if (out && out.length + 1 + s.length > max) break;
    out = out ? `${out} ${s}` : s;
  }
  return out;
}

/**
 * The repair for the card: full sentences that fit in `max` characters, and at least one. A sentence that starts with
 * "Then" finishes the instruction of the sentence before it, so it always shows.
 */
export function fixText(text: string, max: number): string {
  let out = '';
  for (const s of text.trim().split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    if (out && out.length + 1 + s.length > max && !/^Then\b/.test(s)) break;
    out = out ? `${out} ${s}` : s;
  }
  return out;
}
