/**
 * Hand tools: soldering iron, solder wire, flux pen, desoldering braid, flush cutters, meter probes.
 *
 * Every tool model has its working point at the local origin and its body along local +y.
 * A pose is a world position for the working point and a direction for the body. Tools move toward
 * their pose with an exponential ease. The iron comes from the right and the back, and the solder wire from the
 * left, at angles that keep the joint free in the 'close' view. The angles turn with the camera.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color,
  CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Material, Mesh, MeshStandardMaterial, Quaternion, RepeatWrapping,
  Shape, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { BoardDef, FeedState, IronState, Pt, TipState, ToolId } from '../contract';
import type { Mats, Stage } from './api';
import { contactAt, padOutward } from '../sim/geometry';
import { STAND_DIR } from './benchProps';
import { OUT, leadOut } from './parts/leads';

export interface ToolsView {
  iron: IronState; tip: TipState; feed: FeedState; tool: ToolId; hand: 'iron' | 'tool'; aim: Pt | null; braidOn: string | null;
  board: BoardDef; meter: { a: string | null; b: string | null };
}
export interface Tools {
  update(view: ToolsView, dt: number): void;
  /** Close the cutters once. Call it on the 'snip' event. */
  snip(): void;
  /** Press the flux pen on the board once. Call it on the 'flux' event. */
  dab?(): void;
  dispose(): void;
}

const UP = new Vector3(0, 1, 0);
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** Unit direction from an angle about the vertical axis (0 = right, positive = toward the player) and an elevation, in degrees. */
const aimDir = (az: number, el: number, out = new Vector3()) => {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return out.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
};

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  return new CanvasTexture(c);
}

/** A tool that eases toward a pose. */
class Held {
  readonly group = new Group();
  private readonly goal = new Vector3();
  private readonly q = new Quaternion();
  private fresh = true;
  constructor(name: string, private readonly restAt: Vector3, private readonly restDir: Vector3) {
    this.group.name = name;
  }
  /** Rates are per second. A tool that crosses the bench rises on the way. */
  move(pos: Vector3, dir: Vector3, dt: number, rate = 26) {
    this.q.setFromUnitVectors(UP, dir);
    const g = this.group;
    if (this.fresh) { this.fresh = false; g.position.copy(pos); g.quaternion.copy(this.q); return; }
    const far = Math.hypot(pos.x - g.position.x, pos.z - g.position.z), slow = far > 25 ? 0.42 : 1;
    this.goal.copy(pos);
    if (far > 6) this.goal.y += Math.min(28, (far - 6) * 0.45);
    const k = 1 - Math.exp(-dt * rate * slow);
    g.position.lerp(this.goal, k);
    g.quaternion.slerp(this.q, 1 - Math.exp(-dt * rate * 0.45));
  }
  rest(dt: number) { this.move(this.restAt, this.restDir, dt, 14); }
}

