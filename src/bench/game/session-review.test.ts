/** Regression tests for the session findings of the independent review. */
import { describe, expect, it } from 'vitest';
import type { Action, GameEvent, ISession, Phase, ProjectDef, Pt, Spot, TipKind } from '../contract';
import { getPart } from '../data/parts';
import { getProject } from '../projects';
import { solderAll } from '../sim/bots';
import type { JointRecord } from '../sim/grade';
import { tipIsDirty } from './coach';
import { createSession } from './session';

const HOT: Action[] = [{ type: 'press' }, { type: 'release' }];

class Player {
  readonly s: ISession;
  readonly events: GameEvent[] = [];
  constructor(readonly project: ProjectDef) {
    this.s = createSession(project, { seed: 7, getPart });
    this.s.on((e) => this.events.push(e));
  }
  get v() { return this.s.view(); }
  get w() { return this.v.world!; }
  get prompt() { return this.v.prompt; }
  do(...actions: Action[]): this { for (const a of actions) this.s.dispatch(a); return this; }
  go(phase: Phase): this { return this.do({ type: 'phase', phase }); }
  aim(p: Pt | null): this { return this.do({ type: 'aim', p }); }
  wait(s: number): this { for (let t = 0; t < s - 1e-9; t += 1 / 60) this.s.step(1 / 60); return this; }
  care(): this { return this.do({ type: 'wipe' }).wait(0.7).do({ type: 'tin' }).wait(0.7); }
  /** Put the correct parts in place and go to the iron with the solder side up. */
  bench(): this {
    this.go('place');
    const { slots, solderSide } = this.project.board;
    for (const s of slots) if (!this.v.placed[s.ref]) this.do({ type: 'place', ref: s.ref, partId: s.answer, flipped: false });
    this.go('solder');
    if (this.v.side !== solderSide) this.do({ type: 'flip' });
    expect(this.v).toMatchObject({ phase: 'solder', side: solderSide });
    return this;
  }
  /** Rest the iron with the keyboard, and heat. */
  heat(id: string, s: number, spot: Spot = 'both'): this {
    return this.aim(null).do({ type: 'select', joint: id }, { type: 'spot', spot }, ...HOT).wait(s);
  }
  feed(s: number): this { return this.do({ type: 'press' }).wait(s).do({ type: 'release' }); }
  joint(id: string, heat = 1.2, feed = 0.7, spot: Spot = 'both'): this {
    return this.heat(id, heat, spot).feed(feed).wait(0.5).do({ type: 'lift' }).wait(4);
  }
  measure(): this { return this.do({ type: 'probe', a: 'tp-vcc', b: 'tp-gnd' }); }
  power(on = true): this { return this.do({ type: 'power', on }); }
}
/** A project with all parts supplied. */
const kit = (id: string): ProjectDef => ({ ...getProject(id)!, shop: null, startTip: undefined });
const player = (id = 'practice') => new Player(kit(id));
/** A board that the bot soldered. */
function soldered(id = 'practice'): Player {
  const g = player(id).bench();
  solderAll(g.w);
  return g.wait(0.1);
}
/** J1.1 and J1.2 joined: VCC and GND on the practice board. */
const shorted = () => player().bench().joint('J1.1', 1.5, 3.1).joint('J1.2', 1.5, 3.1);
const SHORT = 'The meter found a short between supply and ground. Find it and remove it before you switch the power on.';

describe('finding 1: the result of the supply check', () => {
  it('warns after a reading that shows a short, also after a phase change, and power-on stays possible', () => {
    const g = shorted().go('test').measure();
    expect(g.v.meter.reading?.beep).toBe(true);
    expect(g.prompt).toBe(SHORT);
    g.go('inspect').go('test');
    expect(g.prompt).toBe(SHORT);
    expect(g.aim({ x: 0, z: 0 }).prompt).toBe(SHORT);
    expect(g.power().v.power).toMatchObject({ on: true, result: { works: false } });
    expect(g.power(false).prompt).toBe(SHORT);
  });
  it('keeps a reading from the solder phase, and guides the second probe of a new reading', () => {
    const g = shorted().measure().go('test');
    expect(g.prompt).toBe(SHORT);
    const tp = g.project.board.probes.find((p) => p.id === 'tp-vcc')!;
    if (g.v.side !== tp.side) g.do({ type: 'flip' });
    expect(g.aim({ x: tp.x, z: tp.z }).do({ type: 'press' }).prompt).toContain('second probe');
  });
  it('a reading without a short leads to power-on, and stays valid when the power goes off', () => {
    const g = soldered().go('test').measure();
    g.power().power(false);
    expect(g.prompt).toBe('The board works. Finish the project.');
    expect(g.go('solder').go('test').prompt).toBe('The board works. Finish the project.');
  });
  const good = () => soldered().measure();
  it.each<[string, (g: Player) => void]>([
    ['new solder flow', (g) => g.heat('J1.3', 2).do({ type: 'lift' }).wait(4)],
    ['wick', (g) => g.do({ type: 'tool', tool: 'braid' }, { type: 'select', joint: 'J1.3' }, ...HOT, ...HOT).wait(2).do({ type: 'lift' }).wait(4)],
    ['a retry', (g) => g.do({ type: 'retry', joint: 'J1.3' })],
    ['a turned part', (g) => g.go('place').do({ type: 'turn', ref: 'J1' }).go('solder')],
  ])('%s cancels the reading and the habit until the player measures again', (_name, change) => {
    const g = new Player({ ...kit('practice'), tools: ['solder', 'flux', 'braid', 'cutters', 'meter'] }).bench();
    solderAll(g.w);
    g.wait(0.1).measure();
    expect(g.v.habits.checkedShorts).toBe(true);
    change(g);
    expect(g.v.habits.checkedShorts).toBeUndefined();
    g.go('test');
    expect(g.prompt).toContain('Measure between supply and ground first.');
    g.measure();
    expect(g.v.habits.checkedShorts).toBe(true);
  });
  it('a power-on after a change with no new reading breaks the habit', () => {
    const g = good().heat('J1.3', 2).do({ type: 'lift' }).wait(4).go('test').power();
    expect(g.v.habits.checkedShorts).toBe(false);
  });
  it('contact with no melting, and a trip through the phases, keep the reading', () => {
    const g = good().heat('J1.3', 0.1).do({ type: 'lift' }).go('place').go('test');
    expect(g.v.habits.checkedShorts).toBe(true);
    expect(g.prompt).toBe('Switch the power on when you are ready.');
  });
});

