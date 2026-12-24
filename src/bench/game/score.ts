/** The project score: three separate goals, one star each. Speed is never scored. */
import type { JointReport, Score } from '../contract';

export interface ScoreInput {
  /** The board worked in the last power-on (and in the tap test, when the player did one). */
  works: boolean;
  reports: readonly JointReport[];
  spentFen: number;
  /** Null when all parts are supplied. */
  budgetFen: number | null;
  /** The player took a part from the emergency drawer. */
  emergency: boolean;
  /** The player damaged a part with heat. */
  damaged: boolean;
}

export function computeScore({ works, reports, spentFen, budgetFen, emergency, damaged }: ScoreInput): Score {
  const allGood = reports.length > 0 && reports.every((r) => r.grade === 'good');
  const thrifty = !emergency && !damaged && (budgetFen === null || spentFen <= budgetFen);
  const sum = reports.reduce((n, r) => n + r.score, 0);
  return {
    stars: Number(works) + Number(allGood) + Number(thrifty),
    works, allGood, thrifty,
    jointAvg: reports.length > 0 ? Math.round((sum / reports.length) * 10) / 10 : 0,
    spentFen,
  };
}
