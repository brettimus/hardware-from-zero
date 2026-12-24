/** Rules of playtest round 3: tip care (D11), heat of parts (D10, D12), pads that arrive soldered (D13), braid (D14). */
import { describe, expect, it } from 'vitest';
import type { IWorld, SimEvent, WorldInit } from '../contract';
import { getPart } from '../data/parts';
import { getProject, PROJECTS } from '../projects/index';
import { careForTip, goodJoint, solderAll, wait, waitUntil } from './bots';
import { feedPoint, spotPoint } from './geometry';
import { createWorld } from './world';
import { testInit, thtBoard, thtWorld } from './world-fixtures';

function projectWorld(id: string, init: Partial<WorldInit> = {}): IWorld {
  const { board, alloy } = getProject(id)!;
  const parts = board.slots.map((s) => ({ placed: { ref: s.ref, partId: s.answer, flipped: false }, type: getPart(s.answer) }));
  return createWorld({ board, alloy, seed: 5, parts, ...init });
}
const rest = (w: IWorld, id: string) => { const at = spotPoint(w.board, id, 'both', w.tip.kind); w.ironDown(at); return at; };
/** Heat, feed, wait, lift, pause, with fixed times. */
function timed(w: IWorld, id: string, [heat, feed, hold, pause]: number[]): void {
  const at = rest(w, id);
  wait(w, heat);
  w.feedAt(feedPoint(w.board, id, at));
  wait(w, feed);
  w.feedAt(null);
  wait(w, hold);
  w.ironUp();
  wait(w, pause);
}
const SLOW = [3, 1, 1.5, 2];
const only = (w: IWorld, ...types: SimEvent['type'][]) => w.takeEvents().filter((e) => types.includes(e.type));
const heatEvents = (w: IWorld) => only(w, 'part-hot', 'part-damaged', 'pad-hot', 'pad-lifted');

describe('tip care', () => {
  const timeToMelt = (w: IWorld, id: string) => {
    const t = w.time;
    rest(w, id);
    waitUntil(w, () => Math.min(w.joints[id].padC, w.joints[id].leadC) > 217, 8);
    return w.time - t;
  };
  /** Joints with no care: the oxide after each, and the time to melt. */
  const work = (setC: number, n: number) => {
    const w = thtWorld();
    w.setTemp(setC);
    wait(w, 5);
    const ids = w.board.pads.filter((p) => !p.plane).map((p) => p.id);
    const start = w.time;
    const melt: number[] = [];
    for (let i = 0; i < n; i++) {
      const id = ids[i % ids.length];
      w.resetJoint(id);
      melt.push(timeToMelt(w, id));
      w.feedAt(feedPoint(w.board, id, w.iron));
      wait(w, 1);
      w.feedAt(null);
      wait(w, 0.7);
      w.ironUp();
      wait(w, 6);
    }
    return { w, melt, seconds: w.time - start };
  };

  it('at 350 °C a tip with no care is dark and clearly slower after about 8 joints', () => {
    const { w, melt, seconds } = work(350, 9);
    expect(seconds).toBeGreaterThan(60);
    expect(seconds).toBeLessThan(95);
    expect(w.tip.oxide).toBeGreaterThan(0.4);
    expect(melt[1]).toBeLessThan(1.2 * melt[0]);
    expect(melt[8]).toBeGreaterThan(2 * melt[0]);
  });
  it('is faster at 400 °C and slower in the stand', () => {
    expect(work(400, 4).w.tip.oxide).toBeGreaterThan(1.7 * work(350, 4).w.tip.oxide);
    const stand = thtWorld();
    const air = thtWorld();
    air.ironHover({ x: 0, z: 5 });
    wait(stand, 60);
    wait(air, 60);
    expect(stand.tip.oxide).toBeGreaterThan(0.03);
    expect(air.tip.oxide).toBeGreaterThan(3 * stand.tip.oxide);
  });
  it('wipe, then tin restores even a black tip', () => {
    const w = thtWorld();
    Object.assign(w.tip, { oxide: 0.95, tinned: 0 });
    w.wipe();
    w.tin();
    expect(w.tip.oxide).toBeLessThan(0.05);
    expect(w.tip.tinned).toBe(1);
  });
  it('a project can start with a dark, dry tip: no melt, a report that names the tip, and a good joint after care', () => {
    const w = createWorld({ ...testInit(thtBoard()), tip: { oxide: 0.8, tinned: 0 }, help: { tools: ['solder'], freeRetry: true } });
    expect(w.tip).toMatchObject({ oxide: 0.8, tinned: 0 });
    timed(w, 'J1.3', [8, 1, 0, 3]);
    expect(w.joints['J1.3'].solder).toBe(0);
    expect(w.report('J1.3').cause).toMatch(/^The tip was dark with oxide, so it passed little heat\. The pad reached \d+ °C\. This solder melts at 217 °C\.$/);
    w.wipe();
    w.tin();
    timed(w, 'J1.3', [1.2, 1, 0.7, 4]);
    expect(w.report('J1.3').grade).toBe('good');
    w.setTip('chisel');
    expect(w.tip.oxide).toBe(0.8);
  });
  it('a bot cares for the tip before a joint', () => {
    const w = createWorld({ ...testInit(thtBoard()), tip: { oxide: 0.9, tinned: 0 } });
    expect(goodJoint(w, 'J1.1').grade).toBe('good');
    expect(w.tip.oxide).toBeLessThan(0.2);
  });
});

