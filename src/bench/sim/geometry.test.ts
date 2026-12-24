import { describe, expect, it } from 'vitest';
import type { IronState, PackageId, Spot, TipKind } from '../contract';
import { footprint, rotate, type Rot } from './footprints';
import { contactPreview, contactAt, feedPoint, feedTargetAt, nearestJoint, padById, padOutward, solderTarget, spotPoint } from './geometry';
import { smdBoard, thtBoard } from './world-fixtures';

const tht = thtBoard();
const smd = smdBoard();
const boards = [tht, smd];
const tips: TipKind[] = ['conical', 'chisel'];
const iron = (x: number, z: number, where: IronState['where'] = 'down'): IronState => ({ where, x, z, joint: null, padK: 0, leadK: 0, onBraid: false });

/** Every supported package at every rotation, on its own board. */
function packages() {
  const list: [PackageId, number][] = [['axial', 2], ['led-5mm', 2], ['radial-cap', 2], ['disc-cap', 2], ['dip-8', 8], ['header', 6], ['to-92', 3], ['to-220', 3],
    ['coin-holder', 2], ['slide-switch', 3], ['terminal-2', 2], ['wire-pair', 2], ['0805', 2], ['sot-23', 3], ['sot-23-5', 5], ['jst-ph-2', 2], ['module-edge', 12], ['breakout-4', 4]];
  return list.flatMap(([pkg, pins]) => ([0, 90, 180, 270] as Rot[]).map((rot) => {
    const base = pkg === 'header' ? thtBoard() : smdBoard();
    const pads = footprint(pkg, pins).pads.map((p, i) => {
      const at = rotate({ x: p.dx, z: p.dz }, rot);
      const turn = rot % 180 !== 0;
      return { id: `P${i + 1}`, x: at.x, z: at.z, side: base.solderSide, kind: p.kind, shape: p.shape, w: turn ? p.h : p.w, h: turn ? p.w : p.h, hole: p.hole, net: `n${i}`, slot: 'X1', index: i + 1 };
    });
    const slot = { ...base.slots[0], ref: 'X1', package: pkg, pins, x: 0, z: 0, rot, pads: pads.map((p) => p.id) };
    return { name: `${pkg} at ${rot}`, board: { ...base, pads, slots: [slot] } };
  }));
}

describe('contactAt', () => {
  it('touches only the lead at the centre of a through-hole pad', () => {
    for (const tip of tips) expect(contactAt(tht, tht.pads[2], tip)).toEqual({ joint: 'J1.3', padK: 0, leadK: 1 });
  });

  it('touches only the pad at its outer edge', () => {
    const p = tht.pads[2];
    const c = contactAt(tht, { x: p.x, z: p.z + 0.9 }, 'conical');
    expect(c.joint).toBe('J1.3');
    expect(c.padK).toBeGreaterThan(0.8);
    expect(c.leadK).toBe(0);
  });

  it('touches nothing on bare board', () => {
    expect(contactAt(tht, { x: 20, z: 5 }, 'chisel')).toEqual({ joint: null, padK: 0, leadK: 0 });
  });

  it('lets the chisel tip touch both over a wider range', () => {
    for (const [def, id, dir] of [[tht, 'J1.3', { x: 0, z: 1 }], [smd, 'C1.1', { x: -1, z: 0 }]] as const) {
      const pad = padById(def, id);
      const range = (tip: TipKind) => {
        let n = 0;
        for (let d = -1; d <= 2; d += 0.02) {
          const c = contactAt(def, { x: pad.x + dir.x * d, z: pad.z + dir.z * d }, tip);
          if (c.joint === id && Math.min(c.padK, c.leadK) > 0.6) n++;
        }
        return n * 0.02;
      };
      expect(range('conical')).toBeGreaterThan(0.25);
      expect(range('chisel')).toBeGreaterThan(range('conical') * 1.5);
    }
  });
});

describe('nearestJoint', () => {
  it('finds the pad under the point, the nearest pad within reach, or nothing', () => {
    expect(nearestJoint(tht, tht.pads[0], 0)).toBe('J1.1');
    expect(nearestJoint(tht, { x: tht.pads[0].x - 1.5, z: 0 }, 1)).toBe('J1.1');
    expect(nearestJoint(tht, { x: tht.pads[0].x - 1.5, z: 0 }, 0.4)).toBeNull();
  });
});

