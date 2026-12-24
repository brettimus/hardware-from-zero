/**
 * Solder joints: the solder, flux, pad damage, bridges and heat view of every pad.
 *
 * Each joint is a grid of points: columns go round the lead (or round the part terminal),
 * rows go from the foot on the pad to the top. The rows of one column follow a profile that is a
 * blend of these shapes:
 *   fillet  concave cone from the pad edge to the lead (both surfaces wet)
 *   dome    truncated ball that covers the pad and the lead (too much solder)
 *   collar  bead on the pad with an open gap round the lead (lead did not wet)
 *   ball    ball on the lead that hangs above the pad (pad did not wet)
 *   lump    small bead on one side of the pad (nothing wet)
 * The geometry is written in place. A joint is rebuilt only when its shape values change.
 *
 * Joint frame: +y points away from the board on the solder side. On the bottom side the joint
 * group is turned 180 degrees about x, so local z = -board z.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, ShaderChunk, RGBAFormat, LinearFilter, LinearMipmapLinearFilter,
} from 'three';
import { AMBIENT_C, LIQUIDUS, type BoardDef, type BridgeState, type IWorld, type JointState, type PackageId, type PadDef } from '../contract';
import type { Mats } from './api';
import { jointFocusPoint, surfacePad } from './focus';
import { PAD_T } from './parts/geo';
import { isStiff, leadOut, leadSection, terminal } from './parts/leads';

export { jointFocusPoint, type JointFocus } from './focus';

type JointWorld = Pick<IWorld, 'joints' | 'bridges' | 'tip' | 'iron' | 'alloy' | 'braidOn'>;

export interface JointViews {
  group: Group;
  update(world: JointWorld, opts: { heatView: boolean; t: number }): void;
  dispose(): void;
}

const COLS = 44;
const ROWS = 26;
const FLUX_ROWS = 9;
const RING_SEG = 40;
const TAU = Math.PI * 2;
/** Height of the bare pad above the solder mask. */
const PAD_TOP = PAD_T;

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

function rand(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Value noise on a w x h lattice, periodic in both directions. Range -1..1. */
function lattice(w: number, h: number, seed: number) {
  const r = rand(seed);
  const v = Float32Array.from({ length: w * h }, () => r() * 2 - 1);
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % w) + w) % w, x1 = (x0 + 1) % w, y0 = ((yi % h) + h) % h, y1 = (y0 + 1) % h;
    return lerp(lerp(v[y0 * w + x0], v[y0 * w + x1], fx), lerp(v[y1 * w + x0], v[y1 * w + x1], fx), fy);
  };
}

/** Tangent-space normal map from a height function with period 1 in u and v. */
function normalTexture(size: number, strength: number, height: (u: number, v: number) => number) {
  const hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) hgt[y * size + x] = height(x / size, y / size);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = hgt[y * size + ((x + size - 1) % size)], r = hgt[y * size + ((x + 1) % size)];
    const d = hgt[((y + size - 1) % size) * size + x], u = hgt[((y + 1) % size) * size + x];
    const nx = (l - r) * strength, ny = (d - u) * strength, k = 1 / Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    data[i] = (nx * k * 0.5 + 0.5) * 255; data[i + 1] = (ny * k * 0.5 + 0.5) * 255; data[i + 2] = (k * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function grainTexture() {
  const a = lattice(12, 12, 11), b = lattice(28, 28, 12);
  return normalTexture(128, 5, (u, v) => 0.6 * a(u * 12, v * 12) + 0.4 * b(u * 28, v * 28));
}

/** Small flat crystals: distance to the nearest cell point, with a random tilt per cell. */
function frostTexture() {
  const n = 11, r = rand(77);
  const px = Float32Array.from({ length: n * n }, () => r()), py = Float32Array.from({ length: n * n }, () => r()), tilt = Float32Array.from({ length: n * n * 3 }, () => r() * 2 - 1);
  return normalTexture(128, 4, (u, v) => {
    const cx = Math.floor(u * n), cy = Math.floor(v * n);
    let best = 9, h = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const id = ((cy + j + n) % n) * n + ((cx + i + n) % n);
      const dx = u * n - (cx + i + px[id]), dy = v * n - (cy + j + py[id]), d = dx * dx + dy * dy;
      if (d < best) { best = d; h = tilt[id * 3] * dx + tilt[id * 3 + 1] * dy + tilt[id * 3 + 2] * 0.5; }
    }
    return h;
  });
}

/** A closed grid (columns wrap) with its own normal computation, so there is no seam. */
class Grid {
  readonly geo = new BufferGeometry();
  readonly pos: Float32Array;
  readonly nor: Float32Array;
  readonly col: Float32Array;
  constructor(readonly cols: number, readonly rows: number, readonly wrap: boolean, uRep = 3, vRep = 1) {
    const n = (cols + 1) * rows;
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.col = new Float32Array(n * 3).fill(1);
    const uv = new Float32Array(n * 2), idx: number[] = [];
    for (let i = 0; i <= cols; i++) for (let k = 0; k < rows; k++) {
      const a = i * rows + k;
      uv[a * 2] = (i / cols) * uRep; uv[a * 2 + 1] = (k / (rows - 1)) * vRep;
      if (i < cols && k < rows - 1) { const c = a + rows; idx.push(a, a + 1, c, c, a + 1, c + 1); }
    }
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('normal', new BufferAttribute(this.nor, 3));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3));
    this.geo.setAttribute('uv', new BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
  }
  commit() {
    const { pos, nor, cols, rows, wrap } = this;
    for (let i = 0; i <= cols; i++) {
      const ip = i === cols ? (wrap ? 1 : cols) : i + 1, im = i === 0 ? (wrap ? cols - 1 : 0) : i - 1;
      for (let k = 0; k < rows; k++) {
        const kp = Math.min(rows - 1, k + 1), km = Math.max(0, k - 1);
        const a = (ip * rows + k) * 3, b = (im * rows + k) * 3, c = (i * rows + kp) * 3, d = (i * rows + km) * 3, o = (i * rows + k) * 3;
        const tx = pos[a] - pos[b], ty = pos[a + 1] - pos[b + 1], tz = pos[a + 2] - pos[b + 2];
        const sx = pos[c] - pos[d], sy = pos[c + 1] - pos[d + 1], sz = pos[c + 2] - pos[d + 2];
        const nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx, l = Math.hypot(nx, ny, nz);
        if (l > 1e-9) { nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l; } else { nor[o] = 0; nor[o + 1] = 1; nor[o + 2] = 0; }
      }
    }
    for (const n of ['position', 'normal', 'color']) (this.geo.attributes[n] as BufferAttribute).needsUpdate = true;
    this.geo.computeBoundingSphere();
  }
}

