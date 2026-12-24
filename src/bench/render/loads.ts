/**
 * Things that sit beside the board: a 5 V fan, a 9 V battery, a coin cell and a small lithium pouch cell.
 * Each group stands on y = 0 with its middle at the origin. The front faces +z.
 */
import {
  BufferGeometry, CatmullRomCurve3, CircleGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, Quaternion, Shape, TubeGeometry, Vector3,
} from 'three';
import type { BoardDef } from '../contract';
import { rotate } from '../sim/footprints';
import type { Mats, Stage } from './api';
import { Bag, at, box, can, circleHole, decal, lathe, rbox, rectShape, slab, text, type P3 } from './parts/geo';
import { SNAP_9V } from './parts/leads';

export type LoadKind = 'fan' | 'battery-9v' | 'coin-cell' | 'lipo';
export interface LoadView { group: Group; setOn(on: boolean): void; tick(t: number): void; dispose(): void }

const wire = (pts: P3[], r = 0.6, seg = 20) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p)), false, 'centripetal'), seg, r, 7, false);
/** Turns a slab made in the board plane (thickness along y) to stand up: its thickness runs along z. */
const stand = (g: BufferGeometry) => g.rotateX(Math.PI / 2);

/** Ends of the wires, in the frame of the load group. The caller can start its own wires here. */
export const FAN_WIRE_END: P3 = [22, 0.7, 6];

function fan(mats: Mats, frame: Bag, rotor: Bag): number {
  // 30 x 30 x 10 mm frame fan, standing on its edge. The air goes through along z.
  const S = 30, D = 10, cy = S / 2, black = mats.plastic(0x1c1d20, 0.45);
  const ring = (d: number, r: number, bevel: number) => { const s = rectShape(S, S, 2.4); s.holes.push(circleHole(0, 0, r)); return stand(slab(s, d, -d / 2, bevel, 18)); };
  // Screw holes, drawn as dark discs on both faces.
  for (const x of [-12, 12]) for (const y of [-12, 12]) for (const s of [-1, 1]) frame.add(mats.plastic(0x060607, 0.05), 'body', at(new CircleGeometry(1.6, 14).rotateY(s > 0 ? 0 : Math.PI), x, cy + y, s * (D / 2 + 0.01)));
  const duct = new Shape(); duct.absarc(0, 0, 14.9, 0, Math.PI * 2, false); duct.holes.push(circleHole(0, 0, 13.6));
  frame.add(black, 'body', at(ring(1.8, 13.6, 0.15), 0, cy, D / 2 - 0.9), at(ring(1.8, 13.6, 0), 0, cy, -D / 2 + 0.9), at(stand(slab(duct, D - 3, -(D - 3) / 2, 0, 18)), 0, cy, 0));
  // Motor plate and its struts at the back.
  frame.add(black, 'body', at(stand(slab(disc(7), 1.4, -0.7, 0, 18)), 0, cy, -D / 2 + 0.8));
  for (let i = 0; i < 3; i++) frame.add(black, 'body', box(8, 1.5, 1.2, 10, 0, 0).rotateZ(i * 2.094 + 0.5).translate(0, cy, -D / 2 + 0.7));
  // Rotor: hub and seven twisted blades.
  const grey = mats.plastic(0x2c2e33, 0.5);
  rotor.add(grey, 'body', at(can(6.6, 6.8, 0.5, 0, 0, 0, 32).rotateX(Math.PI / 2), 0, 0, -2.6));
  const NB = 7, nr = 3, na = 5;
  for (let b = 0; b < NB; b++) {
    const P: number[] = [], I: number[] = [];
    for (const face of [0.22, -0.22]) for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
      const k = i / nr, r = 6.2 + k * 6.9, half = 0.36 + 0.05 * k, a = (j / na - 0.5) * 2 * half + k * 0.32 + (b / NB) * Math.PI * 2;
      const z = (j / na - 0.5) * (5.6 - 1.6 * k) + 0.3 * Math.sin((j / na) * Math.PI) + face;
      P.push(r * Math.cos(a), r * Math.sin(a), -z + 0.6);
    }
    const row = na + 1, off = (nr + 1) * row;
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) {
      const a = i * row + j, c = a + row;
      I.push(a, a + 1, c, a + 1, c + 1, c);
      const e = a + off, f = c + off;
      I.push(e, f, e + 1, e + 1, f, f + 1);
    }
    const g = blade(P, I);
    rotor.add(grey, 'body', g);
  }
  // Label on the hub. The mark near the rim shows that it turns.
  decal(rotor, 11, 11, (c, w, h) => {
    c.fillStyle = '#e9e6da'; c.beginPath(); c.arc(w / 2, h / 2, 5.2, 0, 7); c.fill();
    c.fillStyle = '#1f2a55'; text(c, 'DC 5 V', w / 2, h * 0.4, 1.6, 8, 700); text(c, '0.15 A', w / 2, h * 0.6, 1.3, 7, 600);
    c.fillStyle = '#c3221c'; c.beginPath(); c.arc(w / 2, h / 2, 5.2, -2.2, -0.94); c.arc(w / 2, h / 2, 4.1, -0.94, -2.2, true); c.fill();
  }, (g) => g.rotateX(Math.PI / 2).translate(0, 0, 4.215), { px: 40 });
  const zw = -D / 2 + 1;
  frame.add(mats.plastic(0xcf1f1c, 0.5), 'body', wire([[11, 3.2, zw + 0.6], [15.4, 2.4, zw + 0.8], [17, 0.8, zw + 3], [19, 0.7, 5], FAN_WIRE_END]));
  frame.add(mats.plastic(0x1a1b1d, 0.5), 'body', wire([[11, 2, zw + 0.6], [15.4, 1.2, zw + 0.8], [17.4, 0.7, zw + 1.6], [19.6, 0.7, 3.4], [FAN_WIRE_END[0], 0.7, FAN_WIRE_END[2] - 1.5]]));
  return cy;
}
const disc = (r: number) => { const s = new Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); return s; };
function blade(P: number[], I: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  return g;
}

