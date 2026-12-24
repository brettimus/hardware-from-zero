/**
 * Geometry and marking helpers for the component models. All sizes are in mm.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, ExtrudeGeometry, LatheGeometry, Matrix4,
  MeshStandardMaterial, Path, PlaneGeometry, Shape, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import type { Material } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Height of the bare copper pads above the solder mask. Surface-mount terminals rest at this height. */
export const PAD_T = 0.05;

/**
 * body: takes heat damage. lens: LED lens that can light. lead: bare metal, never scorched.
 * slider: the moving knob of a switch, drawn in the middle of its travel. glow: small emitter that lights with the output. red / black: the two wire colours, swapped when a wire pair is turned.
 */
export type Tag = 'body' | 'lens' | 'lead' | 'glow' | 'red' | 'black' | 'slider';

export interface ModelMesh { geo: BufferGeometry; mat: Material; tag: Tag }
export interface Model {
  meshes: ModelMesh[];
  /** Per pin (index 0 = pin 1): the length of lead that the cutters remove, or null when there is none. */
  tails: (ModelMesh | null)[];
  /** Colour and place of the light, when the part can light. */
  light?: { hex: number; y: number; x: number; z: number; size: number };
  /** Travel of the slider along local x, from the middle toward pin 1 (with its sign). */
  slide?: number;
  /** Place of the radio antenna. */
  radio?: { x: number; y: number; z: number };
  /** Distance that a preview stands above its place, so that the ends of its leads show above the board. */
  raise?: number;
  /** Materials and textures that belong to this model only. */
  own: { dispose(): void }[];
}

/** Give a geometry an index and drop everything except position, normal and uv, so that any two can merge. */
function norm(g: BufferGeometry): BufferGeometry {
  if (!g.index) {
    const n = g.attributes.position.count;
    const a = new Uint32Array(n);
    for (let i = 0; i < n; i++) a[i] = i;
    g.setIndex(new BufferAttribute(a, 1));
  }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  g.clearGroups();
  return g;
}

export function merge(list: BufferGeometry[]): BufferGeometry {
  list.forEach(norm);
  const out = list.length === 1 ? list[0] : mergeGeometries(list, false)!;
  if (list.length > 1) list.forEach((g) => g.dispose());
  return out;
}

/** Collects geometry by material and tag, then merges each group into one mesh. */
export class Bag {
  private groups = new Map<string, { mat: Material; tag: Tag; list: BufferGeometry[] }>();
  tails: (ModelMesh | null)[] = [];
  own: { dispose(): void }[] = [];
  light?: Model['light'];
  slide?: number;
  radio?: Model['radio'];
  raise?: number;

  add(mat: Material, tag: Tag, ...geos: BufferGeometry[]): this {
    const k = mat.uuid + tag;
    let g = this.groups.get(k);
    if (!g) this.groups.set(k, (g = { mat, tag, list: [] }));
    g.list.push(...geos);
    return this;
  }
  tail(pin: number, mat: Material, geo: BufferGeometry, tag: Tag = 'lead'): void {
    this.tails[pin] = { geo: norm(geo), mat, tag };
  }
  done(): Model {
    const meshes = [...this.groups.values()].map((g) => ({ geo: merge(g.list), mat: g.mat, tag: g.tag }));
    return { meshes, tails: this.tails, light: this.light, slide: this.slide, radio: this.radio, raise: this.raise, own: this.own };
  }
}

export const at = <G extends BufferGeometry>(g: G, x: number, y: number, z: number): G => { g.translate(x, y, z); return g; };
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => at(new BoxGeometry(w, h, d), x, y, z);
/** Box with small round edges. x, y, z is its centre. */
export const rbox = (w: number, h: number, d: number, r: number, x = 0, y = 0, z = 0, seg = 2) =>
  at(new RoundedBoxGeometry(w, h, d, seg, r), x, y, z);
/** Solid of revolution about Y from [radius, y] points. A repeated point gives a sharp edge. */
export const lathe = (pts: [number, number][], seg = 28) => crease(new LatheGeometry(pts.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)), seg), pts, seg);

