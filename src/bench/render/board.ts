/**
 * The bare circuit board: laminate, solder mask, copper pads, plated holes, traces and silkscreen.
 * Everything is in the board frame: the top surface is y = 0 and the bottom surface is y = -thickness.
 *
 * Heights above a surface: ground area 0.012, traces 0.03, silkscreen 0.04, pads 0.05. They are larger
 * than on a real board, so that the layers stay apart in the depth buffer.
 */
import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh,
  PlaneGeometry, Shape, ShapeGeometry,
} from 'three';
import type { Material, MeshStandardMaterial } from 'three';
import type { BoardDef, PackageId, PadDef, Side, SilkDef } from '../contract';
import { footprint, rotate } from '../sim/footprints';
import type { Mats } from './api';
import { PAD_T, canvasTex, circleHole, lathe, merge, rectShape, slab, text } from './parts/geo';

const TRACE_H = 0.03, SILK_H = 0.04, POUR_H = 0.012;
/** Clearance between the ground area and other copper. */
const CLEAR = 0.45;

/** Drop points in the middle of straight runs. */
function straighten(pts: { x: number; z: number }[]): { x: number; z: number }[] {
  return pts.filter((p, i) => {
    const a = pts[i - 1], b = pts[i + 1];
    if (!a || !b) return true;
    return Math.abs((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)) > 1e-4;
  });
}

interface Hole { x: number; z: number; hole: number; r: number }

/** Parts of the segment a-b (as fractions 0..1) that stay clear of the holes. */
function clearOf(a: { x: number; z: number }, b: { x: number; z: number }, len: number, half: number, holes: Hole[]): [number, number][] {
  let keep: [number, number][] = [[0, 1]];
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
  for (const c of holes) {
    const px = c.x - a.x, pz = c.z - a.z, along = px * ux + pz * uz, off = Math.abs(px * uz - pz * ux);
    const R = Math.min(c.hole + half + 0.04, c.r + half * 0.5); // the round end of the ribbon stays under the pad
    if (off >= R) continue;
    const d = Math.sqrt(R * R - off * off), t0 = (along - d) / len, t1 = (along + d) / len;
    keep = keep.flatMap(([s, e]): [number, number][] => (t1 <= s || t0 >= e ? [[s, e]] : [[s, Math.min(e, t0)], [Math.max(s, t1), e]])).filter(([s, e]) => e - s > 1e-3);
  }
  return keep;
}

/** Ribbon along a trace with round ends and corners, facing +y. */
function ribbon(pts: { x: number; z: number }[], width: number, h: number, holes: Hole[]): BufferGeometry[] {
  const out: BufferGeometry[] = [], r = width / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-4) continue;
    for (const [t0, t1] of clearOf(a, b, len, r, holes)) {
      const s = new Shape();
      s.absarc(t1 * len, 0, r, -Math.PI / 2, Math.PI / 2, false);
      s.absarc(t0 * len, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      const g = slab(s, h, 0, 0, 4);
      g.rotateY(-Math.atan2(b.z - a.z, b.x - a.x));
      g.translate(a.x, 0, a.z);
      out.push(g);
    }
  }
  return out;
}

/** Correct a mirrored geometry: turn its triangles round and set its normals up. */
function flipFaces(g: BufferGeometry): BufferGeometry {
  const ix = g.index!, n = g.attributes.normal;
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), Math.abs(n.getY(i)), -n.getZ(i));
  return g;
}

/** Keep only the side faces of an extruded shape. */
function walls(g: BufferGeometry): BufferGeometry {
  const side = g.groups.find((q) => q.materialIndex === 1)!;
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k] as BufferAttribute;
    g.setAttribute(k, new BufferAttribute(a.array.slice(side.start * a.itemSize, (side.start + side.count) * a.itemSize), a.itemSize));
  }
  g.clearGroups();
  return g;
}