describe('surface pads', () => {
  it('have the bare part on the side away from the component', () => {
    expect(padOutward(smd, padById(smd, 'C1.1'))).toEqual({ x: -1, z: 0 });
    expect(padOutward(smd, padById(smd, 'U1.5'))).toEqual({ x: 1, z: 0 });
    expect(padOutward(smd, padById(smd, 'Q1.1'))).toEqual({ x: -1, z: 0 });
  });

  it('touch the terminal on the inner side and the pad on the outer side', () => {
    const p = padById(smd, 'C1.2');
    const inner = contactAt(smd, { x: p.x - 0.7, z: p.z }, 'conical');
    const outer = contactAt(smd, { x: p.x + 0.7, z: p.z }, 'conical');
    expect(inner.leadK).toBe(1);
    expect(inner.padK).toBeLessThan(0.1);
    expect(outer.padK).toBe(1);
    expect(outer.leadK).toBeLessThan(0.1);
  });
});

describe('spotPoint and feedPoint', () => {
  const want: Record<Spot, (c: { padK: number; leadK: number }) => boolean> = {
    pad: (c) => c.padK > 0.5 && c.leadK < 0.05,
    lead: (c) => c.leadK > 0.4 && c.padK < 0.05,
    both: (c) => c.padK > 0.9 && c.leadK > 0.9,
  };
  it('give the named contact on every package, rotation and tip', () => {
    for (const { name, board } of packages()) for (const pad of board.pads) for (const tip of tips) for (const spot of ['pad', 'both', 'lead'] as const) {
      const c = contactAt(board, spotPoint(board, pad.id, spot, tip), tip);
      expect(c.joint, `${name} ${pad.id} ${tip} ${spot}`).toBe(pad.id);
      expect(want[spot](c), `${name} ${pad.id} ${tip} ${spot} ${JSON.stringify(c)}`).toBe(true);
    }
  });

  it('put the wire on the same joint, away from the tip, on every package', () => {
    for (const { name, board } of packages()) for (const pad of board.pads) for (const tip of tips) for (const spot of ['pad', 'both', 'lead'] as const) {
      const at = spotPoint(board, pad.id, spot, tip);
      const f = feedTargetAt(board, feedPoint(board, pad.id, at), iron(at.x, at.z), tip);
      expect(f, `${name} ${pad.id} ${tip} ${spot}`).toEqual({ target: 'joint', jointId: pad.id, surface: 'both' });
    }
  });

  it('assumes the both place when the iron place is null', () => {
    const at = spotPoint(tht, 'J1.3', 'both', 'conical');
    expect(feedPoint(tht, 'J1.3', null)).toEqual(feedPoint(tht, 'J1.3', at));
  });
});

describe('feedTargetAt', () => {
  it('separates tip, joint and board', () => {
    const at = spotPoint(tht, 'J1.3', 'both', 'conical');
    expect(feedTargetAt(tht, at, iron(at.x, at.z), 'conical')).toEqual({ target: 'tip', jointId: null });
    expect(feedTargetAt(tht, at, iron(at.x, at.z, 'air'), 'conical').target).toBe('tip');
    expect(feedTargetAt(tht, at, iron(at.x, at.z, 'stand'), 'conical')).toEqual({ target: 'joint', jointId: 'J1.3', surface: 'both' });
    expect(feedTargetAt(tht, { x: 20, z: 5 }, iron(0, 0), 'conical')).toEqual({ target: 'board', jointId: null });
  });
});

describe('solderTarget', () => {
  it('is smaller for surface pads than for through-hole pads', () => {
    for (const s of smd.pads) for (const t of tht.pads) expect(solderTarget(s, 1.6)).toBeLessThan(solderTarget(t, 1.6));
    expect(boards.flatMap((b) => b.pads).every((p) => solderTarget(p, 1.6) > 0)).toBe(true);
  });
});

describe('contactPreview', () => {
  it('shows which surfaces a tip at each place heats well', () => {
    for (const board of [thtBoard(), smdBoard()]) for (const pad of board.pads) for (const tip of ['conical', 'chisel'] as const) {
      const at = (spot: 'pad' | 'both' | 'lead') => contactPreview(board, spotPoint(board, pad.id, spot, tip), tip);
      expect(at('both'), `${pad.id} ${tip}`).toEqual({ joint: pad.id, pad: true, lead: true });
      expect(at('pad'), `${pad.id} ${tip}`).toEqual({ joint: pad.id, pad: true, lead: false });
      expect(at('lead'), `${pad.id} ${tip}`).toEqual({ joint: pad.id, pad: false, lead: true });
    }
    expect(contactPreview(thtBoard(), { x: 25, z: 15 }, 'conical')).toEqual({ joint: null, pad: false, lead: false });
  });
});