/** LatheGeometry smooths over every profile point. Rebuild normals per profile segment where the angle is sharp. */
function crease(g: LatheGeometry, pts: [number, number][], seg: number): BufferGeometry {
  const pos = g.attributes.position as BufferAttribute;
  const n = pts.length;
  const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  const dir = (i: number) => {
    const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1;
    return [dy / l, -dr / l] as const; // outward normal in (r, y) for a profile that runs upward
  };
  for (let s = 0; s < n - 1; s++) {
    if (pts[s][0] === pts[s + 1][0] && pts[s][1] === pts[s + 1][1]) continue;
    const d = dir(s);
    const smooth = (o: number) => {
      if (o < 0 || o >= n - 1) return d;
      const e = dir(o);
      if (d[0] * e[0] + d[1] * e[1] < 0.72) return d;
      const x = d[0] + e[0], y = d[1] + e[1], l = Math.hypot(x, y);
      return [x / l, y / l] as const;
    };
    const ends = [smooth(s - 1), smooth(s + 1)];
    const base = P.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
      for (let e = 0; e < 2; e++) {
        const k = i * n + s + e;
        P.push(pos.getX(k), pos.getY(k), pos.getZ(k));
        N.push(sn * ends[e][0], ends[e][1], cs * ends[e][0]);
        U.push(i / seg, (s + e) / (n - 1));
      }
    }
    for (let i = 0; i < seg; i++) {
      const a = base + i * 2, b = a + 2, c = b + 1, d2 = a + 1;
      if (pts[s][0] > 1e-3) I.push(a, b, d2);
      if (pts[s + 1][0] > 1e-3) I.push(c, d2, b);
    }
  }
  g.dispose();
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3));
  out.setAttribute('uv', new BufferAttribute(new Float32Array(U), 2));
  out.setIndex(I);
  return out;
}

/** Solid cylinder about Y with bevelled ends. y is the bottom. */
export const can = (r: number, h: number, bevel = 0, x = 0, y = 0, z = 0, seg = 28) =>
  at(lathe(bevel > 0
    ? [[0, 0], [r - bevel, 0], [r, bevel], [r, h - bevel], [r - bevel, h], [0, h]]
    : [[0, 0], [r, 0], [r, h], [0, h]], seg), x, y, z);

/** Extrude a shape drawn in the board plane: shape x = x, shape y = z. The result spans y0..y0 + h. */
export function slab(shape: Shape, h: number, y0 = 0, bevel = 0, curve = 12): BufferGeometry {
  const g = new ExtrudeGeometry(shape, {
    depth: h - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: curve,
  });
  g.rotateX(Math.PI / 2); // (x, y, z) -> (x, -z, y)
  g.translate(0, y0 + h - bevel, 0);
  return g;
}

export function rectShape(w: number, h: number, r = 0): Shape {
  const s = new Shape(), x = w / 2, y = h / 2;
  if (r <= 0) return s.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).closePath() as Shape;
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
export function circleHole(x: number, y: number, r: number): Path {
  const p = new Path();
  p.absarc(x, y, r, 0, Math.PI * 2, true);
  return p;
}

export type P3 = [number, number, number];

/** Replace each inner corner of a polyline by a short curve. */
export function bend(pts: P3[], r: number, steps = 3): P3[] {
  const v = pts.map((p) => new Vector3(...p));
  const out: Vector3[] = [v[0]];
  for (let i = 1; i < v.length - 1; i++) {
    const a = v[i - 1].clone().sub(v[i]), b = v[i + 1].clone().sub(v[i]);
    const d = Math.min(r, a.length() * 0.49, b.length() * 0.49);
    const p = v[i].clone().addScaledVector(a.normalize(), d), q = v[i].clone().addScaledVector(b.normalize(), d);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      out.push(new Vector3().addScaledVector(p, u * u).addScaledVector(v[i], 2 * u * t).addScaledVector(q, t * t));
    }
  }
  out.push(v[v.length - 1]);
  return out.map((p) => [p.x, p.y, p.z]);
}

/**
 * Sweep a section along a path that lies in one plane. `side` is the normal of that plane.
 * Round section: { r }. Flat section: { w: size along side, t: thickness in the plane }.
 */
