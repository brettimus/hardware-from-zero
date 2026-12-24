/** Tests for the findings of playtest round 5. The ids are in the names: D desktop, P phone, F faults. */
import { describe, expect, it } from 'vitest';
import type { Action, GameEvent, ISession, Phase, ProjectDef, Pt, Spot, ToolId } from '../contract';
import { getPart } from '../data/parts';
import { getProject } from '../projects';
import { solderAll } from '../sim/bots';
import { createSession } from './session';

/** One use of braid with flux and a clean tip. */
const braid = (g: Player, id: string): Player => g.care().tool('flux').click(g.pad(id)).tool('braid').click(g.pad(id)).rest(id).wait(3).do({ type: 'lift' }).wait(5);

class Player {
  readonly s: ISession;
  readonly events: GameEvent[] = [];
  constructor(readonly project: ProjectDef, seed = 1) {
    this.s = createSession(project, { seed, getPart });
    this.s.on((e) => this.events.push(e));
  }
  get v() { return this.s.view(); }
  get act() { return this.v.mainAction; }
  get now() { return [this.prompt, this.act]; }
  get w() { return this.v.world!; }
  get prompt() { return this.v.prompt; }
  get notices() { return this.events.flatMap((e) => (e.type === 'notice' ? [e.text] : [])); }
  get refused() { return this.events.flatMap((e) => (e.type === 'refused' ? [e.reason] : [])); }
  count(type: GameEvent['type']) { return this.events.filter((e) => e.type === type).length; }
  do(...actions: Action[]): this { for (const a of actions) this.s.dispatch(a); return this; }
  go(phase: Phase): this { return this.do({ type: 'phase', phase }); }
  aim(p: Pt | null): this { return this.do({ type: 'aim', p }); }
  tool(tool: ToolId): this { return this.do({ type: 'tool', tool }); }
  wait(s: number): this { for (let t = 0; t < s - 1e-9; t += 1 / 60) this.s.step(1 / 60); return this; }
  click(p: Pt): this { return this.aim(p).do({ type: 'press' }, { type: 'release' }); }
  pad(id: string): Pt { const p = this.project.board.pads.find((q) => q.id === id)!; return { x: p.x, z: p.z }; }
  rest(id: string, spot: Spot = 'both'): this { return this.click(this.s.spotPoint(id, spot)); }
  fill(id: string): number { const j = this.w.joints[id]; return j.solder / j.target; }
  care(): this { return this.do({ type: 'wipe' }).wait(0.7).do({ type: 'tin' }).wait(0.7); }
  joint(id: string, feed = 1): this {
    this.rest(id).wait(1.6).aim(this.s.feedPoint(id)).do({ type: 'press' });
    for (let t = 0; t < 6 && this.fill(id) < feed; t += 1 / 60) this.s.step(1 / 60);
    return this.do({ type: 'release' }).wait(0.5).do({ type: 'lift' }).wait(4);
  }
  build(more: Record<string, { partId?: string; flipped?: boolean }> = {}): this {
    this.go('place');
    for (const s of this.project.board.slots) {
      if (s.mount === 'solder' && !this.v.placed[s.ref]) this.do({ type: 'place', ref: s.ref, partId: s.answer, flipped: false, ...more[s.ref] });
    }
    return this;
  }
  bench(): this {
    if (this.v.phase !== 'solder') this.go('solder');
    return this.v.side === this.project.board.solderSide ? this : this.do({ type: 'flip' });
  }
  solderAll(): this { solderAll(this.w); return this.wait(0.1); }
  power(on = true): this { return this.do({ type: 'power', on }); }
}
const kit = (id: string): ProjectDef => ({ ...getProject(id)!, shop: null, startTip: undefined });
const player = (id: string) => new Player(kit(id));

const S1 = (value: 0 | 1): Action => ({ type: 'input', ref: 'S1', value });
const tip = (g: Player, oxide: number, tinned: number) => { Object.assign(g.w.tip, { oxide, tinned, blob: 0 }); return g; };
const DARK = 'The tip is dark with oxide. Wipe the tip, and then tin it.';
const lift = (g: Player, s = 5) => g.do({ type: 'lift' }).wait(s);
/** Flux and braid on a joint, up to the contact of the iron. */
const lay = (g: Player, id: string) => g.tool('flux').click(g.pad(id)).tool('braid').click(g.pad(id));
/** Project 5 with a bridge between the joints of C1. */
const bridged = () => {
  const base = kit('repair');
  return new Player({ ...base, preset: { ...base.preset!, bridges: [{ a: 'C1.1', b: 'C1.2', solder: 0.4 }] } }).bench();
};