interface Box { x0: number; x1: number; z0: number; z1: number }
const boxAt = (x: number, z: number, w: number, h: number): Box => ({ x0: x - w / 2, x1: x + w / 2, z0: z - h / 2, z1: z + h / 2 });
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
/** Height of the part bodies above the board. */
const TALL: Partial<Record<PackageId, number>> = {
  axial: 2.6, 'led-5mm': 10, 'radial-cap': 11, 'disc-cap': 7.5, 'dip-8': 7.8, header: 2.6, 'to-92': 9, 'to-220': 19, 'coin-holder': 5, 'slide-switch': 4.5,
  'terminal-2': 10, 'wire-pair': 5, '0805': 1, 'sot-23': 1.2, 'sot-23-5': 1.2, 'jst-ph-2': 5.5, 'module-edge': 2.8, 'breakout-4': 2.6,
};

/**
 * Move the reference texts (R1, C1 ...) of the top side to places that the player can see. A body hides the board
 * behind it, because the camera looks from the front at about 50 degrees. Texts that are already visible stay.
 */
function clearRefs(board: BoardDef): SilkDef[] {
  const top = board.silk.filter((s) => s.side === 'top');
  const refs = new Map(board.slots.filter((s) => s.mount === 'solder').map((s) => [s.ref, s]));
  type Label = Extract<SilkDef, { kind: 'text' }>;
  const isRef = (s: SilkDef): s is Label => s.kind === 'text' && refs.has(s.text);
  const textBox = (s: Label): Box => { const w = s.text.length * s.size * 0.72, turned = !!s.rot && s.rot % 180 !== 0; return boxAt(s.x, s.z, turned ? s.size : w, turned ? w : s.size); };
  const hidden: Box[] = [], busy: Box[] = board.pads.map((p) => boxAt(p.x, p.z, p.w + 0.2, p.h + 0.2));
  const own = new Map<string, Box>();
  for (const s of refs.values()) {
    const fp = footprint(s.package, s.pins), body = s.package === 'coin-holder' ? { w: 23.4, h: 23.4 } as typeof fp.body : fp.body, q = rotate({ x: body.dx ?? 0, z: body.dz ?? 0 }, s.rot), turned = s.rot % 180 !== 0;
    const b = boxAt(s.x + q.x, s.z + q.z, turned ? body.h : body.w, turned ? body.w : body.h);
    hidden.push({ ...b, z0: b.z0 - 0.75 * TALL[s.package]! });
    own.set(s.ref, s.pads.map((id) => board.pads.find((p) => p.id === id)!).reduce((a, p) => ({ x0: Math.min(a.x0, p.x - p.w / 2), x1: Math.max(a.x1, p.x + p.w / 2), z0: Math.min(a.z0, p.z - p.h / 2), z1: Math.max(a.z1, p.z + p.h / 2) }), b));
  }
  for (const s of top) {
    if (s.kind === 'text') { if (!refs.has(s.text)) busy.push(textBox(s)); }
    else if (s.kind === 'circle') busy.push(boxAt(s.x, s.z, 2 * s.r, 2 * s.r));
    else if (s.kind === 'rect') continue;
    else for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], b = s.pts[i]; busy.push(boxAt((a.x + b.x) / 2, (a.z + b.z) / 2, Math.abs(a.x - b.x) + 0.3, Math.abs(a.z - b.z) + 0.3)); }
  }
  // The clamps of the board holder cover a strip at both ends of the long axis.
  const wide = board.w >= board.h, mx = board.w / 2 - (wide ? 1.4 : 0.5), mz = board.h / 2 - (wide ? 0.5 : 1.4);
  const cost = (l: Label) => {
    const t = textBox(l), area = (t.x1 - t.x0) * (t.z1 - t.z0);
    return 10 * (area - shared(t, { x0: -mx, x1: mx, z0: -mz, z1: mz })) + hidden.reduce((n, b) => n + shared(t, b), 0) + 2 * busy.reduce((n, b) => n + shared(t, b), 0);
  };
  return top.map((s) => {
    if (!isRef(s)) return s;
    const b = own.get(s.text)!, tw = (s.text.length * s.size * 0.72) / 2;
    let best = s, bestCost = cost(s);
    if (bestCost > 0.02) {
      for (let gap = 0.3; gap < 4; gap += 0.4) {
        const xs = [(b.x0 + b.x1) / 2, b.x0 + tw, b.x1 - tw, b.x0 - tw - gap, b.x1 + tw + gap], zs = [b.z0 - s.size / 2 - gap, b.z1 + s.size / 2 + gap, (b.z0 + b.z1) / 2, b.z0 + s.size / 2, b.z1 - s.size / 2];
        for (const x of xs) for (const z of zs) {
          const l: Label = { ...s, x, z, rot: undefined }, c = cost(l) + gap * 0.05;
          if (c < bestCost - 1e-6) { best = l; bestCost = c; }
        }
      }
    }
    busy.push(textBox(best));
    return best;
  });
}

