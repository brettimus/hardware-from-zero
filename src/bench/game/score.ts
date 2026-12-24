/** The project score: three separate goals, one star each. Speed is never scored. */
import type { Defect, JointReport, Score } from '../contract';

export interface ScoreInput {
  /** The board worked in the last power-on (and in the tap test, when the player did one). */
  works: boolean;
  /** Why the board does not work: the symptom that the player saw. */
  symptom?: string;
  reports: readonly JointReport[];
  /** Pads whose lead is still long and can be cut. */
  untrimmed: readonly string[];
  /** Name of a joint for the player, for example 'R1 pad 2'. */
  nameOf(joint: string): string;
  spentFen: number;
  /** Null when all parts are supplied. */
  budgetFen: number | null;
  /** Places whose part came from the emergency drawer, for example 'R1'. */
  emergency: readonly string[];
  /** One sentence for each part that the player destroyed. */
  damaged: readonly string[];
}

const FAULT: Record<Defect, string> = {
  'lifted-pad': 'lifted pad', 'part-damaged': 'damaged part', bridge: 'solder bridge', 'no-solder': 'no solder', 'cold-pad': 'cold pad', 'cold-lead': 'cold lead',
  disturbed: 'moved or cooled with the wire in it', starved: 'too little solder', excess: 'too much solder', burnt: 'too much heat', untrimmed: 'long lead',
};
/** Longest list of names in one sentence. */
const NAMES = 4;

/** 'a', 'a and b', 'a, b and c'. A longer list ends with the number of the other items. */
export function nameList(names: readonly string[], more = 'more', max = NAMES): string {
  const all = names.length > max ? [...names.slice(0, max - 1), `${names.length - max + 1} ${more}`] : names;
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
}

export function computeScore(o: ScoreInput): Score {
  const { works, reports, untrimmed, spentFen, budgetFen, emergency, damaged } = o;
  const bad = reports.filter((r) => r.grade !== 'good');
  const allGood = reports.length > 0 && bad.length === 0 && untrimmed.length === 0;
  const over = budgetFen !== null && spentFen > budgetFen;
  const thrifty = emergency.length === 0 && damaged.length === 0 && !over;
  const sum = reports.reduce((n, r) => n + r.score, 0);

  const missing: string[] = [];
  if (!works) missing.push(`The board does not work. ${o.symptom ?? ''}`.trim());
  if (!allGood) {
    const joints = nameList(bad.map((r) => `${o.nameOf(r.id)}${r.defect ? ` (${FAULT[r.defect]})` : ''}`), 'more joints');
    const leads = nameList(untrimmed.map(o.nameOf), 'more joints');
    const long = `${untrimmed.length === 1 ? 'the lead' : 'the leads'} of ${leads} ${untrimmed.length === 1 ? 'is' : 'are'} still long`;
    const text = [joints && `${joints} ${bad.length === 1 ? 'is' : 'are'} not good`, leads && (joints ? long : `T${long.slice(1)}`)].filter(Boolean).join(', and ');
    missing.push(`${text || 'There are no joints'}.`);
  }
  if (!thrifty) {
    missing.push([
      ...damaged,
      emergency.length > 0 && `You took the ${emergency.length === 1 ? 'part' : 'parts'} for ${nameList(emergency)} from the emergency drawer.`,
      over && 'You spent more than the budget.',
    ].filter(Boolean).join(' '));
  }
  return {
    stars: Number(works) + Number(allGood) + Number(thrifty),
    works, allGood, thrifty,
    jointAvg: reports.length > 0 ? Math.round((sum / reports.length) * 10) / 10 : 0,
    spentFen, missing,
  };
}
