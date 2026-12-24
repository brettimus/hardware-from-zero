/** Joint grading: from the physical state of a joint to a grade, a cause and a fix. */
import { LIQUIDUS, type Alloy, type Defect, type Electrical, type JointReport, type JointState, type TipKind, type ToolId, type WorldInit } from '../contract';

/** Limits of the grades. Volumes are fractions of the joint target. */
export const GRADE = {
  /** Below this fraction there is no useful solder. */
  noSolder: 0.1,
  starvedBad: 0.3,
  starved: 0.6,
  excess: 1.4,
  /** From this fraction on, the solder has the shape of a ball. */
  ball: 2,
  excessBad: 2.6,
  /** Wetting: below wetOpen no connection, below wetWeak a weak one, below wetGood a defect. */
  wetOpen: 0.15,
  wetWeak: 0.5,
  wetGood: 0.75,
  burnt: 0.45,
  /** Damage of the pad bond above this limits the grade to usable. */
  damage: 0.5,
  /** A surface rougher than this limits the grade to usable. */
  rough: 0.5,
  /** The report blames solder from the tip when it is at least this part of the joint. */
  tipFed: 0.5,
  /** The report blames a tip with more oxide or less tin than this, when the tip touched pad and lead at least this well. */
  tipDark: 0.45,
  tipDry: 0.35,
  tipK: 0.3,
} as const;

/**
 * Joint state with the history that the grade needs. The world keeps these fields on the joint
 * objects, so a copy of a joint keeps its history. A state without them has no such history.
 */
export interface JointRecord extends JointState {
  /** How far solder has joined pad and lead while both were above the liquidus, 0..1. */
  fused?: number;
  /** Solder that came through the tip, and solder that melted in after the iron had left, mm³. */
  tipFed?: number;
  lateFed?: number;
  /** Total time of iron contact, s, and the highest pad temperature of all heatings. */
  contactS?: number;
  maxPadC?: number;
  /** Live flux from the flux pen, 0..1. The flux in the wire is not part of it. */
  pen?: number;
  /** Highest pad temperature and contact time of the heating that charred the flux most. */
  burntPadC?: number;
  burntS?: number;
  /** Highest pad temperature and total contact time at the moment when the pad came off. */
  liftedPadC?: number;
  liftedS?: number;
  /** Oxide and tin film of the tip at the start of the heating that the report describes, and its weaker coupling to pad and lead. */
  tipOxide?: number;
  tipTinned?: number;
  tipK?: number;
  /** The tip that made this heating. */
  tipKind?: TipKind;
  /** Highest pad temperature of the latest contact on a joint with no solder. */
  heatPadC?: number;
  /** True when the joint was already soldered when the board arrived. */
  arrived?: boolean;
}

export interface GradeContext {
  alloy: Alloy;
  /** Through-hole joint. */
  tht: boolean;
  plane: boolean;
  /** True when the part has long leads that must be cut. */
  needsTrim: boolean;
  /** Reference of the damaged part on this joint, or null. */
  damagedPart: string | null;
  /** Label of this pad, for example "J1 pad 3". */
  label?: string;
  /** Labels of the pads that a bridge joins to this one. */
  bridgedTo: string[];
  /** True when flux and a clean tip can clear the bridge without braid. */
  smallBridge?: boolean;
  /** What the player has in this project. Without it the sentences assume all tools and no free retry. */
  help?: WorldInit['help'];
}

export function electricalState(j: JointRecord): Electrical {
  const r = j.solder / j.target;
  const wet = Math.min(j.wetPad, j.wetLead);
  if (!j.hasLead || r < GRADE.noSolder || wet < GRADE.wetOpen) return 'open';
  if (Math.min(wet, j.fused ?? 1) < GRADE.wetWeak || j.disturbed || j.lifted || r < GRADE.starvedBad) return 'weak';
  return 'ok';
}