/**
 * Reference texts for the solder side of a through-hole board, for the parts that have no text there. Each text stands
 * beside the pads of its part. The leads point up on this side and hide the board behind them.
 */
export function solderSideRefs(board: BoardDef): SilkDef[] {
  if (board.solderSide !== 'bottom') return [];
  type Label = Extract<SilkDef, { kind: 'text' }>;
  const size = 1.2, below = board.silk.filter((s) => s.side === 'bottom'), texts = below.filter((s): s is Label => s.kind === 'text');
  // Work in the picture of the side, as the player sees it: v grows toward the player.
  const wide = board.w >= board.h, U = (x: number) => (wide ? x : -x), V = (z: number) => (wide ? -z : z);
  const wOf = (t: string, s: number) => t.length * s * 0.72;
  const busy: Box[] = [], back: Box[] = [], copper: Box[] = [];
  for (const p of board.pads) { busy.push(boxAt(U(p.x), V(p.z), p.w + 0.3, p.h + 0.3)); back.push(boxAt(U(p.x), V(p.z) - p.h / 2 - 1.2, 1, 2.4)); }
  for (const s of below) {
    if (s.kind === 'text') { const turned = !!s.rot && s.rot % 180 !== 0, w = wOf(s.text, s.size); busy.push(boxAt(U(s.x), V(s.z), turned ? s.size : w, turned ? w : s.size)); }
    else if (s.kind === 'circle') busy.push(boxAt(U(s.x), V(s.z), 2 * s.r + 0.3, 2 * s.r + 0.3));
  }
  for (const t of board.traces) if (t.side === 'bottom') for (let i = 1; i < t.pts.length; i++) {
    const a = t.pts[i - 1], b = t.pts[i];
    copper.push(boxAt(U((a.x + b.x) / 2), V((a.z + b.z) / 2), Math.abs(a.x - b.x) + t.width, Math.abs(a.z - b.z) + t.width));
  }
  const edge = boxAt(0, 0, board.w - (wide ? 5 : 1.6), board.h - (wide ? 1.6 : 5)), sum = (list: Box[], t: Box) => list.reduce((n, b) => n + shared(t, b), 0);
  const out: SilkDef[] = [];
  for (const s of board.slots) {
    // The joints of an IC in a socket belong to the socket, so a text for the IC does not name them.
    if (s.mount !== 'solder' || texts.some((t) => t.text === s.ref)) continue;
    const pads = board.pads.filter((p) => p.slot === s.ref);
    if (!pads.length) continue;
    const x0 = Math.min(...pads.map((p) => U(p.x) - p.w / 2)), x1 = Math.max(...pads.map((p) => U(p.x) + p.w / 2)), y0 = Math.min(...pads.map((p) => V(p.z) - p.h / 2)), y1 = Math.max(...pads.map((p) => V(p.z) + p.h / 2));
    const w = wOf(s.ref, size), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let best = { u: cx, v: y1 + size }, least = Infinity;
    for (let gap = 0.35; gap < 3; gap += 0.3) for (const [u, v, k] of [
      [x0 - w / 2 - gap, cy, 0], [x1 + w / 2 + gap, cy, 0.1], [cx, y1 + size / 2 + gap, 0.05], [cx, cy, 0.05], [cx, y0 - size / 2 - gap, 0.2],
      [x0 + w / 2, y1 + size / 2 + gap, 0.15], [x1 - w / 2, y1 + size / 2 + gap, 0.15], [x0 + w / 2, y0 - size / 2 - gap, 0.3], [x1 - w / 2, y0 - size / 2 - gap, 0.3],
    ]) {
      const t = boxAt(u, v, w, size), cost = 10 * (w * size - shared(t, edge)) + 6 * sum(busy, t) + 1.5 * sum(back, t) + 0.15 * sum(copper, t) + k + gap * 0.3;
      if (cost < least - 1e-6) { least = cost; best = { u, v }; }
    }
    busy.push(boxAt(best.u, best.v, w + 0.4, size + 0.3));
    out.push({ kind: 'text', side: 'bottom', x: wide ? best.u : -best.u, z: wide ? -best.v : best.v, text: s.ref, size });
  }
  return out;
}

