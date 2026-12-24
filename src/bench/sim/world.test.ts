import { describe, expect, it } from 'vitest';
import type { IWorld, JointState, Spot, TipKind } from '../contract';
import { badJoint, careForTip, goodJoint, solderAll, wait, waitUntil, wickJoint, type BadKind } from './bots';
import { feedPoint, spotPoint } from './geometry';
import { createRng } from './rng';
import { smdWorld, thtWorld } from './world-fixtures';

const down = (w: IWorld, id: string, spot: Spot = 'both') => {
  const at = spotPoint(w.board, id, spot, w.tip.kind);
  w.ironDown(at);
  return at;
};
const feed = (w: IWorld, id: string, seconds: number) => {
  w.feedAt(feedPoint(w.board, id, w.iron));
  wait(w, seconds);
  w.feedAt(null);
};
const both = (j: JointState) => Math.min(j.padC, j.leadC);
/** Time until pad and lead pass the liquidus. Infinity after `max` seconds. */
const timeToMelt = (w: IWorld, id: string, max = 10) => {
  const t0 = w.time;
  down(w, id);
  return waitUntil(w, () => both(w.joints[id]) > 217, max) ? w.time - t0 : Infinity;
};
/** Time from now until the joint is solid. */
const freezeTime = (w: IWorld, id: string) => {
  const t0 = w.time;
  waitUntil(w, () => w.joints[id].phase !== 'liquid', 20);
  return w.time - t0;
};
const types = (w: IWorld) => w.takeEvents().map((e) => e.type);
/** A person with fixed timing: heat, feed, hold, lift. */
const byHand = (w: IWorld, id: string, heat: number, feedS: number, hold: number) => {
  down(w, id);
  wait(w, heat);
  feed(w, id, feedS);
  wait(w, hold);
  w.ironUp();
};
const solid = (o: Partial<JointState> = {}): Partial<JointState> => ({ solder: 1.4, wetPad: 0.95, wetLead: 0.95, ...o });

describe('a good joint', () => {
  it('melts in 0.6 to 1.6 s with a clean tinned conical tip at 350 °C', () => {
    const t = timeToMelt(thtWorld(), 'J1.3');
    expect(t).toBeGreaterThan(0.6);
    expect(t).toBeLessThan(1.6);
  });

  it('results from 1.2 s of heat, 1 s of feed and a short hold', () => {
    const w = thtWorld();
    byHand(w, 'J1.3', 1.2, 1, 0.7);
    const j = w.joints['J1.3'];
    expect(j.phase).toBe('liquid');
    const t = freezeTime(w, 'J1.3');
    expect(t).toBeGreaterThan(1);
    expect(t).toBeLessThan(3);
    expect(j.wetPad).toBeGreaterThan(0.9);
    expect(j.wetLead).toBeGreaterThan(0.9);
    expect(j.grain).toBeLessThan(0.1);
    expect(w.report('J1.3')).toMatchObject({ grade: 'good', defect: null, electrical: 'ok' });
  });

  it('tolerates normal human timing', () => {
    for (const heat of [1, 2, 3]) for (const hold of [0.5, 1, 2]) for (const feedS of [0.75, 1.1, 1.4]) {
      const w = thtWorld();
      byHand(w, 'J1.3', heat, feedS, hold);
      freezeTime(w, 'J1.3');
      expect(w.report('J1.3').grade, `${heat} ${feedS} ${hold}`).toBe('good');
    }
  });

  it('sends its events in order', () => {
    const w = thtWorld();
    goodJoint(w, 'J1.3');
    expect(types(w)).toEqual(['contact', 'melt-start', 'flow', 'melt-stop', 'lift', 'freeze']);
  });

  it('is also possible with the leaded alloy, which melts sooner', () => {
    const w = thtWorld({ alloy: 'sn63' });
    down(w, 'J1.3');
    waitUntil(w, () => both(w.joints['J1.3']) > 183, 5);
    expect(w.time).toBeLessThan(timeToMelt(thtWorld(), 'J1.3'));
    w.ironUp();
    expect(goodJoint(w, 'J1.3').grade).toBe('good');
  });
});

