/**
 * Scripted players for tests. They use only IWorld commands and step(), like a person at the bench.
 */
import { GRADE } from './grade';
import { LIQUIDUS, type IWorld, type JointReport, type Pt, type TipKind } from '../contract';
import { feedPoint, spotPoint } from './geometry';
import { TUNE } from './thermal';

export type BadKind = 'padOnly' | 'leadOnly' | 'tipFeed' | 'tooLong' | 'tooShort' | 'tooMuch';

export interface GoodOptions {
  /** Tip to use. Default: the chisel tip for a pad on a copper plane, otherwise the present tip. */
  tip?: TipKind;
  /** Solder to reach, as a fraction of the target. Default 1. */
  fill?: number;
  /** Cut the lead at the end. Default true. */
  trim?: boolean;
}

const DT = 1 / 60;

/** Let time pass. */
export function wait(world: IWorld, seconds: number): void {
  for (let t = 0; t < seconds - 1e-9; t += DT) world.step(DT);
}

/** Step until the condition is true. Returns false when maxS seconds pass first. */
export function waitUntil(world: IWorld, done: () => boolean, maxS: number): boolean {
  for (let t = 0; t < maxS; t += DT) {
    if (done()) return true;
    world.step(DT);
  }
  return done();
}

/** Wipe and tin the tip when it is dark or dry. A person looks at the tip before each joint. */
export function careForTip(world: IWorld): void {
  if (world.tip.oxide < 0.2 && world.tip.tinned > 0.6 && world.tip.blob < 0.5) return;
  world.wipe();
  world.tin();
}

const padOf = (world: IWorld, id: string) => {
  const pad = world.board.pads.find((p) => p.id === id);
  if (!pad) throw new Error(`Unknown joint: ${id}`);
  return pad;
};

function chooseTip(world: IWorld, id: string, tip?: TipKind): void {
  if (tip) world.setTip(tip);
  else if (padOf(world, id).plane) world.setTip('chisel');
}

/** True for a surface-mount pad with a neighbour at 1.27 mm pitch or less. */
function hasCloseNeighbour(world: IWorld, id: string): boolean {
  const pad = padOf(world, id);
  return pad.kind !== 'tht' && world.board.pads.some((p) => p !== pad && p.kind !== 'tht' && Math.hypot(p.x - pad.x, p.z - pad.z) <= TUNE.finePitch);
}

/** Wait until the tip is near its set point, as a careful player does. */
const tipReady = (world: IWorld) => waitUntil(world, () => world.tip.tempC > world.tip.setC - 10, 60);

function feedTo(world: IWorld, id: string, at: Pt, fill: number, maxS: number): void {
  const j = world.joints[id];
  world.feedAt(at);
  waitUntil(world, () => j.solder >= j.target * fill, maxS);
  world.feedAt(null);
}

function finish(world: IWorld, id: string, trim: boolean): JointReport {
  world.feedAt(null);
  world.ironUp();
  waitUntil(world, () => world.joints[id].phase !== 'liquid', 20);
  wait(world, 0.2);
  if (trim) world.trim(id);
  return world.report(id);
}

const bridgesOf = (world: IWorld, id: string) => world.bridges.filter((b) => b.a === id || b.b === id);

/** Draw solder off with braid until the bridge is gone and no more than `fill` of the target remains. */
export function wickJoint(world: IWorld, jointId: string, fill = 0.9): void {
  const j = world.joints[jointId];
  chooseTip(world, jointId);
  careForTip(world);
  tipReady(world);
  world.applyFlux(jointId);
  world.layBraid(jointId);
  world.ironDown(spotPoint(world.board, jointId, 'both', world.tip.kind));
  waitUntil(world, () => bridgesOf(world, jointId).length === 0 && j.solder <= j.target * fill, 8);
  world.ironUp();
  world.layBraid(null);
  waitUntil(world, () => j.phase !== 'liquid', 20);
}