describe('Finish with S1 moved while the power is off (D1)', () => {
  it('is refused until the board had power with S1 at on', () => {
    const g = player('switch').build().bench().solderAll().go('test').power().power(false).do(S1(1));
    expect(g.act).toBe('power-on');
    g.do({ type: 'finish' });
    expect(g.v.phase).toBe('test');
    expect(g.refused).toEqual(['Switch the power on with S1 at on first.']);
    expect(g.power().do({ type: 'finish' }).v.score).toMatchObject({ stars: 3 });
  });
});

describe('a weak tip on a pad that needs much heat (D2)', () => {
  const at = (oxide: number, tinned: number) => tip(player('switch').build().bench().do({ type: 'tip', kind: 'chisel' }), oxide, tinned);
  it.each([[0.3, 0.6, 'The tip is getting dark and passes little heat. Lift the iron, and wipe the tip.', 'wipe'], [0.1, 0.2, 'The tip is dry and passes little heat. Lift the iron, and tin the tip.', 'tin']] as const)(
    'names the tip, oxide %d and tin %d', (oxide, tinned, text, act) => {
      const g = at(oxide, tinned).rest('R2.2').wait(3.6);
      expect(g.now).toEqual([text, 'lift']);
      expect(lift(g).act).toBe(act);
      g.care();
      expect(g.act).toBe('rest');
      expect(g.rest('R2.2').wait(3).act).toBe('feed');
    });
  it('still names the position when the tip touches only the pad', () => {
    expect(at(0.3, 0.6).rest('R2.2', 'pad').wait(3.6).prompt).toMatch(/rest it where the pad and the lead meet/);
  });
  it('does not ask for care after a contact that got hot enough', () => {
    expect(lift(at(0.3, 0.6).rest('R1.1').wait(4)).act).toBe('rest');
  });
});

describe('too much solder (D4)', () => {
  it('flux leads to the braid, and the braid repairs the joint', () => {
    const g = player('light').build().bench().care().joint('R1.1', 3);
    expect(g.w.report('R1.1').defect).toBe('excess');
    g.tool('flux').click(g.pad('R1.1'));
    expect(g.now).toEqual(['R1 pad 1 has fresh flux. Lay the braid on it next.', 'braid']);
    expect(g.tool('solder').aim(null).now).toEqual(['R1 pad 1 has too much solder. Lay the braid on it.', 'braid']);
    g.care().tool('braid').click(g.pad('R1.1')).rest('R1.1');
    for (let t = 0; t < 8 && g.act !== 'lift'; t += 0.1) g.wait(0.1);
    expect(lift(g).w.report('R1.1').defects.filter((d) => d !== 'untrimmed')).toEqual([]);
  });
});

describe('a dark tip on the braid (D5, P1)', () => {
  it('asks for the care of the tip before and during the contact', () => {
    const g = lay(tip(bridged(), 0.6, 0.1), 'C1.2');
    expect(g.now).toEqual([DARK, 'wipe']);
    expect(g.rest('C1.2').wait(1).now).toEqual(['Wait. The braid and the solder are still too cold.', undefined]);
    expect(g.wait(3).now).toEqual(['The tip is dark with oxide and passes little heat. Lift the iron, and wipe the tip.', 'lift']);
    expect(lift(g).now).toEqual([DARK, 'wipe']);
  });
  it('the braid stays on the joint during the care, and then works', () => {
    const g = lay(tip(bridged(), 0.6, 0.1), 'C1.2').care();
    expect(g.w.braidOn).toBe('C1.2');
    expect(g.act).toBe('rest');
    g.rest('C1.2').wait(6);
    expect(g.w.bridges).toEqual([]);
  });
});

describe('a bridge repair is no wish to take the part off (P2)', () => {
  it('asks for solder on the pad that the braid emptied', () => {
    const g = lift(lay(bridged().care(), 'C1.2').rest('C1.2').wait(8));
    expect([g.w.bridges, g.fill('C1.2') < 0.2]).toEqual([[], true]);
    expect(g.v.removing).toBeNull();
    expect(g.now).toEqual(['C1 pad 2 needs more solder now. Add flux, and then heat the joint and feed solder wire.', 'flux']);
  });
});