export function sweep(path: P3[], side: P3, sec: { r: number; seg?: number } | { w: number; t: number }): BufferGeometry {
  const v = path.map((p) => new Vector3(...p));
  const b = new Vector3(...side).normalize();
  const round = 'r' in sec;
  const ring: [number, number][] = [];
  if (round) {
    const n = sec.seg ?? 8;
    for (let i = 0; i < n; i++) ring.push([Math.cos((i / n) * 6.28318530718) * sec.r, Math.sin((i / n) * 6.28318530718) * sec.r]);
  } else ring.push([-sec.w / 2, -sec.t / 2], [sec.w / 2, -sec.t / 2], [sec.w / 2, sec.t / 2], [-sec.w / 2, sec.t / 2]);
  const m = ring.length;
  const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  v.forEach((p, i) => {
    const t0 = i > 0 ? p.clone().sub(v[i - 1]).normalize() : null;
    const t1 = i < v.length - 1 ? v[i + 1].clone().sub(p).normalize() : null;
    const t = t0 && t1 ? t0.clone().add(t1).normalize() : (t0 ?? t1)!;
    const miter = 1 / Math.max(0.5, t0 ? t.dot(t0) : 1);
    const n = new Vector3().crossVectors(t, b);
    for (const [x, y] of ring) {
      P.push(p.x + b.x * x + n.x * y * miter, p.y + b.y * x + n.y * y * miter, p.z + b.z * x + n.z * y * miter);
      const l = Math.hypot(x, y);
      N.push((b.x * x + n.x * y) / l, (b.y * x + n.y * y) / l, (b.z * x + n.z * y) / l);
      U.push(0, 0);
    }
  });
  for (let i = 0; i < v.length - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, c = i * m + ((j + 1) % m), d = a + m, e = c + m;
    I.push(a, c, d, c, e, d);
  }
  const last = (v.length - 1) * m;
  for (let j = 1; j < m - 1; j++) { I.push(0, j + 1, j); I.push(last, last + j, last + j + 1); }
  let g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(U), 2));
  g.setIndex(I);
  // The section turns the other way when the triangle normal points inward; test one side face and correct all of them.
  const A = new Vector3().fromArray(P, 0), B = new Vector3().fromArray(P, 3), C = new Vector3().fromArray(P, m * 3);
  const mid = new Vector3(N[0] + N[3], N[1] + N[4], N[2] + N[5]);
  if (B.clone().sub(A).cross(C.sub(A)).dot(mid) < 0) {
    for (let k = 0; k < I.length; k += 3) { const s = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = s; }
    g.setIndex(I);
  }
  if (!round) { const f = g.toNonIndexed(); g.dispose(); f.computeVertexNormals(); g = f; }
  return g;
}

export const move = (g: BufferGeometry, m: Matrix4) => g.applyMatrix4(m);

// ---------------------------------------------------------------- markings

export type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** Canvas texture with a drawing context in millimetres, origin at the top left. */
export function canvasTex(w: number, h: number, pxmm: number, draw: Draw): CanvasTexture {
  const k = Math.min(pxmm, 4096 / Math.max(w, h));
  const el = document.createElement('canvas');
  el.width = Math.max(4, Math.round(w * k));
  el.height = Math.max(4, Math.round(h * k));
  const c = el.getContext('2d')!;
  c.scale(el.width / w, el.height / h);
  c.lineCap = c.lineJoin = 'round';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  draw(c, w, h);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const FONT = 'Arial, Helvetica, sans-serif';

/** Text centred on (x, y) with capital height near `size` mm, made narrower when it is wider than maxW. */
export function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, maxW = Infinity, weight = 600): void {
  // Canvas fonts below about 1 px in user units are unreliable, so draw at 100 units and scale.
  c.save();
  c.translate(x, y);
  c.font = `${weight} 100px ${FONT}`;
  const w = c.measureText(s).width;
  const k = size / 72;
  c.scale(Math.min(k, maxW / w), k);
  c.fillText(s, 0, 4);
  c.restore();
}

export interface DecalOpts { rough?: number; metal?: number; px?: number }

/** A printed marking: a flat transparent plate, w x h mm, that faces +Y with its top edge toward -Z. */
export function decal(bag: Bag, w: number, h: number, draw: Draw, place: (g: BufferGeometry) => void, o: DecalOpts = {}, tag: Tag = 'body'): void {
  const map = canvasTex(w, h, o.px ?? 64, draw);
  const mat = new MeshStandardMaterial({
    map, transparent: true, depthWrite: false, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const g = new PlaneGeometry(w, h);
  g.rotateX(-Math.PI / 2);
  place(g);
  bag.own.push(map, mat);
  bag.add(mat, tag, g);
}