describe('heat on one side only', () => {
  it('tip on the pad only gives a cold lead', () => {
    for (const alloy of ['sac305', 'sn63'] as const) {
      const w = thtWorld({ alloy });
      const r = badJoint(w, 'J1.3', 'padOnly');
      expect(w.joints['J1.3'].wetLead).toBeLessThan(0.3);
      expect(r).toMatchObject({ defect: 'cold-lead', grade: 'rework', electrical: 'open' });
      expect(r.cause).toBe(`The lead reached ${Math.round(w.joints['J1.3'].peakLeadC)} °C. This solder melts at ${alloy === 'sn63' ? 183 : 217} °C.`);
    }
  });

  it('a longer hold on the pad does not help', () => {
    const w = thtWorld();
    down(w, 'J1.3', 'pad');
    wait(w, 1.5);
    feed(w, 'J1.3', 1);
    wait(w, 8);
    expect(w.joints['J1.3'].leadC).toBeLessThan(200);
  });

  it('tip on the lead only gives a cold pad', () => {
    expect(badJoint(thtWorld(), 'J1.3', 'leadOnly')).toMatchObject({ defect: 'cold-pad', grade: 'rework', electrical: 'open' });
  });

  it('wire on the cold lead does not melt while only the pad is hot', () => {
    const w = thtWorld();
    down(w, 'J1.3', 'pad');
    wait(w, 1.5);
    w.feedAt(w.board.pads.find((p) => p.id === 'J1.3')!);
    wait(w, 0.5);
    expect(w.feed).toMatchObject({ target: 'joint', jointId: 'J1.3', melting: false });
    expect(w.joints['J1.3'].solder).toBe(0);
  });
});

describe('solder on the tip', () => {
  it('stays on the tip, loses its flux in about one second, and transfers about 30%', () => {
    const w = thtWorld();
    const at = spotPoint(w.board, 'J1.3', 'both', 'conical');
    w.ironHover(at);
    w.feedAt(at);
    wait(w, 1);
    w.feedAt(null);
    const blob = w.tip.blob;
    expect(blob).toBeGreaterThan(1);
    expect(types(w)).toContain('tip-blob');
    wait(w, 1);
    expect(w.tip.blobFlux).toBeLessThan(0.1);
    w.ironDown(at);
    wait(w, 2.5);
    const j = w.joints['J1.3'];
    expect(j.solder / blob).toBeCloseTo(0.3, 2);
    expect(w.tip.blob / blob).toBeCloseTo(0.7, 2);
    w.ironUp();
    freezeTime(w, 'J1.3');
    expect(Math.max(j.wetPad, j.wetLead)).toBeLessThan(0.3);
    expect(j.grain).toBeGreaterThan(0.6);
    expect(w.report('J1.3').grade).toBe('rework');
  });

  it('gives the tipFeed bot a poor joint and advice about flux', () => {
    const r = badJoint(thtWorld(), 'J1.3', 'tipFeed');
    expect(r.grade).toBe('rework');
    expect(r.fix).toContain('not onto the tip');
  });
});

describe('the wire', () => {
  it('does not melt on a cold joint, and says so once', () => {
    const w = thtWorld();
    feed(w, 'J1.3', 1);
    expect(w.feed.usedMm).toBe(0);
    expect(types(w)).toEqual(['wire-cold']);
  });

  it('is counted while it melts', () => {
    const w = thtWorld();
    goodJoint(w, 'J1.3');
    expect(w.feed.usedMm).toBeCloseTo(w.joints['J1.3'].solder / 0.503, 3);
  });
});

