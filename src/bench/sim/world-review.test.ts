/** Regression tests for the independent review of the simulation. The numbers are the numbers of the findings. */
import { describe, expect, it } from 'vitest';
import type { IWorld, Pt, Spot } from '../contract';
import { goodJoint, wait, waitUntil } from './bots';
import { feedPoint, feedSurface, feedTargetAt, nearestJoint, padById, spotPoint } from './geometry';
import { smdWorld, thtWorld } from './world-fixtures';

const J = 'J1.3';
interface Hand { spot?: Spot; heat: number; feed?: number; hold?: number; at?: Pt; cool?: number }
/** Heat, feed, hold, lift and wait, with fixed times. */
function hand(w: IWorld, id: string, o: Hand) {
  const at = spotPoint(w.board, id, o.spot ?? 'both', w.tip.kind);
  w.ironDown(at);
  wait(w, o.heat);
  if (o.feed) {
    w.feedAt(o.at ?? feedPoint(w.board, id, at));
    wait(w, o.feed);
    w.feedAt(null);
  }
  wait(w, o.hold ?? 0);
  w.ironUp();
  wait(w, o.cool ?? 6);
  return w.report(id);
}
const flip = (w: IWorld) => { w.nudge(null); wait(w, 15); };

describe('finding 2: pad and lead heated separately', () => {
  it('is a cold joint in both orders, on every pin', () => {
    for (const order of [['pad', 'lead'], ['lead', 'pad']] as const) for (const id of ['J1.1', J, 'J1.6']) {
      const w = thtWorld();
      hand(w, id, { spot: order[0], heat: 1.5, feed: 1, hold: 0.5, cool: 4 });
      // A longer second heating on the pad also melts the solder at the lead, and then the joint is sound.
      const s = order[1] === 'lead' ? { heat: 1.5, feed: 0.5, hold: 0.5 } : { heat: 1.3, feed: 0.5, hold: 0.2 };
      const r = hand(w, id, { spot: order[1], ...s, cool: 4 });
      const cold = order[1] === 'lead' ? 'pad' : 'lead';
      expect(r, `${order} ${id}`).toMatchObject({ defect: `cold-${cold}`, grade: 'rework', electrical: 'weak' });
      expect(w.electrical(id)).toBe('weak');
      expect(r.cause).toContain(`${cold} reached ${Math.round(cold === 'pad' ? w.joints[id].peakPadC : w.joints[id].peakLeadC)} °C`);
    }
  });

  it('flux and heat on both together repair it', () => {
    const w = thtWorld();
    hand(w, J, { spot: 'pad', heat: 1.5, feed: 0.6, hold: 0.5 });
    hand(w, J, { spot: 'lead', heat: 1.5, feed: 0.4, hold: 0.5 });
    w.applyFlux(J);
    expect(hand(w, J, { heat: 2.5 })).toMatchObject({ grade: 'good', electrical: 'ok' });
  });

  it('counts a joint again after braid has taken its solder', () => {
    const w = thtWorld();
    goodJoint(w, J);
    w.applyFlux(J);
    w.layBraid(J);
    hand(w, J, { heat: 8 });
    expect(w.joints[J].solder / w.joints[J].target).toBeLessThan(0.1);
    const r = hand(w, J, { spot: 'pad', heat: 1.3, feed: 0.5 });
    expect(w.joints[J].peakLeadC).toBeLessThan(217);
    expect(r).toMatchObject({ defect: 'cold-lead', electrical: 'weak' });
  });

  it('survives a rebuild of the world from a copy of the joint states', () => {
    const w = thtWorld();
    hand(w, J, { spot: 'pad', heat: 1.5, feed: 1, hold: 0.5 });
    hand(w, J, { spot: 'lead', heat: 1.5, feed: 0.5, hold: 0.5 });
    const next = thtWorld({ preset: { joints: { [J]: { ...w.joints[J] } } } });
    expect(next.report(J)).toEqual(w.report(J));
  });
});