describe('a joint with too much solder is not forgotten (P3)', () => {
  /** D1 turned and soldered again: too much solder on pad 1, a good pad 2, and a bridge that came and went. */
  const after = () => {
    const g = player('repair').bench();
    braid(braid(g, 'D1.1'), 'D1.2').do({ type: 'turn', ref: 'D1' });
    g.care().joint('D1.1', 1.88).care().joint('D1.2');
    expect(g.v.seen).toEqual(['D1.1', 'D1.2']);
    return g.do({ type: 'trim-all' }).aim(null);
  };
  it('asks for the repair in the solder step and in the inspection', () => {
    const g = after();
    expect(g.now).toEqual(['D1 pad 1 has too much solder. Put flux on it, and then lay the braid on it.', 'flux']);
    expect(g.go('inspect').now).toEqual(['D1 pad 1 has too much solder. Go back to the solder step.', 'solder']);
    g.go('solder').do({ type: 'select', joint: 'D1.2' }).tool('flux');
    expect(g.now).toEqual(['D1 pad 1 has too much solder. Put flux on it, and then lay the braid on it.', 'flux']);
    lay(g.care(), 'D1.1').rest('D1.1');
    for (let t = 0; t < 8 && g.act !== 'lift'; t += 0.1) g.wait(0.1);
    expect(lift(g).aim(null).prompt).not.toContain('too much');
    expect(g.v.removing).toBeNull();
  });
  it('keeps the result that the player saw when a bridge comes and goes', () => {
    const g = player('blinker').build().bench().care().joint('D1.1', 1.88);
    expect(g.v.seen).toEqual(['D1.1']);
    g.care().rest('D1.2').wait(1.6).aim(g.s.feedPoint('D1.2')).do({ type: 'press' });
    for (let t = 0; t < 8 && !g.w.bridges.length; t += 1 / 60) g.s.step(1 / 60);
    lift(g.do({ type: 'release' }).wait(0.2));
    expect(g.w.bridges).toHaveLength(1);
    expect(g.v.seen).toEqual(['D1.2']);
    lay(g.care(), 'D1.2').rest('D1.2');
    for (let t = 0; t < 8 && g.w.bridges.length; t += 1 / 60) g.s.step(1 / 60);
    expect(lift(g).v.seen).toEqual(expect.arrayContaining(['D1.1', 'D1.2']));
  });
});

describe('the notice about the number of heatings (P5)', () => {
  it('waits for the lift', () => {
    const g = player('repair').bench();
    for (let i = 0; i < 2; i++) { g.care().w.applyFlux('C2.1'); lift(g.rest('C2.1').wait(2), 8); }
    g.care().w.applyFlux('C2.1');
    expect(g.rest('C2.1').wait(2).notices).toEqual([]);
    expect(lift(g).notices).toEqual(['Heated 3 times. The bond of this pad is weaker.']);
  });
});

describe('a lifted pad (F1)', () => {
  const EMPTY = 'The pad of D1 pad 1 lifted. You can solder it, but the joint stays weak. For a new board, start again from Levels.';
  const lifted = () => {
    const g = player('light').build().bench().solderAll();
    Object.assign(g.w.joints['D1.1'], { solder: 0, phase: 'none', wetPad: 0, wetLead: 0, flux: 0, fused: 0, lifted: true, damage: 1 });
    return g.do({ type: 'select', joint: 'D1.1' });
  };
  it('has the same instruction in all steps, and the board then works', () => {
    const g = lifted();
    expect(g.now).toEqual([EMPTY, 'rest']);
    expect(g.v.progress?.next).toBe('D1.1');
    expect(g.go('inspect').now).toEqual(['D1 pad 1 has no solder. Go back to the solder step.', 'solder']);
    g.go('solder').care().rest('D1.1').wait(1.6);
    expect(g.act).toBe('feed');
    g.aim(g.s.feedPoint('D1.1')).do({ type: 'press' });
    for (let t = 0; t < 6 && g.fill('D1.1') < 1; t += 1 / 60) { g.s.step(1 / 60); expect(g.prompt).not.toContain('lifted'); }
    lift(g.do({ type: 'release' }).wait(0.5));
    expect(g.now).toEqual(['The pad of D1 pad 1 lifted, so the joint stays weak. Inspect your joints.', 'inspect']);
    expect(g.go('test').power().v.power.result?.works).toBe(true);
    // The tap test opens it again.
    g.do({ type: 'tap' }).power(false).go('solder');
    expect(g.now).toEqual(['D1 pad 1 opened, because its pad lifted. Add flux, and solder it again. The joint stays weak.', 'flux']);
  });
  it('asks for a lift when the pad goes during the contact', () => {
    const g = player('light').build().bench().care().rest('D1.1').wait(0.5);
    g.w.joints['D1.1'].lifted = true;
    expect(g.now).toEqual(['The pad of this joint lifted from the board. Lift the iron.', 'lift']);
  });
});

it('a part that was taken out needs a new part, not solder (F9)', () => {
  const g = player('light').build().bench().solderAll().go('place').do({ type: 'unplace', ref: 'R1' });
  expect(g.prompt).toBe('You changed R1, so its old solder comes off. Choose a new part for R1.');
});