describe('finding 5: the test and the score use a settled board', () => {
  const hotLed = () => {
    const g = soldered('light').do({ type: 'temp', c: 400 }).wait(10);
    g.w.applyFlux('D1.1');
    return g.heat('D1.1', 14).do({ type: 'lift' }).go('test');
  };
  it('lets the board cool before power-on, so later time changes nothing', () => {
    const g = hotLed();
    expect(g.w.joints['D1.1'].phase).toBe('liquid');
    g.power();
    expect(Object.values(g.w.joints).some((j) => j.phase === 'liquid')).toBe(false);
    expect(g.w.partHeat.D1.damaged).toBe(true);
    const { result } = g.v.power;
    g.do({ type: 'finish' });
    const { score } = g.v;
    const reports = JSON.stringify(g.w.reports());
    expect(score).toMatchObject({ allGood: false, thrifty: false });
    g.wait(5);
    expect(JSON.stringify(g.w.reports())).toBe(reports);
    expect(g.v.power.result).toEqual(result);
  });
  it('tests again at finish when the board was still hot', () => {
    const g = soldered('light').go('test').power();
    expect(g.v.power.result?.works).toBe(true);
    // Heat that arrives after the test, for example from a test hook.
    const j = g.w.joints['D1.1'];
    Object.assign(j, { padC: 260, leadC: 260, phase: 'liquid', solder: 0.02 });
    g.do({ type: 'finish' });
    expect(j.phase).toBe('solid');
    expect(g.v.score?.works).toBe(false);
    expect(g.v.power.result?.works).toBe(false);
  });
});

describe('findings 3 and 7: broken habits show on the result', () => {
  const finish = (g: Player) => g.go('inspect').do({ type: 'trim-all' }).go('test').measure().power().do({ type: 'finish' }).v;
  it('feeding on the tip breaks fedJoint, also when good joints follow', () => {
    const g = player().bench().care().do({ type: 'feed-target', target: 'tip' }).joint('J1.1', 1.2, 1.5);
    g.do({ type: 'feed-target', target: 'joint' });
    for (const id of ['J1.2', 'J1.3', 'J1.4', 'J1.5', 'J1.6']) g.care().joint(id);
    const v = finish(g);
    expect(v.phase).toBe('done');
    expect(v.habits.fedJoint).toBe(false);
    expect(Object.keys(v.score!).sort()).toEqual(['allGood', 'jointAvg', 'missing', 'spentFen', 'stars', 'thrifty', 'works']);
  });
  it('one lift with the wire in the joint breaks solderOffFirst, also when good joints follow', () => {
    const g = player().bench().care().heat('J1.1', 1.2).do({ type: 'press' }).wait(0.7).do({ type: 'lift' }).wait(0.4).do({ type: 'release' }).wait(5);
    for (const id of ['J1.2', 'J1.3', 'J1.4', 'J1.5', 'J1.6']) g.care().joint(id);
    expect(finish(g).habits.solderOffFirst).toBe(false);
  });
});

