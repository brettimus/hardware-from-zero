/**
 * What a destroyed part shows in addition to its black body: soot on the board round it, and damage on the body.
 * An electrolytic capacitor has a raised, split top. Other parts have a burnt hole with cracks. All sizes are in mm.
 */
import { Box3, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { PartType } from '../../contract';
import type { Mats } from '../api';
import { box, lathe, type ModelMesh } from './geo';

/** Fixed sequence, so that the marks are the same each time. */
function sequence(seed: number): () => number {
  let n = seed;
  return () => { n = (n * 16807 + 11) % 2147483647; return n / 2147483647; };
}
function canvas(draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const el = document.createElement('canvas');
  el.width = el.height = 128;
  draw(el.getContext('2d')!);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  return t;
}
/** Soot with an uneven edge. */
function soot(c: CanvasRenderingContext2D): void {
  const rnd = sequence(7);
  const blot = (x: number, y: number, r: number, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(14,10,8,${a})`); g.addColorStop(0.55, `rgba(20,14,10,${a * 0.75})`); g.addColorStop(1, 'rgba(34,24,16,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  };
  // A brown edge, which also shows on a black board.
  const edge = c.createRadialGradient(64, 64, 30, 64, 64, 63);
  edge.addColorStop(0, 'rgba(122,88,58,0.75)'); edge.addColorStop(0.6, 'rgba(122,88,58,0.5)'); edge.addColorStop(1, 'rgba(122,88,58,0)');
  c.fillStyle = edge; c.fillRect(0, 0, 128, 128);
  blot(64, 64, 52, 0.85);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + rnd() * 0.3, d = 22 + rnd() * 14; blot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 9 + rnd() * 12, 0.5); }
}
/** A burnt hole with cracks that go to the edges. A light edge makes them visible on black plastic. */
function cracks(c: CanvasRenderingContext2D): void {
  const rnd = sequence(23);
  const lines = Array.from({ length: 6 }, (_, i) => {
    let a = (i / 6) * 6.283 + rnd() * 0.5, x = 64, y = 64;
    const pts = [[x, y]];
    for (let k = 0; k < 4; k++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 14; y += Math.sin(a) * 14; pts.push([x, y]); }
    return pts;
  });
  c.lineJoin = 'round';
  for (const [style, w, off] of [['#cfc4b6', 9, 1.5], ['#050404', 4.4, 0]] as const) {
    c.strokeStyle = style;
    for (const pts of lines) { c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x + off, y + off) : c.moveTo(x + off, y + off))); c.stroke(); }
  }
  c.beginPath();
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, r = 19 + rnd() * 9; c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
  c.closePath();
  c.fillStyle = '#050404'; c.fill();
  c.strokeStyle = '#cfc4b6'; c.lineWidth = 4; c.stroke();
}

export function buildDamage(type: PartType, meshes: ModelMesh[], mats: Mats): { group: Group; dispose(): void } {
  const group = new Group();
  const own: { dispose(): void }[] = [];
  const add = (geo: BufferGeometry, mat: Material, order = 0) => {
    const m = new Mesh(geo, mat);
    m.renderOrder = order;
    own.push(geo);
    group.add(m);
    return m;
  };
  const b = new Box3();
  for (const m of meshes) if (m.tag !== 'lead') { m.geo.computeBoundingBox(); b.union(m.geo.boundingBox!); }
  if (b.isEmpty()) return { group, dispose() {} };
  const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, w = b.max.x - b.min.x, d = b.max.z - b.min.z, small = Math.min(w, d);

  const sootMap = canvas(soot);
  const sootMat = new MeshBasicMaterial({ map: sootMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  own.push(sootMap, sootMat);
  // Soot reaches past the body on all sides, more for a tall part, because the body hides what is behind it.
  const reach = 2.4 + Math.min(4, b.max.y * 0.5);
  add(new PlaneGeometry(w + reach * 2, d + reach * 2).rotateX(-Math.PI / 2).translate(cx, Math.max(0.09, Math.min(b.min.y, 9)), cz), sootMat, 1);

  if (type.package === 'radial-cap') {
    // Pressure opened the cross in the metal top: a dome with a dark split, and four raised edges.
    const R = small / 2 - 0.35, y = b.max.y - 0.05, H = R * 0.5;
    const dome = new MeshStandardMaterial({ color: 0x8d867c, roughness: 0.6, metalness: 0.5 });
    own.push(dome);
    add(lathe([[R, 0], [R * 0.93, H * 0.45], [R * 0.7, H * 0.8], [R * 0.35, H * 0.97], [0, H]], 32).translate(cx, y, cz), dome);
    const dark = mats.plastic(0x080606, 0.1);
    for (const a of [0.78, -0.78]) {
      for (const s of [-1, 1]) add(box(R * 0.95, 0.12, R * 0.26).rotateZ(-s * 0.42).translate(s * R * 0.42, H * 0.86, 0).rotateY(a).translate(cx, y, cz), dark);
    }
    // Dry electrolyte that came out.
    const crust = mats.plastic(0x9a7a4a, 0.1);
    for (const [x, z, r] of [[0.1, 0.2, 0.3], [-0.35, -0.15, 0.2], [0.4, -0.3, 0.16]]) add(new CylinderGeometry(R * r * 0.6, R * r, 0.3, 9).translate(cx + x * R, y + H * 0.98, cz + z * R), crust);
    return { group, dispose: () => { own.forEach((o) => o.dispose()); group.removeFromParent(); } };
  }

  const crackMap = canvas(cracks);
  const crackMat = new MeshBasicMaterial({ map: crackMap, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  own.push(crackMap, crackMat);
  // The mark lies on the top of a flat body. A tall body also has it on the front, where the player sees it.
  const tall = b.max.y - b.min.y > 5, flat = Math.max(0.8, Math.min(w, d * 1.6)), deep = Math.max(0.8, Math.min(d, w * 1.6));
  if (!tall) add(new PlaneGeometry(flat * 0.95, deep * 0.95).rotateX(-Math.PI / 2).translate(cx, b.max.y + 0.02, cz), crackMat, 3);
  else { const h = Math.min(w, b.max.y - b.min.y) * 0.8; add(new PlaneGeometry(h, h).translate(cx, (b.min.y + b.max.y) / 2, b.max.z + 0.03), crackMat, 3); }
  return { group, dispose: () => { own.forEach((o) => o.dispose()); group.removeFromParent(); } };
}
