/** The blue button is always the action that the prompt asks for (real sessions, no DOM). */
import { describe, expect, it } from 'vitest';
import type { Action, Phase, SessionView } from '../contract';
import { getPart } from '../data/parts';
import { createSession } from '../game/session';
import { getProject } from '../projects';
import { goodJoint, solderAll } from '../sim/bots';
import { faultInJoint, longLeads, mainAction, nextStep, remember, supplyCheck } from './next';

function start(id: string) {
  const project = { ...getProject(id)!, shop: null, startTip: undefined };
  const s = createSession(project, { seed: 1, getPart });
  const go = (...actions: Action[]) => { for (const a of actions) { s.dispatch(a); s.step(1 / 60); remember(s.view()); } };
  const phase = (p: Phase) => go({ type: 'phase', phase: p });
  const place = (flipped: string[] = []) => {
    phase('place');
    for (const x of project.board.slots) if (x.mount === 'solder' && !s.view().placed[x.ref]) go({ type: 'place', ref: x.ref, partId: x.answer, flipped: flipped.includes(x.ref) });
  };
  const solder = (trim = true) => {
    phase('solder');
    if (s.view().side !== project.board.solderSide) go({ type: 'flip' });
    const w = s.view().world!;
    if (trim) solderAll(w);
    else for (const p of project.board.pads) if (w.joints[p.id].hasLead && !w.joints[p.id].solder) goodJoint(w, p.id, { trim });
    w.ironHome();
    for (let i = 0; i < 60; i++) s.step(1 / 60);
  };
  /** Text of the prompt, and the main button when it is blue. */
  const now = () => { const v = s.view(), { main } = nextStep(v); return { prompt: v.prompt, blue: main?.ready ? main.label : null }; };
  /** Press the blue button. */
  const press = () => { const { main } = nextStep(s.view()); expect(main?.ready).toBe(true); go(main!.action); };
  return { s, go, phase, place, solder, now, press };
}

describe('next step', () => {
  it('asks for the long leads before the inspection, and Cut all leads does it', () => {
    const p = start('light');
    p.place(); p.solder(false);
    expect(longLeads(p.s.view()).length).toBeGreaterThan(0);
    expect(p.now()).toMatchObject({ prompt: expect.stringMatching(/^Cut the \d+ long leads\.$/), blue: 'Cut all leads' });
    p.press();
    expect(longLeads(p.s.view())).toEqual([]);
    expect(p.now().blue).toBe('Inspect joints');
  });

  it('goes back to the soldering while joints are open', () => {
    const p = start('light');
    p.place(); p.phase('solder'); p.phase('inspect');
    expect(p.now()).toMatchObject({ prompt: expect.stringContaining('Go back to the solder step'), blue: 'Back to soldering' });
  });

  it('pushes the chip into its socket after the soldering, and then goes to the test', () => {
    const p = start('blinker');
    p.place();
    expect(p.now().blue).not.toMatch(/Push/);
    p.solder();
    expect(p.now()).toEqual({ prompt: 'Push U1 into its socket.', blue: 'Push U1 into its socket' });
    p.press();
    expect(p.s.view().phase).toBe('place');
    p.press();
    expect(p.s.view().placed.U1?.partId).toBe('ic-ne555-dip8');
    expect(p.now().blue).toBe('Go to the test');
  });

  it('measures first, then uses the power, and then finishes', () => {
    const p = start('light');
    p.place(); p.solder(); p.phase('test');
    expect(p.now()).toMatchObject({ prompt: expect.stringMatching(/^Measure/), blue: 'Measure VCC to GND' });
    p.press();
    expect(supplyCheck(p.s.view())).toBe('ok');
    expect(p.now().blue).toBe('Power on');
    p.press();
    expect(p.now().blue).toBe('Finish');
  });

  it('leads to the part that the symptom names, and no skip action is blue during a repair', () => {
    const p = start('light');
    p.place(['D1']); p.solder(); p.phase('test'); p.press(); p.press();
    expect(p.s.view().power.result?.works).toBe(false);
    expect(p.now().blue).toBe('Power off');
    p.press();
    expect(faultInJoint(p.s.view())).toBe(false);
    expect(p.now().blue).toBe('Change or turn a part');
    p.press();
    expect(p.s.view()).toMatchObject({ phase: 'place', repair: { refs: ['D1'] } });
    expect(p.now()).toMatchObject({ prompt: expect.stringContaining('Check D1 here.'), blue: null });
    p.phase('solder');
    expect(p.now().blue).toBe(null);
  });

  it('slides S1 to on before the project can finish', () => {
    const p = start('switch');
    p.place(); p.solder(); p.phase('test'); p.press(); p.press();
    expect(p.now()).toMatchObject({ prompt: expect.stringContaining('Slide S1 to on'), blue: 'Slide S1 to on' });
    p.press();
    expect(p.now().blue).toBe('Finish');
  });

  it('plugs in the battery after a good test', () => {
    const p = start('ring');
    p.place(); p.solder(); p.phase('test'); p.press(); p.press();
    expect(p.now().blue).toBe('Power off');
    p.press();
    expect(p.now()).toEqual({ prompt: 'The board works. Plug in the battery.', blue: 'Plug in the battery' });
    p.press();
    expect(p.now()).toMatchObject({ prompt: expect.stringContaining('Finish the project.'), blue: 'Finish' });
  });
});