/** Superellipse radius at a direction. n = 2 is an ellipse, 8 is a rounded rectangle. */
const superR = (c: number, s: number, hw: number, hh: number, n: number) => Math.pow(Math.pow(Math.abs(c) / hw, n) + Math.pow(Math.abs(s) / hh, n), -1 / n);

/** Flat band between two outlines, at height y. `from`..`from + span` is the angle range. */
function band(inner: (a: number) => number, outer: (a: number) => number, y: number, seg: number, from = 0, span = TAU) {
  const pos = new Float32Array((seg + 1) * 6), nor = new Float32Array((seg + 1) * 6), idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = from + (span * i) / seg, c = Math.cos(a), s = Math.sin(a), ri = inner(a), ro = outer(a);
    pos.set([ro * c, y, ro * s, ri * c, y, ri * s], i * 6);
    nor.set([0, 1, 0, 0, 1, 0], i * 6);
    if (i < seg) { const k = i * 2; if (span > 0) idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); else idx.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Heat colours: pale yellow for warm metal, orange at the melting point, red-orange above it. Cold metal keeps its own colour. */
const RAMP: [number, number][] = [[0, 0xffe9a8], [0.4, 0xffdc7a], [0.75, 0xffb52e], [1, 0xff7a12], [1.35, 0xf2480f]];
/** Metal below this temperature shows no tint, °C. */
const TINT_FROM = 100;
/** The ring round a pad appears above this temperature, °C. */
const GAUGE_FROM = 60;
/** Strength of the tint on hot metal, 0..1. */
const tintAt = (tempC: number, liquidus: number) => 0.68 * smooth(TINT_FROM, liquidus + 5, tempC);
const RAMP_C = RAMP.map(([, h]) => new Color(h));
export function heatColor(tempC: number, liquidus: number, out: Color): Color {
  const k = (tempC - AMBIENT_C) / (liquidus - AMBIENT_C);
  if (k <= 0) return out.copy(RAMP_C[0]);
  for (let i = 1; i < RAMP.length; i++) if (k <= RAMP[i][0]) return out.copy(RAMP_C[i - 1]).lerp(RAMP_C[i], (k - RAMP[i - 1][0]) / (RAMP[i][0] - RAMP[i - 1][0]));
  return out.copy(RAMP_C[RAMP.length - 1]);
}

const mapNoise = lattice(9, 7, 5), fineNoise = lattice(22, 14, 6), edgeNoise = lattice(13, 5, 9);

interface Shared {
  grain: DataTexture; frost: DataTexture;
  fluxA: Color; fluxB: Color;
}

/** Writes one joint. */
class JointView {
  readonly root = new Group();
  private readonly tilt = new Group();
  private readonly solder: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly flux: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly sGrid = new Grid(COLS, ROWS, true, 4, 1.6);
  private readonly fGrid = new Grid(COLS, FLUX_ROWS, true, 5, 1);
  private readonly damage: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly heatPad: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly heatLead: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly gauge = new Group();
  private readonly halfPad: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly halfLead: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly track: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly done: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly loose: Group;
  private readonly owned: { dispose(): void }[] = [];

  private readonly cosA = new Float32Array(COLS + 1);
  private readonly sinA = new Float32Array(COLS + 1);
  private readonly inner = new Float32Array(COLS + 1);
  private readonly outer = new Float32Array(COLS + 1);
  private readonly face = new Float32Array(COLS + 1);
  private readonly side = new Float32Array(COLS + 1);
  private readonly cx: number;
  private readonly cz: number;
  private readonly tht: boolean;
  private readonly termH: number;
  private readonly spanMin: number;
  /** Surface pads: direction and sizes along (u) and across (w) the pad, from the pad centre. */
  private readonly ux: number;
  private readonly uz: number;
  private readonly half: number;
  private readonly wide: number;
  private readonly faceAt: number;
  private readonly tw: number;
  /** Half the length of the terminal along the pad. */
  private readonly tl: number;
  private readonly pkg: PackageId;
  private readonly base0: number;
  private readonly round = new Float32Array(COLS + 1);
  private readonly gapDir: number;
  private readonly noiseOff: number;
  private readonly fluxExt: number;
  private readonly tiltAxis: number;

  // Smoothed values that the mesh shows.
  private s = { v: 0, wp: 0, wl: 0, grain: 0, dist: 0, liquid: 0, burnt: 0, flux: 0, lift: 0 };
  private built = { v: -1, wp: -1, wl: -1, grain: -1, dist: -1, liquid: -1, burnt: -1, flux: -1, lead: false, trimmed: false };
  private lastT = NaN;
  private readonly c1 = new Color();
  private readonly c2 = new Color();
  private readonly base: Color;
  private readonly baseEnv: number;

  constructor(board: BoardDef, readonly pad: PadDef, mats: Mats, private readonly shared: Shared) {
    const bottom = pad.side === 'bottom', sgn = bottom ? -1 : 1;
    const slot = board.slots.find((s) => s.ref === pad.slot);
    this.root.name = `joint:${pad.id}`;
    this.root.position.set(pad.x, bottom ? -board.thickness : 0, pad.z);
    if (bottom) this.root.rotation.x = Math.PI;
    this.tht = pad.kind === 'tht';
    let seed = 7; for (const ch of pad.id) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
    const rnd = rand(seed);
    this.noiseOff = Math.floor(rnd() * 40);
    // The open side of a starved joint points along x, so both flip directions show it.
    this.gapDir = 0.35 + (rnd() - 0.5) * 0.5;
    this.tiltAxis = rnd() < 0.5 ? 1 : -1;

    const hw = pad.w / 2, hh = pad.h / 2, n = pad.shape === 'round' ? 2 : 9;
    const pkg = slot?.package ?? 'header', partId = slot ? slot.given ?? slot.answer : '';
    const { u, half, wide, term, faceAt } = this.tht ? { u: { x: 1, z: 0 }, half: hw, wide: hh, term: terminal(pkg, partId, 1.15, pad.w), faceAt: 0 } : surfacePad(board, pad);
    const uz = u.z * sgn, tw = Math.min(term.w, wide * 2 * 0.98) / 2;
    // A formed lead has solder on all sides of its foot. Other terminals have solder only at the outer end.
    const around = term.back !== undefined, tl = around ? (faceAt - term.back!) / 2 : tw;
    const c0 = this.tht ? 0 : faceAt - tl;
    this.cx = u.x * c0; this.cz = uz * c0;
    const th = term.h;
    this.termH = this.tht ? 0 : th;
    this.ux = u.x; this.uz = uz; this.half = half; this.wide = wide; this.faceAt = faceAt; this.tw = tw; this.tl = tl;
    this.pkg = pkg;
    // Pads 1 and 2 give the direction of the pad row. In a DIP it is square to the direction of other packages.
    const p1 = board.pads.find((p) => p.id === slot?.pads[0]), p2 = board.pads.find((p) => p.id === slot?.pads[1]);
    const sec = leadSection(pkg, partId), turned = !!p1 && !!p2 && Math.abs(p2.z - p1.z) > Math.abs(p2.x - p1.x), most = (pad.hole ?? 1) / 2 - 0.03;
    const lx = Math.min((turned ? sec.d : sec.w) / 2, most), lz = Math.min((turned ? sec.w : sec.d) / 2, most), ln = sec.round ? 2 : 9;
    const base = (this.base0 = Math.atan2(uz, u.x));
    let span = Infinity;
    for (let i = 0; i <= COLS; i++) {
      const a = (i / COLS) * TAU, c = Math.cos(a), s = Math.sin(a);
      this.cosA[i] = c; this.sinA[i] = s;
      if (this.tht) {
        this.inner[i] = superR(c, s, lx, lz, ln); this.outer[i] = superR(c, s, hw, hh, n); this.round[i] = superR(c, s, hw * 1.03, hh * 1.03, 2); this.face[i] = 1; this.side[i] = 1;
      } else {
        const cu = Math.cos(a - base), su = Math.sin(a - base);
        this.inner[i] = superR(cu, su, tl, tw, 9);
        const lim = cu > 0 ? half - c0 : around ? Math.min(c0 + half, tl + 0.35) : c0 + half;
        this.outer[i] = Math.max(this.inner[i] + 0.04, superR(cu, su, Math.max(0.1, lim), wide, 9));
        this.face[i] = around ? 1 : smooth(-0.5, 0.05, cu);
        this.side[i] = around ? 1 : smooth(-0.35, 0.6, cu);
        if (cu < 0 && !around) this.outer[i] = lerp(this.outer[i], this.inner[i] * 1.06, smooth(0, 0.5, -cu));
      }
      span = Math.min(span, (this.tht || this.side[i] > 0.95) ? this.outer[i] - this.inner[i] : Infinity);
    }
    this.spanMin = Number.isFinite(span) ? span : 0.4;
    let near = 2;
    for (const p of board.pads) if (p !== pad) near = Math.min(near, Math.hypot(Math.max(0, Math.abs(p.x - pad.x) - (p.w + pad.w) / 2), Math.max(0, Math.abs(p.z - pad.z) - (p.h + pad.h) / 2)));
    this.fluxExt = clamp(near * 0.45, 0.08, 0.5);

    const own = <T extends { dispose(): void }>(o: T) => { this.owned.push(o); return o; };
    const sm = own(mats.solder.clone());
    sm.vertexColors = true; sm.normalMap = shared.grain; sm.side = DoubleSide;
    this.base = sm.color.clone(); this.baseEnv = sm.envMapIntensity;
    this.solder = new Mesh(own(this.sGrid.geo), sm);
    this.solder.castShadow = this.solder.receiveShadow = true;
    const fm = own(new MeshStandardMaterial({ color: 0xc9851c, roughness: 0.08, metalness: 0, transparent: true, depthWrite: false, vertexColors: true, normalMap: shared.grain, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.flux = new Mesh(own(this.fGrid.geo), fm);
    this.flux.renderOrder = 2;

    const outline = (grow: number) => (a: number) => superR(Math.cos(a), Math.sin(a), hw + grow, hh + grow, n);
    const holeR = this.tht ? (pad.hole ?? 1) / 2 : 0;
    const hole = () => holeR;
    const dm = own(new MeshStandardMaterial({ color: 0x4a2413, roughness: 0.85, metalness: 0.2, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.damage = new Mesh(own(band(hole, outline(0.01), 0.058, 48)), dm);
    this.damage.renderOrder = 1;
    this.heatPad = new Mesh(own(band(hole, outline(0.02), 0.064, 48)), own(new MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    this.heatPad.renderOrder = 1;

    const hl = own(new MeshStandardMaterial({ roughness: 0.6, metalness: 0, emissiveIntensity: 0.5, toneMapped: false, transparent: true, depthWrite: false }));
    if (this.tht) {
      const g = own(sec.round ? new CylinderGeometry(lx * 1.08, lx * 1.08, 1, 20, 1, false) : new BoxGeometry(lx * 2 + 0.05, 1, lz * 2 + 0.05)); g.translate(0, 0.5, 0);
      this.heatLead = new Mesh(g, hl);
    } else {
      const g = own(new BoxGeometry(tw * 2 + 0.04, th + 0.04, Math.min(0.45, tl * 2))); g.translate(0, PAD_TOP + th / 2, -Math.min(0.45, tl * 2) / 2 + tl + 0.02);
      this.heatLead = new Mesh(g, hl);
      this.heatLead.position.set(this.cx, 0, this.cz);
      this.heatLead.rotation.y = Math.atan2(u.x, uz);
    }

    // The gauge: left half for the pad, right half for the lead. The ring closes when both reach the melting point.
    const g0 = Math.min(0.22, this.fluxExt * 0.8), gw = Math.min(0.2, this.fluxExt * 0.8 + 0.04), gy = 0.09;
    const basic = (color: number, opacity = 1) => own(new MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity, side: DoubleSide }));
    const gi = outline(g0), go = outline(g0 + gw);
    this.track = new Mesh(own(band(outline(g0 - 0.03), outline(g0 + gw + 0.03), gy, 64)), basic(0x101426, 0.72));
    this.halfPad = new Mesh(own(band(gi, go, gy + 0.02, RING_SEG, Math.PI / 2, Math.PI)), basic(0xffffff));
    this.halfLead = new Mesh(own(band(gi, go, gy + 0.02, RING_SEG, Math.PI / 2, -Math.PI)), basic(0xffffff));
    this.done = new Mesh(own(band(outline(g0 + gw + 0.05), outline(g0 + gw + 0.05 + gw * 0.7), gy + 0.02, 64)), basic(0xffffff));
    this.gauge.add(this.track, this.halfPad, this.halfLead, this.done);

    // Lifted pad: a thick copper ring that tilts, and the bare laminate under it.
    this.loose = new Group();
    const scar = new Mesh(own(band(hole, outline(0.05), 0.056, 48)), own(new MeshStandardMaterial({ color: 0x8d7a48, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
    const cu = own(mats.copper.clone()); cu.side = DoubleSide;
    const rg = new Grid(48, 5, true); own(rg.geo);
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * TAU, c = Math.cos(a), s = Math.sin(a), ro = outline(0)(a), ri = Math.max(0.001, holeR);
      const prof = [[ri, 0], [ro, 0], [ro, 0.05], [ro - 0.03, 0.08], [ri, 0.08]];
      for (let k = 0; k < 5; k++) { const o = (i * 5 + k) * 3; rg.pos[o] = prof[k][0] * c; rg.pos[o + 1] = prof[k][1]; rg.pos[o + 2] = prof[k][0] * s; }
    }
    rg.commit();
    const ring = new Mesh(rg.geo, cu); ring.castShadow = true; ring.receiveShadow = true; ring.position.y = 0.06;
    this.loose.add(ring);
    this.scar = scar;
    this.tilt.add(this.loose, this.damage, this.heatPad, this.solder, this.flux);
    this.root.add(scar, this.tilt, this.heatLead, this.gauge);
    this.pivot = hw;
    for (const o of [this.solder, this.flux, this.damage, this.heatPad, this.heatLead, this.gauge, this.loose, scar]) o.visible = false;
  }
  private readonly scar: Mesh;
  private readonly pivot: number;

  get surface() { return this.solder.material; }

  /** Counts the changes of the two geometries. */
  version = 0;
  private calm = false;
  /** True when nothing moves and the joint has no look that needs its own material (liquid, disturbed, burnt, lifted). */
  get settled() { return this.calm; }
  /** Draw the joint itself, or leave it to the merged mesh. */
  setMerged(on: boolean) { if (on) this.solder.visible = this.flux.visible = false; }
  /** Triangles of the solder and of the flux film, for the merged mesh. */
  get parts() { return { solder: this.solder.visible ? this.sGrid : null, flux: this.flux.visible ? this.fGrid : null, material: this.solder.material, fluxOpacity: this.flux.material.opacity }; }

  private write(lead: boolean, trimmed: boolean) {
    const { v, wp, wl, grain, dist, liquid } = this.s;
    const g = this.sGrid, pos = g.pos, col = g.col;
    const kP = smooth(0.22, 0.68, wp), kL = lead ? smooth(0.22, 0.68, wl) : 1;
    const wF = kP * kL, wB = kP * (1 - kL), wC = (1 - kP) * kL, wD = (1 - kP) * (1 - kL);
    const starve = 1 - smooth(0.42, 0.78, v), dome = smooth(1.35, 1.95, v);
    // Exponent of the fillet curve: below 1 is concave, 1 is a straight cone, 2 is an ellipse.
    const p = lerp(lerp(0.52, 0.62, liquid), 1.25, smooth(1.1, 1.75, v));
    const e = 2 / p, vs = Math.cbrt(clamp(v, 0.05, 6));
    const foot = lerp(0.45, 1, smooth(0.15, 0.8, wp)) * lerp(1, this.tht ? 0.8 : 0.42, starve);
    const hGood = this.tht ? Math.min(0.92, 0.36 + 0.98 * this.spanMin) : this.termH * 0.96;
    const H = hGood * lerp(0.45, 1, smooth(0.2, 0.85, wl)) * Math.pow(clamp(v, 0.1, 1.7), this.tht ? 0.6 : 0.75);
    const lump = Math.min(0.11, 0.09 * (this.spanMin + 0.3)) * grain;
    const rip = 0.03 * dist;
    const { ux, uz, half, wide, faceAt, tw, tl, termH } = this;
    // Balls on a surface pad, as ellipsoids: centre along the pad, radii along, across and up, height of the centre.
    const bare = Math.max(0.2, half - faceAt), gapS = Math.max(0.12, bare * 0.2);
    const xF = lead ? half * 1.02 : half, xU = lead ? faceAt - tl * 0.1 : 0, xB = lead ? tl * 0.95 : half * 0.98, xY = (lead ? termH * 0.8 + 0.3 : Math.min(0.5, wide)) * Math.cbrt(clamp(v / (lead ? 2 : 1), 0.15, 2));
    const bR = (bare - gapS) / 2, bU = faceAt + gapS + bR, bY = Math.min(bR, wide) * 1.15 * Math.sqrt(clamp(v, 0.3, 2));
    const cR = Math.min(bare * 0.5, Math.max(tw * 0.9, 0.3)) * Math.min(1.15, vs), cU = faceAt + cR * 0.72, cY = Math.min(cR, 0.45), cLift = 0.17;
    for (let i = 0; i <= COLS; i++) {
      const c = this.cosA[i], s = this.sinA[i], a = lead ? this.inner[i] : 0.004, R = this.outer[i], D = R - a, ang = (i % COLS) / COLS;
      const rel = Math.cos(ang * TAU - this.gapDir), cu = Math.cos(ang * TAU - this.base0), su = Math.sin(ang * TAU - this.base0);
      // Mask of the fillet: full circle, or the front of a terminal; an arc is missing when solder is short.
      const f = this.face[i] * (this.tht ? 1 - starve * smooth(-0.55, 0.2, rel) : lerp(1, this.side[i], 0.6));
      const fd = Math.sqrt(smooth(-0.1, 0.75, -rel));
      // Dome: a ball cut by the board plane, a little wider than the pad when there is a lot of solder.
      const Rr = this.tht ? this.round[i] : R, Rb = Math.max(Rr * 1.04, Rr * 1.02 * Math.cbrt(clamp(v / 1.9, 0.4, 3)));
      const aFoot = lead ? Math.acos(clamp((Rr * 0.97) / Rb, 0, 1)) : 0, aTop = Math.acos(clamp((lead && !trimmed ? a : 0.004) / Rb, 0, 1));
      // Collar on the pad.
      const gap = Math.max(0.15, D * 0.3), m = (gap + D) / 2, w = Math.max(0.06, (D - gap) / 2);
      const hB = Math.min(w * 2.1, 0.8) * Math.sqrt(clamp(v, 0.2, 2.5)) * (1 + 0.28 * rel);
      const rc = Math.max(a + 0.2, R * 0.66 * vs * (1 + 0.05 * rel)), lift = 0.22 + 0.12 * R;
      for (let k = 0; k < ROWS; k++) {
        const q = k / (ROWS - 1);
        let d = 0, y = 0;
        // Position of the ellipsoid shapes along and across a surface pad, and the weight of the radial shapes.
        let au = 0, aw = 0, wr = 1;
        const th = q * Math.PI * 0.5;
        if (this.tht) {
          if (wF > 0) {
            let fx = 0, fy = 0;
            if (dome < 1 && lead) {
              fx = lerp(-a * 0.55, Math.pow(Math.max(0, Math.cos(th)), e) * D * foot, f);
              fy = lerp(-0.12, Math.pow(Math.sin(th), e) * H, Math.pow(f, 0.8));
            }
            const kd = lead ? dome : 1;
            if (kd > 0) {
              const al = -aFoot + q * (aFoot + aTop);
              fx = lerp(fx, Rb * Math.cos(al) - a, kd); fy = lerp(fy, (Math.sin(aFoot) + Math.sin(al)) * Rb * (lead ? 0.94 : 0.55 * Math.sqrt(clamp(v, 0.1, 2.5))), kd);
            }
            d += wF * fx; y += wF * fy;
          }
          if (wB > 0) {
            const ph = -0.5 + q * (Math.PI + 1);
            d += wB * (m + w * 1.12 * Math.cos(ph)); y += wB * (((Math.sin(ph) + 0.48) / 1.48) * hB - 0.02);
          }
          if (wD > 0) {
            const ph = -0.6 + q * (Math.PI + 1.2);
            d += wD * (m + w * 1.05 * Math.cos(ph) * fd); y += wD * (((Math.sin(ph) + 0.565) / 1.565) * Math.min(1, w * 2.6) * vs * fd - 0.02);
          }
          if (wC > 0) {
            const end = Math.acos(clamp((a * 0.95) / rc)), ph = -end + q * (end + (trimmed ? Math.PI / 2 : end));
            // The top of the ball runs up the lead a little, because the lead is wet.
            const tail = Math.pow(Math.max(0, q - 0.72) / 0.28, 2) * (trimmed ? 0 : 0.16);
            d += wC * (rc * Math.cos(ph) - a); y += wC * (lift + rc * 0.95 * (Math.sin(ph) + Math.sin(end)) + tail);
          }
        } else {
          const kd = lead ? dome : 1, wx = wF * kd;
          wr = wF * (1 - kd);
          if (wr > 0) {
            d = lerp(-a * 0.55, Math.pow(Math.max(0, Math.cos(th)), e) * D * foot, f);
            y = wr * lerp(-0.12, Math.pow(Math.sin(th), e) * H, Math.pow(f, 0.8));
          }
          const ball = (weight: number, u0: number, ru: number, rw: number, w0: number, ry: number, cut: number, bot: number) => {
            const ph = -cut + q * (Math.PI / 2 + cut), cp = Math.cos(ph);
            au += weight * (u0 + ru * cp * cu); aw += weight * (w0 + rw * cp * su); y += weight * (bot + ry * (Math.sin(ph) + Math.sin(cut)));
          };
          if (wx > 0) ball(wx, xU, cu > 0 ? xF - xU : xB, wide * lerp(0.97, 1.14, dome), 0, xY, lead ? 0.42 : 0.1, -0.02);
          if (wB > 0) ball(wB, bU, bR * 1.08, Math.min(wide * 0.86, bR * 2.4), 0, bY, 0.45, -0.02);
          if (wC > 0) ball(wC, cU, cR, Math.max(cR * 0.8, tw * 0.86), 0, cY, 1.5, cLift);
          if (wD > 0) ball(wD, bU, bR * 0.85, Math.min(wide * 0.5, bR), wide * 0.3, bR * vs, 0.6, -0.02);
        }
        // Surface irregularity: lumps for grain, wrinkles for a joint that moved.
        const env = Math.sin(Math.min(1, q * 1.6 + 0.12) * Math.PI * 0.5) * (1 - smooth(0.9, 1, q));
        const nz = mapNoise(ang * 9 + this.noiseOff, q * 5 + this.noiseOff) * lump + fineNoise(ang * 22, q * 11 + this.noiseOff) * lump * 0.45
          + (Math.sin(q * 26 + 2.2 * mapNoise(ang * 9, q * 3 + 2)) * rip + fineNoise(ang * 22 + 3, q * 13) * rip * 1.5);
        d += nz * env * 0.8; y += nz * env * 0.8 * (nz < 0 ? clamp(y * 4) : 1);
        const r = a + d, o = (i * ROWS + k) * 3;
        if (this.tht) { pos[o] = r * c; pos[o + 2] = r * s; } else {
          // Lumps move the ball surfaces too.
          const n = nz * env * 0.6 * (1 - wr); au += n * cu; aw += n * su;
          pos[o] = wr * (this.cx + r * c) + ux * au - uz * aw; pos[o + 2] = wr * (this.cz + r * s) + uz * au + ux * aw;
        }
        pos[o + 1] = y + PAD_TOP + 0.008;
        const soot = this.s.burnt * clamp(1.15 - q * 0.9 + 0.7 * edgeNoise(ang * 13, q * 4 + this.noiseOff)) * 0.9;
        col[o] = 1 - soot * 0.85; col[o + 1] = 1 - soot * 0.91; col[o + 2] = 1 - soot * 0.96;
      }
    }
    g.commit();
  }

  private writeFlux(hasSolder: boolean, lead: boolean) {
    const g = this.fGrid, pos = g.pos, sp = this.sGrid.pos, { flux, burnt } = this.s, amt = Math.max(Math.sqrt(flux), Math.min(1, burnt * 1.3));
    const climb = lerp(0.16, 0.5, burnt);
    for (let i = 0; i <= COLS; i++) {
      const ang = (i % COLS) / COLS, c = this.cosA[i], s = this.sinA[i], R = this.outer[i], en = edgeNoise(ang * 13 + this.noiseOff, 1.5);
      const out = R + this.fluxExt * amt * (0.72 + 0.45 * en);
      const top = climb * (0.75 + 0.6 * edgeNoise(ang * 13, 3.2)) * (ROWS - 1);
      for (let k = 0; k < FLUX_ROWS; k++) {
        const o = (i * FLUX_ROWS + k) * 3;
        const crust = burnt * 0.07 * (0.5 + 0.5 * fineNoise(ang * 22 + this.noiseOff, k * 1.7));
        let x: number, y: number, z: number;
        if (k < 4 || !hasSolder) {
          const last = hasSolder ? 3 : FLUX_ROWS - 1, q = k / last, inn = hasSolder ? Math.max(this.inner[i], R * 0.86) : (lead ? this.inner[i] * 0.9 : 0);
          const r = lerp(out, inn, q);
          x = this.cx + r * c; z = this.cz + r * s; y = lerp(0.012, 0.06, smooth(out, R, r)) + 0.075 * Math.pow(Math.sin(Math.min(1, q * 1.4) * Math.PI * 0.5), 0.6) * amt + crust * Math.min(1, q * 3);
        } else {
          const j = ((k - 4) / (FLUX_ROWS - 5)) * top, j0 = Math.floor(j), fr = j - j0, a0 = (i * ROWS + j0) * 3, a1 = a0 + (j0 < ROWS - 1 ? 3 : 0);
          const nr = this.sGrid.nor, off = 0.018 + crust * (k < FLUX_ROWS - 1 ? 1 : 0);
          x = lerp(sp[a0], sp[a1], fr) + nr[a0] * off; y = lerp(sp[a0 + 1], sp[a1 + 1], fr) + nr[a0 + 1] * off; z = lerp(sp[a0 + 2], sp[a1 + 2], fr) + nr[a0 + 2] * off;
        }
        pos[o] = x; pos[o + 1] = Math.max(0.01, y); pos[o + 2] = z;
        const sh = 0.82 + 0.3 * fineNoise(ang * 22, k * 1.3 + this.noiseOff);
        g.col[o] = g.col[o + 1] = g.col[o + 2] = sh;
      }
    }
    g.commit();
  }

  update(j: JointState, liquidus: number, heatView: boolean, t: number) {
    const s = this.s, dt = t - this.lastT, snap = !(dt >= 0 && dt < 0.5);
    this.lastT = t;
    const ease = (from: number, to: number, rate: number) => { if (snap) return to; const n = lerp(from, to, 1 - Math.exp(-dt * rate)); return Math.abs(n - to) < 0.002 ? to : n; };
    const has = j.solder > 0.004 && j.phase !== 'none', v = has ? j.solder / Math.max(1e-6, j.target) : 0;
    s.v = ease(s.v, v, 14); s.wp = ease(s.wp, j.wetPad, 12); s.wl = ease(s.wl, j.wetLead, 12);
    const liquid = j.phase === 'liquid' ? 1 : 0;
    s.liquid = ease(s.liquid, liquid, liquid ? 14 : 5);
    s.grain = ease(s.grain, clamp(j.grain) * (1 - 0.75 * liquid), 6); s.dist = ease(s.dist, j.disturbed && !liquid ? 1 : 0, 6);
    s.burnt = ease(s.burnt, clamp(j.burnt), 8); s.flux = ease(s.flux, clamp(j.flux), 8); s.lift = ease(s.lift, j.lifted ? 1 : 0, 7);

    const b = this.built, eps = 0.004;
    const shape = Math.abs(b.v - s.v) > eps || Math.abs(b.wp - s.wp) > eps || Math.abs(b.wl - s.wl) > eps || Math.abs(b.grain - s.grain) > 0.01 || Math.abs(b.dist - s.dist) > 0.01 || Math.abs(b.liquid - s.liquid) > 0.02 || b.lead !== j.hasLead || b.trimmed !== j.trimmed;
    const burnt = Math.abs(b.burnt - s.burnt) > 0.01;
    this.solder.visible = s.v > 0.01;
    if (shape || burnt) this.version++;
    if (this.solder.visible && (shape || burnt)) this.write(j.hasLead, j.trimmed && !isStiff(this.pkg));
    this.flux.visible = s.flux > 0.02 || s.burnt > 0.03;
    if (this.flux.visible && (shape || burnt || Math.abs(b.flux - s.flux) > 0.02)) { this.writeFlux(this.solder.visible, j.hasLead); b.flux = s.flux; this.version++; }
    if (shape || burnt) { b.v = s.v; b.wp = s.wp; b.wl = s.wl; b.grain = s.grain; b.dist = s.dist; b.liquid = s.liquid; b.burnt = s.burnt; b.lead = j.hasLead; b.trimmed = j.trimmed; }

    // Solder surface: a mirror when liquid, satin when frozen, rough when grainy, pale and matte when disturbed.
    const m = this.solder.material, frost = s.dist > 0.5;
    m.normalMap = frost ? this.shared.frost : this.shared.grain;
    m.roughness = lerp(lerp(lerp(0.3, 0.6, s.grain), 0.62, s.dist), 0.035, s.liquid);
    const ns = Math.max(0.018, s.grain * 0.8, s.dist * 1.1) * (1 - 0.92 * s.liquid);
    m.normalScale.set(ns, ns);
    m.envMapIntensity = this.baseEnv * lerp(1, 1.3, s.liquid);
    m.color.copy(this.base).multiplyScalar(lerp(lerp(0.93, 0.72, s.grain), lerp(0.8, 1, s.liquid), Math.max(s.liquid, s.dist)));
    m.metalness = lerp(1, 0.8, s.dist);
    this.solder.scale.y = 1 + s.liquid * 0.012 * Math.sin(t * 11 + this.noiseOff);

    const f = this.flux.material;
    f.color.copy(this.shared.fluxA).lerp(this.shared.fluxB, Math.sqrt(s.burnt));
    f.opacity = lerp(0.2 + 0.4 * s.flux, 0.97, smooth(0, 0.5, s.burnt));
    f.roughness = lerp(0.07, 0.75, s.burnt);
    f.normalScale.setScalar(s.burnt * 1.6);

    // Pad: brown tint with damage, then the ring comes off the board.
    this.damage.visible = j.damage > 0.03;
    this.damage.material.opacity = clamp(j.damage) * 0.72;
    this.loose.visible = s.lift > 0; this.scar.visible = s.lift > 0;
    // The pad turns about a point on the lead near the top of the solder, so the solder stays on the lead and one side of the pad rises.
    const ang = 0.27 * s.lift * this.tiltAxis, ph = this.tht ? 0.75 : 0.2;
    this.tilt.rotation.z = ang;
    this.tilt.position.set(Math.sin(ang) * ph, ph * (1 - Math.cos(ang)) + Math.abs(Math.sin(ang)) * this.pivot * 0.96, 0);

    this.calm = j.phase === 'solid' && !j.disturbed && s.burnt < 0.03 && s.lift === 0 && s.liquid === 0 && s.dist === 0
      && s.v === v && s.wp === j.wetPad && s.wl === j.wetLead && s.grain === clamp(j.grain);

    // Heat view: a warm tint on the pad and the lead above 100 °C, and a ring that closes at the melting point.
    // The solder keeps its real look, because the player judges its shape.
    const kp = heatView ? tintAt(j.padC, liquidus) : 0, kl = heatView && j.hasLead ? tintAt(j.leadC, liquidus) : 0;
    this.heatPad.visible = kp > 0.01; this.heatLead.visible = kl > 0.01;
    this.gauge.visible = heatView && Math.max(j.padC, j.leadC) > GAUGE_FROM;
    if (this.heatPad.visible || this.heatLead.visible || this.gauge.visible) {
      heatColor(j.padC, liquidus, this.c1); heatColor(j.leadC, liquidus, this.c2);
      this.heatPad.material.color.copy(this.c1); this.heatPad.material.opacity = kp;
      this.heatLead.material.color.copy(this.c2); this.heatLead.material.emissive.copy(this.c2); this.heatLead.material.opacity = kl;
      this.halfPad.material.color.copy(this.c1); this.halfLead.material.color.copy(this.c2);
      if (this.tht) this.heatLead.scale.y = leadOut(this.pkg, j.trimmed) + 0.03;
      const fp = clamp((j.padC - AMBIENT_C) / (liquidus - AMBIENT_C)), fl = j.hasLead ? clamp((j.leadC - AMBIENT_C) / (liquidus - AMBIENT_C)) : fp;
      this.halfPad.geometry.setDrawRange(0, Math.floor(fp * RING_SEG + 1e-6) * 6);
      this.halfLead.geometry.setDrawRange(0, Math.floor(fl * RING_SEG + 1e-6) * 6);
      this.done.visible = fp >= 1 && fl >= 1;
    }
  }

  dispose() { for (const o of this.owned) o.dispose(); }
}

/**
 * One mesh for the solder of all settled joints and one for their flux film, so that a finished board needs
 * two draw calls and not two for each joint. Roughness and normal strength go into a vertex attribute.
 */
class Settled {
  readonly solder: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly flux: Mesh<BufferGeometry, MeshStandardMaterial>;
  private key = '';
  constructor(private readonly group: Group, mats: Mats, shared: Shared) {
    const sm = mats.solder.clone();
    sm.color.set(0xffffff); sm.vertexColors = true; sm.normalMap = shared.grain; sm.side = DoubleSide;
    sm.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec2 aSurf;\nvarying vec2 vSurf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
      sh.fragmentShader = 'varying vec2 vSurf;\n' + sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vSurf.x;')
        .replace('#include <normal_fragment_maps>', ShaderChunk.normal_fragment_maps.replaceAll('normalScale', 'vSurf.y'));
    };
    sm.customProgramCacheKey = () => 'settled-solder';
    const fm = new MeshStandardMaterial({ color: shared.fluxA, roughness: 0.07, metalness: 0, transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.solder = new Mesh(new BufferGeometry(), sm); this.flux = new Mesh(new BufferGeometry(), fm);
    this.solder.name = 'settled-solder'; this.flux.name = 'settled-flux';
    this.solder.castShadow = this.solder.receiveShadow = true; this.flux.renderOrder = 2;
    this.solder.visible = this.flux.visible = false;
    group.add(this.solder, this.flux);
  }
  /** Call it after every joint is up to date. It builds the meshes again only when a settled joint changed. */
  sync(views: Iterable<JointView>) {
    const list: JointView[] = [];
    let key = '';
    for (const v of views) if (v.root.visible && v.settled) { list.push(v); key += `${v.pad.id}:${v.version};`; }
    if (key !== this.key) { this.key = key; this.build(list); }
    this.solder.visible = this.solder.geometry.drawRange.count > 0 && list.length > 0;
    this.flux.visible = this.flux.geometry.drawRange.count > 0 && list.length > 0;
    for (const v of list) v.setMerged(true);
  }
  private build(list: JointView[]) {
    const solder: Piece[] = [], flux: Piece[] = [];
    for (const v of list) {
      const p = v.parts, m = p.material;
      if (p.solder) solder.push({ g: p.solder, root: v.root, color: m.color, surf: [m.roughness, m.normalScale.x] });
      if (p.flux) flux.push({ g: p.flux, root: v.root, alpha: p.fluxOpacity });
    }
    fuse(this.solder, solder); fuse(this.flux, flux);
  }
  dispose() { for (const m of [this.solder, this.flux]) { m.geometry.dispose(); m.material.dispose(); } }
}
interface Piece { g: Grid; root: Group; color?: Color; surf?: [number, number]; alpha?: number }

/** Join the grids into the geometry of a mesh, in the frame of the board. */
function fuse(mesh: Mesh<BufferGeometry, MeshStandardMaterial>, list: Piece[]) {
  mesh.geometry.dispose();
  const out = (mesh.geometry = new BufferGeometry());
  const verts = list.reduce((n, p) => n + p.g.pos.length / 3, 0), tris = list.reduce((n, p) => n + p.g.geo.index!.count, 0), cs = list[0]?.alpha === undefined ? 3 : 4;
  out.setDrawRange(0, tris);
  if (!verts) return;
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * cs), uv = new Float32Array(verts * 2), surf = new Float32Array(cs === 3 ? verts * 2 : 0), idx = new Uint32Array(tris);
  let v0 = 0, i0 = 0;
  for (const { g, root, color, surf: sf, alpha } of list) {
    // The bottom side is a half turn about x: y and z change sign.
    const k = root.rotation.x ? -1 : 1, o = root.position, n = g.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = (v0 + i) * 3, c = (v0 + i) * cs;
      pos[b] = g.pos[a] + o.x; pos[b + 1] = g.pos[a + 1] * k + o.y; pos[b + 2] = g.pos[a + 2] * k + o.z;
      nor[b] = g.nor[a]; nor[b + 1] = g.nor[a + 1] * k; nor[b + 2] = g.nor[a + 2] * k;
      col[c] = g.col[a] * (color?.r ?? 1); col[c + 1] = g.col[a + 1] * (color?.g ?? 1); col[c + 2] = g.col[a + 2] * (color?.b ?? 1);
      if (alpha !== undefined) col[c + 3] = alpha;
      if (sf) surf.set(sf, (v0 + i) * 2);
    }
    uv.set(g.geo.attributes.uv.array as Float32Array, v0 * 2);
    const ix = g.geo.index!;
    for (let i = 0; i < ix.count; i++) idx[i0 + i] = ix.getX(i) + v0;
    v0 += n; i0 += ix.count;
  }
  out.setAttribute('position', new BufferAttribute(pos, 3)); out.setAttribute('normal', new BufferAttribute(nor, 3));
  out.setAttribute('color', new BufferAttribute(col, cs)); out.setAttribute('uv', new BufferAttribute(uv, 2));
  if (cs === 3) out.setAttribute('aSurf', new BufferAttribute(surf, 2));
  out.setIndex(new BufferAttribute(idx, 1));
}

const B_COLS = 26, B_ROWS = 15;

/**
 * A saddle of solder between two pads. Its ends lie inside the two joints. At a pad with little or no solder of its own,
 * the saddle runs on over the bare metal, so that the picture shows solder on both pads of every bridge.
 */
class BridgeView {
  private readonly grid = new Grid(B_COLS, B_ROWS, false, 2, 1);
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private last = -1;
  private lastA = -1;
  private lastB = -1;
  /** From the joint on pad a to the joint on pad b. */
  private readonly d: { x: number; z: number };
  constructor(readonly a: PadDef, readonly b: PadDef, board: BoardDef, mats: Mats, shared: Shared) {
    const m = mats.solder.clone(); m.normalMap = shared.grain; m.normalScale.setScalar(0.06); m.side = DoubleSide;
    this.mesh = new Mesh(this.grid.geo, m);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const bottom = a.side === 'bottom';
    // Between surface pads, the solder joins the bare parts of the pads and not the parts under the component.
    const at = (p: PadDef) => { if (p.kind === 'tht') return p; const f = jointFocusPoint(board, p.id); return { x: f.x, z: f.z }; };
    const pa = at(a), pb = at(b);
    this.d = { x: pb.x - pa.x, z: pb.z - pa.z };
    this.mesh.position.set((pa.x + pb.x) / 2, bottom ? -board.thickness : 0, (pa.z + pb.z) / 2);
    if (bottom) this.mesh.rotation.x = Math.PI;
  }
  /** fa, fb: solder on pad a and on pad b, as a fraction of a good joint. */
  update(br: BridgeState, ma: MeshStandardMaterial, mb: MeshStandardMaterial, fa: number, fb: number) {
    this.mesh.visible = true;
    this.mesh.material.roughness = Math.min(ma.roughness, mb.roughness);
    this.mesh.material.color.copy(ma.color).lerp(mb.color, 0.5);
    // 1 at a pad whose own solder does not meet the bridge.
    const ea = 1 - smooth(0.12, 0.4, fa), eb = 1 - smooth(0.12, 0.4, fb);
    if (Math.abs(br.solder - this.last) < 0.004 && Math.abs(ea - this.lastA) < 0.02 && Math.abs(eb - this.lastB) < 0.02) return;
    this.last = br.solder; this.lastA = ea; this.lastB = eb;
    const { a, b } = this, sg = a.side === 'bottom' ? -1 : 1;
    const dx = this.d.x, dz = this.d.z * sg, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len;
    const along = Math.abs(ux) > 0.7, wid = (along ? Math.min(a.h, b.h) : Math.min(a.w, b.w)) / 2, reach = (along ? (a.w + b.w) : (a.h + b.h)) / 4;
    const gap = Math.max(0.2, len - reach * 2), W0 = Math.min(wid * 0.86, gap * 0.75 + 0.25), H0 = Math.min(0.85, wid * 0.85);
    const size = clamp(Math.cbrt(Math.max(0.01, br.solder) / (1.1 * W0 * H0 * gap)), 0.6, 1.25);
    // Distance from the middle to each end: just inside a joint, or past the centre of a bare pad.
    const La = len / 2 + lerp(-0.45, 0.6, ea) * reach, Lb = len / 2 + lerp(-0.45, 0.6, eb) * reach, pool = Math.min(wid * 0.9, 0.95);
    for (let i = 0; i <= B_COLS; i++) {
      const t = (i / B_COLS) * 2 - 1, sag = t * t, bare = t < 0 ? ea : eb, end = Math.sqrt(1 - smooth(0.62, 1, Math.abs(t)) * lerp(0.92, 1, bare));
      // On a bare pad the solder is a low, wide pool.
      const w = lerp(W0 * lerp(0.62, 1, sag) * size, pool * lerp(0.62, 1, sag), bare * sag), h = H0 * lerp(0.6, lerp(1.02, 0.55, bare), sag) * size, at = t * (t < 0 ? La : Lb);
      for (let k = 0; k < B_ROWS; k++) {
        const ph = (k / (B_ROWS - 1)) * Math.PI, c = Math.cos(ph), sn = Math.sin(ph);
        // A small flare at the foot, so that the saddle meets the board smoothly.
        const lat = -w * end * c * (1 + 0.16 * (1 - sag) * Math.pow(Math.abs(c), 6)), y = h * end * Math.pow(sn, 0.9) - 0.02, o = (i * B_ROWS + k) * 3;
        this.grid.pos[o] = ux * at - uz * lat; this.grid.pos[o + 1] = y + 0.03; this.grid.pos[o + 2] = uz * at + ux * lat;
      }
    }
    this.grid.commit();
  }
  dispose() { this.grid.geo.dispose(); this.mesh.material.dispose(); }
}

/** Draws every joint of a board. Add `group` to the board frame. */
export function createJointViews(board: BoardDef, mats: Mats): JointViews {
  const group = new Group();
  group.name = 'joints';
  const shared: Shared = { grain: grainTexture(), frost: frostTexture(), fluxA: new Color(0xc8801a), fluxB: new Color(0x170b04) };
  const views = new Map<string, JointView>(), pads = new Map<string, PadDef>();
  for (const p of board.pads) { const v = new JointView(board, p, mats, shared); views.set(p.id, v); pads.set(p.id, p); group.add(v.root); }
  const settled = new Settled(group, mats, shared);
  const bridges = new Map<string, BridgeView>();
  return {
    group,
    update(world, opts) {
      const liq = LIQUIDUS[world.alloy];
      for (const [id, v] of views) { const j = world.joints[id]; v.root.visible = !!j; if (j) v.update(j, liq, opts.heatView, opts.t); }
      settled.sync(views.values());
      for (const b of bridges.values()) b.mesh.visible = false;
      for (const br of world.bridges) {
        const pa = pads.get(br.a), pb = pads.get(br.b);
        if (!pa || !pb) continue;
        const key = br.a < br.b ? `${br.a}|${br.b}` : `${br.b}|${br.a}`;
        let view = bridges.get(key);
        if (!view) { view = new BridgeView(pa, pb, board, mats, shared); bridges.set(key, view); group.add(view.mesh); }
        const fill = (id: string) => { const j = world.joints[id]; return j && j.phase !== 'none' ? j.solder / Math.max(1e-6, j.target) : 0; };
        view.update(br, views.get(view.a.id)!.surface, views.get(view.b.id)!.surface, fill(view.a.id), fill(view.b.id));
      }
    },
    dispose() {
      for (const v of views.values()) v.dispose();
      for (const b of bridges.values()) b.dispose();
      settled.dispose();
      shared.grain.dispose(); shared.frost.dispose();
      group.removeFromParent(); group.clear();
    },
  };
}
