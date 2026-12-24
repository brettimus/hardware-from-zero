/** Regression tests for the findings of the first playtest. The ids are in the names. */
import { describe, expect, it } from 'vitest';
import { type Action, type GameEvent, type ISession, type Phase, type ProjectDef, type Pt, type Spot, type TipKind, type ToolId } from '../contract';
import { getPart } from '../data/parts';
import { getProject, PROJECTS } from '../projects';
import { solderAll } from '../sim/bots';
import { createSession, startsFlipped } from './session';

class Player {
  readonly s: ISession;
  readonly events: GameEvent[] = [];
  /** Each new prompt, in order. */
  prompts: string[] = [];
  constructor(readonly project: ProjectDef, seed = 1) {
    this.s = createSession(project, { seed, getPart });
    this.s.on((e) => this.events.push(e));
  }
  get v() { return this.s.view(); }
  get w() { return this.v.world!; }
  get prompt() { return this.v.prompt; }
  get notices() { return this.events.flatMap((e) => (e.type === 'notice' ? [e.text] : [])); }
  get coached() { return this.events.flatMap((e) => (e.type === 'coach' ? [e.id] : [])); }
  get refused() { return this.events.flatMap((e) => (e.type === 'refused' ? [e.reason] : [])); }
  private note(): void { if (this.prompts.at(-1) !== this.prompt) this.prompts.push(this.prompt); }
  do(...actions: Action[]): this { for (const a of actions) { this.s.dispatch(a); this.note(); } return this; }
  go(phase: Phase): this { return this.do({ type: 'phase', phase }); }
  aim(p: Pt | null): this { return this.do({ type: 'aim', p }); }
  tool(tool: ToolId): this { return this.do({ type: 'tool', tool }); }
  wait(s: number): this { for (let t = 0; t < s - 1e-9; t += 1 / 60) { this.s.step(1 / 60); this.note(); } return this; }
  until(done: () => boolean, max = 15): this {
    for (let t = 0; t < max && !done(); t += 1 / 60) { this.s.step(1 / 60); this.note(); }
    expect(done()).toBe(true);
    return this;
  }
  click(p: Pt): this { return this.aim(p).do({ type: 'press' }, { type: 'release' }); }
  rest(id: string, spot: Spot = 'both'): this { return this.click(this.s.spotPoint(id, spot)); }
  fill(id: string): number { const j = this.w.joints[id]; return j.solder / j.target; }
  feedTo(id: string, k: number): this {
    return this.aim(this.s.feedPoint(id)).do({ type: 'press' }).until(() => this.fill(id) >= k).do({ type: 'release' });
  }
  /** Put the correct parts in place, except the ones that push into a socket. */
  build(): this {
    this.go('place');
    for (const s of this.project.board.slots) if (s.mount === 'solder' && !this.v.placed[s.ref]) this.do({ type: 'place', ref: s.ref, partId: s.answer, flipped: false });
    return this;
  }
  bench(): this {
    this.build().go('solder');
    if (this.v.side !== this.project.board.solderSide) this.do({ type: 'flip' });
    this.prompts = [];
    return this;
  }
  solderAll(): this { solderAll(this.w); return this.wait(0.1); }
  power(on = true): this { return this.do({ type: 'power', on }); }
}
const kit = (id: string): ProjectDef => ({ ...getProject(id)!, shop: null });
const player = (id: string, seed?: number) => new Player(kit(id), seed);
const withCoach = (id: string, ...when: string[]): ProjectDef => ({ ...kit(id), coach: when.map((w) => ({ id: w, when: w, text: w })) });
const FREEZE = 'Keep the board still while the solder freezes.';
const NEXT = 'Rest the iron on the next joint, or inspect your joints.';
const FEED = 'Hold to feed solder wire into the joint.';
const FLOW = 'Solder flows into the joint.';

