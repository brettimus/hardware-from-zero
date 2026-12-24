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
} as const;

export interface GradeContext {
  alloy: Alloy;
  /** Through-hole joint: the text says "lead". Otherwise it says "terminal". */
  tht: boolean;
  plane: boolean;
  /** True when the part has long leads that must be cut. */
  needsTrim: boolean;
  /** Reference of the damaged part on this joint, or null. */
  damagedPart: string | null;
  /** Labels of the pads that a bridge joins to this one. */
  bridgedTo: string[];
}

export function electricalState(j: JointState): Electrical {
  const r = j.solder / j.target;
  const wet = Math.min(j.wetPad, j.wetLead);
  if (!j.hasLead || r < GRADE.noSolder || wet < GRADE.wetOpen) return 'open';
  if (wet < GRADE.wetWeak || j.disturbed || j.lifted || r < GRADE.starvedBad) return 'weak';
  return 'ok';
}

const deg = (c: number) => `${Math.round(c)} °C`;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function gradeJoint(j: JointState, ctx: GradeContext): JointReport {
  const r = j.solder / j.target;
  const defects: Defect[] = [];
  const empty = r < GRADE.noSolder;
  if (j.lifted) defects.push('lifted-pad');
  if (ctx.damagedPart !== null) defects.push('part-damaged');
  if (ctx.bridgedTo.length) defects.push('bridge');
  if (empty) defects.push('no-solder');
  else {
    if (j.wetPad < GRADE.wetGood) defects.push('cold-pad');
    if (!j.hasLead || j.wetLead < GRADE.wetGood) defects.push('cold-lead');
    if (j.disturbed) defects.push('disturbed');
    if (r < GRADE.starved) defects.push('starved');
    if (r > GRADE.excess) defects.push('excess');
    if (j.burnt > GRADE.burnt) defects.push('burnt');
    if (ctx.tht && j.hasLead && ctx.needsTrim && !j.trimmed) defects.push('untrimmed');
  }

  const wet = j.hasLead ? Math.min(j.wetPad, j.wetLead) : j.wetPad;
  const electrical = electricalState(j);
  let grade: JointReport['grade'] = 'good';
  if (defects.length) {
    const bad = defects.some((d) => d === 'lifted-pad' || d === 'part-damaged' || d === 'bridge' || d === 'no-solder' || d === 'disturbed')
      || wet < GRADE.wetWeak || r < GRADE.starvedBad || r > GRADE.excessBad;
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

function sentences(defect: Defect | null, j: JointState, ctx: GradeContext, r: number): [cause: string, fix: string] {
  const melt = LIQUIDUS[ctx.alloy];
  const lead = ctx.tht ? 'lead' : 'terminal';
  const pct = Math.max(1, Math.round(r * 100));
  const cold = (what: string, peak: number, wet: number): string => {
    if (peak > 0 && peak < melt) return `The ${what} reached ${deg(Math.min(peak, melt - 1))}. This solder melts at ${melt} °C.`;
    if (peak > 0) return `The ${what} reached ${deg(peak)}, but the solder had too little live flux or time to bond. It covers ${Math.round(wet * 100)}% of the ${what}.`;
    return `The solder covers only ${Math.round(wet * 100)}% of the ${what}.`;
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
      return [`Solder joins this pad to ${ctx.bridgedTo.join(' and ')}. This joint holds ${pct}% of the solder that it needs.`,
        'Add flux, lay braid on the joint, and press the iron on the braid until the bridge is gone.'];
    case 'no-solder':
      return [r > 0.01 ? `This joint holds only ${pct}% of the solder that it needs.` : 'There is no solder on this joint.',
        `Heat the pad and the ${lead} together, then feed solder into the joint.`];
    case 'cold-pad':
      return [cold('pad', j.peakPadC, j.wetPad),
        j.peakPadC >= melt ? `Add flux, heat the pad and the ${lead} together, and feed the wire into the joint, not onto the tip.`
          : ctx.plane ? 'This pad joins a large copper area. Use the chisel tip and rest it on the pad and the ' + lead + ' together.'
          : `Rest the tip where the pad and the ${lead} meet.`];
    case 'cold-lead':
      if (!j.hasLead) return [`There is no part here, so the solder joins nothing.`, 'Remove the solder with braid, then place the part.'];
      return [cold(lead, j.peakLeadC, j.wetLead),
        j.peakLeadC >= melt ? `Add flux, heat the pad and the ${lead} together, and feed the wire into the joint, not onto the tip.`
          : `Rest the tip where the pad and the ${lead} meet.`];
    case 'disturbed':
      return ['The joint moved while the solder froze, so the solder is cracked and rough.',
        'Add flux and heat the joint until the solder flows. Then remove the wire, lift the iron, and keep the board still for 3 seconds.'];
    case 'starved':
      return [`This joint holds ${pct}% of the solder that it needs.`, 'Heat the joint again and feed a little more solder.'];
    case 'excess':
      return [`This joint holds ${pct}% of the solder that it needs.`, 'Remove some solder with braid. Next time, stop the wire sooner.'];
    case 'burnt':
      return [`The flux burned. ${j.peakPadC > 0 ? `The pad reached ${deg(j.peakPadC)} and the iron stayed too long.` : 'The joint was hot for too long.'}`,
        'Add flux and heat the joint for about 2 seconds. Next time, lift the iron sooner.'];
    case 'untrimmed':
      return ['The solder is good, but the lead is still long. A long lead can touch another lead.', 'Cut the lead just above the solder.'];
  }
}