const deg = (c: number) => `${Math.round(c)} °C`;
const seconds = (s: number) => `${Math.round(s)} second${Math.round(s) === 1 ? '' : 's'}`;
/** Rough because wire melted in after the iron had left. */
const lateRough = (j: JointRecord) => !j.disturbed && j.grain > GRADE.rough && (j.lateFed ?? 0) > 0;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function gradeJoint(j: JointRecord, ctx: GradeContext): JointReport {
  const r = j.solder / j.target;
  const defects: Defect[] = [];
  const empty = r < GRADE.noSolder;
  if (j.lifted) defects.push('lifted-pad');
  if (ctx.damagedPart !== null) defects.push('part-damaged');
  if (ctx.bridgedTo.length) defects.push('bridge');
  if (empty) defects.push('no-solder');
  else {
    // Solder that bonded to pad and lead at different times does not join them. The colder side of the latest flow gets the blame.
    const split = j.hasLead && (j.fused ?? 1) < GRADE.wetGood && Math.min(j.wetPad, j.wetLead) >= GRADE.wetGood;
    const padColder = j.peakPadC < j.peakLeadC;
    if (j.wetPad < GRADE.wetGood || (split && padColder)) defects.push('cold-pad');
    if (!j.hasLead || j.wetLead < GRADE.wetGood || (split && !padColder)) defects.push('cold-lead');
    if (j.disturbed || lateRough(j)) defects.push('disturbed');
    if (r < GRADE.starved) defects.push('starved');
    if (r > GRADE.excess) defects.push('excess');
    if (j.burnt > GRADE.burnt || j.damage > GRADE.damage || (j.grain > GRADE.rough && !lateRough(j))) defects.push('burnt');
    if (ctx.tht && j.hasLead && ctx.needsTrim && !j.trimmed) defects.push('untrimmed');
  }
  if (empty && j.damage > GRADE.damage) defects.push('burnt');

  const wet = j.hasLead ? Math.min(j.wetPad, j.wetLead, j.fused ?? 1) : j.wetPad;
  const electrical = electricalState(j);
  let grade: JointReport['grade'] = 'good';
  // A long lead is information for the player. It does not change the grade of the solder.
  const defect = defects.find((d) => d !== 'untrimmed') ?? null;
  if (defect !== null) {
    const bad = defects.some((d) => d === 'lifted-pad' || d === 'part-damaged' || d === 'bridge' || d === 'no-solder')
      || (j.disturbed && !empty) || wet < GRADE.wetWeak || r < GRADE.starvedBad || r > GRADE.excessBad;
    grade = bad ? 'rework' : 'usable';
  }

  let raw = 0;
  if (!empty) {
    const volume = r < 0.8 ? clamp01((r - 0.1) / 0.7) : r > 1.35 ? clamp01(1 - (r - 1.35) / 2) : 1;
    raw = 100 * clamp01(wet / 0.95) * (0.4 + 0.6 * volume) * (1 - 0.35 * j.burnt) * (1 - 0.3 * j.damage) * (j.disturbed ? 0.5 : 1);
  }
  const band = grade === 'good' ? [80, 100] : grade === 'usable' ? [50, 79] : [0, 49];
  const score = Math.round(Math.max(band[0], Math.min(band[1], raw)));

  const text = sentences(defect, j, ctx, r, defects.includes('untrimmed'));
  return { id: j.id, grade, score, defect, defects, electrical, cause: text[0], fix: text[1] };
}

const RETRY = 'Press "Try again" on this joint.';
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

