import { describe, expect, it } from 'vitest';
import type { JointState, PadDef, SessionView } from '../contract';
import { fixText, inputHint, jointName, jointStateText, shortText } from './words';

const view = (o: { phase?: string; prompt: string; down?: boolean; feeding?: boolean; joint?: string | null; tool?: string; act?: string }) => ({
  phase: o.phase ?? 'solder', prompt: o.prompt, tool: o.tool ?? 'solder', mainAction: o.act, aim: null, selection: { joint: o.joint ?? null, spot: 'both', feedTarget: 'joint' },
  world: { iron: { where: o.down ? 'down' : 'air', onBraid: false }, feed: { active: !!o.feeding } },
} as unknown as SessionView);
const near = { far: false };

describe('inputHint', () => {
  it('names the key, the mouse action and the touch action for the same prompt', () => {
    const v = view({ prompt: 'Hold to feed solder wire into the joint.', down: true });
    expect([inputHint(v, 'keys', near), inputHint(v, 'mouse', near), inputHint(v, 'touch', near)]).toEqual(['hold F', 'hold the button', 'hold just below the joint']);
  });
  it('says nothing while the player must wait', () => {
    expect(inputHint(view({ prompt: 'Wait. The lead is still too cold.', down: true }), 'keys', near)).toBe('');
    expect(inputHint(view({ prompt: 'Keep the board still while the solder freezes.' }), 'mouse', near)).toBe('');
  });
  it('asks for a lift when the prompt does', () => {
    expect(inputHint(view({ prompt: 'The tip heats only the pad. Lift the iron, and rest it where the pad and the lead meet.', down: true }), 'keys', near)).toBe('Space');
  });
  it('asks for a joint before the key that acts on it', () => {
    expect(inputHint(view({ prompt: 'Rest the iron on the next joint, or inspect your joints.', joint: 'R1.1' }), 'keys', near)).toBe('arrow keys');
    expect(inputHint(view({ prompt: 'Rest the tip on the pad and the lead of R1.', joint: 'R1.1' }), 'keys', near)).toBe('Enter');
  });
  it('names Wipe and Tin also in the view of the whole board', () => {
    const v = view({ prompt: 'The tip is dark with oxide. Wipe the tip, and then tin it.', joint: 'R1.1' });
    expect([inputHint(v, 'keys', { far: true }), inputHint(v, 'mouse', { far: true })]).toEqual(['W', 'press Wipe']);
    expect(inputHint(view({ prompt: 'Tin the tip.' }), 'keys', { far: true })).toBe('T');
    expect(inputHint(view({ prompt: 'Rest the tip on the pad and the lead of R1.' }), 'mouse', { far: true })).toBe('click a joint');
  });
  it('names the tool until the player has it in the hand (P4)', () => {
    const prompt = 'Put flux on D1 pad 1, and then lay the braid on it.', kinds = ['mouse', 'touch', 'keys'] as const;
    expect(kinds.map((k) => inputHint(view({ prompt, act: 'flux', joint: 'D1.1' }), k, near))).toEqual(['press Flux', 'press Flux', '2']);
    expect(inputHint(view({ prompt, act: 'flux', tool: 'flux', joint: 'D1.1' }), 'touch', near)).toBe('tap the joint');
    expect(inputHint(view({ prompt: 'D1 pad 1 has fresh flux. Lay the braid on it next.', act: 'braid', tool: 'flux', joint: 'D1.1' }), 'touch', near)).toBe('press Braid');
  });
  it('asks for the release only when the prompt does', () => {
    expect(inputHint(view({ prompt: 'Solder flows into the joint.', down: true, feeding: true }), 'keys', near)).toBe('');
    expect(inputHint(view({ prompt: 'Enough solder. Release.', down: true, feeding: true }), 'keys', near)).toBe('release F');
  });
});

it('names a joint by its part and its pad', () => {
  expect(jointName({ slot: 'R1', index: 2 } as PadDef)).toBe('R1 pad 2');
});

describe('jointStateText', () => {
  const joint = (o: Partial<JointState>) => ({ hasLead: true, lifted: false, phase: 'none', ...o }) as JointState;
  it('gives the state and not the grade', () => {
    expect(jointStateText(joint({}))).toBe('no solder');
    expect(jointStateText(joint({ phase: 'solid' }))).toBe('soldered');
    expect(jointStateText(joint({ phase: 'solid', lifted: true }))).toBe('the pad is lifted');
    expect(jointStateText(undefined)).toBe('no part');
    // A grade that the player saw on the result card.
    expect(jointStateText(joint({ phase: 'solid' }), 'rework')).toBe('soldered, needs rework');
    expect(jointStateText(joint({ phase: 'none' }), 'rework')).toBe('no solder');
  });
});

describe('shortText', () => {
  it('keeps full sentences up to the limit', () => {
    const t = 'The lead reached 150.5 °C. This solder melts at 183 °C. Heat both together.';
    expect(shortText(t, 60)).toBe('The lead reached 150.5 °C. This solder melts at 183 °C.');
    expect(shortText(t, 10)).toBe('The lead reached 150.5 °C.');
    expect(shortText('', 10)).toBe('');
  });
});

describe('fixText', () => {
  it('never cuts the repair to its first sentence', () => {
    const t = 'Add flux first. Then rest the tip where the pad and the lead meet, and heat both together for about 2 seconds.';
    expect(fixText(t, 76)).toBe(t);
  });
  it('leaves out more advice that does not fit', () => {
    const first = 'Add flux, then heat the pad and the lead together until the solder flows.';
    expect(fixText(`${first} Next time, stop the wire sooner.`, 76)).toBe(first);
    expect(fixText('Next time, stop the wire sooner.', 10)).toBe('Next time, stop the wire sooner.');
  });
});