describe('heat of parts', () => {
  it.each(PROJECTS.map((p) => p.id))('%s: the careful bot and a slow player damage nothing and get no warning', (id) => {
    const bot = projectWorld(id);
    expect(solderAll(bot).filter((r) => r.grade !== 'good')).toEqual([]);
    expect(heatEvents(bot)).toEqual([]);
    const slow = projectWorld(id);
    for (const pad of slow.board.pads) {
      if (!slow.joints[pad.id].hasLead) continue;
      slow.setTip(pad.plane ? 'chisel' : 'conical');
      careForTip(slow);
      timed(slow, pad.id, SLOW);
    }
    expect(heatEvents(slow)).toEqual([]);
  });

  const hold = (setC: number) => {
    const w = projectWorld('ring');
    w.setTemp(setC);
    wait(w, 8);
    careForTip(w);
    wait(w, 2);
    const t = w.time;
    rest(w, 'M1.4');
    const at: Record<string, number> = {};
    waitUntil(w, () => {
      for (const e of heatEvents(w)) at[e.type] = w.time - t;
      return w.partHeat.M1.damaged;
    }, 20);
    return at;
  };
  it('a long hold on one pad of the radio module warns first, and then damages it', () => {
    const normal = hold(350);
    expect(normal['part-hot']).toBeGreaterThan(5.5);
    expect(normal['part-damaged']).toBeGreaterThan(8);
    expect(normal['part-damaged']).toBeLessThan(11);
    const hot = hold(450);
    expect(hot['part-hot']).toBeLessThan(hot['part-damaged'] - 0.5);
    expect(hot['part-damaged']).toBeGreaterThan(2.5);
    expect(hot['part-damaged']).toBeLessThan(4.5);
  });
  it('many slow pads with no pause at 400 °C damage the module', () => {
    const w = projectWorld('ring');
    w.setTemp(400);
    wait(w, 8);
    for (let i = 1; i <= 16; i++) { careForTip(w); timed(w, `M1.${i}`, [3, 1, 0.5, 0]); }
    expect(w.partHeat.M1.damaged).toBe(true);
  });
  it('part-hot comes once, and again only after the part cooled', () => {
    const w = projectWorld('ring');
    const heat = () => { careForTip(w); rest(w, 'M1.4'); waitUntil(w, () => w.partHeat.M1.frac! > 0.62, 20); w.ironUp(); return only(w, 'part-hot').length; };
    expect(heat()).toBe(1);
    expect(heat()).toBe(0);
    wait(w, 20);
    expect(w.partHeat.M1.frac).toBeLessThan(0.4);
    expect(heat()).toBe(1);
    expect(w.partHeat.M1.damaged).toBe(false);
  });
  it('a dose that the session sets is kept or cleared', () => {
    const w = projectWorld('ring');
    w.partHeat.M1.dose = 6;
    w.step(0.1);
    expect(w.partHeat.M1.frac).toBeGreaterThan(0.45);
    Object.assign(w.partHeat.M1, { dose: 0, damaged: false });
    w.step(0.1);
    expect(w.partHeat.M1).toMatchObject({ dose: 0, frac: 0 });
  });
});