describe('finding 3: wire fed to the tip', () => {
  it('during the whole contact gives a rough joint that is usable at best, and says why', () => {
    for (const make of [thtWorld, smdWorld]) for (const feed of [2, 3, 4]) {
      const w = make();
      const id = make === thtWorld ? J : 'C1.1';
      const r = hand(w, id, { heat: 1.2, feed, hold: 0.7, at: spotPoint(w.board, id, 'both', 'conical') });
      expect(r.grade, `${id} ${feed}`).not.toBe('good');
      expect(w.joints[id].grain).toBeGreaterThan(0.5);
      expect(r.cause).toContain('fed to the tip');
      expect(r.fix).toContain('not onto the tip');
    }
  });

  it('is harmless as a small amount that tins the tip', () => {
    for (const inContact of [false, true]) {
      const w = thtWorld();
      const at = spotPoint(w.board, J, 'both', 'conical');
      if (inContact) w.ironDown(at); else w.ironHover(at);
      w.feedAt(at);
      wait(w, 0.3);
      w.feedAt(null);
      expect(hand(w, J, { heat: 1.2, feed: 0.9, hold: 0.7 }).grade).toBe('good');
    }
  });
});

describe('findings 4 and 11: bridges', () => {
  /** U1.1 with so much solder that it bridges to the bare pad U1.2. */
  const bridged = () => {
    const w = smdWorld({ props: { U1: { heatLimitC: 300, heatLimitS: 12 } } });
    hand(w, 'U1.1', { heat: 1, feed: 6, hold: 0.5, cool: 10 });
    expect(w.bridges).toHaveLength(1);
    expect(w.joints['U1.2']).toMatchObject({ solder: 0, phase: 'none' });
    return w;
  };

  it('braid on either end removes the bridge before the part is damaged', () => {
    for (const id of ['U1.1', 'U1.2']) {
      const w = bridged();
      w.applyFlux(id);
      w.layBraid(id);
      w.ironDown(spotPoint(w.board, id, 'both', 'conical'));
      wait(w, 0.2);
      expect(w.bridges, 'the bridge is still solid').toHaveLength(1);
      expect(waitUntil(w, () => w.bridges.length === 0, 4.8), id).toBe(true);
      expect(w.partHeat.U1.damaged).toBe(false);
    }
  });

  it('the report names the pad to heat and a time limit', () => {
    const w = bridged();
    for (const n of [1, 2]) {
      const r = w.report(`U1.${n}`);
      expect(r.defect).toBe('bridge');
      expect(r.fix).toContain(`U1 pad ${n}`);
      expect(r.fix).toMatch(/\d seconds/);
    }
    expect(w.report('U1.2').cause).toContain('no solder of its own');
  });

  it('a new bridge takes no solder from a frozen joint', () => {
    const w = thtWorld();
    hand(w, 'D1.1', { heat: 1.2, feed: 2.7, hold: 0.5, cool: 30 });
    const before = w.joints['D1.1'].solder;
    w.ironDown(spotPoint(w.board, 'D1.2', 'both', 'conical'));
    wait(w, 1.2);
    w.feedAt(feedPoint(w.board, 'D1.2', w.iron));
    expect(waitUntil(w, () => w.bridges.length > 0, 4)).toBe(true);
    expect(w.joints['D1.1'].phase).toBe('solid');
    expect(w.joints['D1.1'].solder).toBe(before);
    expect(w.bridges[0].solder).toBeGreaterThan(0);
  });
});

