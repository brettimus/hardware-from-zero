/**
 * The bare circuit board: laminate, solder mask, copper pads, plated holes, traces and silkscreen.
 * Everything is in the board frame: the top surface is y = 0 and the bottom surface is y = -thickness.
 *
 * Heights above a surface: ground area 0.012, traces 0.03, silkscreen 0.04, pads 0.05. They are larger
 * than on a real board, so that the layers stay apart in the depth buffer.
 */
import {
  BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh,
  PlaneGeometry, Shape, ShapeGeometry,
} from 'three';
import type { Material, MeshStandardMaterial } from 'three';
import type { BoardDef, PadDef, Side, SilkDef } from '../contract';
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

export function buildBoard(board: BoardDef, mats: Mats): { group: Group; dispose(): void } {
  const { w, h, thickness: T } = board;
  const group = new Group();
  group.name = 'board';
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
  put(slab(outline(0.08), T - 0.02, -T + 0.01, 0, 10), board.color === 'tan' ? mats.mask('tan') : mats.fr4, true);
  const face = () => new ShapeGeometry(outline(0.04), 10);
  put(merge([face().rotateX(-Math.PI / 2).scale(1, 1, -1), face().rotateX(Math.PI / 2).translate(0, -T, 0)].map((g, i) => (i ? g : flipFaces(g)))), mats.mask(board.color));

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
      else c.roundRect(cx(p.x, side) - p.w / 2 - grow, cz(p.z, side) - p.h / 2 - grow, p.w + 2 * grow, p.h + 2 * grow, grow + 0.01);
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
      for (const p of board.pads) if (p.hole) { c.beginPath(); c.arc(cx(p.x, side), cz(p.z, side), p.hole / 2 + 0.1, 0, 7); c.fill(); }
    });
    const m = overCopper.clone();
    m.map = map; m.transparent = true; m.depthWrite = false;
    m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1;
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

  // Silkscreen: one picture for each side that has any.
  for (const side of ['top', 'bottom'] as Side[]) {
    const silk = board.silk.filter((s) => s.side === side);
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
