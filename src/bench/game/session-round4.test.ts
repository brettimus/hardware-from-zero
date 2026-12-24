/** Tests for the decisions of playtest round 4. The ids (R1 to R15) are in the names. */
import { describe, expect, it } from 'vitest';
import type { Action, GameEvent, ISession, Phase, ProjectDef, Pt, Spot, ToolId } from '../contract';
import { getPart } from '../data/parts';
import { getProject } from '../projects';
import { solderAll } from '../sim/bots';
import { createSession } from './session';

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
const LATE = 'Lift the iron now. The flux burns off.';
/** One use of braid with flux and a clean tip. */
const braid = (g: Player, id: string): Player => g.care().tool('flux').click(g.pad(id)).tool('braid').click(g.pad(id)).rest(id).wait(3).do({ type: 'lift' }).wait(5);

describe('project 5: turn D1 (R1)', () => {
  it('goes from the refusal to the solder step, to the turn, and to the new joints, with no loop', () => {
    const g = player('repair').go('place').do({ type: 'turn', ref: 'D1' });
    expect(g.now).toEqual(['Remove the solder from both joints of D1 first: flux, braid, iron.', 'solder']);
    expect(g.v.focusPart).toBe('D1');
    g.bench();
    expect(g.now).toEqual(['Put flux on D1 pad 1, and then lay the braid on it.', 'flux']);
    braid(g, 'D1.1');
    expect(g.v.tool).toBe('solder');
    expect(g.now).toEqual(['Put flux on D1 pad 2, and then lay the braid on it.', 'flux']);
    braid(g, 'D1.2');
    expect(g.v.tool).toBe('solder');
    expect(g.now).toEqual(['D1 is free of solder. Turn D1.', 'turn:D1']);
    // The other hand can hold braid or flux: the advice stays the same.
    for (const tool of ['braid', 'flux'] as const) expect(g.tool(tool).aim(g.pad('D1.1')).now).toEqual(['D1 is free of solder. Turn D1.', 'turn:D1']);
    const { flipped } = g.v.placed.D1, { side } = g.v;
    g.care().do({ type: 'turn', ref: 'D1' });
    expect(g.refused).toHaveLength(1);
    expect(g.v).toMatchObject({ phase: 'solder', side, tool: 'solder', removing: null, focusPart: 'D1' });
    expect(g.v.placed.D1.flipped).toBe(!flipped);
    expect(g.aim(null).now).toEqual(['Solder D1 again.', 'rest']);
    for (const id of ['D1.1', 'D1.2']) g.care().joint(id);
    expect(g.v.removing).toBeNull();
    expect(g.prompt).not.toMatch(/D1 again|braid/);
    expect([g.w.electrical('D1.1'), g.w.electrical('D1.2')]).toEqual(['ok', 'ok']);
  });
  it('braid on an empty joint does not start the job again', () => {
    const g = player('repair').bench();
    braid(braid(g, 'D1.1'), 'D1.2').do({ type: 'turn', ref: 'D1' });
    braid(g, 'D1.1');
    expect(g.v.removing).toBeNull();
  });
  it('refuses a turn on the bench when solder holds the part, when the iron is down, and in other projects', () => {
    const g = player('repair').bench();
    const { flipped } = g.v.placed.D1;
    g.do({ type: 'turn', ref: 'D1' });
    expect(g.refused.at(-1)).toMatch(/^Remove the solder from both joints of D1 first/);
    g.rest('C2.1').do({ type: 'turn', ref: 'D1' });
    expect(g.refused.at(-1)).toBe('Lift the iron before you turn a part.');
    expect(g.v.placed.D1.flipped).toBe(flipped);
    expect(player('light').build().bench().do({ type: 'turn', ref: 'D1' }).refused.at(-1)).toBe('Go back to the place step to turn a part.');
  });
});

