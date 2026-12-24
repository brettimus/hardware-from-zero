import { describe, expect, it } from 'vitest';
import { PROJECTS } from '../projects';
import { spotPoint } from '../sim/geometry';
import { tipAt } from './contact';

describe('tipAt', () => {
  it('marks the pad and the lead at the usual place of every joint, for each tip of the project', () => {
    for (const p of PROJECTS) for (const tip of p.tips) for (const pad of p.board.pads) {
      expect(tipAt(p.board, spotPoint(p.board, pad.id, 'both', tip), tip), `${p.id} ${pad.id} ${tip}`).toEqual({ joint: pad.id, pad: true, lead: true });
    }
  });
  it('does not mark the lead when the tip is mostly above the pad', () => {
    const { board, tips } = PROJECTS[0];
    expect(tipAt(board, spotPoint(board, board.pads[0].id, 'pad', tips[0]), tips[0])).toMatchObject({ pad: true, lead: false });
  });
});