/** Make one good joint, or repair one that already has solder. */
export function goodJoint(world: IWorld, jointId: string, opts: GoodOptions = {}): JointReport {
  const { fill = 1, trim = true } = opts;
  const j = world.joints[jointId];
  const melt = LIQUIDUS[world.alloy];
  chooseTip(world, jointId, opts.tip);
  if (bridgesOf(world, jointId).length || j.solder > j.target * 1.4) wickJoint(world, jointId);
  careForTip(world);
  tipReady(world);
  // Old solder needs new flux. Close pads need it so that the solder does not join them.
  if (j.solder > 0 || hasCloseNeighbour(world, jointId)) world.applyFlux(jointId);
  const at = spotPoint(world.board, jointId, 'both', world.tip.kind);
  world.ironDown(at);
  const hot = () => j.padC > melt + 8 && (!j.hasLead || j.leadC > melt + 8);
  if (!waitUntil(world, hot, 6)) return finish(world, jointId, trim);
  if (j.solder < j.target * fill) feedTo(world, jointId, feedPoint(world.board, jointId, at), fill, 6);
  waitUntil(world, () => j.wetPad > 0.93 && (!j.hasLead || j.wetLead > 0.93) && j.burnt < 0.2 && !j.disturbed && j.grain < 0.25, 2.5);
  return finish(world, jointId, trim);
}

/** Make one joint with a typical beginner error. */
export function badJoint(world: IWorld, jointId: string, kind: BadKind): JointReport {
  const j = world.joints[jointId];
  const melt = LIQUIDUS[world.alloy];
  chooseTip(world, jointId);
  careForTip(world);
  tipReady(world);
  const rest = (spot: 'pad' | 'both' | 'lead') => {
    const at = spotPoint(world.board, jointId, spot, world.tip.kind);
    world.ironDown(at);
    return at;
  };
  const hot = () => Math.max(j.padC, j.leadC) > melt + 8;
  const far = (at: Pt) => feedPoint(world.board, jointId, at);

  if (kind === 'tipFeed') {
    const at = spotPoint(world.board, jointId, 'both', world.tip.kind);
    world.ironHover(at);
    world.feedAt(at);
    waitUntil(world, () => world.tip.blob >= j.target, 6);
    world.feedAt(null);
    wait(world, 1);
    world.ironDown(at);
    wait(world, 2.5);
    return finish(world, jointId, true);
  }
  const at = rest(kind === 'padOnly' ? 'pad' : kind === 'leadOnly' ? 'lead' : 'both');
  waitUntil(world, hot, 6);
  const fill = kind === 'tooShort' ? 0.4 : kind === 'tooMuch' ? 2.8 : 1;
  feedTo(world, jointId, far(at), fill, 10);
  if (kind === 'tooLong') {
    waitUntil(world, () => j.burnt > 0.55 || j.lifted, 40);
  } else {
    wait(world, 0.7);
  }
  return finish(world, jointId, true);
}

/** Make every joint with a lead good. Keeps the tip clean and tinned between joints. */
export function solderAll(world: IWorld): JointReport[] {
  const setC = world.tip.setC;
  const out: JointReport[] = [];
  for (const pad of world.board.pads) {
    if (!world.joints[pad.id].hasLead) continue;
    let report = world.report(pad.id);
    for (let attempt = 0; attempt < 3 && report.grade !== 'good'; attempt++) {
      // More heat cannot repair the bond of a pad.
      if (world.joints[pad.id].damage > GRADE.damage) break;
      world.wipe();
      world.tin();
      world.setTip(pad.plane ? 'chisel' : 'conical');
      report = goodJoint(world, pad.id);
    }
    world.trim(pad.id);
    out.push(report);
  }
  world.setTemp(setC);
  world.wipe();
  world.tin();
  world.ironHome();
  // A later joint can change an earlier one, so read the final state.
  return out.map((r) => world.report(r.id));
}