function sentences(defect: Exclude<Defect, 'untrimmed'> | null, j: JointRecord, ctx: GradeContext, r: number, long: boolean): [cause: string, fix: string] {
  const melt = LIQUIDUS[ctx.alloy];
  const pct = Math.max(1, Math.round(r * 100));
  const tipFed = (j.tipFed ?? 0) >= GRADE.tipFed * j.solder;
  const here = ctx.label ?? 'this pad';
  const retry = ctx.help?.freeRetry === true;
  const has = (tool: ToolId) => !ctx.help || ctx.help.tools.includes(tool);
  /** First step of a repair: solder does not bond again without new flux. */
  const reflux = has('flux') ? 'Add flux' : 'Feed a little new solder wire for its flux';
  const together = 'heat the pad and the lead together';
  /** A repair for a project with a free retry, and one for a project without it. */
  const fix = (again: string, repair: string) => (retry ? `${RETRY} ${again}` : repair);

  const cold = (what: string, peak: number, wet: number): string => {
    if (wet >= GRADE.wetGood) {
      return peak > 0 && peak < melt
        ? `The pad and the lead were not hot together. In the last heating the ${what} reached ${deg(Math.min(peak, melt - 1))}. This solder melts at ${melt} °C.`
        : `The pad and the lead were not above ${melt} °C together for long enough, so the solder does not join them.`;
    }
    if (peak >= melt && tipFed) return `The solder was fed to the tip, so most of its flux was used up before it reached the joint. It covers ${Math.round(wet * 100)}% of the ${what}.`;
    if (peak > 0 && peak < melt) return `The ${what} reached ${deg(Math.min(peak, melt - 1))}. This solder melts at ${melt} °C.`;
    if (peak > 0) return `The ${what} reached ${deg(peak)}, but the solder had too little fresh flux or time to bond. It covers ${Math.round(wet * 100)}% of the ${what}.`;
    return `The solder covers only ${Math.round(wet * 100)}% of the ${what}.`;
  };
  /** A tip in bad condition that touched the joint well: the reason why it did not pass enough heat. */
  const badTip = (j.tipK ?? 0) < GRADE.tipK ? null : (j.tipOxide ?? 0) > GRADE.tipDark ? 'The tip was dark with oxide' : (j.tipTinned ?? 1) < GRADE.tipDry ? 'The tip was dry' : null;
  const tipCause = (what: string, peak: number) => (peak < melt
    ? `${badTip}, so it passed little heat. The ${what} reached ${deg(Math.min(peak, melt - 1))}. This solder melts at ${melt} °C.`
    : `${badTip}, so it passed heat slowly. The ${what} reached only ${deg(peak)}, and the solder did not bond.`);
  const tipBlame = (peak: number) => badTip !== null && peak > 0;
  const care = `Wipe and tin the tip, ${has('flux') ? 'add flux, ' : ''}then ${together}.`;
  /** Extra advice for a pad on a large copper area. A player who used the chisel tip needs more time, not that tip again. */
  const plane = !ctx.plane ? '' : j.tipKind === 'chisel'
    ? ' This pad joins a large copper area. Heat it for longer before you add solder.'
    : ' This pad joins a large copper area, so use the chisel tip.';
  /** Repair of a cold joint. Flux does not survive the freeze, so a frozen joint needs new flux first. */
  const coldFix = (peak: number): string => {
    const feed = peak >= melt || tipFed ? ' Feed the wire into the joint, not onto the tip.' : '';
    const heat = `${together} until the solder flows.`;
    if (retry) return `${RETRY} Then ${heat}${plane}${feed}`;
    const start = has('flux') && (j.phase === 'solid' || peak >= melt) ? `Add flux, then ${heat}` : `H${heat.slice(1)}`;
    const amount = j.phase === 'solid' ? ` Add wire only if the joint needs more solder. It holds ${pct}% of the amount that it needs.` : '';
    return `${start}${plane}${amount}${feed}`;
  };
  const tipFix = () => (retry ? `${RETRY} Then ${lower(care)}${plane}` : `${care}${plane}`);
  const braid = `${has('flux') ? `Add flux to ${here}, lay` : 'Lay'} braid on ${has('flux') ? 'it' : here}, and heat ${here} through the braid${ctx.plane && j.tipKind !== 'chisel' ? ' with the chisel tip' : ''}.`;
  const offTogether = 'lift the braid and the iron together while the solder is liquid.';

  switch (defect) {
    case null:
      if (long) {
        return ['Good joint. The lead is still long.',
          has('cutters') ? 'Cut the lead close to the top of the solder.' : 'On a real board, make the lead short. It must end close to the top of the solder.'];
      }
      return j.peakPadC > 0 && j.peakLeadC > 0
        ? [`The pad reached ${deg(j.peakPadC)} and the lead reached ${deg(j.peakLeadC)}. The solder bonded to both.`, '']
        : ['The solder covers the pad and the lead.', ''];
    case 'lifted-pad': {
      const time = j.liftedS || j.contactS;
      const peak = j.liftedPadC || j.maxPadC || j.peakPadC;
      const how = [time ? `The iron heated this joint for ${seconds(time)} in total` : '', peak ? `${time ? 'the' : 'The'} pad reached ${deg(peak)}` : ''].filter(Boolean).join(', and ');
      return [`Too much heat lifted this pad off the board.${how ? ` ${how}.` : ''}`,
        `A lifted pad cannot be repaired in this game, so its joint stays weak. On a real board, a small wire from the lead to the copper trace repairs it.${retry ? ' Press "Try again" on this joint to get a new pad.' : ''} Next time, lift the iron after 2 to 4 seconds.`];
    }
    case 'part-damaged':
      return [`Part ${ctx.damagedPart} was hot for too long${j.peakLeadC > 0 ? `. This lead reached ${deg(j.peakLeadC)}` : ''}.`,
        fix('Then solder it again. Lift the iron sooner, and let the part cool between joints.', 'Replace the part. Next time, lift the iron sooner and let the part cool between joints.')];
    case 'bridge': {
      const cause = `Solder joins this pad to ${ctx.bridgedTo.join(' and ')}. This is a bridge. ${r > 0.01 ? `This joint holds ${pct}% of the solder that it needs.` : 'This pad has no solder of its own.'}`;
      const drain = `${braid} When the bridge is gone, or after 5 seconds at most, ${offTogether} Let the joint cool for 10 seconds before you try again.`;
      const touch = `Add flux to ${here}, and rest a clean tinned tip on it for about 2 seconds.`;
      const small = ctx.smallBridge === true && has('flux');
      const repair = small
        ? `${touch}${has('braid') ? ` If the bridge stays, lay braid on ${here} and heat it through the braid. Then ${offTogether}` : ''}`
        : has('braid') ? drain : 'Remove the solder between the pads. Next time, use less solder.';
      return [cause, fix('This removes the bridge. Then solder it again with less solder.', repair)];
    }
    case 'no-solder': {
      const steps = 'Heat the pad and the lead together, then feed solder into the joint.';
      if (tipBlame(j.heatPadC ?? 0)) return [tipCause('pad', j.heatPadC ?? 0), `Wipe and tin the tip, then ${together}.${plane} Then feed solder into the joint.`];
      return [r > 0.01 ? `This joint holds only ${pct}% of the solder that it needs.` : 'There is no solder on this joint.',
        // A pad that the player did not touch yet has nothing to try again.
        r > 0.01 || j.contactS ? fix(`Then ${lower(steps)}`, steps) : steps];
    }
    case 'cold-pad':
      if (tipBlame(j.peakPadC)) return [tipCause('pad', j.peakPadC), tipFix()];
      return [cold('pad', j.peakPadC, j.wetPad), coldFix(j.peakPadC)];
    case 'cold-lead':
      if (!j.hasLead) {
        return ['There is no part here, so the solder joins nothing.',
          fix('This removes the solder. Then place the part.', has('braid') ? `Lay braid on ${here} and heat it through the braid. Then ${offTogether} After that, place the part.` : 'Place the part before you solder.')];
      }
      if (tipBlame(j.peakLeadC)) return [tipCause('lead', j.peakLeadC), tipFix()];
      return [cold('lead', j.peakLeadC, j.wetLead), coldFix(j.peakLeadC)];
    case 'disturbed':
      if (!j.disturbed) {
        return [`Some wire melted into the joint after the iron left: ${Math.max(1, Math.round((100 * (j.lateFed ?? 0)) / j.solder))}% of the solder. The surface is rough.`,
          fix('Then solder it again. Remove the wire first, and then lift the iron.', `${reflux}, and ${together} for about 2 seconds. Next time, remove the wire first and then lift the iron.`)];
      }
      return ['The joint moved while the solder froze, so the solder is cracked and rough.',
        fix('Then solder it again. Remove the wire, lift the iron, and keep the board still for 3 seconds.', `${reflux}, and heat the joint until the solder flows. Then remove the wire, lift the iron, and keep the board still for 3 seconds.`)];
    case 'starved':
      return [`This joint holds ${pct}% of the solder that it needs.`,
        fix('Then solder it again, and feed the wire for a little longer.', 'Heat the joint again and feed a little more solder.')];
    case 'excess':
      return [`Too much solder: ${pct}% of the amount that this joint needs. ${r >= GRADE.ball ? 'The solder is a round ball, so' : 'The sides do not curve inward, so'} you cannot see if it covers the pad.`,
        fix('Then solder it again, and stop the wire sooner.', has('braid') ? `${braid} After about 2 seconds, ${offTogether} Next time, stop the wire sooner.` : 'Next time, stop the wire sooner.')];
    case 'burnt':
      if (j.damage > GRADE.damage) {
        const time = j.contactS ? `The iron heated this joint for ${seconds(j.contactS)} in total` : 'This pad was hot for too long';
        return [`${time}${j.maxPadC ? `, and the pad reached ${deg(j.maxPadC)}` : ''}. The bond between the pad and the board is now weak.`,
          fix('Then solder it again. Lift the iron after 2 to 4 seconds, or set a lower temperature.', 'Do not heat this pad again without need. Next time, work faster and lift the iron after 2 to 4 seconds, or set a lower temperature.')];
      }
      if (j.burnt <= GRADE.burnt) {
        const clean = `${reflux}, and ${together} for about 2 seconds.`;
        if (badTip) return [`${badTip}, so the joint heated slowly. The flux was used up, and the surface is rough.`, tipFix()];
        return tipFed
          ? ['The solder was fed to the tip, so most of its flux was used up before it reached the joint. The surface is rough.',
            fix('Then solder it again. Feed the wire into the joint, not onto the tip.', `${clean} Next time, feed the wire into the joint, not onto the tip.`)]
          : ['The flux was used up while the solder was liquid, so the surface is rough.',
            fix('Then solder it again, and lift the iron sooner.', `${clean} Next time, lift the iron sooner.`)];
      }
      {
        // Not the latest heating: a short second heating did not burn the flux.
        const peak = j.burntPadC || j.peakPadC;
        if (badTip) return [`${badTip}, so the joint heated slowly. The iron stayed ${j.burntS ? `for ${seconds(j.burntS)}` : 'too long'}, and the flux burned.`, tipFix()];
        const cause = peak > 0
          ? `The flux burned. The pad reached ${deg(peak)}, and the iron ${j.burntS ? `stayed on this joint for ${seconds(j.burntS)}` : 'stayed too long'}.`
          : 'The flux burned. The joint was hot for too long.';
        return [cause, fix('Then solder it again, and lift the iron after 2 to 4 seconds.', `${reflux}, and heat the joint for about 2 seconds. Next time, lift the iron sooner.`)];
      }
  }
}