describe('braid (R2)', () => {
  it('goes out of the hand after the bridge is gone, and not before', () => {
    const base = kit('repair');
    const g = new Player({ ...base, preset: { ...base.preset!, bridges: [{ a: 'XU1.2', b: 'XU1.3', solder: 0.4 }] } }).bench().care();
    g.tool('flux').click(g.pad('XU1.2')).tool('braid').click(g.pad('XU1.2')).rest('XU1.2').wait(0.1).do({ type: 'lift' }).wait(2);
    expect(g.v.tool).toBe('braid');
    g.click(g.pad('XU1.2')).rest('XU1.2');
    for (let t = 0; t < 8 && g.w.bridges.length > 0; t += 1 / 60) g.wait(1 / 60);
    expect(g.do({ type: 'lift' }).wait(4).v.tool).toBe('solder');
  });
  it('gives no advice to use flux or braid on a good joint, and the next joint gets the wire', () => {
    const g = player('blinker').build().bench().care().joint('R1.1');
    for (const tool of ['braid', 'flux'] as const) expect(g.tool(tool).aim(g.pad('R1.1')).now).toEqual(['R1 pad 1 is good. Take the solder wire for the next joint.', 'next-joint']);
    expect(g.tool('braid').aim(null).do({ type: 'select', joint: 'R1.2' }).v.tool).toBe('solder');
  });
});

describe('time on the joint (R3, R4)', () => {
  it.each(['conical', 'chisel'] as const)('a reaction of 0.3 s to 0.5 s after "Enough solder" gives 90 %% to 130 %%, %s tip', (kind) => {
    for (const delay of [0.3, 0.4, 0.5]) {
      const g = new Player({ ...kit('practice'), tips: ['conical', 'chisel'] }).build().bench().do({ type: 'tip', kind }).care();
      for (const id of ['J1.1', 'J1.2']) {
        g.care().rest(id).wait(1.6).aim(g.s.feedPoint(id)).do({ type: 'press' });
        for (let t = 0; t < 6 && g.prompt !== 'Enough solder. Release.'; t += 1 / 60) g.wait(1 / 60);
        g.wait(delay).do({ type: 'release' }).wait(0.1);
        expect(g.fill(id), `${delay} s`).toBeGreaterThanOrEqual(0.9);
        expect(g.fill(id), `${delay} s`).toBeLessThanOrEqual(1.3);
        g.do({ type: 'lift' }).wait(4);
      }
    }
  });
  it('a release at the first word does not lead to "feed again"', () => {
    const g = player('practice').build().bench().care().rest('J1.1').wait(1.6);
    g.aim(g.s.feedPoint('J1.1')).do({ type: 'press' });
    for (let t = 0; t < 6 && g.prompt !== 'Enough solder. Release.'; t += 1 / 60) g.wait(1 / 60);
    g.do({ type: 'release' }).wait(0.6);
    expect(g.now).toEqual(['The joint is done. Lift the iron.', 'lift']);
  });
  it.each(['practice', 'light', 'blinker'])('%s: a stronger notice comes while the joint is still good', (id) => {
    const g = player(id).build().bench().care(), joint = id === 'practice' ? 'J1.2' : 'R1.1';
    g.rest(joint).wait(1.6).aim(g.s.feedPoint(joint)).do({ type: 'press' });
    for (let t = 0; t < 6 && g.fill(joint) < 1; t += 1 / 60) g.s.step(1 / 60);
    g.do({ type: 'release' }).wait(0.5);
    expect(g.prompt).toBe('The joint is done. Lift the iron.');
    for (let t = 0; t < 30 && !g.notices.includes(LATE); t += 1 / 60) g.s.step(1 / 60);
    expect(g.notices).toContain(LATE);
    expect(g.now).toEqual([expect.stringMatching(/^Lift the iron now\./), 'lift']);
    expect(g.wait(0.9).do({ type: 'lift' }).wait(4).w.report(joint).defects.filter((d) => d !== 'untrimmed')).toEqual([]);
  });
});

