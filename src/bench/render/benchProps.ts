/** The bench: desk, ESD mat, wall, tools at rest and the board holder. All geometry is procedural and merged per material. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, Curve,
  Euler, ExtrudeGeometry, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion,
  Shape, Sprite, SpriteMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { Material, Texture } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Mats } from './api';
import { blobTexture, displayTexture, glowTexture, grainTexture, matFace, pegTexture, plyTexture, rand, woodTexture } from './textures';

/** Height of the board's visible surface above the mat, and of the space below the board. */
export const BOARD_CLEARANCE = 25;
/** Direction from the tip to the handle of an iron that rests in the stand (unit vector). Tip position: anchors.stand. */
export const STAND_DIR = new Vector3(0.24, 0.6, 0.76).normalize();
/** Size of the display window on the power supply, mm. Its centre is anchors.supply; it faces +z. */
export const SUPPLY_DISPLAY = { w: 42, h: 21 };

const MAT_W = 330, MAT_D = 224, MAT_Z = -10, MAT_T = 3;
const DESK_FRONT = 126, WALL_Z = -250;

type V3 = [number, number, number];

/** Collects geometry with a colour per part and merges it into one mesh per material. */
class Bag {
  private parts: BufferGeometry[] = [];
  add(g: BufferGeometry, color = 0xffffff, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): this {
    return this.addM(g, color, new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale)));
  }
  addM(g: BufferGeometry, color: number, m: Matrix4): this {
    const n = g.getAttribute('position').count;
    if (!g.index) g.setIndex(new BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
    const c = new Color(color), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.applyMatrix4(m);
    this.parts.push(g);
    return this;
  }
  mesh(mat: Material, cast = true): Mesh {
    const g = mergeGeometries(this.parts)!;
    for (const p of this.parts) p.dispose();
    this.parts = [];
    const o = new Mesh(g, mat);
    o.castShadow = cast;
    o.receiveShadow = true;
    return o;
  }
}

const box = (w: number, h: number, d: number, r = 1.2) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (r0: number, r1: number, h: number, seg = 32) => new CylinderGeometry(r0, r1, h, seg);
const lathe = (pts: number[][], seg = 48) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);
const tube = (pts: V3[], r: number, seg = 48, rad = 8) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, r, rad);
/** Cylinder between two points. */
function rod(a: Vector3, b: Vector3, r: number, seg = 20): BufferGeometry {
  const d = b.clone().sub(a);
  const g = cyl(r, r, d.length(), seg);
  return g.applyMatrix4(new Matrix4().compose(a.clone().addScaledVector(d, 0.5), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()), new Vector3(1, 1, 1)));
}

class Coil extends Curve<Vector3> {
  constructor(private r0: number, private r1: number, private len: number, private turns: number) { super(); }
  override getPoint(t: number, out = new Vector3()): Vector3 {
    const a = t * this.turns * Math.PI * 2, r = this.r0 + (this.r1 - this.r0) * t ** 3;
    return out.set(Math.cos(a) * r, t * this.len, Math.sin(a) * r);
  }
}

export interface Holder {
  /** Turned about the vertical axis so that local x is the long axis of the board. */
  readonly group: Group;
  /** Moves up during a flip so that a wide board clears the bench. */
  readonly carriage: Group;
  /** Middle tubes of the posts. They rise half as far as the carriage. */
  readonly middle: Group;
  /** Turns about local x. Its origin is the centre of the board thickness. */
  readonly flipper: Group;
  setSize(long: number, short: number, thickness: number): void;
  dispose(): void;
}

export interface Props {
  readonly root: Group;
  readonly holder: Holder;
  readonly anchors: { stand: Vector3; wool: Vector3; spool: Vector3; tray: Vector3; supply: Vector3 };
  /** Position of the lamp bulb, for the warm key light. */
  readonly lamp: Vector3;
  setTheme(dark: boolean): void;
  /** Room light as a part of the normal light, 0..1. It sets the look of the bulb, which is not a lit surface. */
  setLight(k: number): void;
  dispose(): void;
}

