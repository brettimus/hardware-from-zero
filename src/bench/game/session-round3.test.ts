/** Tests for the decisions of playtest round 3. The ids (D1 to D20, FD, FP, LP, VA) are in the names. */
import { describe, expect, it } from 'vitest';
import type { Action, GameEvent, ISession, JointState, Phase, ProjectDef, Pt, Spot, ToolId } from '../contract';
import { getPart } from '../data/parts';
import { getProject } from '../projects';
import { solderAll } from '../sim/bots';
import { solderTarget } from '../sim/geometry';
import { createSession } from './session';

class Player {
  readonly s: ISession;
  readonly events: GameEvent[] = [];
  constructor(readonly project: ProjectDef, seed = 1) {
    this.s = createSession(project, { seed, getPart });
    this.s.on((e) => this.events.push(e));
  }
  get v() { return this.s.view(); }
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
const PLUG: Action = { type: 'place', ref: 'U1', partId: 'ic-ne555-dip8', flipped: false };
const long = (g: Player, id: string) => { g.w.joints[id].trimmed = false; };

describe('long leads (D1, FP7)', () => {
  it('do not change the grade. The prompt asks for the cut, and the second star needs it', () => {
    const g = player('light').build().bench().solderAll();
    expect(g.v.untrimmed).toEqual([]);
    for (const id of ['R1.1', 'D1.2']) long(g, id);
    expect(g.w.report('R1.1').grade).toBe('good');
    expect(g.v.untrimmed).toEqual(['R1.1', 'D1.2']);
    expect(g.prompt).toBe('Cut the 2 long leads.');
    expect(g.go('inspect').prompt).toBe('Cut the 2 long leads.');
    g.go('test').power().do({ type: 'finish' });
    expect(g.v.score).toMatchObject({ stars: 2, allGood: false, missing: ['The leads of R1 pad 1 and D1 pad 2 are still long.'] });
  });
  it('one cut of all leads gives the star', () => {
    const g = player('light').build().bench().solderAll();
    long(g, 'R1.1');
    expect(g.prompt).toBe('Cut the long lead of R1 pad 1.');
    g.do({ type: 'trim-all' });
    expect(g.v.untrimmed).toEqual([]);
    expect(g.go('test').power().do({ type: 'finish' }).v.score).toMatchObject({ stars: 3, missing: [] });
  });
});

describe('progress and seen joints (D4, D5)', () => {
  it('counts the joints and gives the next one: first the same part, then the nearest', () => {
    const g = player('blinker').build().bench();
    expect(g.v.progress).toMatchObject({ done: 0, total: 22 });
    g.joint('XU1.4');
    expect(g.v.progress).toEqual({ done: 1, total: 22, next: 'XU1.3' });
    g.joint('R1.1');
    expect(g.v.progress).toEqual({ done: 2, total: 22, next: 'R1.2' });
    expect(g.solderAll().v.progress).toEqual({ done: 22, total: 22, next: null });
  });
  it('a joint is seen after its result card, until new heat or a new try', () => {
    const g = player('practice').build().bench().joint('J1.1').joint('J1.2');
    expect(g.v.seen).toEqual(['J1.1', 'J1.2']);
    g.w.applyFlux('J1.1');
    g.rest('J1.1').wait(1.5);
    expect(g.v.seen).toEqual(['J1.2']);
    expect(g.do({ type: 'lift' }).wait(4).v.seen).toEqual(['J1.2', 'J1.1']);
    expect(g.do({ type: 'retry', joint: 'J1.2' }).v.seen).toEqual(['J1.1']);
  });
  it('a joint that froze after the solder step has no card', () => {
    const g = player('practice').build().bench().rest('J1.1').wait(1.6).aim(null).do({ type: 'select', joint: 'J1.1' }, { type: 'press' }).wait(0.8);
    expect(g.w.joints['J1.1'].phase).toBe('liquid');
    expect(g.go('inspect').wait(5).w.joints['J1.1'].phase).toBe('solid');
    expect(g.v.seen).toEqual([]);
  });
});

describe('the socket and its IC (D6, FD5, LP12)', () => {
  it('no text asks for the IC before the soldering is complete', () => {
    const g = player('blinker').build();
    expect(g.v.plug).toBeNull();
    g.bench().joint('XU1.1');
    expect(g.v.plug).toBeNull();
    expect(g.go('place').prompt).toMatch(/^(Flip the board, and s|S)older .*Leave U1 out for now\.$/);
    g.bench().solderAll();
    expect(g.v.plug).toEqual({ ref: 'U1', into: 'XU1' });
    expect(g.prompt).toBe('Push U1 into its socket.');
    expect(g.go('inspect').prompt).toBe('Choose a joint to read its report. Then push U1 into its socket.');
    expect(g.go('test').prompt).toBe('Push U1 into its socket.');
    g.go('place').do(PLUG);
    expect(g.v.plug).toBeNull();
    expect(g.prompt).toMatch(/^Check the direction of U1\. .* Go to the test\.$/);
  });
  it('a bridge on the socket comes first', () => {
    const g = player('blinker').build().bench().solderAll();
    g.w.bridges.push({ a: 'XU1.2', b: 'XU1.3', solder: 0.4 });
    expect(g.v.plug).toBeNull();
    expect(g.go('place').prompt).toBe('Repair XU1 pad 2 before U1 goes into the socket.');
  });
});

describe('after a failed test (D7, VA1, VA2, FD1)', () => {
  const failed = () => player('light').build({ D1: { flipped: true } }).bench().solderAll().go('test').power();
  it('the result and the hints stay after power-off, and the next steps name the part', () => {
    const g = failed().do({ type: 'hint' }).power(false);
    expect(g.v.power).toMatchObject({ on: false, result: null, last: { works: false }, hintLevel: 1 });
    expect(g.do({ type: 'hint' }).v.power.hintLevel).toBe(2);
    const { text, refs } = g.v.power.last!.symptoms[0];
    for (const phase of ['place', 'solder'] as const) {
      g.go(phase).bench();
      if (phase === 'place') g.go('place');
      expect(g.v.repair).toEqual({ text, refs });
      expect(g.prompt).toBe(`${text} Check D1 here.`);
    }
    expect(g.go('place').do({ type: 'turn', ref: 'D1' }).v).toMatchObject({ repair: null, power: { last: null, hintLevel: 0 } });
  });
  it('is null for a board that works', () => {
    const g = player('light').build().bench().solderAll().go('test').power();
    expect(g.v.repair).toBeNull();
    expect(g.power(false).go('place').prompt).toBe('All parts are in place. Go to the test.');
  });
});

describe('the battery (D8, LP7)', () => {
  it('goes in after a passed test with the power off', () => {
    const g = player('ring').build().bench().solderAll().go('test');
    g.do({ type: 'battery' });
    expect(g.refused.at(-1)).toContain('Test the board first');
    g.power().do({ type: 'battery' });
    expect(g.v.power.result?.works).toBe(true);
    expect(g.refused.at(-1)).toContain('Switch the power off');
    expect(g.power(false).prompt).toBe('The board works. Plug in the battery.');
    expect(g.v.power.battery).toBe(false);
    g.do({ type: 'battery' });
    expect(g.v.power.battery).toBe(true);
    expect(g.count('battery')).toBe(1);
    expect(g.prompt).toBe(`${g.project.battery!.text} Finish the project.`);
    expect(g.power().v.power.on).toBe(false);
    expect(g.do({ type: 'finish' }).v).toMatchObject({ phase: 'done', power: { battery: true }, score: { stars: 3 } });
  });
  it('is not necessary, and a project without a battery refuses it', () => {
    expect(player('ring').build().bench().solderAll().go('test').power().power(false).do({ type: 'finish' }).v.score?.stars).toBe(3);
    expect(player('light').do({ type: 'battery' }).refused).toHaveLength(1);
  });
});

describe('the switch S1 (D9, VA12)', () => {
  const S1 = (value: 0 | 1): Action => ({ type: 'input', ref: 'S1', value });
  it('the board works after the player saw the fan turn', () => {
    const g = player('switch').build().bench().solderAll().go('test');
    expect(g.v.inputs).toEqual({ S1: 0 });
    g.power();
    expect(g.v.power.result).toMatchObject({ works: false, symptoms: [] });
    expect(g.v.repair).toBeNull();
    expect(g.prompt).toBe('S1 is off. Slide S1 to on to test the fan.');
    g.do(S1(1));
    expect(g.v.inputs).toEqual({ S1: 1 });
    expect(g.v.power.result?.works).toBe(true);
    expect(g.v.power.result?.outputs).toContainEqual({ kind: 'motor', ref: 'J2', on: true });
    g.do(S1(0));
    expect(g.v.power.result?.works).toBe(true);
    expect(g.v.power.result?.outputs).toContainEqual({ kind: 'motor', ref: 'J2', on: false });
    expect([g.count('input'), g.count('refused')]).toEqual([2, 0]);
    expect(g.do({ type: 'finish' }).v.score?.stars).toBe(3);
  });
  it('a fault that needs S1 at on shows only there', () => {
    const g = player('switch').build().bench().solderAll();
    Object.assign(g.w.joints['R1.1'], { wetLead: 0.02 });
    g.go('test').power();
    expect(g.v.power.result?.works).toBe(false);
    g.do(S1(1));
    expect(g.v.power.result?.works).toBe(false);
    expect(g.v.power.result?.symptoms.length).toBeGreaterThan(0);
    // The fault stays known when S1 goes back, and after power-off.
    const { repair } = g.v;
    expect(repair).toBeTruthy();
    expect(g.do(S1(0)).v.repair).toEqual(repair);
    expect(g.power(false).v.repair).toEqual(repair);
  });
  it('refuses other controls and other steps', () => {
    const g = player('switch').do(S1(1));
    expect(g.v.inputs).toEqual({ S1: 0 });
    expect(player('light').do(S1(1)).refused).toEqual(['This board has no such control.']);
  });
});

describe('heat (D10, D13, FP1, VA13)', () => {
  it('a hot part gives a notice, a prompt and a time to cool', () => {
    const g = player('light').build().bench().do({ type: 'temp', c: 400 }).wait(4).rest('D1.1');
    for (let t = 0; t < 40 && g.count('part-hot') === 0; t += 1 / 60) g.s.step(1 / 60);
    expect(g.count('part-hot')).toBe(1);
    expect(g.notices).toContain('D1 is hot. Lift the iron and let it cool for 10 seconds.');
    expect(g.prompt).toBe('D1 is hot. Lift the iron and let it cool for 10 seconds.');
    expect(g.do({ type: 'lift' }).wait(3).prompt).toBe('D1 is hot. Let it cool for 10 seconds.');
    expect(g.wait(20).prompt).not.toContain('hot');
  });
  it('a damaged part needs a new one, also after a turn (VA6)', () => {
    const g = player('light').build().bench().solderAll();
    g.w.partHeat.D1.damaged = true;
    expect(g.aim(null).prompt).toBe('D1 is damaged. Fit a new part.');
    g.go('place').do({ type: 'turn', ref: 'D1' });
    expect(g.prompt).toBe('D1 is damaged. Fit a new part.');
    expect(g.wait(5).prompt).toBe('D1 is damaged. Fit a new part.');
  });
  it('a lost pad never gets the advice to add flux', () => {
    const g = player('repair').bench();
    Object.assign(g.w.joints['R2.2'], { lifted: true, damage: 1 });
    expect(g.aim(g.s.spotPoint('R2.2', 'both')).prompt).toBe('This pad is lost. Continue with another joint.');
  });
  it('says at the third heating of an old joint that the bond is weaker', () => {
    const g = player('repair').bench();
    for (let i = 0; i < 3; i++) {
      g.care().w.applyFlux('C2.1');
      g.rest('C2.1').wait(3).do({ type: 'lift' }).wait(8);
    }
    expect(g.w.joints['C2.1'].reheats).toBe(3);
    expect(g.notices).toEqual(['Heated 3 times. The bond of this pad is weaker.']);
  });
});

describe('remove the solder first (D14, LP3)', () => {
  const use = (g: Player, id: string): Player => {
    g.care().tool('flux').click(g.pad(id)).tool('braid').click(g.pad(id)).rest(id);
    expect(g.w.iron.onBraid).toBe(true);
    return g.wait(3).do({ type: 'lift' }).wait(5);
  };
  it('refuses to turn a soldered part, and guides the player to take it off', () => {
    const g = player('repair').go('place').do({ type: 'turn', ref: 'D1' });
    const text = 'Remove the solder from both joints of D1 first: flux, braid, iron.';
    expect(g.refused).toEqual([text]);
    expect(g.v.selection.joint).toBe('D1.1');
    expect(g.wait(5).prompt).toBe(text);
    expect(g.bench().prompt).toBe('Put flux on D1 pad 1, and then lay the braid on it.');
    expect(g.v.removing).toEqual({ ref: 'D1', left: ['D1.1', 'D1.2'] });
    use(g, 'D1.1');
    expect(g.fill('D1.1')).toBeGreaterThan(0.2);
    expect(g.prompt).toBe('Put flux on D1 pad 1, and then lay the braid on it.');
    use(g, 'D1.1');
    // Advice about a bad joint is wrong while the player takes the part off.
    expect(g.v.coach?.id).not.toBe('repair-bad');
    expect(g.v.removing).toEqual({ ref: 'D1', left: ['D1.2'] });
    expect(g.go('place').do({ type: 'unplace', ref: 'D1' }).refused.at(-1)).toBe('Remove the solder from D1 pad 2 first: flux, braid, iron.');
    g.bench();
    use(g, 'D1.2');
    if (g.fill('D1.2') >= 0.2) use(g, 'D1.2');
    expect(g.tool('solder').aim(null).prompt).toBe('D1 is free of solder. Go to the place step to turn it or take it out.');
    const n = g.refused.length;
    const { flipped } = g.v.placed.D1;
    expect(g.go('place').do({ type: 'turn', ref: 'D1' }).v.placed.D1.flipped).toBe(!flipped);
    expect(g.refused).toHaveLength(n);
    expect(g.v.removing).toBe(null);
  });
  it('braid empties every joint of the two parts that can be reversed in two uses of 3 s', () => {
    const base = kit('repair');
    for (const fill of [1, 1.15]) {
      const joints: Record<string, Partial<JointState>> = { ...base.preset!.joints };
      for (const p of base.board.pads) joints[p.id] = { ...joints[p.id], solder: fill * solderTarget(p, base.board.thickness) };
      const g = new Player({ ...base, preset: { ...base.preset!, joints, bridges: [] } }).bench();
      for (const { id, slot } of base.board.pads) {
        if (slot === 'XU1') continue;
        use(use(g, id), id);
        expect([id, g.fill(id) < 0.2, g.w.joints[id].lifted]).toEqual([id, true, false]);
      }
    }
  });
  it('other projects keep the one-click turn', () => {
    const g = player('light').build().bench().solderAll().go('place').do({ type: 'turn', ref: 'D1' });
    expect(g.refused).toEqual([]);
  });
});

describe('texts', () => {
  it('the start tip of the project, and the first advice (D11)', () => {
    const g = new Player({ ...getProject('practice')!, startTip: { oxide: 0.9, tinned: 0 } }).build().bench();
    expect(g.w.tip).toMatchObject({ oxide: expect.closeTo(0.9, 1), tinned: 0 });
    expect(g.prompt).toBe('The tip is dark with oxide. Wipe the tip, and then tin it.');
    expect(g.do({ type: 'wipe' }).wait(0.7).prompt).toBe('The tip is dry. Tin the tip.');
    expect(g.do({ type: 'tin' }).wait(0.7).prompt).toContain('Choose a joint.');
  });
  it('the meter between supply and ground (FP15)', () => {
    const g = player('practice').build().bench().solderAll().go('test').do({ type: 'probe', a: 'tp-vcc', b: 'tp-gnd' });
    expect(g.prompt).toBe('No connection between VCC and GND. That is correct. You can switch the power on.');
    expect(g.v.meter.reading?.note).toBe(g.prompt);
    expect(g.do({ type: 'probe', a: 'tp-vcc', b: 'J1.4' }).prompt).toMatch(/Tap a place to start a new reading\.$/);
  });
  it('flux ends the advice about old solder (VA5)', () => {
    const g = player('repair').bench().aim(player('repair').s.spotPoint('R1.2', 'both')).wait(3);
    expect(g.v.coach?.id).toBe('repair-contact');
    g.tool('flux').click(g.pad('R1.2'));
    expect(g.v.coach).toBeNull();
  });
  it('a failed joint: try again, or go on (FP11)', () => {
    const g = player('practice').build().bench().joint('J1.1', 0.4);
    expect(g.w.report('J1.1').grade).not.toBe('good');
    expect(g.aim(null).prompt).toBe('Try this joint again, or go to the next joint.');
  });
});

describe('back from the result', () => {
  const ended = (fault: boolean) => {
    const g = player('light').build().bench().solderAll();
    if (fault) long(g, 'R1.1');
    return g.go('test').power().do({ type: 'finish' });
  };
  it('a missing star lets the player repair the board and finish again', () => {
    const g = ended(true);
    expect(g.v).toMatchObject({ phase: 'done', canReopen: true, score: { stars: 2 } });
    g.go('solder');
    expect(g.v).toMatchObject({ phase: 'solder', canReopen: false, score: null, power: { on: false } });
    expect(g.do({ type: 'trim-all' }).go('test').power().do({ type: 'finish' }).v.score!.stars).toBe(3);
  });
  it('is refused with all stars', () => {
    const g = ended(false);
    expect(g.v).toMatchObject({ phase: 'done', canReopen: false, score: { stars: 3 } });
    expect(g.go('solder').v.phase).toBe('done');
    expect(g.refused).toEqual(['This project is finished. Start it again to change it.']);
  });
});