describe('tip condition', () => {
  it('an oxidised tip does not melt solder in 6 s', () => {
    const w = thtWorld();
    w.tip.oxide = 0.9;
    down(w, 'J1.3');
    wait(w, 6);
    expect(Math.max(w.joints['J1.3'].padC, w.joints['J1.3'].leadC)).toBeLessThan(217);
  });

  it('a dry tip is much slower than a tinned tip', () => {
    const w = thtWorld();
    w.tip.tinned = 0;
    expect(timeToMelt(w, 'J1.3')).toBeGreaterThan(2 * timeToMelt(thtWorld(), 'J1.3'));
  });

  it('oxide grows faster on a dry tip and above 400 °C', () => {
    const grow = (tinned: number, c: number) => {
      const w = thtWorld();
      w.setTemp(c);
      wait(w, 10);
      w.tip.oxide = 0;
      w.tip.tinned = tinned;
      wait(w, 20);
      return w.tip.oxide;
    };
    expect(grow(0, 350)).toBeGreaterThan(4 * grow(1, 350));
    expect(grow(0, 450)).toBeGreaterThan(3 * grow(0, 350));
  });

  it('wipe removes the drop and loose oxide, and tin restores the film', () => {
    const w = thtWorld();
    Object.assign(w.tip, { oxide: 0.6, tinned: 0.5, blob: 2 });
    w.wipe();
    expect(w.tip.blob).toBe(0);
    expect(w.tip.oxide).toBeLessThan(0.25);
    expect(w.tip.tinned).toBeLessThan(0.2);
    w.tin();
    expect(w.tip.tinned).toBeGreaterThan(0.9);
    expect(w.feed.usedMm).toBeGreaterThan(0);
  });

  it('tin does little on a black tip that was not wiped, and nothing on a cold tip', () => {
    const w = thtWorld();
    Object.assign(w.tip, { oxide: 0.95, tinned: 0 });
    w.tin();
    expect(w.tip.tinned).toBeLessThan(0.5);
    const cold = thtWorld();
    Object.assign(cold.tip, { tempC: 100, tinned: 0 });
    cold.tin();
    expect(cold.tip.tinned).toBe(0);
  });

  it('solder left on the tip protects it in the stand', () => {
    const bare = thtWorld();
    const kept = thtWorld();
    bare.tip.tinned = kept.tip.tinned = 0;
    kept.tip.blob = 1;
    wait(bare, 120);
    wait(kept, 120);
    expect(kept.tip.oxide).toBeLessThan(bare.tip.oxide / 3);
  });

  it('the tip temperature sags under load and recovers', () => {
    const w = thtWorld();
    down(w, 'J1.3');
    let min = 999;
    for (let i = 0; i < 120; i++) { w.step(1 / 60); min = Math.min(min, w.tip.tempC); }
    expect(min).toBeLessThan(342);
    w.ironUp();
    wait(w, 6);
    expect(w.tip.tempC).toBeGreaterThan(348);
  });

  it('each tip keeps its own oxide', () => {
    const w = thtWorld();
    w.tip.oxide = 0.7;
    w.setTip('chisel');
    expect(w.tip).toMatchObject({ kind: 'chisel', oxide: 0, blob: 0 });
    w.setTip('conical');
    expect(w.tip.oxide).toBe(0.7);
  });
});

describe('too much heat', () => {
  it('450 °C burns the flux after 5 s of contact and then lifts the pad', () => {
    const w = thtWorld();
    w.setTemp(450);
    wait(w, 10);
    const t0 = w.time;
    down(w, 'J1.3');
    wait(w, 0.8);
    feed(w, 'J1.3', 1);
    const at: Record<string, number> = {};
    waitUntil(w, () => {
      for (const e of w.takeEvents()) at[e.type] = w.time - t0;
      return w.joints['J1.3'].lifted;
    }, 20);
    expect(at['flux-burnt']).toBeGreaterThan(4);
    expect(at['flux-burnt']).toBeLessThan(7);
    expect(at['pad-lifted']).toBeGreaterThan(Math.max(5, at['flux-burnt']));
    expect(at['pad-lifted']).toBeLessThan(10);
    w.ironUp();
    freezeTime(w, 'J1.3');
    expect(w.report('J1.3')).toMatchObject({ defect: 'lifted-pad', grade: 'rework', electrical: 'weak' });
  });

  it('a long hold at 350 °C burns the flux', () => {
    expect(badJoint(thtWorld(), 'J1.3', 'tooLong').defect).toBe('burnt');
  });

  it('damage adds up over repeated heating', () => {
    const w = thtWorld();
    w.setTemp(420);
    wait(w, 10);
    let last = 0;
    for (let i = 0; i < 3; i++) {
      careForTip(w);
      down(w, 'J1.3');
      wait(w, 3);
      w.ironUp();
      wait(w, 10);
      expect(w.joints['J1.3'].damage).toBeGreaterThan(last + 0.03);
      last = w.joints['J1.3'].damage;
    }
  });

  it('an LED survives two good joints, and not a long hold on one lead', () => {
    const w = thtWorld();
    goodJoint(w, 'D1.1');
    goodJoint(w, 'D1.2');
    expect(w.partHeat.D1.damaged).toBe(false);
    expect(w.reports().filter((r) => r.id.startsWith('D1')).map((r) => r.grade)).toEqual(['good', 'good']);

    const hot = thtWorld();
    hot.setTemp(380);
    wait(hot, 5);
    down(hot, 'D1.1');
    wait(hot, 10);
    expect(hot.partHeat.D1.damaged).toBe(true);
    expect(hot.partHeat.D1.dose).toBeGreaterThan(3);
    expect(types(hot)).toContain('part-damaged');
    expect(hot.report('D1.1').defects).toContain('part-damaged');
  });

  it('a part recovers between short heatings', () => {
    const w = thtWorld({ props: { D1: { heatLimitC: 250, heatLimitS: 12 } } });
    down(w, 'D1.1');
    wait(w, 3);
    w.ironUp();
    const dose = w.partHeat.D1.dose;
    expect(dose).toBeGreaterThan(1);
    wait(w, 20);
    expect(w.partHeat.D1.dose).toBeLessThan(dose / 2);
  });
});