describe('finding 6: repair of a disturbed joint', () => {
  const moved = () => {
    const w = thtWorld();
    hand(w, J, { heat: 1.2, feed: 1, hold: 0.7, cool: 0 });
    flip(w);
    expect(w.report(J).defect).toBe('disturbed');
    return w;
  };
  it('needs both surfaces above the liquidus together', () => {
    const w = moved();
    // The tip is no longer fresh, so the pad needs a little longer.
    const r = hand(w, J, { spot: 'pad', heat: 1.85 });
    expect(w.joints[J].peakPadC).toBeGreaterThan(217);
    expect(w.joints[J].peakLeadC).toBeLessThan(217);
    expect(r).toMatchObject({ defect: 'disturbed', grade: 'rework', electrical: 'weak' });
  });
  it('needs the settle interval', () => {
    const w = moved();
    w.applyFlux(J);
    w.ironDown(spotPoint(w.board, J, 'both', 'conical'));
    waitUntil(w, () => Math.min(w.joints[J].padC, w.joints[J].leadC) > 217, 5);
    wait(w, 0.4);
    expect(w.joints[J].disturbed).toBe(true);
    wait(w, 0.6);
    expect(w.joints[J].disturbed).toBe(false);
  });
  it('works with flux and 2.5 s of heat on both', () => {
    const w = moved();
    w.applyFlux(J);
    expect(hand(w, J, { heat: 2.5 }).grade).toBe('good');
  });
});

describe('finding 7: wire that melts in after the iron has left', () => {
  const late = (w: IWorld, id: string, s: number) => {
    const at = spotPoint(w.board, id, 'both', w.tip.kind);
    w.ironDown(at);
    wait(w, 1.2);
    w.feedAt(feedPoint(w.board, id, at));
    waitUntil(w, () => w.joints[id].solder > 0.7 * w.joints[id].target, 3);
    w.ironUp();
    wait(w, s);
    w.feedAt(null);
    wait(w, 6);
    return w.report(id);
  };
  it('0.4 s leaves a rough, usable joint on every kind of pad', () => {
    for (const [make, ids] of [[thtWorld, [J, 'D1.1', 'R1.1']], [smdWorld, ['C1.1', 'U1.2', 'Q1.1']]] as const) for (const id of ids) {
      const w = make();
      const r = late(w, id, 0.4);
      w.trim(id);
      expect(w.joints[id].grain, id).toBeGreaterThan(0.5);
      expect(r, id).toMatchObject({ grade: 'usable', defect: 'disturbed', electrical: 'ok' });
      expect(r.cause).toContain('after the iron left');
    }
  });
  it('grows with the amount, and a very small amount does no harm', () => {
    const grain = [0, 0.1, 0.2, 0.4].map((s) => {
      const w = thtWorld();
      const r = late(w, J, s);
      if (s <= 0.1) expect(r.grade).toBe('good');
      return w.joints[J].grain;
    });
    for (let i = 1; i < grain.length; i++) expect(grain[i]).toBeGreaterThan(grain[i - 1]);
  });
});

describe('finding 8: heat before the solder', () => {
  it('40 s of preheat gives a usable joint at best, with the time and advice', () => {
    const w = thtWorld();
    const r = hand(w, J, { heat: 40, feed: 1, hold: 0.7 });
    expect(w.joints[J].damage).toBeGreaterThan(0.5);
    expect(r).toMatchObject({ grade: 'usable', defect: 'burnt' });
    expect(r.score).toBeLessThan(80);
    expect(r.cause).toMatch(/42 seconds/);
    expect(r.fix).toMatch(/lower temperature/);
    expect(r.fix).not.toContain('No repair');
  });
  it('chars the residue on a bare pad', () => {
    const w = thtWorld();
    hand(w, J, { heat: 3 });
    const short = w.joints[J].burnt;
    expect(short).toBeLessThan(0.25);
    hand(w, J, { heat: 20 });
    expect(w.joints[J].burnt).toBeGreaterThan(0.45);
  });
});