describe('a pad that arrives soldered', () => {
  const repair = () => projectWorld('repair', { preset: getProject('repair')!.preset });
  const cycles = (w: IWorld, id: string, setC: number) => {
    w.setTemp(setC);
    wait(w, 8);
    let n = 0;
    while (!w.joints[id].lifted && n < 30) {
      careForTip(w);
      w.applyFlux(id);
      rest(w, id);
      wait(w, 3);
      w.ironUp();
      wait(w, 8);
      n++;
    }
    return n;
  };
  it('lifts after 6 to 8 heatings of 3 s at 350 °C and 3 to 4 at 400 °C, and counts them', () => {
    for (const id of ['C2.1', 'R2.1', 'BT1.1']) {
      const w = repair();
      const n = cycles(w, id, 350);
      expect(n, id).toBeGreaterThanOrEqual(6);
      expect(n, id).toBeLessThanOrEqual(8);
      expect(w.joints[id].reheats).toBe(n);
      expect(only(w, 'pad-hot')).toHaveLength(1);
      const hot = cycles(repair(), id, 400);
      expect(hot, id).toBeGreaterThanOrEqual(3);
      expect(hot, id).toBeLessThanOrEqual(4);
    }
  });
  it('a joint that the player made has no such count, also after a rebuild of the world', () => {
    const w = thtWorld();
    goodJoint(w, 'J1.1');
    const next = thtWorld({ preset: { joints: { 'J1.1': { ...w.joints['J1.1'] } } } });
    goodJoint(next, 'J1.1');
    rest(next, 'J1.1');
    wait(next, 3);
    expect(next.joints['J1.1'].reheats).toBe(0);
    const r = repair();
    rest(r, 'R2.1');
    wait(r, 3);
    r.ironUp();
    wait(r, 8);
    const copy = projectWorld('repair', { preset: { joints: { 'R2.1': { ...r.joints['R2.1'] } } } });
    rest(copy, 'R2.1');
    wait(copy, 3);
    expect(copy.joints['R2.1'].reheats).toBe(2);
  });
  it.each([['with fresh flux one use', true, 1], ['with no flux two uses', false, 2]] as const)('braid for 3 s: %s takes every joint below 20%% (R2)', (_, flux, uses) => {
    for (const pad of getProject('repair')!.board.pads) {
      const w = repair();
      if (w.bridges.some((b) => b.a === pad.id || b.b === pad.id)) continue; // The first use takes the bridge only.
      for (let i = 0; i < uses; i++) {
        careForTip(w);
        if (flux) w.applyFlux(pad.id);
        else if (i > 0) expect(w.joints[pad.id].solder / w.joints[pad.id].target, pad.id).toBeGreaterThan(0.2);
        w.layBraid(pad.id);
        rest(w, pad.id);
        wait(w, 3);
        w.ironUp();
        wait(w, 6);
      }
      expect(w.joints[pad.id].solder / w.joints[pad.id].target, pad.id).toBeLessThan(0.2);
      expect(w.joints[pad.id].damage, pad.id).toBeLessThan(0.5);
    }
  });
});