describe('a pad on a ground plane', () => {
  const run = (kind: TipKind, seconds: number) => {
    const w = thtWorld();
    w.setTip(kind);
    let min = 999;
    down(w, 'R1.2');
    waitUntil(w, () => { min = Math.min(min, w.tip.tempC); return false; }, seconds);
    return { pad: w.joints['R1.2'].padC, min };
  };
  it('stays below the liquidus for 4 s with the conical tip, and the tip sags', () => {
    const r = run('conical', 4);
    expect(r.pad).toBeLessThan(217);
    expect(r.min).toBeLessThan(340);
  });
  it('passes the liquidus within 3 s with the chisel tip', () => {
    expect(run('chisel', 3).pad).toBeGreaterThan(217);
    expect(goodJoint(thtWorld(), 'R1.2').grade).toBe('good');
  });
  it('gives a cold pad with the conical tip', () => {
    const w = thtWorld();
    byHand(w, 'R1.2', 3, 1, 1);
    freezeTime(w, 'R1.2');
    const r = w.report('R1.2');
    expect(r.defect).toBe('cold-pad');
    expect(r.fix).toContain('chisel');
  });
});

describe('solder amount and bridges', () => {
  it('a short feed gives a starved joint', () => {
    const w = thtWorld();
    byHand(w, 'J1.3', 1.2, 0.35, 0.8);
    freezeTime(w, 'J1.3');
    expect(w.report('J1.3').defect).toBe('starved');
    expect(badJoint(thtWorld(), 'J1.3', 'tooShort').defect).toBe('starved');
  });

  it('a very long feed gives excess', () => {
    expect(badJoint(thtWorld(), 'J1.3', 'tooMuch').defect).toBe('excess');
  });

  it('two excess neighbours bridge at 2.54 mm pitch', () => {
    const w = thtWorld();
    badJoint(w, 'J1.3', 'tooMuch');
    expect(w.bridges).toHaveLength(0);
    badJoint(w, 'J1.4', 'tooMuch');
    expect(w.bridges).toHaveLength(1);
    expect(types(w)).toContain('bridge');
    expect(w.report('J1.3').defect).toBe('bridge');
    expect(w.report('J1.3').cause).toContain('J1 pad 4');
  });

  it('good neighbours do not bridge', () => {
    const w = smdWorld();
    solderAll(w);
    expect(w.bridges).toHaveLength(0);
  });

  /** Fill of the second joint at which a bridge to a neighbour with the same fill forms. */
  const bridgeFill = (make: typeof thtWorld, a: string, b: string, flux: number, pen = false) => {
    for (let fill = 1; fill < 5; fill += 0.05) {
      const w = make({ preset: { joints: { [a]: solid(), [b]: solid() } } });
      w.joints[a].solder = w.joints[a].target * fill;
      w.joints[b].solder = w.joints[b].target * fill;
      if (pen) w.applyFlux(b);
      down(w, b);
      waitUntil(w, () => { w.joints[b].flux = flux; return w.joints[b].phase === 'liquid' || w.bridges.length > 0; }, 5);
      w.joints[b].flux = flux;
      w.step(1 / 60);
      if (w.bridges.length) return fill;
    }
    return Infinity;
  };
  it('a bridge forms with less extra solder at 1.27 mm pitch, and with more when flux is live', () => {
    const wide = bridgeFill(thtWorld, 'J1.3', 'J1.4', 0.5);
    const fine = bridgeFill(smdWorld, 'U1.2', 'U1.3', 0.5);
    expect(wide).toBeGreaterThan(1.4);
    expect(wide).toBeLessThan(2.2);
    expect(fine).toBeLessThan(wide - 0.1);
    expect(bridgeFill(smdWorld, 'U1.2', 'U1.3', 1, true)).toBeGreaterThan(bridgeFill(smdWorld, 'U1.2', 'U1.3', 1) + 0.5);
  });
});