describe('finding 10: the wire position at a lift', () => {
  const fed = () => {
    const g = player().bench();
    g.aim(g.s.spotPoint('J1.3', 'both')).do(...HOT).wait(1.2);
    return g.aim(g.s.feedPoint('J1.3')).do({ type: 'press' }).wait(1);
  };
  it.each<[string, Pt | null, number]>([
    ['off the board', null, 0.1], ['off the board in the same moment', null, 0],
    ['to bare board', { x: 0, z: 12 }, 0.1], ['to bare board in the same moment', { x: 0, z: 12 }, 0],
  ])('a wire that moved %s is not in the joint', (_name, p, s) => {
    const g = fed().aim(p).wait(s).do({ type: 'lift' });
    expect(g.v.habits.solderOffFirst).toBe(true);
    expect(g.prompt).not.toContain('still in the joint');
    expect(g.w.feed.active).toBe(false);
    g.aim(g.s.feedPoint('J1.3')).wait(5);
    expect(g.w.joints['J1.3']).toMatchObject({ phase: 'solid', disturbed: false });
    // The button is still down. The iron follows the pointer again, and the next press rests it.
    g.do({ type: 'release' }).aim(g.s.spotPoint('J1.4', 'both')).do({ type: 'press' });
    expect(g.w.iron.joint).toBe('J1.4');
  });
  it('a wire that moved into the joint in the same moment is stuck', () => {
    const g = fed().aim(null).wait(0.1);
    g.aim(g.s.feedPoint('J1.3')).do({ type: 'lift' });
    expect(g.v.habits.solderOffFirst).toBe(false);
    expect(g.prompt).toContain('still in the joint');
  });
});

describe('finding 13: both tips keep their condition', () => {
  const tip = (kind: TipKind): Action => ({ type: 'tip', kind });
  it('across a new world', () => {
    const g = player('switch').bench().do({ type: 'temp', c: 450 }).wait(60);
    const { oxide, tinned } = g.w.tip;
    expect(oxide).toBeGreaterThan(0.5);
    g.do(tip('chisel')).go('place').do({ type: 'turn', ref: 'R1' }).go('solder').do(tip('conical'));
    expect(g.w.tip).toMatchObject({ kind: 'conical', oxide, tinned });
    g.do(tip('chisel'));
    expect(g.w.tip.oxide).toBeLessThan(0.01);
  });
  it('with the solder that is on the tip', () => {
    const g = player('switch').bench();
    g.w.tip.blob = 0.8;
    g.w.tip.blobFlux = 0.5;
    g.do(tip('chisel'));
    expect(g.w.tip.blob).toBe(0);
    g.go('place').do({ type: 'turn', ref: 'R1' }).go('solder').do(tip('conical'));
    expect(g.w.tip).toMatchObject({ blob: 0.8, blobFlux: 0.5 });
  });
});

describe('habits wipedTip and tinnedTip', () => {
  const dirty = (g: Player) => { g.w.tip.oxide = 0.6; g.wait(0.05); expect(tipIsDirty(g.w.tip)).toBe(true); return g; };
  it('stay unknown when the tip is clean and the player does nothing', () => {
    const { habits } = player().bench().joint('J1.1').v;
    expect([habits.wipedTip, habits.tinnedTip]).toEqual([undefined, undefined]);
  });
  it('are true with care before the first joint', () => {
    expect(player().bench().care().joint('J1.1').v.habits).toMatchObject({ wipedTip: true, tinnedTip: true });
  });
  it('are true when the player cleans a dirty tip before a later joint', () => {
    const g = dirty(player().bench().joint('J1.1')).care().joint('J1.2');
    expect(g.v.habits).toMatchObject({ wipedTip: true, tinnedTip: true });
  });
  it('are false after a joint with a dirty tip, also when care comes later', () => {
    const g = dirty(player().bench().care()).heat('J1.1', 4).feed(1).do({ type: 'lift' }).wait(4);
    expect(g.w.joints['J1.1'].solder).toBeGreaterThan(0);
    expect(g.v.habits).toMatchObject({ wipedTip: false, tinnedTip: false });
    expect(g.care().joint('J1.2').v.habits).toMatchObject({ wipedTip: false, tinnedTip: false });
  });
  it('a touch with a dirty tip that makes no joint breaks nothing', () => {
    const g = dirty(player().bench()).heat('J1.1', 0.3).do({ type: 'lift' }).care().joint('J1.1');
    expect(g.v.habits).toMatchObject({ wipedTip: true, tinnedTip: true });
  });
});

describe('joints in a new world', () => {
  it('a joint from two separate heatings stays cold when another part changes', () => {
    const g = player('light').bench();
    g.joint('R1.1', 1.5, 1, 'pad');
    g.w.applyFlux('R1.1');
    g.joint('R1.1', 1.5, 0.5, 'lead');
    const before = { ...g.w.joints['R1.1'] };
    const report = g.w.report('R1.1');
    expect(report.grade).not.toBe('good');
    expect((before as JointRecord).fused).toBeLessThan(0.5);
    const { w } = g;
    expect(g.go('place').go('solder').w).toBe(w);
    g.go('place').do({ type: 'turn', ref: 'D1' }).go('solder');
    expect(g.w).not.toBe(w);
    expect(g.w.joints['R1.1']).toEqual(before);
    expect(g.w.report('R1.1')).toEqual(report);
  });
  it('a pad keeps its heat history with its damage when the part changes', () => {
    const g = player('light').bench().heat('D1.1', 20).do({ type: 'lift' }).wait(5);
    const { damage, maxPadC, contactS } = g.w.joints['D1.1'] as JointRecord;
    expect(damage).toBeGreaterThan(0);
    g.go('place').do({ type: 'turn', ref: 'D1' }).go('solder');
    expect(g.w.joints['D1.1']).toMatchObject({ damage, maxPadC, contactS, solder: 0 });
  });
});