describe('prompts of one good joint (NEW1, NEW3, PHO6, KEY2)', () => {
  const joint = (g: Player, id: string, k: number) => g.rest(id).aim(g.s.feedPoint(id)).until(() => g.prompt === FEED, 4).feedTo(id, k).until(() => g.prompt === 'Lift the iron.', 2).do({ type: 'lift' }).wait(4);
  it('in the project with live heat', () => {
    const g = joint(player('practice').bench(), 'J1.2', 1.15);
    expect(g.w.report('J1.2').grade).toBe('good');
    expect(g.prompts).toEqual([
      'Rest the tip on the pad and the lead of J1 pad 2.', 'Wait. The pad and the lead are still too cold.', 'Wait. The pad is still too cold.',
      FEED, FLOW, 'Enough solder. Release.', 'Lift the iron.', FREEZE, NEXT,
    ]);
  });
  it.each([['light', 'R1.1'], ['blinker', 'XU1.3'], ['sensor', 'C1.1']])('in project %s, with no live heat', (id, pad) => {
    const g = joint(player(id).bench(), pad, 1.2);
    expect(g.w.report(pad).defects.filter((d) => d !== 'untrimmed')).toEqual([]);
    expect(g.prompts.filter((p) => !p.startsWith('Wait. The solder still spreads'))).toEqual([
      `Rest the tip on the pad and the lead of ${pad.replace('.', ' pad ')}.`, 'Wait about one second for the pad and the lead to heat.', FEED, FLOW, 'Lift the iron.', FREEZE, NEXT,
    ]);
  });
  it.each<[Spot, string, string]>([['pad', 'pad', 'lead'], ['lead', 'lead', 'pad']])('a tip on the %s only never gets the advice to feed or to go on', (spot, warm, cold) => {
    const g = player('practice').bench().rest('J1.4', spot).aim(player('practice').s.feedPoint('J1.4')).wait(3);
    const move = `The tip heats only the ${warm}. Lift the iron, and rest it where the pad and the lead meet.`;
    expect(g.prompt).toBe(move);
    g.prompts = [];
    g.feedTo('J1.4', 1);
    expect(g.prompts.slice(0, -1).at(-1)).toBe(`The ${cold} is still too cold. Release the wire.`);
    expect(g.prompt).toBe(move);
    expect(g.prompts).not.toContain(FLOW);
  });
  it('says that there is too much solder, only with live heat', () => {
    const g = player('practice').bench().rest('J1.2').wait(1.5).feedTo('J1.2', 2);
    expect(g.prompts.slice(-4)).toEqual([FLOW, 'Enough solder. Release.', 'Too much solder. Release.', 'Lift the iron.']);
    const h = player('light').bench().rest('R1.1').wait(1.5).feedTo('R1.1', 2);
    expect(h.prompts.slice(-3)).toEqual([FEED, FLOW, 'Lift the iron.']);
  });
  it('asks for more solder after a feed that was too short', () => {
    expect(player('light').bench().rest('R1.1').wait(1.5).feedTo('R1.1', 0.4).wait(0.3).prompt).toBe(FEED);
  });
  it.each<[TipKind, RegExp]>([['conical', /use the chisel tip\.$/], ['chisel', /^Hold to feed/]])('a plane pad with the %s tip', (kind, text) => {
    const g = player('switch').bench().do({ type: 'tip', kind });
    expect(g.rest('Q1.3').aim(g.s.feedPoint('Q1.3')).wait(4).prompt).toMatch(text);
  });
  it('uses no words for one input device', () => {
    const g = player('practice').bench().rest('J1.2').wait(1.5).feedTo('J1.2', 1.2).do({ type: 'lift' }).wait(4);
    const all = [...g.prompts, player('light').build().prompt, player('repair').go('inspect').prompt, player('light').bench().do({ type: 'press' }).prompt];
    for (const p of all) expect(p).not.toMatch(/\b(press|click|key|mouse|finger|pick)/i);
  });
});

describe('the next step (NEW9)', () => {
  it('after the last joint, a retry and a tap test', () => {
    const g = player('practice').bench().solderAll().aim(player('practice').s.spotPoint('J1.6', 'both'));
    expect(g.prompt).toBe('All joints have solder. Inspect your joints.');
    expect(g.go('inspect').prompt).toBe('Choose a joint to read its report.');
    expect(g.do({ type: 'retry', joint: 'J1.2' }).prompt).toBe('J1 pad 2 has no solder. Go back to the solder step.');
    g.go('solder').solderAll().go('test').power();
    expect(g.prompt).toContain('Do the tap test');
    expect(g.v.coach?.id).toBe('practice-ok');
    g.do({ type: 'tap' });
    expect(g.prompt).toBe('The board still works after the tap test. Finish the project.');
    expect(g.v.coach).toBeNull();
    expect(g.do({ type: 'finish' }).v.coach).toBeNull();
  });
  it('old solder with no flux: flux comes before heat', () => {
    const g = player('repair').bench().aim(player('repair').s.spotPoint('R1.1', 'both'));
    expect(g.prompt).toBe('R1 pad 1 has solder. Add flux before you heat it again, or inspect your joints.');
    g.w.applyFlux('R1.1');
    expect(g.prompt).toBe('Rest the tip on the pad and the lead of R1 pad 1.');
  });
});

