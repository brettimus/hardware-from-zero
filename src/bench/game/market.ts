/** Shop logic. Pure functions only: the session keeps the wallet and the inventory. */
import type { Action, PartType, ProjectDef, SlotDef, StallDef } from '../contract';
import { getPart } from '../data/parts';

/** True when the part can physically go into the slot: same package and same number of pins. */
export function fits(part: PartType, slot: SlotDef): boolean {
  return part.package === slot.package && part.pins === slot.pins;
}

/** Price of `qty` pieces. It does not apply the minimum quantity, so refunds and single pieces work. */
export function priceFen(partId: string, qty: number): number {
  return getPart(partId).priceFen * Math.max(0, Math.floor(qty));
}

export function canAfford(walletFen: number, partId: string, qty: number): boolean {
  return priceFen(partId, qty) <= walletFen;
}

/** Slots that the player must shop for: not supplied with the kit and not already on the board. */
export function needList(project: ProjectDef): SlotDef[] {
  if (!project.shop) return [];
  const onBoard = new Set(project.preset?.placed.map((p) => p.ref));
  return project.board.slots.filter((s) => !s.given && !onBoard.has(s.ref));
}

/** The correct part for a slot, from the emergency drawer. */
export function emergencyPart(project: ProjectDef, ref: string): string {
  const slot = project.board.slots.find((s) => s.ref === ref);
  if (!slot) throw new Error(`Unknown slot: ${ref}`);
  return slot.answer;
}

export function stallsFor(project: ProjectDef): StallDef[] {
  return project.shop?.stalls ?? [];
}

export interface BagMatch {
  /** Slot ref to the bought part that most likely belongs there. */
  lines: Record<string, string>;
  /** Bought parts that no line uses. */
  extra: string[];
}

/**
 * Match bought parts to the lines of the parts list, so that the shop can tick a line.
 * The match shows what the player probably meant. It does not check that the part is correct:
 * a part of the right kind and shape with a nearby value also fills a line.
 * Lines with the same answer (for example two equal pull-up resistors) share one part type.
 */
export function matchBag(project: ProjectDef, owned: Record<string, number>): BagMatch {
  const groups = new Map<string, SlotDef[]>();
  for (const s of needList(project)) groups.set(s.answer, [...(groups.get(s.answer) ?? []), s]);

  const pairs: { partId: string; answer: string; cost: number }[] = [];
  const have = Object.keys(owned).filter((id) => owned[id] > 0);
  for (const partId of have) {
    const part = getPart(partId);
    for (const [answer, slots] of groups) {
      const want = getPart(answer);
      if (!fits(part, slots[0]) || part.kind !== want.kind) continue;
      const ratio = part.value && want.value ? Math.abs(Math.log10(part.value / want.value)) : 0;
      // More than 30 times too large or too small: the player bought it for another reason.
      if (ratio > Math.log10(30)) continue;
      pairs.push({ partId, answer, cost: partId === answer ? -1 : ratio });
    }
  }
  pairs.sort((a, b) => a.cost - b.cost);

  const lines: Record<string, string> = {};
  const used = new Set<string>();
  for (const { partId, answer } of pairs) {
    if (used.has(partId)) continue;
    const open = groups.get(answer)!.filter((s) => !lines[s.ref]);
    if (!open.length) continue;
    for (const s of open.slice(0, owned[partId])) lines[s.ref] = partId;
    used.add(partId);
  }
  return { lines, extra: have.filter((id) => !used.has(id)) };
}

/**
 * The action that takes one correct part from the emergency drawer.
 * Quantity 0 marks an emergency part, because a stall never sells 0 pieces: the session adds one piece,
 * takes no money and removes the third star.
 */
export function emergencyAction(project: ProjectDef, ref: string): Action {
  return { type: 'buy', partId: emergencyPart(project, ref), qty: 0 };
}
