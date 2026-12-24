import { describe, expect, it } from 'vitest';
import type { JointState, PadDef, SessionView } from '../contract';
import { inputHint, jointName, jointStateText, shortText } from './words';

const view = (o: { phase?: string; prompt: string; down?: boolean; feeding?: boolean; joint?: string | null; tool?: string }) => ({
  phase: o.phase ?? 'solder', prompt: o.prompt, tool: o.tool ?? 'solder', aim: null, selection: { joint: o.joint ?? null, spot: 'both', feedTarget: 'joint' },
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
