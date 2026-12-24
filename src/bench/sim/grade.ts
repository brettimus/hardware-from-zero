/** Joint grading: from the physical state of a joint to a grade, a cause and a fix. */
import { LIQUIDUS, type Alloy, type Defect, type Electrical, type JointReport, type JointState } from '../contract';

/** Limits of the grades. Volumes are fractions of the joint target. */
export const GRADE = {
  /** Below this fraction there is no useful solder. */
  noSolder: 0.1,
  starvedBad: 0.3,
  starved: 0.6,
  excess: 1.7,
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
}

export interface GradeContext {
  alloy: Alloy;
  /** Through-hole joint: the text says "lead". Otherwise it says "terminal". */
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
  if (defects.length) {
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

  const defect = defects[0] ?? null;
  const text = sentences(defect, j, ctx, r);
  return { id: j.id, grade, score, defect, defects, electrical, cause: text[0], fix: text[1] };
}

function sentences(defect: Defect | null, j: JointRecord, ctx: GradeContext, r: number): [cause: string, fix: string] {
  const melt = LIQUIDUS[ctx.alloy];
  const lead = ctx.tht ? 'lead' : 'terminal';
  const pct = Math.max(1, Math.round(r * 100));
  const tipFed = (j.tipFed ?? 0) >= GRADE.tipFed * j.solder;
  const cold = (what: string, peak: number, wet: number): string => {
    if (wet >= GRADE.wetGood) {
      return peak > 0 && peak < melt
        ? `The pad and the ${lead} were not hot together. In the last heating the ${what} reached ${deg(Math.min(peak, melt - 1))}. This solder melts at ${melt} °C.`
        : `The pad and the ${lead} were not above ${melt} °C together for long enough, so the solder does not join them.`;
    }
    if (peak >= melt && tipFed) return `The solder was fed to the tip, so most of its flux was used up before it reached the joint. It covers ${Math.round(wet * 100)}% of the ${what}.`;
    if (peak > 0 && peak < melt) return `The ${what} reached ${deg(Math.min(peak, melt - 1))}. This solder melts at ${melt} °C.`;
    if (peak > 0) return `The ${what} reached ${deg(peak)}, but the solder had too little live flux or time to bond. It covers ${Math.round(wet * 100)}% of the ${what}.`;
    return `The solder covers only ${Math.round(wet * 100)}% of the ${what}.`;
  };
  const amount = ` Add wire only if the joint needs more solder. It holds ${pct}% of the amount that it needs.`;
  /** Repair of a cold joint. Flux does not survive the freeze, so a frozen joint needs new flux first. */
  const coldFix = (peak: number): string => {
    if (j.phase !== 'solid') {
      if (peak >= melt) return `Add flux, heat the pad and the ${lead} together, and feed the wire into the joint, not onto the tip.`;
      return ctx.plane ? `This pad joins a large copper area. Use the chisel tip and rest it on the pad and the ${lead} together.` : `Rest the tip where the pad and the ${lead} meet.`;
    }
    const heat = ctx.plane
      ? `This pad joins a large copper area, so use the chisel tip. Heat the pad and the ${lead} together.`
      : `Then rest the tip where the pad and the ${lead} meet, and heat both together.`;
    return `Add flux first. ${heat}${amount}${tipFed ? ' Feed wire into the joint, not onto the tip.' : ''}`;
  };
  switch (defect) {
    case null:
      return j.peakPadC > 0 && j.peakLeadC > 0
        ? [`The pad reached ${deg(j.peakPadC)} and the ${lead} reached ${deg(j.peakLeadC)}. The solder bonded to both.`, 'No repair is needed.']
        : [`The solder covers the pad and the ${lead}.`, 'No repair is needed.'];
    case 'lifted-pad':
      return [j.peakPadC > 0 ? `The pad came off the board. It reached ${deg(j.peakPadC)} and was hot for too long.` : 'The pad came off the board because it was hot for too long.',
        'Lift the iron after 2 to 4 seconds, and let the pad cool before you try again.'];
    case 'part-damaged':
      return [`Part ${ctx.damagedPart} was hot for too long${j.peakLeadC > 0 ? `. This ${lead} reached ${deg(j.peakLeadC)}` : ''}.`,
        'Replace the part. Next time, lift the iron sooner and let the part cool between joints.'];
    case 'bridge':
      return [`Solder joins this pad to ${ctx.bridgedTo.join(' and ')}. ${r > 0.01 ? `This joint holds ${pct}% of the solder that it needs.` : 'This pad has no solder of its own.'}`,
        `Add flux to ${ctx.label ?? 'this pad'}, lay braid on it, and heat ${ctx.label ?? 'this pad'} through the braid${ctx.plane ? ' with the chisel tip' : ''}. Lift the iron when the bridge is gone, and after 5 seconds at most. Let the joint cool for 10 seconds before you try again.`];
    case 'no-solder':
      return [r > 0.01 ? `This joint holds only ${pct}% of the solder that it needs.` : 'There is no solder on this joint.',
        `Heat the pad and the ${lead} together, then feed solder into the joint.`];
    case 'cold-pad':
      return [cold('pad', j.peakPadC, j.wetPad), coldFix(j.peakPadC)];
    case 'cold-lead':
      if (!j.hasLead) return [`There is no part here, so the solder joins nothing.`, 'Remove the solder with braid, then place the part.'];
      return [cold(lead, j.peakLeadC, j.wetLead), coldFix(j.peakLeadC)];
    case 'disturbed':
      if (!j.disturbed) {
        return [`Some wire melted into the joint after the iron left: ${Math.max(1, Math.round((100 * (j.lateFed ?? 0)) / j.solder))}% of the solder. The surface is rough.`,
          `Add flux, and heat the pad and the ${lead} together for about 2 seconds. Next time, remove the wire first and then lift the iron.`];
      }
      return ['The joint moved while the solder froze, so the solder is cracked and rough.',
        'Add flux and heat the joint until the solder flows. Then remove the wire, lift the iron, and keep the board still for 3 seconds.'];
    case 'starved':
      return [`This joint holds ${pct}% of the solder that it needs.`, 'Heat the joint again and feed a little more solder.'];
    case 'excess':
      return [`This joint holds ${pct}% of the solder that it needs.`, 'Remove some solder with braid. Next time, stop the wire sooner.'];
    case 'burnt':
      if (j.damage > GRADE.damage) {
        const time = j.contactS ? `The iron heated this joint for ${seconds(j.contactS)} in total` : 'This pad was hot for too long';
        return [`${time}${j.maxPadC ? `, and the pad reached ${deg(j.maxPadC)}` : ''}. The bond between the pad and the board is now weak.`,
          'Do not heat this pad again without need. Next time, work faster and lift the iron after 2 to 4 seconds, or set a lower temperature.'];
      }
      if (j.burnt <= GRADE.burnt) {
        return tipFed
          ? ['The solder was fed to the tip, so most of its flux was used up before it reached the joint. The surface is rough.',
            `Add flux, and heat the pad and the ${lead} together for about 2 seconds. Next time, feed the wire into the joint, not onto the tip.`]
          : ['The flux was used up while the solder was liquid, so the surface is rough.',
            `Add flux, and heat the pad and the ${lead} together for about 2 seconds. Next time, lift the iron sooner.`];
      }
      return [`The flux burned. ${j.peakPadC > 0 ? `The pad reached ${deg(j.peakPadC)} and the iron stayed too long.` : 'The joint was hot for too long.'}`,
        'Add flux and heat the joint for about 2 seconds. Next time, lift the iron sooner.'];
    case 'untrimmed':
      return ['The solder is good, but the lead is still long. A long lead can touch another lead.', 'Cut the lead just above the solder.'];
  }
}