/** Size of the 9 V battery, without its contacts: width, depth and height, mm. */
export const BATTERY_9V = { W: 26.5, D: 17.5, H: 46.4 };

export interface BatteryPose {
  /** World position and rotation for the group of the load. A 9 V battery lies with its label up and its contacts in the snap. */
  position: Vector3;
  quaternion: Quaternion;
  /** Middle of the battery, and the height of its lower face above the bench: a block of this height supports it. */
  centre: Vector3;
  rest: number;
}

/**
 * Pose of a 9 V battery whose contacts meet the snap of the wire pair in slot `ref`. The top side of the board must be up.
 * gap: distance between the battery and its place on the snap, mm. 0 is connected.
 */
export function batteryPose(stage: Pick<Stage, 'toWorld'>, board: BoardDef, ref: string, gap = 0): BatteryPose {
  const slot = board.slots.find((s) => s.ref === ref), [a, b] = (slot?.pads ?? []).map((id) => board.pads.find((p) => p.id === id));
  if (!a || !b) throw new Error(`Slot ${ref} has no wire pair`);
  // Frame of the wire part: x along the pads from pad 1, y up, z away from the board.
  const x = stage.toWorld(b).sub(stage.toWorld(a)).normalize(), y = new Vector3(0, 1, 0), z = x.clone().cross(y);
  const snap = stage.toWorld({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, SNAP_9V.up).addScaledVector(x, SNAP_9V.side).addScaledVector(z, SNAP_9V.out);
  // Battery frame: y is the direction of the contacts, z is the label.
  const up = x.clone().negate(), quaternion = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(x), up, y));
  const position = snap.addScaledVector(x, SNAP_9V.face + SNAP_9V.seat + gap + BATTERY_9V.H);
  const centre = position.clone().addScaledVector(up, BATTERY_9V.H / 2);
  return { position, quaternion, centre, rest: centre.y - BATTERY_9V.D / 2 };
}

