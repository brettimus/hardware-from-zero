/** Words that depend on the input: names of joints, spoken states, and the small hint beside the prompt. Pure functions. */
import type { JointState, PadDef, SessionView, Spot } from '../contract';

/** What the player used last. */
export type InputKind = 'mouse' | 'touch' | 'keys';

/** The one name of a joint everywhere in the game, for example "R1 pad 2". The word "lead" means only the metal leg of a part. */
export const jointName = (pad: PadDef): string => `${pad.slot} pad ${pad.index}`;

export const SPOT_TEXT: Record<Spot, string> = {
  pad: 'Tip position: pad only.', both: 'Tip position: pad and lead.', lead: 'Tip position: lead only.',
};

/** State of a joint for the spoken message. It does not say the grade, because the inspection asks the player for it. */
export function jointStateText(j: JointState | undefined): string {
  if (!j?.hasLead) return 'no part';
  if (j.lifted) return 'the pad is lifted';
  return { none: 'no solder', liquid: 'the solder is liquid', solid: 'soldered' }[j.phase];
}

type Act = 'select' | 'press' | 'feed' | 'release' | 'lift' | 'wipe' | 'flip' | 'closer';
const HINTS: Record<InputKind, Record<Act, string>> = {
  mouse: { select: 'click a joint', press: 'click', feed: 'hold the button', release: 'release the button', lift: 'right-click or Space', wipe: 'Wipe button', flip: 'Flip board button', closer: 'click a joint' },
  touch: { select: 'tap a joint', press: 'tap the joint', feed: 'hold on the joint', release: 'lift your finger', lift: 'Lift button', wipe: 'Wipe button', flip: 'Flip button', closer: 'tap a joint' },
  keys: { select: 'arrow keys', press: 'Enter', feed: 'hold F', release: 'release F', lift: 'Space', wipe: 'W', flip: 'B', closer: 'arrow keys' },
};

/** The action that the prompt asks for, or null. The words of the prompt decide, so that the hint never says something else. */
export function promptedAct(v: SessionView, o: { far: boolean }): Act | null {
  const w = v.world, text = v.prompt;
  if (v.phase === 'inspect') return v.selection.joint ? null : 'select';
  if (v.phase !== 'solder' || !w) return null;
  if (/^flip/i.test(text)) return 'flip';
  if (w.feed.active) return /\brelease\b/i.test(text) ? 'release' : null;
  if (w.iron.where === 'down' && (v.tool === 'solder' || w.iron.onBraid)) {
    // The first of these words names the next action.
    const word = /\b(wait|lift|hold)\b/i.exec(text)?.[1].toLowerCase();
    return word === 'lift' ? 'lift' : word === 'hold' ? 'feed' : null;
  }
  if (o.far) return 'closer';
  if (/\bwipe the tip\b/i.test(text)) return 'wipe';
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
