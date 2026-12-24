/** Checks of the render data that need no picture: polarity of the batteries, camera angles, joint places and labels. */
import { beforeAll, describe, expect, it } from 'vitest';
import { Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { BoardDef, Pt } from '../contract';
import { getPart } from '../data/parts';
import { getProject, PROJECTS } from '../projects';
import type { Stage } from './api';
import { BOARD_CLEARANCE } from './benchProps';
import { solderSideRefs } from './board';
import { bestAngle } from './camera';
import { jointFocusPoint } from './joints';
import { BATTERY_9V, batteryPose, buildLoad } from './loads';
import { createMats } from './materials';
import { buildPart, SNAP_9V } from './parts';

const RED = 0xcf1f1c;
/** Same mapping as Stage.toWorld() for a wide board with its top side up. */
const flat = (board: BoardDef): Pick<Stage, 'toWorld'> => ({ toWorld: (p: Pt, lift = 0) => new Vector3(p.x, BOARD_CLEARANCE + board.thickness + lift, p.z) });

beforeAll(() => {
  // The print on the models is drawn on a canvas. Node has none, so every canvas call does nothing.
  const context: unknown = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : () => context), set: () => true });
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
});

/** World points of the red wire of a model. */
function redPoints(root: { updateMatrixWorld(f: boolean): void; traverse(cb: (o: any) => void): void }): Vector3[] {
  const out: Vector3[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof Mesh) || (o.material as MeshStandardMaterial).color?.getHex() !== RED) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) out.push(new Vector3().fromBufferAttribute(p as never, i).applyMatrix4(o.matrixWorld));
  });
  return out;
}

describe('battery polarity', () => {
  it('the red wire of the pouch cell enters the plug at the plus pad, for both directions of the connector', () => {
    const ring = getProject('ring').board, slot = ring.slots.find((s) => s.package === 'jst-ph-2')!;
    expect(getPart(slot.answer).props?.pinNames?.[0]).toBe('+');
    expect(ring.pads.find((p) => p.id === slot.pads[0])!.net).toBe('VBAT');
    const { group } = buildLoad('lipo', createMats());
    for (const rot of [0, 180]) {
      // Pad 1 is on the left at rot 0. The cell stands in front of the board at rot 180, and behind it at rot 0.
      const plusX = rot === 0 ? -1 : 1;
      group.rotation.y = rot === 0 ? Math.PI : 0;
      const pts = redPoints(group), plug = rot === 0 ? Math.max(...pts.map((p) => p.z)) : Math.min(...pts.map((p) => p.z));
      const end = pts.filter((p) => Math.abs(p.z - plug) < 0.3);
      expect(end.reduce((n, p) => n + p.x, 0) / end.length).toBeCloseTo(plusX, 0);
    }
  });

  it('the red wire of the 9 V snap goes to pad 1 (+)', () => {
    for (const id of ['blinker', 'repair']) {
      const { board } = getProject(id), slot = board.slots.find((s) => s.package === 'wire-pair')!, pad = board.pads.find((p) => p.id === slot.pads[0])!;
      expect(pad.net).toBe('VCC');
      const v = buildPart(getPart(slot.answer), slot, board, createMats());
      const low = redPoints(v.group).filter((p) => Math.abs(p.y - 0.9) < 0.3 && Math.hypot(p.x - pad.x, p.z - pad.z) < 1);
      expect(low.length).toBeGreaterThan(0);
      v.dispose();
    }
  });

  it('the 9 V battery meets the snap and lies clear of the bench', () => {
    const { board } = getProject('blinker'), pose = batteryPose(flat(board), board, 'BT1');
    const snap = new Vector3(-27.5 - SNAP_9V.out, BOARD_CLEARANCE + board.thickness + SNAP_9V.up, SNAP_9V.side);
    const top = new Vector3(0, BATTERY_9V.H, 0).applyQuaternion(pose.quaternion).add(pose.position);
    expect(top.distanceTo(snap)).toBeCloseTo(SNAP_9V.face + SNAP_9V.seat, 5);
    // The plus contact of the battery (local -x) is on the side of the six-sided stud, which is away from the board.
    expect(new Vector3(-1, 0, 0).applyQuaternion(pose.quaternion).x).toBeCloseTo(-1, 5);
    expect(new Vector3(0, 0, 1).applyQuaternion(pose.quaternion).y).toBeCloseTo(1, 5);
    expect(pose.rest).toBeGreaterThan(5);
  });
});

describe('joint places and camera angles', () => {
  it('puts the focus of a surface joint between the terminal and the bare end of the pad', () => {
    const { board } = getProject('sensor'), f = jointFocusPoint(board, 'C1.2'), pad = board.pads.find((p) => p.id === 'C1.2')!;
    expect(f.z).toBeLessThan(pad.z);
    expect(f.z - f.h / 2).toBeCloseTo(pad.z - pad.h / 2, 5);
  });
  it('uses a steeper camera for the far end of an upright part and stays in front of the board', () => {
    for (const [id, pads] of [['sensor', ['C1.2', 'R1.2', 'R2.2']], ['ring', ['C1.2', 'C2.2', 'R1.2', 'R2.2', 'R3.2']]] as const) {
      const { board } = getProject(id);
      for (const p of pads) { const a = bestAngle(board, p); expect(a.yaw, p).toBe(0); expect(a.pitch, p).toBeGreaterThan(50); }
      for (const p of pads) expect(bestAngle(board, p.replace('.2', '.1')).pitch, p).toBe(47);
    }
  });
});

describe('texts on the solder side', () => {
  it('names every part with joints, inside the board and off the pads', () => {
    for (const { board, id } of PROJECTS) if (board.solderSide === 'bottom') {
      const texts = [...board.silk, ...solderSideRefs(board)].filter((s) => s.kind === 'text' && s.side === 'bottom');
      for (const s of board.slots) if (s.mount === 'solder') {
        const t = texts.find((x) => x.kind === 'text' && x.text === s.ref);
        expect(t, `${id} ${s.ref}`).toBeDefined();
        if (t?.kind !== 'text') continue;
        expect(Math.abs(t.x)).toBeLessThan(board.w / 2 - 1); expect(Math.abs(t.z)).toBeLessThan(board.h / 2 - 0.5);
        expect(board.pads.every((p) => Math.hypot(p.x - t.x, p.z - t.z) > p.w / 2), `${id} ${s.ref}`).toBe(true);
      }
    }
  });
});