describe('movement while the solder is liquid', () => {
  it('wire still pushed in at the freeze disturbs the joint', () => {
    const w = thtWorld();
    down(w, 'J1.3');
    wait(w, 1.2);
    w.feedAt(feedPoint(w.board, 'J1.3', w.iron));
    wait(w, 0.6);
    w.ironUp();
    freezeTime(w, 'J1.3');
    wait(w, 0.1);
    expect(w.joints['J1.3']).toMatchObject({ disturbed: true, grain: 1 });
    expect(w.report('J1.3')).toMatchObject({ defect: 'disturbed', electrical: 'weak' });
    expect(types(w)).toContain('disturbed');
  });

  it('nudge disturbs liquid joints of that part only', () => {
    const w = thtWorld();
    byHand(w, 'J1.3', 1.2, 1, 0.7);
    w.nudge('D1');
    expect(w.joints['J1.3'].disturbed).toBe(false);
    w.nudge('J1');
    freezeTime(w, 'J1.3');
    expect(w.report('J1.3')).toMatchObject({ defect: 'disturbed', electrical: 'weak' });
    expect(w.joints['J1.3'].grain).toBeGreaterThan(0.9);
  });

  it('nudge does not change frozen joints', () => {
    const w = thtWorld();
    goodJoint(w, 'J1.3');
    w.nudge(null);
    expect(w.report('J1.3').grade).toBe('good');
  });

  it('continued heat after a movement, or flux and a reheat, repairs the joint', () => {
    const w = thtWorld();
    down(w, 'J1.3');
    wait(w, 1.2);
    feed(w, 'J1.3', 1);
    w.nudge(null);
    wait(w, 1);
    expect(w.joints['J1.3'].disturbed).toBe(false);
    w.ironUp();
    w.nudge(null);
    freezeTime(w, 'J1.3');
    expect(goodJoint(w, 'J1.3').grade).toBe('good');
  });
});

describe('rework', () => {
  const cold = () => thtWorld({ preset: { joints: { 'J1.3': solid({ wetLead: 0.2, grain: 0.8 }) } } });

  it('a reheat with no new flux does not improve wetting and adds burnt residue', () => {
    const w = cold();
    down(w, 'J1.3');
    wait(w, 4);
    w.ironUp();
    freezeTime(w, 'J1.3');
    expect(w.joints['J1.3'].wetLead).toBeCloseTo(0.2, 3);
    expect(w.joints['J1.3'].burnt).toBeGreaterThan(0.1);
    expect(w.report('J1.3').defect).toBe('cold-lead');
  });

  it('flux left in a frozen joint does not help a later reheat', () => {
    const w = thtWorld();
    badJoint(w, 'J1.3', 'padOnly');
    down(w, 'J1.3');
    wait(w, 4);
    expect(w.joints['J1.3'].wetLead).toBeLessThan(0.05);
  });

  it('flux pen first, then a reheat, makes the joint good', () => {
    const w = cold();
    w.applyFlux('J1.3');
    down(w, 'J1.3');
    wait(w, 2.5);
    w.ironUp();
    freezeTime(w, 'J1.3');
    expect(w.joints['J1.3'].wetLead).toBeGreaterThan(0.9);
    expect(w.report('J1.3').grade).toBe('good');
  });

  it('flux and a short reheat also clean a burnt joint', () => {
    const w = thtWorld();
    badJoint(w, 'J1.3', 'tooLong');
    expect(goodJoint(w, 'J1.3').grade).toBe('good');
  });

  it('braid removes solder only while it is liquid, and lifts with the iron', () => {
    const w = thtWorld({ preset: { joints: { 'J1.3': solid({ solder: 4 }) } } });
    w.layBraid('J1.3');
    down(w, 'J1.3');
    expect(w.iron.onBraid).toBe(true);
    wait(w, 0.3);
    expect(w.joints['J1.3'].solder).toBe(4);
    wait(w, 11);
    expect(w.joints['J1.3'].solder).toBeLessThan(0.2);
    expect(types(w)).toContain('wicked');
    w.ironUp();
    expect(w.braidOn).toBeNull();
    expect(w.iron.onBraid).toBe(false);
  });

  it('braid clears a bridge, and both joints can then be good', () => {
    const w = thtWorld();
    badJoint(w, 'J1.3', 'tooMuch');
    badJoint(w, 'J1.4', 'tooMuch');
    w.takeEvents();
    wickJoint(w, 'J1.3');
    expect(w.bridges).toHaveLength(0);
    expect(types(w).filter((t) => t === 'bridge' || t === 'bridge-cleared')).toEqual(['bridge-cleared']);
    expect(goodJoint(w, 'J1.3').grade).toBe('good');
    expect(goodJoint(w, 'J1.4').grade).toBe('good');
  });

  it('flux and a clean tip clear a small bridge, and a tip without flux does not', () => {
    for (const flux of [true, false]) {
      const w = smdWorld({ preset: { joints: { 'U1.2': solid({ solder: 0.48 }), 'U1.3': solid({ solder: 0.48 }) }, bridges: [{ a: 'U1.2', b: 'U1.3', solder: 0.12 }] } });
      expect(w.report('U1.2').defect).toBe('bridge');
      if (flux) w.applyFlux('U1.2');
      down(w, 'U1.2');
      wait(w, 2);
      expect(w.bridges).toHaveLength(flux ? 0 : 1);
    }
  });

  it('trim cuts a long lead once the solder is solid', () => {
    const w = thtWorld();
    expect(goodJoint(w, 'D1.1', { trim: false })).toMatchObject({ defect: null, defects: ['untrimmed'], grade: 'good' });
    w.trim('D1.1');
    expect(w.joints['D1.1'].trimmed).toBe(true);
    expect(w.report('D1.1')).toMatchObject({ grade: 'good', defects: [] });
  });

  it('resetJoint restores the pad and removes its bridges', () => {
    const w = thtWorld({ preset: { joints: { 'D1.1': solid({ lifted: true, damage: 1 }) }, bridges: [{ a: 'D1.1', b: 'D1.2', solder: 0.4 }] } });
    w.resetJoint('D1.1');
    expect(w.bridges).toHaveLength(0);
    expect(w.joints['D1.1']).toMatchObject({ solder: 0, phase: 'none', lifted: false, damage: 0, wetPad: 0, padC: 25, hasLead: true, trimmed: false });
    expect(w.trace('D1.1')).toEqual([]);
    expect(goodJoint(w, 'D1.1').grade).toBe('good');
  });
});