describe('the action that the session names', () => {
  const step = (p: ReturnType<typeof start>, code: string, more: Partial<SessionView> = {}, phase?: Phase) => {
    const { main, extra } = nextStep({ ...p.s.view(), ...more, mainAction: code } as SessionView, phase);
    return { blue: main?.ready ? main.label : null, action: main?.action, extra: extra?.label ?? null, blueExtra: !!extra?.ready };
  };
  it('has its part in the code', () => {
    expect(mainAction({ mainAction: 'turn:D1' } as SessionView)).toEqual({ kind: 'turn', ref: 'D1' });
    expect(mainAction({} as SessionView)).toBe(null);
  });
  it('has the only blue button in the solder step', () => {
    const p = start('light');
    p.place(); p.solder();
    expect(step(p, 'turn:D1')).toEqual({ blue: 'Turn D1', action: { type: 'turn', ref: 'D1' }, extra: 'Inspect joints', blueExtra: false });
    expect(step(p, 'replace:D1')).toMatchObject({ blue: 'Change D1', action: { type: 'phase', phase: 'place' }, blueExtra: false });
    // The board, the iron card, the tools and the result card have the controls for these.
    for (const code of ['wipe', 'tin', 'rest', 'feed', 'lift', 'next-joint', 'flux', 'braid']) expect(step(p, code), code).toMatchObject({ blue: null, blueExtra: false });
    expect(step(p, 'inspect').blue).toBe('Inspect joints');
  });
  it('offers the retry of a joint once: on its card, or else in the bar', () => {
    const p = start('light');
    p.place(); p.solder();
    p.go({ type: 'select', joint: 'D1.1' });
    expect(step(p, 'retry')).toMatchObject({ blue: 'Try again', action: { type: 'retry', joint: 'D1.1' } });
    expect(step(p, 'retry', { card: 'D1.1' }).blue).toBe(null);
  });
  it('goes back to the soldering after a refused turn, and turns the free part', () => {
    const p = start('light');
    p.place(); p.solder(); p.phase('place');
    expect(step(p, 'solder')).toMatchObject({ blue: 'Back to soldering', action: { type: 'phase', phase: 'solder' } });
    expect(step(p, 'turn:D1').blue).toBe('Turn D1');
    expect(step(p, 'replace:D1')).toMatchObject({ blue: 'Remove D1', action: { type: 'unplace', ref: 'D1' } });
  });
  it('has a quiet Turn button for the part that the place step is about', () => {
    const p = start('light');
    p.place();
    p.go({ type: 'flip' });
    if (p.s.view().side !== 'top') p.go({ type: 'flip' });
    expect(step(p, 'flip', { focusPart: 'D1' })).toMatchObject({ blue: 'Flip board to solder', extra: 'Turn D1', blueExtra: false });
    expect(step(p, 'flip', { focusPart: 'R1' }).extra).not.toBe('Turn R1');
  });
  it('covers the actions of the test step', () => {
    const p = start('switch');
    p.place(); p.solder(); p.phase('test');
    expect(step(p, 'measure').blue).toMatch(/^Measure /);
    expect(step(p, 'power-on').blue).toBe('Power on');
    expect(step(p, 'input:S1').blue).toBe('Slide S1 to on');
    expect(step(p, 'finish').blue).toBe('Finish');
  });
});

it('no button is blue at the joints while the player must wait', () => {
  const p = start('blinker');
  p.place(); p.solder();
  const wait = { ...p.s.view(), mainAction: undefined };
  for (const phase of ['solder', 'inspect'] as const) {
    const { main, extra } = nextStep(wait, phase);
    expect(!!main?.ready || !!extra?.ready, phase).toBe(false);
  }
});