function battery9v(mats: Mats, bag: Bag): void {
  // Standing, with both snap contacts on top.
  const { W, D, H } = BATTERY_9V;
  bag.add(mats.paint(0x1b1d22), 'body', rbox(W, H - 12, D, 1.6, 0, (H - 12) / 2, 0, 3));
  bag.add(mats.paint(0xd98a2b), 'body', rbox(W, 13.4, D, 1.6, 0, H - 6.7, 0, 3));
  bag.add(mats.tin, 'lead', slab(rectShape(W - 1.6, D - 1.6, 1.6), 0.4, H - 0.15, 0.1, 6));
  bag.add(mats.plastic(0x202124, 0.3), 'body', slab(rectShape(W - 4, D - 5, 1.2), 0.25, H + 0.2, 0, 5));
  // Plus is the small round stud. Minus is the wide six-sided stud.
  bag.add(mats.tin, 'lead',
    at(lathe([[2.9, 0], [2.9, 0.3], [2.4, 0.45], [2.75, 2.0], [2.4, 2.4], [0, 2.4]], 28), -6.35, H + 0.4, 0),
    at(lathe([[3.9, 0], [3.9, 0.3], [3.2, 0.5], [3.9, 2.2], [3.6, 2.5], [2.95, 2.4], [2.8, 0.5], [0, 0.5]], 6), 6.35, H + 0.4, 0));
  for (const s of [1, -1]) decal(bag, W - 3, H - 6, (c, w, h) => {
    c.fillStyle = '#23252b';
    text(c, '+', 3.6, 3.4, 4, 5, 700); text(c, '−', w - 3.6, 3.4, 4, 5, 700);
    c.fillStyle = '#f1efe6';
    text(c, '9 V', w / 2, h * 0.48, 8.5, w * 0.8, 800);
    text(c, 'ALKALINE', w / 2, h * 0.68, 2.3, w * 0.8, 600);
    text(c, '6LR61', w / 2, h * 0.79, 1.9, w * 0.6, 500);
  }, (g) => { g.rotateX(Math.PI / 2).translate(0, H / 2, D / 2 + 0.03); if (s < 0) g.rotateY(Math.PI); }, { px: 24 });
}

function coinCell(mats: Mats, bag: Bag): void {
  // CR2032: 20 mm across, 3.2 mm high, plus side up.
  bag.add(mats.steel, 'body', lathe([[0, 0.25], [8.3, 0.25]], 48), lathe([[9.1, 0.35], [9.7, 0.4], [10, 0.75], [10, 2.85], [9.65, 3.2], [0, 3.2]], 48));
  bag.add(mats.tin, 'body', lathe([[0, 0], [8.2, 0], [8.7, 0.35], [8.7, 0.5]], 48));
  bag.add(mats.rubber, 'body', lathe([[8.6, 0.3], [9.2, 0.3]], 48));
  decal(bag, 17, 17, (c, w, h) => {
    c.fillStyle = 'rgba(44,47,52,.82)';
    text(c, '+', w / 2, h * 0.24, 4.2, 6, 600); text(c, 'CR2032', w / 2, h * 0.52, 2.5, w * 0.8, 700); text(c, '3 V', w / 2, h * 0.74, 2, w * 0.4, 600);
  }, (g) => g.translate(0, 3.205, 0), { px: 44, metal: 0.4, rough: 0.45 });
}

/**
 * Places of the two wires in the plug of the pouch cell, along local x. The plug points to local -z. The connector on
 * the board opens toward it, so a cell in front of a connector at rot 180 is not turned, and the red wire meets pad 1 (+).
 */
export const LIPO_WIRE_X = { red: 1, black: -1 };

/** Distance from the middle of the pouch cell to the middle of a connector whose shell holds the plug, mm. */
const LIPO_REACH = 38;
/** Size of the pouch cell: width, length away from the board, and height, mm. */
export const LIPO = { W: 12, L: 20, T: 4 };

/**
 * Pose of the pouch cell (the 'lipo' load) whose plug is in the connector of slot `ref`. The top side of the board must be up.
 * gap: distance between the plug and its place in the connector, mm. 0 is connected. The cell lies at the height of the
 * board: a block of height `rest` below `centre` supports it, as for the 9 V battery.
 */
export function lipoPose(stage: Pick<Stage, 'toWorld'>, board: BoardDef, ref: string, gap = 0): BatteryPose {
  const slot = board.slots.find((s) => s.ref === ref);
  if (!slot) throw new Error(`Slot ${ref} does not exist`);
  // The connector opens toward the back of its footprint.
  const o = rotate({ x: 0, z: -1 }, slot.rot), back = stage.toWorld({ x: slot.x + o.x, z: slot.z + o.z }).sub(stage.toWorld(slot)).normalize();
  const position = stage.toWorld(slot, 0.4).addScaledVector(back, LIPO_REACH + gap);
  return { position, quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(back.x, back.z)), centre: position.clone().setY(position.y + LIPO.T / 2), rest: position.y };
}