export function buildBoard(board: BoardDef, mats: Mats): { group: Group; dispose(): void } {
  const { w, h, thickness: T } = board;
  const group = new Group();
  group.name = 'board';
  // The stage reads this to choose a camera angle for a joint.
  group.userData.board = board;
  const trash: { dispose(): void }[] = [];
  const put = (geo: BufferGeometry, mat: Material, cast = false, order = 0): Mesh => {
    const m = new Mesh(geo, mat);
    m.receiveShadow = true;
    m.castShadow = cast;
    m.renderOrder = order;
    trash.push(geo);
    group.add(m);
    return m;
  };
  /** Turns a geometry made for the top side to the bottom side. Its z changes sign. */
  const toBottom = new Matrix4().makeRotationX(Math.PI).setPosition(0, -T, 0);
  const onSide = (g: BufferGeometry, side: Side) => (side === 'top' ? g : g.applyMatrix4(toBottom));
  /** z of a board point in the un-turned geometry of a side. */
  const zs = (z: number, side: Side) => (side === 'top' ? z : -z);

  // Laminate with the holes through it. The mask is a thin skin on both faces.
  const outline = (grow: number) => {
    const s = rectShape(w, h, Math.min(1.6, w / 8, h / 8));
    for (const p of board.pads) if (p.hole) s.holes.push(circleHole(p.x, p.z, p.hole / 2 + grow));
    return s;
  };
  // Only the edge and the hole walls: the faces of the laminate would lie too close below the mask.
  put(walls(slab(outline(0.08), T, -T, 0, 10)), board.color === 'tan' ? mats.mask('tan') : mats.fr4, true);
  const face = () => new ShapeGeometry(outline(0.04), 10);
  put(merge([face().rotateX(-Math.PI / 2).scale(1, 1, -1), face().rotateX(Math.PI / 2).translate(0, -T, 0)].map((g, i) => (i ? g : flipFaces(g)))), mats.mask(board.color), true);

  // Mask over copper is a little lighter than mask over bare laminate.
  // Practice boards of plain laminate have no mask, so their copper is bare.
  const overCopper = (board.color === 'tan' ? mats.copper : mats.mask(board.color)).clone() as MeshStandardMaterial;
  if (board.color === 'tan') overCopper.roughness = 0.45;
  else if (board.color === 'black') overCopper.color.lerp(new Color(0x9aa0a8), 0.07);
  else overCopper.color.multiplyScalar(1.45).lerp(new Color(0xd0a860), 0.045);
  trash.push(overCopper);

  const planes = new Map<string, PadDef[]>();
  for (const p of board.pads) if (p.plane) planes.set(p.net, [...(planes.get(p.net) ?? []), p]);

  for (const side of ['top', 'bottom'] as Side[]) {
    const holes = board.pads.filter((p) => p.hole).map((p) => ({ x: p.x, z: zs(p.z, side), hole: p.hole! / 2, r: Math.min(p.w, p.h) / 2 }));
    const list = board.traces.filter((t) => t.side === side && !(side === board.solderSide && planes.has(t.net))).flatMap((t) =>
      ribbon(straighten(t.pts.map((p) => ({ x: p.x, z: zs(p.z, side) }))), t.width, TRACE_H, holes));
    if (list.length) put(onSide(merge(list), side), overCopper);
  }

  // Large copper areas that `plane` pads join.
  const wide = w >= h;
  const layer = (side: Side, y: number, mat: Material, order: number) => {
    const g = new PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(0, y, 0);
    // On a tall board the stage turns the board about z, so the bottom picture has the other way up.
    if (side === 'bottom' && !wide) g.rotateY(Math.PI);
    put(onSide(g, side), mat, false, order);
  };
  /** Canvas position of a board point for a side, as the player sees that side. */
  const cx = (x: number, side: Side) => (side === 'bottom' && !wide ? -x : x) + w / 2;
  const cz = (z: number, side: Side) => (side === 'bottom' && wide ? -z : z) + h / 2;

  if (planes.size) {
    const side = board.solderSide;
    const nets = [...planes].sort((a, b) => b[1].length - a[1].length);
    const padShape = (c: CanvasRenderingContext2D, p: PadDef, grow: number) => {
      c.beginPath();
      if (p.shape === 'round') c.arc(cx(p.x, side), cz(p.z, side), p.w / 2 + grow, 0, 7);
      else c.roundRect(cx(p.x, side) - p.w / 2 - grow, cz(p.z, side) - p.h / 2 - grow, p.w + 2 * grow, p.h + 2 * grow, Math.max(0, grow + 0.01));
      c.fill();
    };
    const track = (c: CanvasRenderingContext2D, t: BoardDef['traces'][number], grow: number) => {
      c.lineWidth = t.width + 2 * grow;
      c.beginPath();
      t.pts.forEach((p, i) => (i ? c.lineTo(cx(p.x, side), cz(p.z, side)) : c.moveTo(cx(p.x, side), cz(p.z, side))));
      c.stroke();
    };
    /** Copper of one net: its region less the clearance round all other copper. */
    const pour = (c: CanvasRenderingContext2D, net: string) => {
      // Pads of this net without `plane` join through four thin spokes, which keep heat in the pad.
      const plain = board.pads.filter((p) => p.net === net && !p.plane);
      c.globalCompositeOperation = 'destination-out';
      for (const p of plain) padShape(c, p, 0.5);
      c.globalCompositeOperation = 'source-over';
      c.lineWidth = 0.4;
      for (const p of plain) {
        const x = cx(p.x, side), z = cz(p.z, side), ex = p.w / 2 + 0.6, ez = p.h / 2 + 0.6;
        c.beginPath(); c.moveTo(x - ex, z); c.lineTo(x + ex, z); c.moveTo(x, z - ez); c.lineTo(x, z + ez); c.stroke();
      }
      c.globalCompositeOperation = 'destination-out';
      for (const t of board.traces) if (t.side === side && t.net !== net) track(c, t, CLEAR);
      for (const p of board.pads) if (p.net !== net) padShape(c, p, CLEAR);
    };
    const map = canvasTex(w, h, 24, (c) => {
      c.fillStyle = c.strokeStyle = '#fff';
      nets.forEach(([net, pads], i) => {
        const el = document.createElement('canvas');
        el.width = c.canvas.width; el.height = c.canvas.height;
        const o = el.getContext('2d')!;
        o.setTransform(c.getTransform());
        o.fillStyle = o.strokeStyle = '#fff'; o.lineCap = o.lineJoin = 'round';
        if (i === 0) { o.beginPath(); o.roundRect(0.7, 0.7, w - 1.4, h - 1.4, 1); o.fill(); }
        else {
          // A second net gets a round area about each of its pads, cut out of the first area.
          c.globalCompositeOperation = 'destination-out';
          for (const p of pads) { padShape(o, p, 4); padShape(c, p, 4 + CLEAR); }
          c.globalCompositeOperation = 'source-over';
        }
        pour(o, net);
        c.drawImage(el, 0, 0, w, h);
      });
      for (const t of board.traces) if (t.side === side && planes.has(t.net)) track(c, t, 0);
      c.globalCompositeOperation = 'destination-out';
      // The mask is open at every pad, so the pour never covers the pad metal.
      for (const p of board.pads) if (p.hole || p.side === side) padShape(c, p, -0.03);
    });
    const m = overCopper.clone();
    m.map = map; m.transparent = true; m.depthWrite = false;
    // No polygon offset: at the angle of the board view it is larger than the 0.04 mm between this layer and the pads.
    trash.push(m, map);
    layer(side, POUR_H, m, 0);
  }

  // Pads and plated holes: one instanced mesh per size.
  const metal = board.color === 'tan' ? mats.copper : mats.gold;
  const groups = new Map<string, PadDef[]>();
  for (const p of board.pads) {
    const k = [p.kind === 'tht', p.shape, p.w, p.h, p.hole ?? 0].join();
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const m4 = new Matrix4();
  // Plated hole walls. Little light reaches them, so they are darker and take no shadow map.
  const barrel = metal.clone();
  barrel.color.multiplyScalar(0.42);
  barrel.roughness = 0.75;
  trash.push(barrel);
  const holes = board.pads.filter((p) => p.hole);
  if (holes.length) {
    const g = merge(holes.map((p) => new CylinderGeometry(p.hole! / 2, p.hole! / 2, T + 2 * PAD_T - 0.01, 16, 1, true).translate(p.x, -T / 2, p.z)));
    put(flipFaces(g), barrel).receiveShadow = false;
  }
  for (const pads of groups.values()) {
    const p = pads[0], e = 0.02;
    const places: { pad: PadDef; side: Side }[] = [];
    let geo: BufferGeometry;
    if (p.kind === 'tht' && p.hole) {
      const r = p.hole / 2;
      if (p.shape === 'round') {
        const R = p.w / 2;
        geo = lathe([[R, 0], [R, PAD_T - e], [R - e, PAD_T], [r, PAD_T]], 28);
      } else {
        const s = rectShape(p.w, p.h, 0.12);
        s.holes.push(circleHole(0, 0, r));
        geo = slab(s, PAD_T, 0, 0.01, 10);
      }
      // The plated hole joins a pad on each side. Practice boards of plain laminate have copper on one side only.
      for (const pad of pads) for (const side of ['top', 'bottom'] as Side[]) if (board.color !== 'tan' || side === board.solderSide) places.push({ pad, side });
    } else {
      geo = slab(rectShape(p.w, p.h, Math.min(p.w, p.h) * 0.16), PAD_T, 0, 0.012, 4);
      for (const pad of pads) places.push({ pad, side: pad.side });
    }
    const im = new InstancedMesh(geo, metal, places.length);
    places.forEach(({ pad, side }, i) => {
      m4.identity();
      if (side === 'bottom') m4.copy(toBottom);
      m4.elements[12] = pad.x; m4.elements[14] = pad.z;
      im.setMatrixAt(i, m4);
    });
    im.receiveShadow = true;
    im.computeBoundingSphere();
    trash.push(geo, im);
    group.add(im);
  }

  // Bare metal at the test points, where the probes of the meter touch, and vias where a track changes side.
  const spots: { x: number; z: number; side: Side }[] = board.probes.filter((p) => !board.pads.some((q) => Math.abs(q.x - p.x) < q.w / 2 && Math.abs(q.z - p.z) < q.h / 2));
  const discs = (list: { x: number; z: number; side: Side }[], geo: BufferGeometry, mat: Material) => {
    if (!list.length) { geo.dispose(); return; }
    const im = new InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => { if (p.side === 'bottom') m4.copy(toBottom); else m4.identity(); m4.elements[12] = p.x; m4.elements[14] = p.z; im.setMatrixAt(i, m4); });
    im.receiveShadow = true; im.computeBoundingSphere();
    trash.push(geo, im); group.add(im);
  };
  discs(spots, lathe([[0.62, 0], [0.62, PAD_T - 0.005], [0, PAD_T - 0.005]], 24), metal);
  const ends = (side: Side) => board.traces.filter((t) => t.side === side).flatMap((t) => [t.pts[0], t.pts[t.pts.length - 1]].map((p) => ({ ...p, net: t.net })));
  const onHole = (p: { x: number; z: number }) => board.pads.some((q) => q.hole && Math.hypot(q.x - p.x, q.z - p.z) < q.w / 2);
  const other: Side = board.solderSide === 'top' ? 'bottom' : 'top';
  const vias = ends(other).filter((p, i, all) => !onHole(p) && all.findIndex((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.3) === i)
    .flatMap((p) => (['top', 'bottom'] as Side[]).map((side) => ({ x: p.x, z: p.z, side })))
    .filter((p) => !board.pads.some((q) => q.side === p.side && Math.abs(q.x - p.x) < q.w / 2 + 0.1 && Math.abs(q.z - p.z) < q.h / 2 + 0.1));
  discs(vias, lathe([[0.36, 0], [0.36, PAD_T - 0.01], [0.17, PAD_T - 0.01]], 18), metal);
  discs(vias, lathe([[0.19, TRACE_H + 0.006], [0, TRACE_H + 0.006]], 14), barrel);

  // Silkscreen: one picture for each side that has any.
  for (const side of ['top', 'bottom'] as Side[]) {
    const silk = side === 'top' ? clearRefs(board) : [...board.silk.filter((s) => s.side === side), ...solderSideRefs(board)];
    if (!silk.length) continue;
    const map = canvasTex(w, h, 32, (c) => {
      c.fillStyle = c.strokeStyle = '#fff';
      for (const s of silk) drawSilk(c, s, side);
      // Ink never covers a pad.
      c.globalCompositeOperation = 'destination-out';
      for (const p of board.pads) {
        c.beginPath();
        if (p.shape === 'round') c.arc(cx(p.x, side), cz(p.z, side), p.w / 2 + 0.08, 0, 7);
        else c.rect(cx(p.x, side) - p.w / 2 - 0.08, cz(p.z, side) - p.h / 2 - 0.08, p.w + 0.16, p.h + 0.16);
        if (p.hole || p.side === side) c.fill();
      }
    });
    const ink = (board.color === 'tan' ? mats.plastic(0x2a1d10, 0.2) : mats.silk).clone();
    ink.map = map; ink.transparent = true; ink.depthWrite = false;
    ink.polygonOffset = true; ink.polygonOffsetFactor = -2; ink.polygonOffsetUnits = -2;
    trash.push(ink, map);
    layer(side, SILK_H, ink, 1);
  }

  function drawSilk(c: CanvasRenderingContext2D, s: SilkDef, side: Side): void {
    const X = (x: number) => cx(x, side), Z = (z: number) => cz(z, side);
    c.lineWidth = 0.16;
    if (s.kind === 'text') {
      c.save();
      c.translate(X(s.x), Z(s.z));
      if (s.rot) c.rotate((-s.rot * Math.PI) / 180);
      text(c, s.text, 0, 0, s.size, Infinity, 600);
      c.restore();
    } else if (s.kind === 'line') {
      c.lineWidth = s.width ?? 0.16;
      c.beginPath();
      s.pts.forEach((p, i) => (i ? c.lineTo(X(p.x), Z(p.z)) : c.moveTo(X(p.x), Z(p.z))));
      c.stroke();
    } else if (s.kind === 'rect') c.strokeRect(X(s.x) - s.w / 2, Z(s.z) - s.h / 2, s.w, s.h);
    else {
      c.beginPath(); c.arc(X(s.x), Z(s.z), s.r, 0, 7);
      if (s.filled) c.fill(); else c.stroke();
    }
  }

  return {
    group,
    dispose() { group.removeFromParent(); trash.forEach((t) => t.dispose()); trash.length = 0; },
  };
}