export function createProps(mats: Mats): Props {
  const root = new Group();
  root.name = 'bench';
  const textures: Texture[] = [];
  const own: Material[] = [];
  const tex = <T extends Texture>(t: T): T => { textures.push(t); return t; };
  const mat = <M extends Material>(m: M): M => { own.push(m); return m; };

  const grain = tex(grainTexture());
  grain.repeat.set(7, 5);
  // Moulded plastic and powder coat, coloured per vertex.
  const satin = mat(new MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }));
  const gloss = mat(new MeshStandardMaterial({ vertexColors: true, roughness: 0.24 }));
  const metal = mat(new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.33 }));

  // ---------------------------------------------------------------- surfaces
  const matMat = mat(new MeshStandardMaterial({ map: tex(matFace(MAT_W, MAT_D)), roughnessMap: grain, bumpMap: grain, bumpScale: 0.35, roughness: 0.86 }));
  {
    const s = new Shape(), r = 7, x = MAT_W / 2, y = MAT_D / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
    const g = new ExtrudeGeometry(s, { depth: MAT_T - 0.6, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.6, bevelOffset: -0.6, bevelSegments: 2, curveSegments: 8 });
    const p = g.getAttribute('position'), uv = g.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / MAT_W + 0.5, p.getY(i) / MAT_D + 0.5);
    g.rotateX(-Math.PI / 2);
    g.computeBoundingBox();
    const m = new Mesh(g, matMat);
    m.position.set(0, -g.boundingBox!.max.y, MAT_Z);
    m.receiveShadow = true;
    root.add(m);
  }

  const wood = tex(woodTexture());
  const woodMat = mat(new MeshStandardMaterial({ map: wood, roughness: 0.5, bumpMap: wood, bumpScale: 0.25 }));
  const plyMat = mat(new MeshStandardMaterial({ map: tex(plyTexture()), roughness: 0.62 }));
  {
    const W = 1100, D = DESK_FRONT - WALL_Z, top = -MAT_T, r = 2.5;
    const plank = new PlaneGeometry(W, D - r);
    const uv = plank.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (W / 420) + 0.13, uv.getY(i) * (D / 210) + 0.06);
    const desk = new Bag().add(plank, 0xffffff, [0, top, WALL_Z + (D - r) / 2], [-Math.PI / 2, 0, 0]);
    // Rounded front lip.
    const lip = new CylinderGeometry(r, r, W, 10, 1, true, 0, Math.PI / 2);
    const luv = lip.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getY(i) * (W / 420) + 0.13, 0.06 - luv.getX(i) * 0.02);
    desk.add(lip, 0xffffff, [0, top - r, DESK_FRONT - r], [0, 0, Math.PI / 2]);
    root.add(desk.mesh(woodMat, false));
    const front = new PlaneGeometry(W, 25);
    const fuv = front.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < fuv.count; i++) fuv.setX(i, fuv.getX(i) * 9);
    const edge = new Mesh(front, plyMat);
    edge.position.set(0, top - r - 12.5, DESK_FRONT);
    root.add(edge);
  }

  const peg = tex(pegTexture());
  peg.repeat.set(44, 20);
  const wallMat = mat(new MeshStandardMaterial({ map: peg, color: 0xe6e3da, roughness: 0.85 }));
  {
    const wall = new Mesh(new PlaneGeometry(1100, 500), wallMat);
    wall.position.set(0, 247, WALL_Z);
    wall.receiveShadow = true;
    root.add(wall);
  }

  // ------------------------------------------------------------------- props
  const S = new Bag(), G = new Bag(), M = new Bag(), B = new Bag(), R = new Bag();
  const contacts: [x: number, z: number, w: number, d: number, k: number, rot?: number][] = [];
  const GRAPHITE = 0x2a2c31, YELLOW = 0xf0bd2c, CREAM = 0xe9e4d6, RED = 0xc8342c, BLACK = 0x18191c;

  // Iron stand with the wool pot.
  const stand0 = new Vector3(124, 20, -78);
  const wool = new Vector3(84, 17.5, -58);
  {
    const cx = 106, cz = -62;
    S.add(box(94, 8, 84, 3.5), GRAPHITE, [cx, 5, cz]);
    R.add(box(88, 1.6, 78, 0.6), 0xffffff, [cx, 0.8, cz]);
    contacts.push([cx, cz, 112, 102, 0.62]);
    // Spiral holder on a bent bracket.
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), STAND_DIR);
    const at = (d: number) => stand0.clone().addScaledVector(STAND_DIR, d);
    const m = new Matrix4().compose(at(4), q, new Vector3(1, 1, 1));
    M.addM(new TubeGeometry(new Coil(9.5, 15.5, 58, 11), 420, 0.95, 7), 0xc3c7cc, m);
    M.addM(new TorusGeometry(15.5, 1.3, 8, 40).rotateX(Math.PI / 2), 0xc3c7cc, new Matrix4().compose(at(62), q, new Vector3(1, 1, 1)));
    M.addM(cyl(11, 11, 7, 32), 0x8b9096, new Matrix4().compose(at(6), q, new Vector3(1, 1, 1)));
    S.addM(cyl(12, 10.5, 5, 32), BLACK, new Matrix4().compose(at(1.5), q, new Vector3(1, 1, 1)));
    S.addM(rod(new Vector3(124, 7, -84), at(1), 4.2), GRAPHITE, new Matrix4());
    S.add(box(22, 6, 22, 2), GRAPHITE, [124, 11, -84]);
    // Pot.
    G.add(lathe([[0, 0], [18.5, 0], [19.5, 1], [19.5, 15.4], [18.9, 16], [17.9, 16], [17.4, 15.4], [17.4, 9], [0, 9]]), 0x34373d, [wool.x, 9, wool.z]);
    contacts.push([124, -84, 34, 34, 0.3]);
    // Curled brass shavings: one long random curve inside a flat dome.
    const r = rand(77), pts: Vector3[] = [];
    let a = 0;
    for (let i = 0; i < 520; i++) {
      a += 0.7 + r() * 0.9;
      const u = Math.sqrt((i * 0.61803) % 1) * 15, w = i * 2.39996;
      const c = 1.7 + r() * 1.5;
      const x = Math.cos(w * 0.13) * u + Math.cos(a) * c, z = Math.sin(w * 0.13) * u + Math.sin(a) * c;
      const k = Math.min(1, Math.hypot(x, z) / 17);
      pts.push(new Vector3(x * Math.min(1, 16.6 / Math.max(0.1, Math.hypot(x, z))), 20.5 + (1 - k * k) * 6 + (r() - 0.5) * 4.6, z * Math.min(1, 16.6 / Math.max(0.1, Math.hypot(x, z)))));
    }
    B.add(new TubeGeometry(new CatmullRomCurve3(pts), 2300, 0.3, 3), 0xffffff, [wool.x, 0, wool.z]);
    B.add(cyl(17.2, 17.2, 1, 32), 0x8a6a28, [wool.x, 19.4, wool.z]);
    wool.y = 26;
  }

  // Solder spool, on its side rims.
  const spool = new Vector3(-108, 36, 2);
  {
    const place = new Matrix4().compose(new Vector3(-108, 21, 2), new Quaternion().setFromEuler(new Euler(0, 0.42, Math.PI / 2, 'YXZ')), new Vector3(1, 1, 1));
    for (const s of [-1, 1]) {
      G.addM(lathe(s > 0
        ? [[5, 13], [19.5, 13], [21, 13.6], [21, 15.4], [20, 16], [7, 16], [5, 15.4], [5, 13]]
        : [[5, -15.4], [7, -16], [20, -16], [21, -15.4], [21, -13.6], [19.5, -13], [5, -13], [5, -15.4]]), YELLOW, place);
    }
    G.addM(new CylinderGeometry(5, 5, 32, 32, 1, true).scale(-1, 1, 1), 0x9a7718, place);
    const wind: number[][] = [];
    for (let i = 0; i < 26; i++) for (let k = 0; k < 4; k++) wind.push([15.6 + 0.5 * Math.sin((k / 4) * Math.PI), -13 + (i + k / 4)]);
    wind.push([15.6, 13]);
    M.addM(lathe(wind, 56), 0xc9ccd0, place);
    // Label on the visible flange and the free end of the wire.
    S.addM(lathe([[8, 16.15], [17.5, 16.15]], 48), CREAM, place);
    S.addM(lathe([[17.5, -16.15], [8, -16.15]], 48), CREAM, place);
    M.add(tube([[-108, 36.4, 2], [-100, 37.5, 5], [-90, 33, 12], [-83, 22, 20], [-80, 9, 27], [-76, 2, 33], [-69, 0.6, 37], [-62, 0.6, 38]], 0.5, 64, 6), 0xd2d5d8);
    contacts.push([-108, 2, 42, 30, 0.6, 0.42]);
  }

  // Parts tray with four bins.
  const tray = new Vector3(-108, 2, 62);
  {
    const w = 74, d = 46, h = 10, t = 1.8;
    S.add(box(w, 2, d, 0.9), BLACK, [tray.x, 1, tray.z]);
    for (const s of [-1, 1]) {
      S.add(box(w, h, t, 0.8), BLACK, [tray.x, h / 2, tray.z + s * (d - t) / 2]);
      S.add(box(t, h, d, 0.8), BLACK, [tray.x + s * (w - t) / 2, h / 2, tray.z]);
    }
    S.add(box(t, h - 2, d - 2, 0.7), BLACK, [tray.x, h / 2 - 0.6, tray.z]);
    S.add(box(w - 2, h - 2, t, 0.7), BLACK, [tray.x, h / 2 - 0.6, tray.z]);
    contacts.push([tray.x, tray.z, 90, 61, 0.62]);
  }

  // Bench power supply.
  const supply = new Vector3(-104, 45, -53.4);
  {
    const x = -96, z = -92, w = 92, h = 60, d = 76, f = z + d / 2;
    S.add(box(w, h, d, 3), CREAM, [x, h / 2 + 3, z]);
    S.add(box(w - 5, h - 5, 2, 0.9), GRAPHITE, [x, h / 2 + 3, f]);
    G.add(box(SUPPLY_DISPLAY.w + 5, SUPPLY_DISPLAY.h + 5, 2, 0.9), BLACK, [supply.x, supply.y, f + 0.5]);
    for (const [kx, ky, kr] of [[-66, 48, 6.6], [-66, 27, 6.6]]) {
      G.add(cyl(kr, kr + 0.6, 9, 28), BLACK, [kx, ky, f + 5], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 14; i++) G.add(box(1.1, 8, 1.1, 0.3), BLACK, [kx + Math.cos(i * 0.4488) * (kr + 0.2), ky + Math.sin(i * 0.4488) * (kr + 0.2), f + 5], [Math.PI / 2, 0, 0]);
      S.add(box(0.9, 5, 0.5, 0.2), 0xf2f2ee, [kx, ky + 3.4, f + 9.6]);
    }
    for (const [px, c] of [[-122, BLACK], [-104, RED]] as const) {
      G.add(cyl(5, 5, 7, 24), c, [px, 17, f + 4], [Math.PI / 2, 0, 0]);
      G.add(cyl(3.7, 3.7, 6, 24), c, [px, 17, f + 10], [Math.PI / 2, 0, 0]);
      M.add(cyl(2.1, 2.1, 2, 20), 0xd8b45a, [px, 17, f + 13], [Math.PI / 2, 0, 0]);
    }
    S.add(box(9, 6, 3, 0.8), RED, [-85, 17, f + 1.6]);
    for (let i = 0; i < 9; i++) S.add(box(0.8, 24, 3, 0.3), 0x55544e, [x + w / 2, h / 2 + 5, z - 24 + i * 6]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) R.add(cyl(5, 5, 3.4, 20), 0xffffff, [x + sx * 38, 1.7, z + sz * 30]);
    contacts.push([x, z, 112, 95, 0.75]);
  }

  // Tweezers at the front right.
  {
    const t = new Matrix4().compose(new Vector3(112, 0, 52), new Quaternion().setFromEuler(new Euler(0, 0.32, 0)), new Vector3(1, 1, 1));
    for (const s of [-1, 1]) {
      const g = new ExtrudeGeometry((() => {
        const k = new Shape();
        k.moveTo(-54, -3.6); k.lineTo(26, -3.6); k.quadraticCurveTo(42, -2.6, 57, -0.5); k.lineTo(57, 0.5); k.quadraticCurveTo(42, 2.6, 26, 3.6); k.lineTo(-54, 3.6); k.closePath();
        return k;
      })(), { depth: 0.9, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 1, steps: 1, curveSegments: 6 });
      // Stand the leg on its edge, open the two legs toward the tips.
      M.addM(g, 0x6d7176, t.clone().multiply(new Matrix4().compose(new Vector3(0, 4, s * 2.7 - 0.45), new Quaternion().setFromEuler(new Euler(0, -s * 0.045, 0)), new Vector3(1, 1, 1))));
      S.addM(box(34, 7.9, 1, 0.4), YELLOW, t.clone().multiply(new Matrix4().compose(new Vector3(-20, 4, s * 4.4), new Quaternion().setFromEuler(new Euler(0, -s * 0.045, 0)), new Vector3(1, 1, 1))));
    }
    M.addM(box(7, 7.4, 3.4, 0.8), 0x6d7176, t.clone().multiply(new Matrix4().makeTranslation(-54, 4, 0)));
    contacts.push([112, 52, 122, 17, 0.5, 0.32]);
  }

  // Desk lamp: base behind the mat, two arms, head above the work.
  const lamp = new Vector3(-162, 200, -22);
  {
    const foot = new Vector3(18, 0, -172), knee = new Vector3(52, 215, -196), neck = new Vector3(-150, 246, -38);
    // The arms and the shade give no shadow: a hard band across the board hides detail in the close views.
    const L = new Bag();
    S.add(lathe([[0, 9], [30, 9], [38, 7], [41, 3], [41, 0], [0, 0]].reverse()), CREAM, [foot.x, -MAT_T, foot.z]);
    contacts.push([foot.x, foot.z, 98, 98, 0.38]);
    for (const o of [-4.5, 4.5]) {
      const v = new Vector3(0, 0, o);
      L.addM(rod(foot.clone().setY(8).add(v), knee.clone().add(v), 2.4, 14), CREAM, new Matrix4());
      L.addM(rod(knee.clone().add(v), neck.clone().add(v), 2.4, 14), CREAM, new Matrix4());
    }
    for (const j of [foot.clone().setY(10), knee, neck]) L.add(cyl(7, 7, 15, 28), BLACK, [j.x, j.y, j.z], [Math.PI / 2, 0, 0]);
    const aim = lamp.clone().negate().normalize();
    const hq = new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), aim);
    const hm = new Matrix4().compose(lamp, hq, new Vector3(1, 1, 1));
    // Outer and inner skin of the shade.
    L.addM(lathe([[37, -10], [38, -9], [30, 16], [19, 34], [12, 40], [0, 41]]), CREAM, hm);
    L.addM(lathe([[0, 38], [17, 32], [28, 15], [36, -10], [37, -10]]), 0xfffaf0, hm);
    root.add(L.mesh(satin, false));
  }

  // ESD snap on the mat, and its ground cable.
  M.add(cyl(4.4, 4.8, 1.6, 28), 0xd3b26a, [152, 0.8, 90]);
  G.add(tube([[152, 3, 90], [158, 3.4, 96], [166, 0.6, 103], [182, -1.6, 106], [214, -1.6, 98], [262, -1.6, 92], [330, -1.6, 104]], 1.4, 60, 8), BLACK);
  G.add(new SphereGeometry(4.6, 20, 10, 0, 6.3, 0, 1.6), BLACK, [152, 1.2, 90]);

  root.add(S.mesh(satin), G.mesh(gloss), M.mesh(metal), B.mesh(mats.brass), R.mesh(mats.rubber, false));

  // ------------------------------------------------------ display, glow, soft contacts
  {
    const d = new Mesh(new PlaneGeometry(SUPPLY_DISPLAY.w, SUPPLY_DISPLAY.h), mat(new MeshStandardMaterial({ map: tex(displayTexture()), roughness: 0.16 })));
    d.position.copy(supply);
    d.position.z = -92 + 38 + 1.65;
    supply.z = d.position.z;
    d.name = 'supply-display';
    root.add(d);
  }
  const blob = tex(blobTexture());
  const contactMat = mat(new MeshBasicMaterial({ map: blob, color: 0x000000, transparent: true, depthWrite: false, vertexColors: true, toneMapped: false }));
  {
    const quads = contacts.map(([x, z, w, d, k, rot = 0]) => {
      const g = new PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(rot);
      // The lamp foot stands on the desk, not on the mat.
      g.translate(x, z < -140 ? -MAT_T + 0.2 : 0.12, z);
      g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: 4 }, () => [1, 1, 1, k]).flat()), 4));
      return g;
    });
    const g = new PlaneGeometry(MAT_W + 14, MAT_D + 14).rotateX(-Math.PI / 2).translate(0, -MAT_T + 0.1, MAT_Z + 1);
    g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: 4 }, () => [1, 1, 1, 0.55]).flat()), 4));
    const m = new Mesh(mergeGeometries([g, ...quads])!, contactMat);
    for (const q of [g, ...quads]) q.dispose();
    m.renderOrder = 1;
    root.add(m);
  }
  const bulbMat = mat(new MeshBasicMaterial({ color: 0xffffff }));
  const bulb = new Mesh(new SphereGeometry(13, 24, 16), bulbMat);
  bulb.position.copy(lamp);
  const glowMat = mat(new SpriteMaterial({ map: tex(glowTexture()), blending: AdditiveBlending, transparent: true, depthWrite: false }));
  const glow = new Sprite(glowMat);
  glow.position.copy(lamp);
  glow.scale.setScalar(190);
  root.add(bulb, glow);
  let bulbHex = 0xffffff;

  const holder = createHolder(mats, satin, gloss, metal, contactMat);
  root.add(holder.group);

  return {
    root, holder, lamp,
    anchors: { stand: stand0.clone().addScaledVector(STAND_DIR, 10), wool, spool, tray, supply },
    setTheme(dark) {
      wallMat.color.set(dark ? 0x4a5163 : 0xe6e3da);
      woodMat.color.set(dark ? 0x8f8078 : 0xf4ece2);
      plyMat.color.copy(woodMat.color);
      bulbHex = dark ? 0xffe2b0 : 0xd9d6cc;
      bulbMat.color.set(bulbHex);
      glow.visible = dark;
    },
    setLight(k) { bulbMat.color.set(bulbHex).multiplyScalar(k); glowMat.opacity = k; },
    dispose() {
      holder.dispose();
      root.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose(); });
      for (const t of textures) t.dispose();
      for (const m of own) m.dispose();
      root.removeFromParent();
    },
  };
}