describe('after a failed test (R8, R10)', () => {
  it('names the joint, selects it, and offers a new try', () => {
    const g = player('practice').build().bench().solderAll();
    Object.assign(g.w.joints['J1.4'], { wetLead: 0.02 });
    g.go('test').power();
    expect(g.v.repair?.refs).toEqual(['J1.4']);
    expect(g.act).toBe('power-off');
    expect(g.power(false).act).toBe('solder');
    g.go('solder').aim(null);
    expect(g.v.selection.joint).toBe('J1.4');
    expect(g.v.focusPart).toBe('J1');
    expect(g.now).toEqual([expect.stringContaining('Check J1 pad 4.'), 'retry']);
    expect(g.prompt).not.toContain('here');
    // The button acts on the selected joint, so the code is not "retry" when that joint is a different one.
    g.do({ type: 'select', joint: 'J1.1' });
    expect(g.act).not.toBe('retry');
    expect(g.go('inspect').do({ type: 'select', joint: 'J1.4' }).now).toEqual([expect.stringContaining('Check J1 pad 4.'), 'retry']);
    g.go('solder').do({ type: 'retry', joint: 'J1.4' }).care().aim(null);
    expect(g.act).toBe('rest');
  });
  it('a damaged part leads to its replacement in each step', () => {
    const g = player('light').build().bench().solderAll();
    g.w.partHeat.D1.damaged = true;
    for (const phase of ['solder', 'inspect', 'place'] as const) {
      expect(g.go(phase).aim(null).now).toEqual(['D1 is damaged. Fit a new part.', 'replace:D1']);
      expect(g.v.focusPart).toBe('D1');
    }
  });
});

describe('Finish with S1 (R9)', () => {
  const S1 = (value: 0 | 1): Action => ({ type: 'input', ref: 'S1', value });
  const ready = () => player('switch').build().bench().solderAll().go('test').power();
  it('is refused before the test with S1 at on', () => {
    const g = ready().do({ type: 'finish' });
    expect(g.refused).toEqual(['Slide S1 to on and test the fan first.']);
    expect(g.v.phase).toBe('test');
    expect(g.act).toBe('input:S1');
  });
  it('gives the same result in both positions after that test', () => {
    for (const back of [false, true]) {
      const g = ready().do(S1(1));
      if (back) g.do(S1(0));
      expect(g.act).toBe('finish');
      g.do({ type: 'finish' });
      expect(g.v.score).toMatchObject({ stars: 3 });
      expect(g.v.power.result?.outputs.find((o) => o.kind === 'motor')).toMatchObject({ on: true });
    }
  });
});

describe('advice ends when it is done (R11)', () => {
  const advice = (id: string, when: string) => new Player({ ...kit(id), coach: [{ id: when, when, text: when }] });
  it('wipe and tin', () => {
    const p = getProject('practice')!;
    const g = new Player({ ...p, shop: null }).build().bench();
    expect(g.v.coach).not.toBeNull();
    g.do({ type: 'wipe' }).wait(0.7);
    expect(g.v.coach).not.toBeNull();
    g.do({ type: 'tin' }).wait(0.7);
    expect(g.v.coach?.id).not.toBe('practice-start');
  });
  it('cut', () => {
    const none = advice('light', 'long-leads').build().bench().solderAll();
    expect(none.go('inspect').v.coach).toBeNull();
    const g = advice('light', 'long-leads').build().bench().solderAll();
    g.w.joints['R1.1'].trimmed = false;
    expect(g.go('inspect').v.coach?.id).toBe('long-leads');
    expect(g.do({ type: 'trim-all' }).v.coach).toBeNull();
  });
  it('measure and power', () => {
    const a = advice('light', 'before-power').build().bench().solderAll().go('test');
    expect(a.v.coach?.id).toBe('before-power');
    const b = advice('light', 'power-fail').build({ D1: { flipped: true } }).bench().solderAll().go('test').power();
    expect(b.v.coach?.id).toBe('power-fail');
    expect(b.power(false).v.coach).toBeNull();
    expect(a.power().v.coach).toBeNull();
  });
});