describe('surface-mount joints', () => {
  it('heat faster and need less solder', () => {
    const w = smdWorld();
    expect(w.joints['C1.1'].target).toBeLessThan(thtWorld().joints['J1.3'].target);
    expect(timeToMelt(w, 'C1.1')).toBeLessThan(0.8 * timeToMelt(thtWorld(), 'J1.3'));
  });

  it('show the same beginner errors', () => {
    const want: Record<BadKind, string> = { padOnly: 'cold-lead', leadOnly: 'cold-pad', tipFeed: 'cold-pad', tooLong: 'burnt', tooShort: 'starved', tooMuch: 'excess' };
    for (const [kind, defect] of Object.entries(want)) expect(badJoint(smdWorld(), 'C1.1', kind as BadKind).defect, kind).toBe(defect);
  });
});

describe('a pad without a part', () => {
  it('takes solder but is not better than usable', () => {
    const w = thtWorld({ omit: ['D1'] });
    expect(w.joints['D1.1'].hasLead).toBe(false);
    const r = goodJoint(w, 'D1.1');
    expect(w.joints['D1.1'].solder).toBeGreaterThan(0.5);
    expect(r).toMatchObject({ grade: 'usable', electrical: 'open' });
    expect(r.cause).toContain('no part here');
  });
});

