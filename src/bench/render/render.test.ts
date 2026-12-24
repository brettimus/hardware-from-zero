/** Checks of the render data that need no picture: polarity of the batteries, camera angles, joint places and labels. */
import { beforeAll, describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshStandardMaterial, Sprite, Vector3 } from 'three';
import type { BoardDef, JointState, PadDef, Pt } from '../contract';
import { getPart } from '../data/parts';
import { getProject, PROJECTS } from '../projects';
import type { Stage } from './api';
import { BOARD_CLEARANCE } from './benchProps';
import { solderSideRefs } from './board';
import { bestAngle } from './camera';
import { createJointViews, jointFocusPoint } from './joints';
import { BATTERY_9V, batteryPose, buildLoad, lipoPose } from './loads';
import { createMats } from './materials';
import { buildPart, glowOf, SNAP_9V } from './parts';
import { ledBrightness } from '../sim/circuit';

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

describe('bridges', () => {
  const draw = (id: string, a: string, b: string, filled: string[]) => {
    const { board, alloy } = getProject(id);
    const joints = Object.fromEntries(board.pads.map((p): [string, JointState] => [p.id, {
      id: p.id, hasLead: true, padC: 25, leadC: 25, solder: filled.includes(p.id) ? 1.4 : 0, target: 1, phase: filled.includes(p.id) ? 'solid' : 'none', flux: 0, wetPad: 0.9, wetLead: 0.9,
      burnt: 0, grain: 0, disturbed: false, damage: 0, lifted: false, trimmed: false, peakPadC: 25, peakLeadC: 25,
    }]));
    const v = createJointViews(board, createMats());
    v.update({ joints, bridges: [{ a, b, solder: 0.15 }], alloy, braidOn: null } as never, { heatView: false, t: 0 });
    v.group.updateMatrixWorld(true);
    const mesh = v.group.children.find((c): c is Mesh => c instanceof Mesh && c.visible && !c.name)!;
    const p = mesh.geometry.attributes.position, pts = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p as never, i).applyMatrix4(mesh.matrixWorld));
    v.dispose();
    return { board, pts };
  };
  /** Size of the part of the solder that lies on a pad, along x and along z. */
  const cover = (pts: Vector3[], pad: PadDef) => {
    const on = pts.filter((q) => Math.abs(q.x - pad.x) <= pad.w / 2 && Math.abs(q.z - pad.z) <= pad.h / 2);
    if (!on.length) return { x: 0, z: 0 };
    const s = new Box3().setFromPoints(on).getSize(new Vector3());
    return { x: s.x, z: s.z };
  };
  it('puts solder on both pads, also when one pad or both have no solder of their own', () => {
    for (const [id, a, b] of [['ring', 'M1.10', 'M1.11'], ['ring', 'M1.13', 'M1.14'], ['ring', 'U1.2', 'U1.3'], ['blinker', 'XU1.2', 'XU1.3']]) for (const filled of [[a], [b], []]) {
      const { board, pts } = draw(id, a, b, filled);
      for (const ref of [a, b]) if (!filled.includes(ref)) {
        const pad = board.pads.find((p) => p.id === ref)!, c = cover(pts, pad);
        expect(Math.min(c.x, c.z), `${id} ${a}-${b} on ${ref}`).toBeGreaterThan(0.3);
        // More than half of the pad along the line between the pads.
        const q = board.pads.find((p) => p.id === (ref === a ? b : a))!, alongX = Math.abs(q.x - pad.x) > Math.abs(q.z - pad.z);
        expect(alongX ? c.x / pad.w : c.z / pad.h, `${id} ${a}-${b} on ${ref}`).toBeGreaterThan(0.5);
      }
    }
  });
});