describe('the IC in its socket (R12)', () => {
  it('gives one notice at the first contact, and none when the socket is empty', () => {
    const text = 'Take U1 out of its socket before you heat this joint.';
    const g = player('repair').bench();
    g.rest('XU1.2').wait(0.2).do({ type: 'lift' }).rest('XU1.3').wait(0.2);
    expect(g.notices.filter((t) => t === text)).toHaveLength(1);
    expect(player('blinker').build().bench().rest('XU1.2').wait(0.2).notices).not.toContain(text);
  });
});

describe('order of the joints (R15)', () => {
  it.each(['light', 'blinker', 'switch', 'sensor', 'ring'])('%s: low parts first, then the socket and modules, then tall parts', (id) => {
    const g = player(id).build().bench(), { slots, pads } = g.project.board;
    const order: string[] = [];
    for (let next = g.v.progress?.next; next; next = g.v.progress?.next) {
      const { slot } = pads.find((p) => p.id === next)!;
      if (order.at(-1) !== slot) order.push(slot);
      Object.assign(g.w.joints[next], { solder: g.w.joints[next].target, phase: 'solid' });
      g.do({ type: 'select', joint: next });
      if (order.length > 40) break;
    }
    const level = (ref: string) => ['axial', '0805', 'sot-23', 'sot-23-5'].includes(slots.find((s) => s.ref === ref)!.package) ? 0 : ['dip-8', 'module-edge', 'breakout-4'].includes(slots.find((s) => s.ref === ref)!.package) ? 1 : 2;
    const levels = order.map(level);
    expect(levels).toEqual([...levels].sort());
    expect(new Set(order).size).toBe(order.length);
  });
});

describe('mainAction agrees with the prompt', () => {
  /** Words that the prompt must have for each code. */
  const WORDS: Record<string, RegExp> = {
    wipe: /wipe the tip/i, tin: /tin the tip/i, rest: /\brest\b|heat it next|again|move it to the place|move the iron|solder wire/i, feed: /feed|wire|flows/i, lift: /lift|release/i,
    'next-joint': /next joint|choose a joint|another joint|check/i, retry: /try/i, 'cut-all': /cut/i, flux: /flux|repair/i, braid: /braid/i, turn: /turn/i, remove: /take .* out/i,
    place: /choose a part|go to the board|check|repair/i, plug: /push .* into/i, flip: /flip/i, solder: /solder/i, inspect: /inspect/i, test: /go to the test/i, measure: /measure|probe/i,
    'power-on': /switch the power on/i, 'power-off': /switch the power off/i, input: /slide/i, battery: /battery/i, finish: /finish/i, shop: /shop/i, replace: /fit a new part/i,
  };
  it.each(['practice', 'light', 'blinker', 'switch', 'repair', 'sensor', 'ring'])('%s, from the order to the result', (id) => {
    const g = player(id), wrong = new Set<string>();
    const look = () => {
      const { mainAction, prompt } = g.v;
      const code = mainAction?.split(':')[0];
      if (code !== undefined && !WORDS[code]?.test(prompt)) wrong.add(`${mainAction}: ${prompt}`);
    };
    const step = (fn: () => void) => { fn(); look(); g.wait(NOTICE); look(); };
    const NOTICE = 5;
    look();
    step(() => g.go('place'));
    step(() => g.build());
    step(() => g.bench());
    const first = g.v.progress?.next ?? g.project.board.pads[0].id;
    for (const tool of g.project.tools) for (const p of [null, g.pad(first), { x: 0, z: 0 }]) step(() => g.tool(tool).aim(p));
    if (g.project.tools.includes('solder')) g.tool('solder');
    step(() => g.care().rest(first));
    g.do({ type: 'lift' }).wait(4);
    g.rest(first);
    for (let t = 0; t < 2; t += 0.05) { g.wait(0.05); look(); }
    g.aim(g.s.feedPoint(first)).do({ type: 'press' });
    for (let t = 0; t < 2; t += 0.05) { g.wait(0.05); look(); }
    step(() => g.do({ type: 'release' }));
    step(() => g.do({ type: 'lift' }));
    step(() => g.go('inspect'));
    step(() => g.go('test'));
    step(() => g.go('solder').aim(null).solderAll());
    step(() => g.go('inspect'));
    step(() => g.go('place'));
    if (g.v.plug) step(() => g.do(...g.project.board.slots.filter((s) => s.mount === 'plug').map((s): Action => ({ type: 'place', ref: s.ref, partId: s.answer, flipped: false }))));
    step(() => g.go('test'));
    step(() => g.aim(g.pad(first)));
    step(() => g.aim(null).power());
    for (const i of g.project.inputs ?? []) step(() => g.do({ type: 'input', ref: i.ref, value: 1 }));
    step(() => g.do({ type: 'tap' }));
    step(() => g.power(false));
    for (const phase of ['solder', 'inspect', 'place', 'test'] as const) step(() => g.go(phase));
    if (g.project.battery) step(() => g.power().power(false).do({ type: 'battery' }));
    step(() => g.do({ type: 'finish' }));
    expect([...wrong]).toEqual([]);
  });
});