describe('coach (THR7, THR13, PHO9)', () => {
  it('gives no flux advice on old solder that has flux', () => {
    const g = new Player(withCoach('repair', 'first-contact', 'old-joint-no-flux')).bench();
    g.w.applyFlux('R1.1');
    g.rest('R1.1').wait(3);
    expect(g.coached).toEqual([]);
    g.do({ type: 'lift' }).wait(5).aim(g.s.spotPoint('R2.1', 'both')).wait(0.1);
    expect(g.w.iron.where).toBe('air');
    expect(g.coached).toEqual(['old-joint-no-flux']);
  });
  it('drops a step whose condition ended while it waited, and shows it the next time', () => {
    const g = new Player(withCoach('switch', 'first-contact', 'plane-pad')).bench();
    g.rest('Q1.3').wait(0.5).do({ type: 'lift' }).wait(3);
    expect(g.coached).toEqual(['first-contact']);
    g.rest('Q1.3').wait(0.1);
    expect(g.coached).toEqual(['first-contact', 'plane-pad']);
  });
  it('asks to keep still only after a lift that leaves liquid solder', () => {
    const g = new Player(withCoach('practice', 'first-lift')).bench().rest('J1.1').wait(0.5).do({ type: 'lift' });
    expect(g.coached).toEqual([]);
    g.rest('J1.1').wait(1.5).feedTo('J1.1', 1).do({ type: 'lift' });
    expect(g.coached).toEqual(['first-lift']);
  });
  it('removes the advice of the old phase', () => {
    const g = player('practice').bench().solderAll().go('test').power();
    expect(g.v.coach?.id).toBe('practice-ok');
    expect(g.go('solder').v.coach?.id).not.toBe('practice-ok');
  });
});

describe('direction of a polarized part (THR2, NEW8)', () => {
  const place = (seed: number, flipped?: boolean) => player('light', seed).go('place').do({ type: 'place', ref: 'D1', partId: 'led-red-5mm', ...(flipped === undefined ? {} : { flipped }) });
  it('depends only on the seed and the place, and about half are reversed', () => {
    const list = Array.from({ length: 400 }, (_, seed) => place(seed).v.placed.D1.flipped);
    expect(list).toEqual(list.map((_, seed) => startsFlipped(seed, 'D1')));
    expect(list.filter(Boolean).length).toBeGreaterThan(160);
    expect(list.filter(Boolean).length).toBeLessThan(240);
    const refs = PROJECTS.flatMap((p) => p.board.slots.filter((s) => s.polarized).map((s) => s.ref));
    expect(new Set(refs.map((r) => startsFlipped(1, r))).size).toBe(2);
  });
  it('uses a given direction, and leaves parts without polarity alone', () => {
    for (let seed = 0; seed < 8; seed++) {
      expect(place(seed, false).v.placed.D1.flipped).toBe(false);
      expect(place(seed, true).v.placed.D1.flipped).toBe(true);
      expect(place(seed).do({ type: 'place', ref: 'R1', partId: 'res-220r-axial' }).v.placed.R1.flipped).toBe(false);
    }
  });
  it('asks for a check until the player turns the part or goes on', () => {
    const g = place(1);
    expect(g.prompt).toBe('Check the direction of D1 against the mark on the board. Turn the part if needed.');
    expect(g.wait(10).prompt).toContain('Check the direction of D1');
    expect(g.do({ type: 'turn', ref: 'D1' }).prompt).toBe('Choose a part, and then choose a place on the board.');
  });
});