describe('looks of parts', () => {
  const part = (id: string, ref: string) => { const { board } = getProject(id), slot = board.slots.find((s) => s.ref === ref)!; return { board, slot, v: buildPart(getPart(slot.answer), slot, board, createMats()) }; };
  it('an LED that is too dim to see shows no light, and the light grows with the current', () => {
    for (const ma of [0, 0.05, 0.2, 0.45]) expect(glowOf(ledBrightness(ma)), `${ma} mA`).toBe(0);
    let last = 0;
    for (const ma of [0.6, 1, 2, 4.5, 6.4]) { const g = glowOf(ledBrightness(ma)); expect(g, `${ma} mA`).toBeGreaterThan(last); last = g; }
    const { v } = part('light', 'D1'), lit = () => { let n = 0; v.group.traverseVisible((o) => { if (o instanceof Sprite) n++; }); return n; };
    v.setOutput({ kind: 'led', ref: 'D1', on: true, brightness: ledBrightness(0.05) });
    expect(lit()).toBe(0);
    v.setOutput({ kind: 'led', ref: 'D1', on: true, brightness: ledBrightness(4.5) });
    expect(lit()).toBe(1);
    v.dispose();
  });
  it('a preview of a part with a long lead stands with that lead just above the plus pad', () => {
    for (const [id, ref] of [['light', 'D1'], ['blinker', 'C1']]) for (const flipped of [false, true]) {
      const { board, slot, v } = part(id, ref), names = getPart(slot.answer).props!.pinNames!;
      v.setFlipped(flipped); v.setGhost(true); v.group.updateMatrixWorld(true);
      const low = board.pads.filter((p) => p.slot === ref).map((pad) => {
        let y = Infinity;
        v.group.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          const p = o.geometry.attributes.position, q = new Vector3();
          for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p as never, i).applyMatrix4(o.matrixWorld); if (Math.hypot(q.x - pad.x, q.z - pad.z) < 0.5) y = Math.min(y, q.y); }
        });
        return y;
      });
      const long = names.findIndex((n) => /^(a|anode|\+)$/i.test(n)), at = flipped ? 1 - long : long;
      expect(long).toBeGreaterThanOrEqual(0);
      expect(low[at]).toBeGreaterThan(0); expect(low[at]).toBeLessThan(0.5);
      expect(low[1 - at] - low[at]).toBeGreaterThan(2);
      v.dispose();
    }
  });
  it('the lever of S1 is at pad 1 in position 1, for both directions of the switch', () => {
    const { board, slot, v } = part('switch', 'S1'), one = board.pads.find((p) => p.id === slot.pads[0])!, com = board.pads.find((p) => p.id === slot.pads[1])!;
    const lever = () => { v.group.updateMatrixWorld(true); const b = new Box3(); v.group.traverse((o) => { if (o instanceof Mesh) { const q = new Box3().setFromObject(o); if (q.max.y > b.max.y) b.copy(q); } }); return b.getCenter(new Vector3()); };
    const toward = () => { const c = lever(); return Math.sign((c.x - com.x) * (one.x - com.x) + (c.z - com.z) * (one.z - com.z)); };
    for (const flipped of [false, true]) {
      v.setFlipped(flipped);
      v.setInput!(1); expect(toward()).toBe(1);
      v.setInput!(0); expect(toward()).toBe(-1);
    }
    expect(part('light', 'D1').v.setInput).toBeUndefined();
    v.dispose();
  });
  it('the battery connector stays inside the ring board', () => {
    const { board, v } = part('ring', 'J1'), b = new Box3().setFromObject(v.group);
    expect(b.min.x).toBeGreaterThan(-board.w / 2);
  });
  it('the plug of the pouch cell is inside the connector', () => {
    const { board, v } = part('ring', 'J1'), pose = lipoPose(flat(board), board, 'J1'), cell = buildLoad('lipo', createMats()).group;
    v.group.position.y += BOARD_CLEARANCE + board.thickness;
    cell.position.copy(pose.position); cell.quaternion.copy(pose.quaternion);
    const shell = new Box3().setFromObject(v.group), all = new Box3().setFromObject(cell);
    expect(shell.max.z - all.min.z).toBeGreaterThan(4);
    expect(all.min.z).toBeGreaterThan(shell.min.z);
    expect(pose.rest).toBeGreaterThan(20);
  });
});