describe('prompts of the repair with the main button only (integration)', () => {
  /** Turn D1 and test again, so that the bridge at XU1 is the fault that the test names. */
  const atBridge = () => {
    const g = player('repair').bench();
    braid(braid(g, 'D1.1'), 'D1.2').do({ type: 'turn', ref: 'D1' });
    for (const id of ['D1.1', 'D1.2']) g.care().joint(id);
    return g.do({ type: 'trim-all' }).go('inspect').go('test').power().power(false).go('solder').aim(null);
  };
  it('takes U1 out, removes the bridge with braid, and pushes U1 in again', () => {
    const g = atBridge();
    expect(g.v.repair?.refs).toEqual(['XU1.2', 'XU1.3']);
    expect(g.now).toEqual(['Take U1 out of its socket before you heat this joint.', 'remove:U1']);
    expect(g.go('place').now).toEqual([expect.stringMatching(/Check XU1 pad 2 and XU1 pad 3\. Take U1 out of its socket first\.$/), 'remove:U1']);
    g.do({ type: 'unplace', ref: 'U1' });
    expect(g.act).toBe('solder');
    g.bench().aim(null);
    expect(g.now).toEqual(['Solder still joins XU1 pad 2 and XU1 pad 3. Put flux on XU1 pad 2, and then lay the braid on it.', 'flux']);
    g.tool('flux').click(g.pad('XU1.2'));
    expect(g.now).toEqual(['XU1 pad 2 has fresh flux. Lay the braid on it next.', 'braid']);
    braid(g, 'XU1.2');
    expect(g.w.bridges).toEqual([]);
    expect(g.act).toBe('plug:U1');
  });
  it('a finger leaves no aim point, and the prompt still knows the joint', () => {
    const g = player('repair').bench().do({ type: 'turn', ref: 'D1' });
    braid(g, 'D1.1').tool('flux').click(g.pad('D1.2')).aim(null);
    expect(g.v.selection.joint).toBe('D1.2');
    expect(g.now).toEqual(['D1 pad 2 has fresh flux. Lay the braid on it next.', 'braid']);
    g.tool('braid').click(g.pad('D1.2')).aim(null);
    expect(g.now).toEqual(['Rest the iron on the braid at D1 pad 2.', 'rest']);
  });
  it('an iron beside the braid gets the advice to go to the braid', () => {
    const g = player('repair').bench();
    g.tool('braid').click(g.pad('D1.1')).rest('D1.2');
    expect(g.now).toEqual(['The iron is not on the braid. Lift the iron, and rest it on D1 pad 1.', 'lift']);
  });
});