describe('finding 9: the wire melts on the surface that it touches', () => {
  const edge = (w: IWorld) => { const p = padById(w.board, J); return { x: p.x, z: p.z - 0.88 }; };
  it('does not melt on a cold pad next to a hot lead', () => {
    const w = thtWorld();
    w.ironDown(spotPoint(w.board, J, 'lead', 'conical'));
    wait(w, 1.5);
    expect(w.joints[J].leadC).toBeGreaterThan(217);
    w.feedAt(edge(w));
    wait(w, 0.5);
    expect(w.feed).toMatchObject({ target: 'joint', jointId: J, melting: false });
    expect(w.joints[J].solder).toBe(0);
    const p = padById(w.board, J);
    w.feedAt({ x: p.x, z: p.z });
    wait(w, 0.1);
    expect(w.feed.target).toBe('tip');
  });
  it('melts on a hot pad and takes the heat from the pad', () => {
    const run = (feed: boolean) => {
      const w = thtWorld();
      w.ironDown(spotPoint(w.board, J, 'pad', 'conical'));
      wait(w, 1.5);
      if (feed) w.feedAt(edge(w));
      wait(w, 0.1);
      return w.joints[J];
    };
    expect(run(true).solder).toBeGreaterThan(0);
    expect(run(true).padC).toBeLessThan(run(false).padC - 0.5);
    expect(Math.abs(run(true).leadC - run(false).leadC)).toBeLessThan(0.5);
  });
  it('names pad, lead or both, and feedPoint touches both', () => {
    const w = thtWorld();
    const p = padById(w.board, J);
    const away = { ...w.iron, where: 'stand' as const };
    const on = (at: Pt) => feedTargetAt(w.board, at, away, 'conical');
    expect(on(edge(w))).toMatchObject({ jointId: J, surface: 'pad' });
    expect(on(p)).toMatchObject({ surface: 'lead' });
    for (const x of [thtWorld(), smdWorld()]) for (const pad of x.board.pads) for (const spot of ['pad', 'both', 'lead'] as const) {
      const at = feedPoint(x.board, pad.id, spotPoint(x.board, pad.id, spot, 'conical'));
      expect(feedSurface(pad, at, x.board), `${pad.id} ${spot}`).toBe('both');
    }
    const s = smdWorld();
    const c = padById(s.board, 'C1.1');
    expect(feedSurface(c, { x: c.x - 0.7, z: c.z }, s.board)).toBe('pad');
    expect(feedSurface(c, { x: c.x + 0.7, z: c.z }, s.board)).toBe('lead');
  });
});

describe('finding 12: advice for a frozen cold joint', () => {
  it('says flux first, and the advice works', () => {
    const w = thtWorld();
    const r = hand(w, 'R1.1', { spot: 'pad', heat: 1.5, feed: 1, hold: 0.7 });
    expect(r.defect).toBe('cold-lead');
    expect(r.fix).toMatch(/^Add flux, then heat the pad and the lead together until the solder flows\./);
    expect(r.fix).toContain('the pad and the lead');
    expect(r.fix).toContain('Add wire only');
    w.trim('R1.1');
    w.applyFlux('R1.1');
    expect(hand(w, 'R1.1', { heat: 2.5 }).grade).toBe('good');
  });
});

describe('finding 14: temperatures of a recorded defect', () => {
  it('stay until the solder flows again', () => {
    const w = thtWorld();
    const r = hand(w, J, { heat: 1.2, feed: 1, hold: 14, cool: 40 });
    expect(r.defect).toBe('burnt');
    expect(hand(w, J, { heat: 0, feed: 0.1 })).toEqual(r);
    const peak = w.joints[J].peakPadC;
    // The tip is no longer fresh, so this heating takes a little longer.
    hand(w, J, { heat: 2 });
    expect(w.joints[J].peakPadC).toBeLessThan(peak);
  });
});

describe('finding 15: numbers that are not finite', () => {
  it('are ignored', () => {
    const w = thtWorld();
    const state = () => JSON.stringify([w.time, w.tip, w.iron, w.feed, w.joints]);
    const before = state();
    for (const v of [NaN, Infinity, -Infinity]) for (const p of [{ x: v, z: 0 }, { x: 0, z: v }]) {
      w.ironDown(p);
      w.ironHover(p);
      w.feedAt(p);
      expect(nearestJoint(w.board, p, 1)).toBeNull();
    }
    for (const dt of [NaN, Infinity, -Infinity, -1, 0]) w.step(dt);
    expect(w.takeEvents()).toEqual([]);
    expect(state()).toBe(before);
    expect(goodJoint(w, J).grade).toBe('good');
  });
});