function createHolder(mats: Mats, satin: Material, gloss: Material, metal: Material, contactMat: MeshBasicMaterial): Holder {
  const group = new Group(), carriage = new Group(), middle = new Group(), flipper = new Group();
  group.name = 'holder';
  group.add(carriage, middle);
  carriage.add(flipper);
  const built: Mesh[] = [];
  const clear = () => { for (const m of built) { m.geometry.dispose(); m.removeFromParent(); } built.length = 0; };
  const put = (parent: Group, m: Mesh) => { parent.add(m); built.push(m); };
  const ALU = 0xb4b8bd, DARK = 0x222429, YELLOW = 0xf0bd2c;

  return {
    group, carriage, middle, flipper,
    setSize(L, short, t) {
      clear();
      const axis = BOARD_CLEARANCE + t / 2, e = L / 2, post = e + 15;
      carriage.position.y = axis;
      // Narrow clamps with a small overlap: parts of the real boards come within 0.5 mm of the edge.
      const grip = Math.min(24, Math.max(8, short * 0.33));

      // Fixed: rail, feet, outer posts.
      const still = new Bag(), stillM = new Bag(), feet = new Bag();
      stillM.add(box(2 * post + 14, 3.6, 11, 1), ALU, [0, 3.4, 0]);
      for (const s of [-1, 1]) {
        still.add(box(13, 5.4, 46, 2.2), DARK, [s * post, 4, 0]);
        for (const z of [-17, 17]) feet.add(cyl(4, 4.4, 1.6, 18), 0xffffff, [s * post, 0.8, z]);
        stillM.add(cyl(3.7, 3.7, axis - 11, 28), ALU, [s * post, (axis - 11) / 2 + 5, 0]);
        still.add(cyl(4.6, 4.6, 3, 28), DARK, [s * post, axis - 7.3, 0]);
      }
      put(group, still.mesh(satin));
      put(group, stillM.mesh(metal));
      put(group, feet.mesh(mats.rubber, false));

      // Slides up during a flip: inner rods and bearing blocks.
      const slide = new Bag(), rods = new Bag(), tubes = new Bag();
      middle.position.y = axis;
      for (const s of [-1, 1]) {
        rods.add(cyl(2.2, 2.2, 24, 20), 0xd5d8dc, [s * post, -12.4, 0]);
        tubes.add(cyl(3, 3, 17.6, 24), 0xc6cace, [s * post, -15.4, 0]);
        slide.add(box(8, 11, 11, 2.4), DARK, [s * post, 0, 0]);
      }
      put(carriage, slide.mesh(satin));
      put(carriage, rods.mesh(metal));
      put(middle, tubes.mesh(metal));

      // Turns with the board: jaws, axles, knobs.
      const jaw = new Bag(), axle = new Bag(), knob = new Bag();
      for (const s of [-1, 1]) {
        jaw.add(box(5.4, t + 5, grip, 1), DARK, [s * (e + 3), 0, 0]);
        for (const y of [-1, 1]) jaw.add(box(1.6, 1.5, grip - 1.5, 0.6), DARK, [s * (e + 0.35), y * (t / 2 + 0.8), 0]);
        axle.add(cyl(2.4, 2.4, 18, 20), 0xd5d8dc, [s * (e + 13), 0, 0], [0, 0, Math.PI / 2]);
        const k = s * (post + 9.5);
        knob.add(cyl(6.4, 6.4, 7, 30), YELLOW, [k, 0, 0], [0, 0, Math.PI / 2]);
        for (let i = 0; i < 16; i++) knob.add(new CapsuleGeometry(0.8, 5, 2, 6), YELLOW, [k, Math.cos(i * 0.3927) * 6.4, Math.sin(i * 0.3927) * 6.4], [0, 0, Math.PI / 2]);
        axle.add(cyl(2, 2, 1, 20), 0xd5d8dc, [s * (post + 13.2), 0, 0], [0, 0, Math.PI / 2]);
      }
      put(flipper, jaw.mesh(satin));
      put(flipper, axle.mesh(metal));
      put(flipper, knob.mesh(gloss));

      // Soft shadow under the board and the feet.
      const quad = (x: number, w: number, d: number, k: number) => {
        const g = new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.14, 0);
        g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: 4 }, () => [1, 1, 1, k]).flat()), 4));
        return g;
      };
      const qs = [quad(0, L * 1.35, short * 1.5, 0.34), quad(-post, 23, 60, 0.6), quad(post, 23, 60, 0.6), quad(0, 2 * post, 19, 0.4)];
      const shade = new Mesh(mergeGeometries(qs)!, contactMat);
      for (const q of qs) q.dispose();
      shade.renderOrder = 1;
      put(group, shade);
    },
    dispose: clear,
  };
}