describe('the IC goes into its socket last (TEA3)', () => {
  const push: Action = { type: 'place', ref: 'U1', partId: 'ic-ne555-dip8', flipped: false };
  it('leads through solder, a check for shorts, the IC and power', () => {
    const g = player('blinker').build();
    expect(g.prompt).toContain('U1 goes into its socket after you solder the socket.');
    expect(g.coached).toContain('blinker-placed');
    expect(g.do(push).refused).toEqual(['Solder the socket first. Push the IC in when the joints are cold.']);
    g.bench().solderAll().go('inspect').go('test');
    expect(g.prompt).toBe('Measure between supply and ground first. Then go back to the place step, and push U1 into its socket.');
    const { supply, ground } = { supply: g.project.board.probes.find((p) => p.net === 'VCC')!.id, ground: g.project.board.probes.find((p) => p.net === 'GND')!.id };
    g.do({ type: 'probe', a: supply, b: ground }, { type: 'press' }, { type: 'aim', p: null });
    expect(g.v.habits.checkedShorts).toBe(true);
    g.power();
    expect(g.refused.at(-1)).toBe('Push U1 into its socket XU1 before you switch the power on. Go back to the place step.');
    expect(g.v.power.on).toBe(false);
    const solder = () => Object.values(g.w.joints).map((j) => [j.id, j.phase, j.solder, j.wetPad, j.wetLead]);
    const joints = solder();
    g.go('place').do(push).go('test').power();
    expect(solder()).toEqual(joints);
    expect(g.v.power.result?.works).toBe(true);
    // The IC adds no solder, so the check for shorts still counts.
    expect(g.v.habits.checkedShorts).toBe(true);
  });
});

describe('damage from power (NEW7, THR6)', () => {
  /** The light with a solder bridge past the resistor, so that nothing limits the LED current. */
  const burnt = () => {
    const g = new Player(getProject('light')!).go('shop');
    for (const [partId, qty] of [['res-220r-axial', 10], ['led-red-5mm', 5], ['hold-cr2032', 1]] as const) g.do({ type: 'buy', partId, qty });
    g.go('place');
    for (const [ref, partId] of [['BT1', 'hold-cr2032'], ['R1', 'res-220r-axial'], ['D1', 'led-red-5mm']]) g.do({ type: 'place', ref, partId, flipped: false });
    g.bench().solderAll();
    g.w.bridges.push({ a: 'R1.1', b: 'R1.2', solder: 0.4 });
    return g.go('test').power();
  };
  const fixR1 = (g: Player) => g.go('place').do({ type: 'unplace', ref: 'R1' }, { type: 'place', ref: 'R1', partId: 'res-220r-axial' });
  it('a burnt LED stays dead until the player fits a new one', () => {
    const g = burnt();
    expect(g.v.power.result?.outputs).toContainEqual(expect.objectContaining({ kind: 'led', burnt: true }));
    expect(g.w.partHeat.D1.damaged).toBe(true);
    // The iron did nothing wrong, so the joints of the LED stay good.
    expect(['D1.1', 'D1.2'].map((id) => g.w.report(id).grade)).toEqual(['good', 'good']);
    fixR1(g).do({ type: 'turn', ref: 'D1' }, { type: 'turn', ref: 'D1' });
    expect(g.wait(5).prompt).toBe('D1 is damaged. Remove it, and put a new part there.');
    g.bench().solderAll().go('test').power();
    expect(g.w.partHeat.D1.damaged).toBe(true);
    expect(g.v.power.result?.works).toBe(false);
    const spares = g.v.inventory['led-red-5mm'];
    g.go('place').do({ type: 'unplace', ref: 'D1' });
    expect(g.v.inventory['led-red-5mm']).toBe(spares);
    expect(g.prompt).toContain('The current destroyed D1');
    g.bench().solderAll().go('test').power();
    expect(g.w.partHeat.D1.damaged).toBe(false);
    expect(g.v.power.result?.works).toBe(true);
    expect(g.do({ type: 'finish' }).v.score).toMatchObject({ works: true, allGood: true, thrifty: false });
  });
  it('a smoked capacitor needs the spare of the kit, also after a turn', () => {
    const base = kit('repair');
    const g = new Player({ ...base, preset: { ...base.preset!, bridges: [], placed: base.preset!.placed.map((p) => ({ ...p, flipped: p.ref === 'C1' })) } });
    g.go('test').power();
    expect(g.v.power.result?.outputs).toContainEqual({ kind: 'smoke', ref: 'C1' });
    g.go('place').do({ type: 'turn', ref: 'C1' }).bench().solderAll();
    expect(g.w.partHeat.C1.damaged).toBe(true);
    g.go('place').do({ type: 'unplace', ref: 'C1' });
    expect(g.v.inventory).toEqual({ 'cap-10u-radial': 1 });
    expect(g.bench().w.partHeat.C1.damaged).toBe(false);
  });
});