export function createTools(stage: Stage, mats: Mats): Tools {
  const root = new Group();
  root.name = 'hand-tools';
  stage.toolRoot.add(root);
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => { owned.push(o); return o; };
  const add = (g: Group, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) => {
    const m = new Mesh(own(geo), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  const lathe = (pts: [number, number][], seg = 32) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);

  const { tray, stand } = stage.anchors;
  const front = (dx: number, y: number, dz: number) => new Vector3(tray.x + dx, y, tray.z + dz);

  // ------------------------------------------------------------------- iron
  const iron = new Held('iron', stand.clone(), STAND_DIR.clone());
  const endMat = own(mats.steel.clone()); endMat.vertexColors = true;
  /** Dark plated shaft behind the working end, and the band between them, which turns orange-brown when the tip is hot. */
  const SHAFT = new Color(0x3b3d42), BAND_COLD = new Color(0x6b6660), BAND_HOT = new Color(0xe0701c);
  const shaftMat = own(mats.steel.clone()); shaftMat.color.copy(SHAFT); shaftMat.roughness = 0.42;
  const DARK = mats.plastic(0x24262b, 0.35), YELLOW = mats.plastic(0xf0bd2c, 0.45), SCREEN = mats.plastic(0x090b10, 0.95);
  /** Copies oxide patches into vertex colours. `edge` is the noise threshold of each vertex. */
  const ends: { mesh: Mesh; edge: Float32Array; col: Float32Array; at: Float32Array }[] = [];
  const endMesh = (geo: BufferGeometry, g: Group) => {
    const p = geo.attributes.position, n = p.count, edge = new Float32Array(n), at = new Float32Array(n), col = new Float32Array(n * 3).fill(1);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      at[i] = y;
      edge[i] = 0.5 + 0.22 * Math.sin(a * 3 + y * 1.7) + 0.18 * Math.sin(a * 2 - y * 3.1 + 1.2) + 0.12 * Math.sin(y * 6.3 + a * 5) + smooth(0.5, 5, y) * 0.12;
      edge[i] = Math.max(0.12, edge[i]);
    }
    geo.setAttribute('color', new BufferAttribute(col, 3));
    ends.push({ mesh: add(g, geo, endMat), edge, col, at });
  };
  const dense = (pts: [number, number][], step: number): [number, number][] => {
    const out: [number, number][] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const n = Math.max(1, Math.ceil(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / step));
      for (let k = 1; k <= n; k++) out.push([lerp(pts[i - 1][0], pts[i][0], k / n), lerp(pts[i - 1][1], pts[i][1], k / n)]);
    }
    return out;
  };
  const cone = new Group(), chisel = new Group();
  endMesh(lathe(dense([[0.001, -0.02], [0.2, 0.02], [0.31, 0.14], [0.35, 0.32], [0.95, 6]], 0.2), 24), cone);
  add(cone, lathe([[0.95, 6], [1.7, 12], [2.45, 14.2], [2.75, 15], [2.75, 34]]), shaftMat);
  {
    // Loft from a flat blade (2.4 mm x 0.5 mm) to a round shaft.
    const S = 28, R = 36, pos = new Float32Array((S + 1) * R * 3), idx: number[] = [];
    for (let k = 0; k < R; k++) {
      const q = k / (R - 1), y = q * 7, b = smooth(0, 1, q);
      for (let i = 0; i <= S; i++) {
        const a = (i / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = lerp(8, 2, b);
        const cap = k === 0 ? 0.001 : k === 1 ? 0.92 : 1, hx = lerp(0.24, 1.45, q) * cap, hz = lerp(1.2, 1.45, q) * cap;
        const r = Math.pow(Math.pow(Math.abs(c) / hx, n) + Math.pow(Math.abs(s) / hz, n), -1 / n);
        pos.set([r * c, k < 2 ? 0 : y, r * s], (k * (S + 1) + i) * 3);
        if (k < R - 1 && i < S) { const v = k * (S + 1) + i; idx.push(v, v + S + 1, v + 1, v + 1, v + S + 1, v + S + 2); }
      }
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    endMesh(g, chisel);
    add(chisel, lathe([[1.45, 7], [1.9, 12], [2.5, 14.2], [2.75, 15], [2.75, 34]]), shaftMat);
  }
  {
    const g = iron.group;
    g.add(cone, chisel);
    add(g, lathe([[2.75, 33], [4.1, 33.4], [4.4, 34], [4.4, 38], [6.4, 39.6], [6.4, 41]]), mats.brass);
    add(g, lathe([[0.1, 40.6], [6.6, 40.6], [7.4, 41.6], [7.9, 45], [7.3, 52], [7.2, 62], [7.9, 70], [8, 72]]), mats.rubber);
    for (let i = 0; i < 5; i++) { const r = add(g, new TorusGeometry(7.35, 0.32, 6, 36), mats.rubber, 0, 51 + i * 2.6, 0); r.rotation.x = Math.PI / 2; }
    add(g, lathe([[8, 71.8], [8.25, 72.2], [8.25, 73.6], [8, 74]]), YELLOW);
    add(g, new RoundedBoxGeometry(15.4, 66, 13.6, 4, 4.4), DARK, 0, 105, 0);
    // Screen and two buttons on the face that looks up.
    add(g, new RoundedBoxGeometry(1, 23, 8, 2, 0.45), SCREEN, -7.45, 100, 0);
    for (const y of [82.5, 117.5]) add(g, new CapsuleGeometry(1.7, 2.2, 4, 14), YELLOW, -7.1, y, 0).rotation.x = Math.PI / 2;
    add(g, new RoundedBoxGeometry(9, 12, 6, 2, 1.6), mats.rubber, 0, 142, 0);
    add(g, new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 146, 0), new Vector3(1, 160, 0), new Vector3(12, 182, -8), new Vector3(34, 196, -34), new Vector3(62, 190, -76)]), 40, 1.9, 10), mats.rubber);
  }
  const blobMat = own(mats.solder.clone()); blobMat.roughness = 0.04;
  const blob = add(iron.group, new SphereGeometry(1, 28, 20), blobMat);
  const glowTex = own(canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,190,120,1)'); r.addColorStop(0.35, 'rgba(255,130,50,.38)'); r.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }));
  const glowMat = own(new SpriteMaterial({ map: glowTex, blending: AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
  const glow = new Sprite(glowMat); glow.position.set(0, 2.2, 0); iron.group.add(glow);
  root.add(iron.group);

  // ------------------------------------------------------------ solder wire
  /** Drawn a little thinner than real 0.8 mm wire, so that it does not look like the tip. */
  const WIRE_R = 0.32, SEG = 26, RAD = 12, LONG = 9, SHORT = 5.6;
  const wire = new Held('wire', front(94, 1.4, -20), aimDir(4, 9));
  /** Length of wire for one repeat of the texture, mm. */
  const LAP = 6;
  const wireTex = own(canvasTexture(64, 256, (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 256);
    // A faint line winds round the wire, so that its motion is visible while it feeds.
    g.strokeStyle = '#a9a59c'; g.lineWidth = 9;
    for (let k = -1; k < 4; k++) { g.beginPath(); g.moveTo(-8, k * 64 - 8); g.lineTo(72, k * 64 + 72); g.stroke(); }
  }));
  wireTex.wrapS = wireTex.wrapT = RepeatWrapping;
  const wireMat = own(mats.solder.clone()); wireMat.color.set(0x9a9da1); wireMat.metalness = 0.55; wireMat.roughness = 0.62; wireMat.map = wireTex;
  const wirePos = new Float32Array((SEG + 1) * (RAD + 1) * 3), wireNor = new Float32Array(wirePos.length), wireUv = new Float32Array((SEG + 1) * (RAD + 1) * 2);
  const wireGeo = own(new BufferGeometry());
  {
    const idx: number[] = [];
    for (let i = 0; i < SEG; i++) for (let k = 0; k < RAD; k++) { const v = i * (RAD + 1) + k; idx.push(v, v + RAD + 1, v + 1, v + 1, v + RAD + 1, v + RAD + 2); }
    wireGeo.setAttribute('position', new BufferAttribute(wirePos, 3)); wireGeo.setAttribute('normal', new BufferAttribute(wireNor, 3)); wireGeo.setAttribute('uv', new BufferAttribute(wireUv, 2)); wireGeo.setIndex(idx);
  }
  const wireMesh = new Mesh(wireGeo, wireMat); wireMesh.castShadow = true; wireMesh.frustumCulled = false; wire.group.add(wireMesh);
  // Cut end: a flat ring of solder round the brown flux core.
  add(wire.group, new CylinderGeometry(WIRE_R, WIRE_R * 0.96, 0.04, 20), wireMat, 0, 0, 0);
  add(wire.group, new CylinderGeometry(WIRE_R * 0.42, WIRE_R * 0.42, 0.05, 14), mats.plastic(0xa8641c, 0.6), 0, -0.01, 0);
  // The wire comes out of a small tube that the hand holds. A coil of the wire is at the other end of the tube.
  const grip = new Group(); wire.group.add(grip);
  const PINK = mats.plastic(0xe8558a, 0.5);
  add(grip, lathe([[0.36, 0], [0.48, 0], [0.54, 0.3], [0.86, 4], [0.95, 4.6], [0.95, 5.6], [0.8, 5.8], [0.8, 26], [0.1, 26]]), PINK);
  for (let i = 0; i < 3; i++) add(grip, new TorusGeometry(0.84, 0.12, 6, 24), PINK, 0, 7 + i * 0.7, 0).rotation.x = Math.PI / 2;
  {
    const coil = new Group(); coil.position.y = 31; grip.add(coil);
    for (let i = 0; i < 4; i++) add(coil, new TorusGeometry(5.4, 0.42, 8, 40), wireMat, 0, 0, (i - 1.5) * 0.86);
    for (const z of [-2.2, 2.2]) add(coil, new TorusGeometry(5.1, 0.8, 8, 40), PINK, 0, 0, z);
  }
  let wireLen = LONG, wireUsed = -1, wireBend = 0, wireRegrip = false, wireKey = NaN;
  const t0 = new Vector3(), t1 = new Vector3(), t2 = new Vector3();
  const shapeWire = () => {
    const key = wireLen * 7 + wireBend * 1000;
    wireTex.offset.y = -(wireUsed / LAP) % 1;
    if (key === wireKey) return;
    wireKey = key;
    // The end is at the origin. The body runs along +y and curves down; it buckles when it is pushed against cold metal.
    const at = (q: number, out: Vector3) => out.set(wireBend * Math.sin(q * Math.PI) * 1.5, q * wireLen, 0.09 * wireLen * q * q + wireBend * Math.sin(q * Math.PI) * 0.8);
    for (let i = 0; i <= SEG; i++) {
      const q = i / SEG;
      at(q, t0); at(Math.min(1, q + 0.02), t1); at(Math.max(0, q - 0.02), t2); t1.sub(t2).normalize();
      // Frame round the tangent. Local x is never parallel to it.
      const bx = 0, by = t1.z, bz = -t1.y, bl = Math.hypot(by, bz) || 1, nx = t1.y * (bz / bl) - t1.z * (by / bl), ny = -t1.x * (bz / bl), nz = t1.x * (by / bl);
      for (let k = 0; k <= RAD; k++) {
        const a = (k / RAD) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = (i * (RAD + 1) + k) * 3;
        const ux = nx * c + bx * s, uy = ny * c + (by / bl) * s, uz = nz * c + (bz / bl) * s;
        wireNor[o] = ux; wireNor[o + 1] = uy; wireNor[o + 2] = uz;
        wirePos[o] = t0.x + ux * WIRE_R; wirePos[o + 1] = t0.y + uy * WIRE_R; wirePos[o + 2] = t0.z + uz * WIRE_R;
        const w = (i * (RAD + 1) + k) * 2; wireUv[w] = k / RAD; wireUv[w + 1] = (q * wireLen) / LAP;
      }
    }
    for (const n of ['position', 'normal', 'uv']) (wireGeo.attributes[n] as BufferAttribute).needsUpdate = true;
    at(1, t0); at(0.96, t1); t1.subVectors(t0, t1).normalize();
    grip.position.copy(t0).addScaledVector(t1, -1); grip.quaternion.setFromUnitVectors(UP, t1);
  };
  root.add(wire.group);

  // --------------------------------------------------------------- flux pen
  const pen = new Held('flux-pen', front(50, 5.2, -4), aimDir(3, 0));
  {
    const g = pen.group;
    add(g, lathe([[0.001, 0], [0.34, 0.08], [0.56, 0.4], [0.62, 1], [0.62, 4]]), mats.plastic(0xe9dcae, 0.05));
    add(g, lathe([[0.62, 3], [1, 3.1], [1.15, 5], [2.3, 11], [4.4, 21], [4.4, 24]]), mats.plastic(0xf2f2ee, 0.5));
    add(g, lathe([[4.4, 24], [5, 24.6], [5, 92], [4.4, 94], [0.1, 94]]), mats.plastic(0x2f9a6a, 0.55));
    add(g, lathe([[5.02, 34], [5.1, 34.2], [5.1, 74], [5.02, 74.2]]), mats.plastic(0xf2f2ee, 0.35));
    add(g, lathe([[5.1, 40], [5.16, 40.1], [5.16, 46], [5.1, 46.1]]), YELLOW);
    root.add(g);
  }

  // ------------------------------------------------------------------ braid
  const B_SEG = 34, B_W = 2.1, B_T = 0.34, B_LEN = 25;
  const braid = new Held('braid', front(186, 0.5, 0), UP.clone());
  const weave = own(canvasTexture(64, 64, (g) => {
    // Herringbone of short diagonal strands, like a flat woven braid.
    g.fillStyle = '#4c4c4c'; g.fillRect(0, 0, 64, 64);
    g.lineCap = 'round';
    for (let col = 0; col < 4; col++) for (let k = -2; k < 18; k++) {
      const s = col % 2 ? 1 : -1, x = col * 16, y = k * 4;
      g.strokeStyle = k % 3 === 0 ? '#bdbdbd' : k % 3 === 1 ? '#ffffff' : '#dedede'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x + 1, y - s * 6); g.lineTo(x + 15, y + s * 6); g.stroke();
    }
  }));
  weave.wrapS = weave.wrapT = RepeatWrapping; weave.repeat.set(12, 1);
  const braidMat = own(mats.copper.clone()); braidMat.map = weave; braidMat.bumpMap = weave; braidMat.bumpScale = 1.6; braidMat.roughness = 0.42; braidMat.vertexColors = true;
  const braidGeo = own(new BoxGeometry(1, B_T, B_W, B_SEG, 1, 1));
  const braidQ = Float32Array.from({ length: braidGeo.attributes.position.count }, (_, i) => braidGeo.attributes.position.getX(i) + 0.5);
  const braidY = Float32Array.from({ length: braidQ.length }, (_, i) => braidGeo.attributes.position.getY(i));
  braidGeo.setAttribute('color', new BufferAttribute(new Float32Array(braidQ.length * 3).fill(1), 3));
  const braidMesh = new Mesh(braidGeo, braidMat); braidMesh.castShadow = braidMesh.receiveShadow = true; braidMesh.frustumCulled = false; const braidIn = new Group(); braid.group.add(braidIn); braidIn.add(braidMesh);
  const bobbin = new Group(); braidIn.add(bobbin);
  for (const s of [-1, 1]) add(bobbin, new CylinderGeometry(10, 10, 1, 36), mats.plastic(0xe9e4d6, 0.45), 0, 0, s * 2.1).rotation.x = Math.PI / 2;
  add(bobbin, new CylinderGeometry(7.5, 7.5, 3.6, 32), mats.copper).rotation.x = Math.PI / 2;
  let wick = 0, braidShape = '', braidFlat = 0, braidCurl = 0.25;
  /** flat 1: the strip lies over a joint. flat 0: it hangs from the bobbin. braidCurl: how far the strip rises toward the bobbin. */
  const shapeBraid = (flat: number) => {
    const key = `${flat.toFixed(2)},${wick.toFixed(1)},${braidCurl.toFixed(2)}`;
    if (key === braidShape) return;
    braidShape = key;
    const p = braidGeo.attributes.position as BufferAttribute, c = braidGeo.attributes.color as BufferAttribute;
    // Strip path: x runs from 2.6 mm right of the joint to the bobbin on the left. It bends over the solder.
    const h = (x: number) => { const l = Math.max(0, -x - 3.2); return flat * (0.4 * Math.exp(-((x / 1.5) ** 2)) + 0.16) + 0.032 * l * l * braidCurl; };
    for (let i = 0; i < braidQ.length; i++) {
      const x = 2.6 - (1 - braidQ[i]) * B_LEN, dh = (h(x + 0.05) - h(x - 0.05)) / 0.1, n = 1 / Math.hypot(1, dh);
      p.setX(i, x - dh * n * braidY[i]); p.setY(i, h(x) + n * braidY[i]);
      const w = wick * smooth(-4.5, -1, x);
      c.setXYZ(i, lerp(1, 1.0, w), lerp(1, 1.42, w), lerp(1, 2.1, w));
    }
    p.needsUpdate = c.needsUpdate = true;
    braidGeo.computeVertexNormals();
    const xe = 2.6 - B_LEN; bobbin.position.set(xe - 5.5, h(xe) + 6.5, 0);
  };
  root.add(braid.group);

  // ---------------------------------------------------------------- cutters
  const cutters = new Held('cutters', front(48, 3.4, 23), aimDir(2, 0)), cutTurn = new Group();
  /** Turn of the cutters about their own axis: flat on the mat, or with one jaw on each side of the lead. */
  const CUT_AZ = 248, FLAT = Math.PI / 2, ACROSS = ((270 - CUT_AZ) * Math.PI) / 180;
  const halves: Group[] = [];
  {
    const blade = own(mats.steel.clone()); blade.color.multiplyScalar(0.72); blade.roughness = 0.46;
    // The cutters come from the back. One jaw is on each side of the lead, so the joint stays visible from the front.
    const g = cutTurn, red = mats.plastic(0xc8342c, 0.35);
    g.rotation.y = FLAT; cutters.group.add(g);
    for (const s of [-1, 1]) {
      const h = new Group(); h.position.y = 17; g.add(h); halves.push(h);
      // Jaw: a pointed blade that is flat on the cutting side.
      const j = new Shape(); j.moveTo(0.02 * s, -16.9); j.lineTo(0.5 * s, -16.8); j.lineTo(2.1 * s, -10); j.lineTo(5.2 * s, -2); j.lineTo(5.2 * s, 4); j.lineTo(-1.5 * s, 4); j.lineTo(-1.5 * s, -4); j.lineTo(0.02 * s, -6); j.closePath();
      const jaw = new ExtrudeGeometry(j, { depth: 3, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 1 });
      jaw.translate(0, 0, -1.5);
      const p = jaw.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * lerp(0.2, 1, smooth(-17, -6, p.getY(i))));
      jaw.computeVertexNormals();
      add(h, jaw, blade);
      add(h, new TubeGeometry(new CatmullRomCurve3([new Vector3(3.2 * s, 2, 0), new Vector3(5.5 * s, 12, 0), new Vector3(10 * s, 32, 0), new Vector3(10.5 * s, 58, 0), new Vector3(8.5 * s, 84, 0)]), 36, 2.9, 12), red);
      add(h, new SphereGeometry(2.9, 14, 10), red, 8.5 * s, 84, 0);
    }
    add(g, new CylinderGeometry(3, 3, 5, 26), blade, 0, 17, 0).rotation.x = Math.PI / 2;
    root.add(cutters.group);
  }
  let snipT = 9, dabT = 9;
  const DAB_S = 0.36;

  // ----------------------------------------------------------------- probes
  const makeProbe = (name: string, hex: number, rest: Vector3, az: number) => {
    const p = new Held(name, rest, aimDir(az, 0)), g = p.group, body = mats.plastic(hex, 0.45);
    add(g, lathe([[0.001, 0], [0.22, 0.12], [0.75, 2.4], [0.9, 3], [0.9, 16]], 20), mats.steel);
    add(g, lathe([[0.9, 3.6], [1.35, 3.8], [1.4, 14], [2.4, 15], [3, 20], [3.2, 30], [5.4, 32], [5.4, 34], [3.7, 36], [3.7, 52], [4.2, 70], [4, 92], [2.4, 97], [0.1, 97]]), body);
    for (let i = 0; i < 4; i++) add(g, new TorusGeometry(3.72, 0.3, 6, 28), body, 0, 40 + i * 2.8, 0).rotation.x = Math.PI / 2;
    add(g, new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 95, 0), new Vector3(0, 108, 0), new Vector3(-3, 124, 8), new Vector3(-8, 134, 26)]), 24, 1.4, 8), body);
    root.add(g);
    return p;
  };
  const probeA = makeProbe('probe-red', 0xc8241c, front(160, 4.4, 19), 5), probeB = makeProbe('probe-black', 0x1b1c20, front(157, 4.4, 33), 2);

  // ------------------------------------------------------------------ frame
  /** Working end: worn plating, fresh solder, and oxide from its first brown film to the black crust. The band starts at BAND_Y mm. */
  const BARE = new Color(0x8f8f8d), BRIGHT = new Color(0xffffff), OX = new Color(0x0f0a08), OX2 = new Color(0x4a2f1c), BAND_Y = 4.7;
  const c0 = new Color(), c1 = new Color(), c2 = new Color(), pos = new Vector3(), dir = new Vector3();
  let endKey = '';
  const place = (id: string, board: BoardDef): Pt | null => board.probes.find((p) => p.id === id) ?? board.pads.find((p) => p.id === id) ?? null;
  const look = new Vector3();
  /**
   * Directions (degrees about the vertical axis) from which the iron and the wire reach a point without passing
   * through the lead or the part. The rules are for a camera that looks from the front. For another camera, the
   * points and the result turn with it. The iron always leans away from the camera.
   */
  const lean = (p: Pt, joint: string | null, board: BoardDef, tool: 'iron' | 'wire'): number => {
    stage.camera.getWorldDirection(look);
    const yaw = Math.hypot(look.x, look.z) > 0.05 ? Math.atan2(-look.x, -look.z) : 0;
    return leanFront(p, joint, board, tool, yaw) - (yaw * 180) / Math.PI;
  };
  const leanFront = (p: Pt, joint: string | null, board: BoardDef, tool: 'iron' | 'wire', yaw: number): number => {
    const home = tool === 'iron' ? -26 : 170, pad = joint ? board.pads.find((b) => b.id === joint) : undefined;
    if (!pad) return home;
    const c = stage.toWorld(pad), turned = (v: Vector3) => v.sub(c).applyAxisAngle(UP, -yaw);
    if (pad.kind === 'tht') {
      const q = turned(stage.toWorld(p)), s = q.x / 0.6;
      // Lead in a hole: a tip on the far side of the lead comes from the back.
      if (tool === 'iron') return lerp(home, -68, smooth(0.15, -0.75, s));
      // A wire end on the right of the lead comes from the front. The iron is at the back then, so the two do not cross.
      return s > 0.15 ? lerp(home, 116, smooth(0.15, 0.75, s)) : lerp(home, 140, smooth(0.35, 0.95, q.z / 0.6));
    }
    // Surface pad: stay on the open side, away from the part body.
    const o = padOutward(board, pad), e = turned(stage.toWorld({ x: pad.x + o.x, z: pad.z + o.z }));
    if (tool === 'iron') return e.x < -0.5 ? -96 : e.z < -0.5 ? -40 : e.z > 0.5 ? -10 : -22;
    // The wire comes from the side of the pad where its end is, so that it does not cross the solder.
    const q = turned(stage.toWorld(p));
    if (e.x > 0.5) return q.z < -0.2 ? 235 : 112;
    if (e.x < -0.5) return q.z > 0.2 ? 142 : 190;
    if (e.z < -0.5) return 205;
    return q.x > 0.2 ? 118 : home;
  };
  /** Height of the raised tip: 2.4 mm, or just above the end of the lead when the tip is over a lead. */
  const hover = (p: Pt, joint: string | null, board: BoardDef): number => {
    const pad = joint ? board.pads.find((b) => b.id === joint) : undefined, pkg = pad && board.slots.find((s) => s.ref === pad.slot)?.package;
    if (!pad || pad.kind !== 'tht' || !pkg) return 2.4;
    return lerp(2.4, Math.max(2.4, leadOut(pkg, false) + 0.3), smooth(0.75, 0.45, Math.hypot(p.x - pad.x, p.z - pad.z)));
  };

  function drawTip(tip: TipState) {
    cone.visible = tip.kind === 'conical'; chisel.visible = !cone.visible;
    const heat = smooth(90, 430, tip.tempC), hot = smooth(150, 330, tip.tempC);
    const key = `${Math.round(tip.oxide * 40)},${Math.round(tip.tinned * 20)},${Math.round(hot * 12)}`;
    if (key !== endKey) {
      endKey = key;
      const ox = clamp(tip.oxide), tin = clamp(tip.tinned) * (1 - ox * 0.8);
      c0.copy(BARE).lerp(BRIGHT, tin).multiplyScalar(1 - 0.5 * ox);
      for (const e of ends) {
        for (let i = 0; i < e.edge.length; i++) {
          // Dark patches start at about 0.2 and join at about 0.7.
          const k = smooth(e.edge[i] - 0.4, e.edge[i] + 0.25, ox * 1.45 - 0.2) * smooth(0.02, 0.2, ox);
          c1.copy(c0).lerp(c2.copy(OX2).lerp(OX, k), k);
          // Bright working end, then the band, then the dark shaft.
          const y = e.at[i];
          c1.lerp(c2.copy(BAND_COLD).lerp(BAND_HOT, hot), smooth(BAND_Y, BAND_Y + 0.2, y)).lerp(SHAFT, smooth(BAND_Y + 0.9, BAND_Y + 1.2, y));
          e.col[i * 3] = c1.r; e.col[i * 3 + 1] = c1.g; e.col[i * 3 + 2] = c1.b;
        }
        (e.mesh.geometry.attributes.color as BufferAttribute).needsUpdate = true;
      }
      endMat.color.setRGB(1, 1, 1);
      // Fresh solder is a wet mirror. Oxide is matt from the start, so the shine goes before the colour is black.
      const matt = smooth(0.1, 0.65, ox);
      endMat.roughness = lerp(lerp(0.46, 0.13, tin), 0.95, matt); endMat.metalness = lerp(1, 0.1, matt);
      endMat.envMapIntensity = mats.steel.envMapIntensity * lerp(1, 1.45, tin * (1 - matt));
    }
    // Carried solder hangs under the tip.
    blob.visible = tip.blob > 0.01;
    if (blob.visible) {
      const r = Math.min(2.3, Math.cbrt((tip.blob * 3) / (4 * Math.PI)) * 1.12);
      blob.scale.set(r, r * 1.18, r);
      blob.position.set(r * 0.16, r * 0.55, 0);
    }
    glow.visible = heat > 0.01;
    glowMat.opacity = heat * 0.2; glow.scale.setScalar(5 + heat * 6);
  }

  return {
    snip() { snipT = 0; },
    dab() { dabT = 0; },
    update(v, dt) {
      const { board } = v;
      const top = (p: Pt, lift: number) => stage.toWorld(p, lift);
      drawTip(v.tip);
      const pad = v.braidOn ? board.pads.find((p) => p.id === v.braidOn) : undefined;

      // Iron. It leans away from the lead: when the tip is on the left side of the lead, the handle turns to the back.
      // In the air the tip is directly above the aim point, with the lean that it has after a press.
      if (v.iron.where === 'stand') iron.rest(dt);
      else {
        const down = v.iron.where === 'down';
        const joint = down ? v.iron.joint : contactAt(board, v.iron, v.tip.kind).joint;
        aimDir(lean(v.iron, joint, board, 'iron'), v.tip.kind === 'chisel' ? 41 : 45, dir);
        pos.copy(top(v.iron, down ? (v.iron.onBraid ? 1.05 : v.iron.joint ? 0.3 : 0.24) : hover(v.iron, joint, board)));
        if (down && v.iron.onBraid && pad?.kind === 'tht') pos.copy(top(v.iron, 0.85));
        iron.move(pos, dir, dt, down ? 30 : 24);
      }

      const using = v.hand === 'tool' || v.feed.active;
      // Solder wire.
      const f = v.feed;
      if (wireUsed < 0) wireUsed = f.usedMm;
      const fed = clamp(f.usedMm - wireUsed, 0, 8); wireUsed = f.usedMm;
      wireLen -= fed;
      if (wireLen < SHORT) wireRegrip = true;
      if (!f.active && (wireRegrip || wireLen < LONG * 0.6)) wireRegrip = true;
      if (wireRegrip) { wireLen = lerp(wireLen, LONG, 1 - Math.exp(-dt * 9)); if (LONG - wireLen < 0.05) { wireLen = LONG; wireRegrip = false; } }
      const cold = f.active && !f.melting ? 1 : 0;
      wireBend = lerp(wireBend, cold, 1 - Math.exp(-dt * 12)); if (Math.abs(wireBend - cold) < 0.002) wireBend = cold;
      shapeWire();
      const idle = v.iron.where === 'stand' && !v.aim && !f.active;
      if (v.tool !== 'solder' || idle) wire.rest(dt);
      else {
        const p: Pt | null = f.active ? f : using ? v.aim : null;
        if (p) {
          aimDir(lean(p, f.active ? f.jointId : null, board, 'wire'), 36, dir);
          pos.copy(top(p, f.active ? (f.target === 'tip' ? 1.1 : 0.5) : 1.7));
          wire.move(pos, dir, dt, 30);
        } else {
          // The iron hand is active: the wire waits at the left of the iron, outside the joint.
          const at = v.iron.where === 'stand' && v.aim ? v.aim : v.iron;
          aimDir(lean(at, null, board, 'wire'), 36, dir); pos.copy(top(at, 3.3)); pos.x += dir.x * 5.4; pos.z += dir.z * 5.4;
          wire.move(pos, dir, dt, 16);
        }
      }

      // The pen waits above the joint. A dab pushes its tip onto the joint and lifts it again.
      dabT += dt;
      if (v.tool === 'flux' && v.aim) {
        const down = Math.sin(clamp(dabT / DAB_S) * Math.PI);
        aimDir(212, 46, dir); pen.move(pos.copy(top(v.aim, lerp(2.1, 0.45, down))), dir, dt, dabT < DAB_S ? 60 : 26);
      } else pen.rest(dt);

      // Braid.
      const flat = pad ? 1 : 0;
      braidFlat = lerp(braidFlat, flat, 1 - Math.exp(-dt * 14)); if (Math.abs(braidFlat - flat) < 0.003) braidFlat = flat;
      if (pad && v.iron.onBraid && v.iron.where === 'down') wick = Math.min(1, wick + dt * 0.5);
      else if (!pad && v.tool !== 'braid') wick = 0;
      const curl = pad ? 1 : v.tool === 'braid' && v.aim ? 0.7 : 0.25;
      braidCurl = lerp(braidCurl, curl, 1 - Math.exp(-dt * 9)); if (Math.abs(braidCurl - curl) < 0.004) braidCurl = curl;
      shapeBraid(braidFlat);
      if (pad) {
        pos.copy(top(pad, 0.3)); let yaw = 0;
        if (pad.kind === 'tht') {
          // Beside the lead, on the side where the iron presses. The strip runs square to that side.
          let nx = 0, nz = 1;
          if (v.iron.where === 'down' && v.iron.onBraid) {
            const q = top(v.iron, 0).sub(top(pad, 0)), l = Math.hypot(q.x, q.z);
            if (l > 0.12) { nx = q.x / l; nz = q.z / l; }
          }
          // The bobbin end goes to the left, or to the back when the strip runs front to back.
          let bx = -nz, bz = nx;
          if (bx > 0.3 || (bx > -0.3 && bz > 0)) { bx = -bx; bz = -bz; }
          yaw = Math.atan2(bz, -bx);
          pos.x += nx * 1.3; pos.z += nz * 1.3;
        }
        else {
          // On the open side of a surface pad: the strip ends at the part and does not cover it.
          const o = padOutward(board, pad), e = stage.toWorld({ x: pad.x + o.x, z: pad.z + o.z }).sub(stage.toWorld(pad));
          pos.x += e.x * 2.1; pos.z += e.z * 0.6;
          if (e.x > 0.5) { yaw = 2.27; pos.z += 0.5; pos.x -= 0.4; }
        }
        const turnBy = Math.atan2(Math.sin(yaw - braidIn.rotation.y), Math.cos(yaw - braidIn.rotation.y));
        braidIn.rotation.y += turnBy * (1 - Math.exp(-dt * 16));
        braid.move(pos, UP, dt, 20);
      }
      else braidIn.rotation.y = 0;
      if (pad) { /* Placed above. */ } else if (v.tool === 'braid' && v.aim) braid.move(pos.copy(top(v.aim, 2.6)), UP, dt, 24);
      else braid.rest(dt);

      // Cutters: the jaws close and open again in 0.24 s.
      snipT += dt;
      const open = 0.052 * (1 - Math.sin(clamp(snipT / 0.24) * Math.PI));
      halves[0].rotation.z = -open; halves[1].rotation.z = open;
      if (v.tool === 'cutters' && v.aim) { aimDir(CUT_AZ, 36, dir); cutters.move(pos.copy(top(v.aim, OUT.cut + 0.1)).addScaledVector(dir, -0.7), dir, dt); } else cutters.rest(dt);
      cutTurn.rotation.y = lerp(cutTurn.rotation.y, v.tool === 'cutters' && v.aim ? ACROSS : FLAT, 1 - Math.exp(-dt * 12));

      // Probes: a probe that has no place yet follows the pointer.
      const on = v.tool === 'meter', a = on && v.meter.a ? place(v.meter.a, board) : null, b = on && v.meter.b ? place(v.meter.b, board) : null;
      const pa = a ?? (on ? v.aim : null), pb = b ?? (on && a ? v.aim : null);
      if (pa) probeA.move(pos.copy(top(pa, a ? 0.75 : 2.4)), aimDir(200, 58, dir), dt); else probeA.rest(dt);
      if (pb) probeB.move(pos.copy(top(pb, b ? 0.75 : 2.4)), aimDir(-20, 58, dir), dt); else probeB.rest(dt);
    },
    dispose() {
      root.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}