function lipo(mats: Mats, bag: Bag): void {
  // 40 mAh pouch: 12 x 20 x 4 mm, with its protection board under yellow tape and a PH plug on the wires.
  const { W, L, T } = LIPO;
  bag.add(mats.paint(0xc6cad0), 'body', rbox(W, T, L - 3, 0.7, 0, T / 2, 1.5, 3), slab(rectShape(W + 0.7, L - 2.4, 0.5), 0.25, T / 2 - 0.12, 0).translate(0, 0, 1.4));
  bag.add(mats.plastic(0xd9a520, 0.7), 'body', rbox(W - 0.4, 2.4, 3.6, 0.5, 0, T / 2, -L / 2 + 1.6, 2), box(W - 2, 0.05, 2.5, 0, T + 0.01, -L / 2 + 4.2));
  decal(bag, W - 1.5, 9, (c, w) => {
    c.fillStyle = '#23262b';
    text(c, 'Li-Po 3.7 V', w / 2, 1.8, 1.3, w * 0.95, 700); text(c, '40 mAh', w / 2, 4.3, 1.6, w * 0.9, 700); text(c, '401220', w / 2, 6.8, 1.0, w * 0.7, 500);
  }, (g) => g.translate(0, T + 0.02, 4.4));
  const z0 = -L / 2 - 0.1, zp = z0 - 19;
  bag.add(mats.plastic(0xcf1f1c, 0.5), 'body', wire([[1.4, 2, z0 + 0.4], [1.5, 1.4, z0 - 4], [0.6, 0.6, z0 - 9], [1.0, 1.8, z0 - 15], [LIPO_WIRE_X.red, 2.6, zp + 1]], 0.5));
  bag.add(mats.plastic(0x1a1b1d, 0.5), 'body', wire([[-1.4, 2, z0 + 0.4], [-1.6, 1.6, z0 - 4], [-2.4, 0.6, z0 - 9], [-1.2, 1.8, z0 - 15], [LIPO_WIRE_X.black, 2.6, zp + 1]], 0.5));
  // PH plug: 5.8 mm wide, with a rib on top and the two contact windows.
  const iv = mats.plastic(0xe9e3d0, 0.5), dk = mats.plastic(0x3b382f, 0.1);
  bag.add(iv, 'body', rbox(5.8, 4.4, 6, 0.2, 0, 2.6, zp - 2.4, 1), box(1.4, 0.5, 5, 0, 5, zp - 2.4));
  for (const x of [-1, 1]) { bag.add(dk, 'body', box(0.9, 1.0, 0.04, x, 2.6, zp - 5.41), box(0.75, 0.04, 1.8, x * 1.75, 4.81, zp - 2.6)); bag.add(mats.tin, 'lead', box(0.45, 0.05, 1.5, x * 1.75, 4.82, zp - 2.6)); }
}

export function buildLoad(kind: LoadKind, mats: Mats): LoadView {
  const group = new Group();
  group.name = `load-${kind}`;
  const trash: { dispose(): void }[] = [];
  const mount = (bag: Bag, into: Group) => {
    const m = bag.done();
    for (const x of m.meshes) {
      const mesh = new Mesh(x.geo, x.mat);
      mesh.castShadow = !x.mat.transparent; mesh.receiveShadow = true;
      into.add(mesh);
      trash.push(x.geo);
    }
    trash.push(...m.own);
  };
  const body = new Bag();
  let rotor: Group | null = null;
  if (kind === 'fan') {
    const r = new Bag();
    const y = fan(mats, body, r);
    rotor = new Group();
    rotor.position.y = y;
    mount(r, rotor);
    group.add(rotor);
  } else if (kind === 'battery-9v') battery9v(mats, body);
  else if (kind === 'coin-cell') coinCell(mats, body);
  else lipo(mats, body);
  mount(body, group);

  // The fan speeds up and slows down over about a second. 9 turns per second reads as fast without a strobe effect.
  let on = false, speed = 0, last: number | null = null;
  return {
    group,
    setOn(v) { on = v; },
    tick(t) {
      const dt = last === null ? 0 : Math.max(0, Math.min(0.1, t - last));
      last = t;
      if (!rotor) return;
      speed += ((on ? 1 : 0) - speed) * (1 - Math.exp(-dt / (on ? 0.35 : 0.8)));
      if (speed < 0.002) speed = 0;
      rotor.rotation.z -= speed * dt * 9 * Math.PI * 2;
    },
    dispose() { group.removeFromParent(); trash.forEach((x) => x.dispose()); trash.length = 0; },
  };
}