describe('notices (KEY7, THR8, THR9)', () => {
  const tapped = (wetLead: number) => {
    const g = player('practice').bench().solderAll();
    for (const id of ['J1.3', 'J1.4']) Object.assign(g.w.joints[id], { wetLead });
    return g.go('test').power().do({ type: 'tap' });
  };
  it('tap test: every joint held', () => {
    expect(tapped(0.95).notices).toEqual(['Nothing changed. Every joint held.']);
  });
  it('tap test: weak joints opened', () => {
    const g = tapped(0.3);
    expect(g.notices).toEqual(['2 weak joints opened in the tap test: J1 pad 3, J1 pad 4.']);
    expect(g.do({ type: 'tap' }).notices.at(-1)).toBe('Nothing changed. No more joints opened.');
  });
  const centre = (id: string): Pt => { const p = kit('repair').board.pads.find((q) => q.id === id)!; return { x: p.x, z: p.z }; };
  const bridged = () => {
    const base = kit('repair');
    const g = new Player({ ...base, preset: { ...base.preset!, bridges: [{ a: 'XU1.2', b: 'XU1.3', solder: 0.4 }] } }).bench();
    g.w.applyFlux('XU1.2');
    return g;
  };
  it('a bridge that braid cleared', () => {
    const g = bridged().tool('braid').click(centre('XU1.2')).rest('XU1.2');
    g.until(() => g.w.bridges.length === 0, 8);
    expect(g.notices).toEqual(['The bridge is gone. Lift the iron.']);
    expect(g.prompt).toBe('The bridge is gone. Lift the iron.');
    expect(g.fill('XU1.2')).toBeGreaterThan(0.6);
    // Too long on the braid: the joint is nearly empty.
    g.wait(3).do({ type: 'lift' }).wait(4);
    expect(g.prompt).toBe('XU1 pad 2 needs more solder now. Add flux, and then heat the joint and feed solder wire.');
  });
  it('a bridge that flux cleared', () => {
    const g = bridged();
    for (const id of ['XU1.2', 'XU1.3']) g.w.joints[id].solder = g.w.joints[id].target * 0.8;
    g.rest('XU1.2').until(() => g.w.bridges.length === 0, 6);
    expect(g.notices).toEqual(['The bridge is gone. Lift the iron.']);
    expect(g.prompt).toBe('The bridge is gone. Lift the iron.');
  });
  it('a retry that removes a bridge says nothing about the iron', () => {
    const base = kit('practice');
    const g = new Player(base).bench().solderAll();
    g.w.bridges.push({ a: 'J1.1', b: 'J1.2', solder: 0.4 });
    expect(g.do({ type: 'retry', joint: 'J1.1' }).notices).toEqual([]);
  });
  it('a pad that lifted, and a part that the heat damaged', () => {
    const g = player('light').bench().do({ type: 'temp', c: 450 }).wait(20).rest('D1.1').wait(40);
    expect(g.notices).toContain('The pad lifted from the board. It was heated too long.');
    expect(g.notices).toContain('D1 was hot for too long, and it is damaged. Fit a new part.');
    expect(g.prompt).toBe('The pad of this joint lifted from the board. Lift the iron.');
  });
});

describe('habits (SUR14)', () => {
  it.each(['sensor', 'ring', 'practice'])('trimmedLeads stays unknown in project %s, which has no long lead', (id) => {
    const g = player(id).bench().solderAll().do({ type: 'trim-all' }).go('test').power().do({ type: 'finish' });
    expect(g.v.phase).toBe('done');
    expect(g.v.habits.trimmedLeads).toBeUndefined();
  });
});