describe('world', () => {
  it('applies preset joints and bridges without changing the preset', () => {
    const preset = { joints: { 'D1.1': solid({ wetPad: 0.1 }), 'J1.1': solid() }, bridges: [{ a: 'J1.1', b: 'J1.2', solder: 0.5 }] };
    const w = thtWorld({ preset });
    expect(w.joints['D1.1']).toMatchObject({ phase: 'solid', wetPad: 0.1, hasLead: true, trimmed: true });
    expect(w.electrical('D1.1')).toBe('open');
    goodJoint(w, 'J1.1');
    expect(w.bridges).toHaveLength(0);
    expect(preset.bridges[0].solder).toBe(0.5);
  });

  it('gives identical state for the same seed and commands, and a different one for another seed', () => {
    const run = (seed: number) => {
      const w = thtWorld({ seed });
      badJoint(w, 'J1.3', 'tooMuch');
      goodJoint(w, 'D1.1');
      return JSON.stringify([w.time, w.joints, w.tip, w.bridges, w.partHeat, w.takeEvents(), w.trace('J1.3')]);
    };
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });

  it('does not depend on the frame time up to 0.1 s', () => {
    const run = (dt: number) => {
      const w = thtWorld();
      down(w, 'J1.3');
      for (let i = 0; i < Math.round(3 / dt); i++) w.step(dt);
      return w.joints['J1.3'].padC;
    };
    const ref = run(1 / 120);
    for (const dt of [0.1, 0.05, 1 / 60, 1 / 144]) expect(Math.abs(run(dt) - ref)).toBeLessThan(0.05);
  });

  it('stays finite and in range in a long random session', () => {
    const w = thtWorld();
    const rng = createRng(11);
    for (let i = 0; i < 4000; i++) {
      const pad = w.board.pads[Math.floor(rng() * w.board.pads.length)];
      const p = { x: pad.x + (rng() - 0.5) * 2, z: pad.z + (rng() - 0.5) * 2 };
      const acts = [() => w.ironDown(p), () => w.ironUp(), () => w.feedAt(p), () => w.feedAt(null), () => w.setTemp(150 + rng() * 400), () => w.layBraid(pad.id),
        () => w.nudge(null), () => w.setTip(rng() < 0.5 ? 'conical' : 'chisel'), () => w.applyFlux(pad.id), () => w.wipe(), () => w.tin(), () => w.ironHover(p), () => w.ironHome()];
      acts[Math.floor(rng() * acts.length)]();
      w.step(rng() * 0.1);
      for (const j of Object.values(w.joints)) {
        for (const v of [j.flux, j.wetPad, j.wetLead, j.burnt, j.grain, j.damage]) expect(v >= 0 && v <= 1).toBe(true);
        expect(j.solder >= 0 && j.padC > 20 && j.padC < 500 && j.leadC > 20 && j.leadC < 500).toBe(true);
      }
    }
  });

  it('records the trace at 20 Hz while the joint is hot, for 40 s at most', () => {
    const w = thtWorld();
    goodJoint(w, 'J1.3');
    const t = w.trace('J1.3');
    expect(t[1].t - t[0].t).toBeCloseTo(0.05, 6);
    expect(t.some((s) => s.feed === 1)).toBe(true);
    expect(t.at(-1)!.contact).toBe(false);
    expect(w.trace('J1.5')).toEqual([]);
    down(w, 'J1.5');
    wait(w, 60);
    expect(w.trace('J1.5')).toHaveLength(800);
    wait(w, 60);
    const n = w.trace('J1.3').length;
    wait(w, 5);
    expect(w.trace('J1.3')).toHaveLength(n);
  });

  it('keeps the iron where it is when a hover command arrives during contact', () => {
    const w = thtWorld();
    down(w, 'J1.3');
    w.ironHover({ x: 20, z: 5 });
    expect(w.iron).toMatchObject({ where: 'down', joint: 'J1.3' });
    w.ironHome();
    expect(w.iron).toMatchObject({ where: 'stand', joint: null });
  });
});

describe('solderAll', () => {
  it('makes every joint good on both kinds of board', () => {
    for (const w of [thtWorld(), smdWorld(), thtWorld({ alloy: 'sn63', seed: 99 })]) {
      const r = solderAll(w);
      expect(r).toHaveLength(w.board.pads.length);
      expect(r.filter((x) => x.grade !== 'good')).toEqual([]);
      expect(Object.values(w.partHeat).some((p) => p.damaged)).toBe(false);
      expect(w.tip.tinned).toBeGreaterThan(0.8);
      expect(w.iron.where).toBe('stand');
    }
  });

  it('repairs a board that arrives with faults', () => {
    const w = thtWorld({ preset: {
      joints: { 'J1.1': solid({ solder: 3 }), 'J1.2': solid({ solder: 3 }), 'J1.3': solid({ wetLead: 0.1 }), 'J1.4': solid({ solder: 0.4 }), 'J1.5': solid({ disturbed: true }), 'D1.1': solid({ burnt: 0.8 }) },
      bridges: [{ a: 'J1.1', b: 'J1.2', solder: 0.6 }],
    } });
    expect(solderAll(w).filter((x) => x.grade !== 'good')).toEqual([]);
  });
});
