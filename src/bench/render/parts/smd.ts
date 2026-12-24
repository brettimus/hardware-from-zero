/** Models of the surface-mount packages. Every builder draws in the part frame (see common.ts). */
import { Shape, Vector2 } from 'three';
import { COLORS, GLOW, SEAT, cathode, positive, type Ctx } from './common';
import { CHIP, EDGE, EDGE_AT, GULL, SOT_W, jstFoot, sotFoot } from './leads';
import { at, bend, box, can, decal, lathe, rbox, slab, sweep, text } from './geo';

const sgn = (v: number, d = 1) => Math.sign(v) || d;

// -------------------------------------------------------------------- 0805

export function chip0805(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const { L, W } = CHIP, y = SEAT;
  const term = (H: number, cap: number, mat = mats.tin) => {
    for (const s of [-1, 1]) bag.add(mat, 'lead', rbox(cap, H + 0.04, W + 0.04, 0.05, s * (L / 2 - cap / 2 + 0.01), y + H / 2, 0, 1));
  };
  if (type.kind === 'led') {
    // White base with metal ends and a clear moulded lens. The green mark is at the cathode.
    const name = type.props?.color ?? 'red';
    const ks = sgn(lp[cathode(type) - 1].x, -1);
    bag.add(mats.plastic(0xf0efe8, 0.4), 'body', box(L - 0.06, 0.36, W, 0, y + 0.2, 0));
    for (const s of [-1, 1]) bag.add(mats.gold, 'lead', box(0.36, CHIP.led, W + 0.03, s * (L / 2 - 0.17), y + CHIP.led / 2, 0));
    const lens = new Shape([[-0.62, 0], [0.62, 0], [0.52, 0.42], [-0.52, 0.42]].map(([a, b]) => new Vector2(a, b)));
    const g = slab(lens, W - 0.02, -W / 2 + 0.01, 0.03).rotateX(-Math.PI / 2);
    bag.add(mats.lens(name === 'white' ? 0xf0e6b0 : COLORS[name]), 'lens', at(g, 0, y + 0.41, 0));
    bag.add(mats.ceramic, 'glow', box(0.32, 0.12, 0.32, 0, y + 0.45, 0));
    const green = mats.plastic(0x0e8a3e, 0.3);
    bag.add(green, 'body', box(0.13, 0.02, W, ks * 0.72, y + 0.42, 0), box(0.12, 0.02, 0.5, ks * 0.9, y + 0.43, 0));
    bag.light = { hex: GLOW[name], x: 0, y: y + 0.75, z: 0, size: 9 };
    return;
  }
  if (type.kind === 'capacitor') {
    // Plain tan block. Ceramic chip capacitors have no print.
    const H = CHIP.capacitor;
    bag.add(mats.paint(0xa9835a), 'body', rbox(L - 0.1, H, W, 0.06, 0, y + H / 2, 0));
    term(H, 0.45);
    return;
  }
  const H = CHIP.resistor;
  bag.add(mats.plastic(0xf1efe9, 0.4), 'body', box(L - 0.1, H - 0.06, W, 0, y + (H - 0.06) / 2 + 0.01, 0));
  bag.add(mats.plastic(0x16171a, 0.55), 'body', rbox(L - 0.72, 0.08, W - 0.04, 0.03, 0, y + H - 0.03, 0, 1));
  term(H, 0.38);
  const code = type.marking?.code ?? '';
  if (code) decal(bag, 1.24, 0.95, (g, w, h) => { g.fillStyle = '#f2f3f0'; text(g, code, w / 2, h / 2, 0.58, w * 0.94, 600); }, (g) => g.translate(0, y + H + 0.013, 0), { px: 160 });
}

// --------------------------------------------------------------------- sot

function sot(c: Ctx, pkg: 'sot-23' | 'sot-23-5'): void {
  const { bag, type, mats, lp } = c;
  const L = 2.92, W = SOT_W[pkg], H = 1.0, y = SEAT + 0.08;
  // Body with sloped sides above and below the lead line.
  const half = (y1: number, h: number, up: boolean) => {
    const g = rbox(L, h, W, 0.05, 0, y1 + h / 2, 0, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - y1) / h, k = 1 - 0.13 * (up ? t : 1 - t);
      p.setZ(i, p.getZ(i) * k); p.setX(i, p.getX(i) * (0.5 + 0.5 * k));
    }
    g.computeVertexNormals();
    return g;
  };
  bag.add(mats.epoxy, 'body', half(y, H * 0.45, false), half(y + H * 0.45, H * 0.55, true));
  lp.forEach((p) => {
    const s = sgn(p.z), ym = y + H * 0.45, foot = sotFoot(pkg, Math.abs(p.z), p.h), knee = s * foot.knee;
    bag.add(mats.tin, 'lead', sweep(bend([[p.x, ym, s * (W / 2 - 0.15)], [p.x, ym, knee], [p.x, SEAT + 0.08, s * foot.from], [p.x, SEAT + 0.08, s * foot.to]], 0.14, 2), [1, 0, 0], { w: GULL[pkg], t: GULL.t }));
  });
  const t = type.marking?.text ?? type.short;
  decal(bag, 2.5, 1.05, (g, w, h) => {
    g.fillStyle = '#e4e6e3';
    text(g, t, w / 2 + 0.12, h / 2, 0.62, w * 0.74, 600);
    g.beginPath(); g.arc(0.2, h - 0.2, 0.12, 0, 7); g.fill(); // pin 1 dot
  }, (g) => g.translate(0, y + H + 0.004, 0), { px: 128 });
}
export const sot23 = (c: Ctx) => sot(c, 'sot-23');
export const sot235 = (c: Ctx) => sot(c, 'sot-23-5');

// --------------------------------------------------------------------- jst

/** Side-entry PH connector. The opening faces +z; the solder tails of the contacts reach the pads at the back. */
export function jst(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const W = 7.9, D = 7.0, H = 5.4, y = SEAT + 0.05, w = 0.7;
  const zb = lp[0].z + 0.5; // back wall of the shell
  const shell = mats.plastic(0xe9e3d0, 0.5), zc = zb + D / 2, zf = zb + D;
  const roof = new Shape(([[-W / 2, zb], [W / 2, zb], [W / 2, zf], [2, zf], [2, zb + 2.9], [-2, zb + 2.9], [-2, zf], [-W / 2, zf]]).map(([a, b]) => new Vector2(a, b)));
  // Back, floor, roof with a slot, and side walls with the locking slots.
  bag.add(shell, 'body',
    box(W, H - 0.1, 1.6, 0, y + H / 2 - 0.05, zb + 0.8), box(W, 0.7, D, 0, y + 0.35, zc),
    slab(roof, w, y + H - w),
    ...[-1, 1].flatMap((s) => [
      box(w, H - 0.1, 3.2, s * (W / 2 - w / 2), y + H / 2 - 0.05, zb + 1.6), box(w, 1.7, D, s * (W / 2 - w / 2), y + 0.85, zc), box(w, 1.6, D, s * (W / 2 - w / 2), y + H - 0.9, zc),
    ]));
  // Side feet that hold the shell to the board.
  for (const s of [-1, 1]) bag.add(mats.tin, 'lead', box(1.2, 0.2, 3.0, s * (W / 2 + 0.35), y + 0.08, zf - 2.4), box(0.2, 1.8, 3.0, s * (W / 2 + 0.05), y + 0.9, zf - 2.4));
  bag.add(mats.plastic(0x3b382f, 0.1), 'body', box(W - 2 * w, H - 2 * w, 0.03, 0, y + H / 2, zb + 1.62));
  const pp = positive(type) - 1;
  lp.forEach((p, i) => {
    const yp = y + 2.5;
    bag.add(mats.tin, 'lead',
      box(0.5, 0.5, D - 2.6, p.x, yp, zb + 1 + (D - 2.6) / 2),
      sweep(bend([[p.x, yp, zb + 0.2], [p.x, yp, zb - 0.45], [p.x, SEAT + 0.12, zb - 0.55], [p.x, SEAT + 0.12, p.z - jstFoot(p.h).to]], 0.35, 3), [1, 0, 0], { w: GULL['jst-ph-2'], t: 0.24 }));
    decal(bag, 1.7, 1.5, (g, a, b) => { g.fillStyle = i === pp ? '#c01a16' : '#1b1b1d'; text(g, i === pp ? '+' : '−', a / 2, b / 2, 1.5, a, 700); },
      (g) => g.translate(sgn(p.x) * (W / 2 - 1), y + H + 0.004, zb + 1.1));
  });
}

// ------------------------------------------------- boards with edge contacts

/** Small circuit board whose edge has a plated half hole at each contact. */
function castellated(c: Ctx, w: number, d: number, zc: number, T: number, notches: { x: number; z: number; s: number }[], r: number, color: 'black' | 'purple' | 'blue' | 'green', xc = 0): number {
  const { bag, mats } = c, y = SEAT + 0.01;
  const x0 = xc - w / 2, x1 = xc + w / 2, zF = zc + d / 2, zB = zc - d / 2;
  const s = new Shape();
  s.moveTo(x0, zB);
  notches.filter((n) => n.s < 0).sort((a, b) => a.x - b.x).forEach((n) => s.lineTo(n.x - r, zB).absarc(n.x, zB, r, Math.PI, 0, true));
  s.lineTo(x1, zB).lineTo(x1, zF);
  notches.filter((n) => n.s > 0).sort((a, b) => b.x - a.x).forEach((n) => s.lineTo(n.x + r, zF).absarc(n.x, zF, r, 0, -Math.PI, true));
  s.lineTo(x0, zF).closePath();
  const top = slab(s, 0.05, y + T - 0.05, 0, 6), core = slab(s, T - 0.05, y, 0, 6);
  bag.add(mats.mask(color), 'body', top);
  bag.add(mats.fr4, 'body', core);
  for (const n of notches) {
    const zE = n.s > 0 ? zF : zB, ring = new Shape(), R = r + 0.2;
    // Plated wall of the half hole and the copper on the top face around it.
    const a0 = n.s > 0 ? Math.PI : 0;
    ring.absarc(0, 0, R, a0, a0 + Math.PI, false); ring.absarc(0, 0, r - 0.05, a0 + Math.PI, a0, true); ring.closePath();
    bag.add(mats.gold, 'lead', at(slab(ring, T + 0.04, 0, 0, 6), n.x, y - 0.005, zE + n.s * 0.012));
    // Copper that runs inward from the contact.
    bag.add(mats.gold, 'lead', box(R * 1.7, 0.02, 0.55, n.x, y + T + 0.01, zE - n.s * (R + 0.18)));
  }
  return y + T;
}

export function moduleEdge(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const half = lp.length / 2;
  const rowD = Math.abs(lp[0].z - lp[lp.length - 1].z), x0 = Math.min(lp[0].x, lp[half - 1].x), x1 = Math.max(lp[0].x, lp[half - 1].x);
  // The module edge is near the middle of each pad, so that half of the pad stays visible for solder.
  const d = rowD + lp[0].h * EDGE_AT * 2, ant = 3.7, a = x0 - 2.5, b = x1 + 2.5, w = b - a, xc = (a + b) / 2;
  const top = castellated(c, w, d, 0, EDGE['module-edge'].T, lp.map((p) => ({ x: p.x, z: p.z, s: sgn(p.z) })), EDGE['module-edge'].r, 'black', xc);
  // Shield can.
  const sx0 = a + ant, sx1 = b - 0.5, sw = sx1 - sx0, sd = d - 2.7, sh = 1.9, sxc = (sx0 + sx1) / 2;
  bag.add(mats.steel, 'body', rbox(sw, sh, sd, 0.18, sxc, top + sh / 2, 0, 2));
  bag.add(mats.tin, 'body', box(sw + 0.24, 0.12, sd + 0.24, sxc, top + 0.06, 0));
  const txt = type.marking?.text ?? type.short;
  decal(bag, sw - 0.6, sd - 0.6, (g, W, H) => {
    g.fillStyle = 'rgba(24,26,30,.86)';
    const u = Math.min(H / 6.5, W / 8);
    text(g, txt, W / 2, H * 0.27, u * 1.5, W * 0.8, 700);
    text(g, '2.4 GHz radio', W / 2, H * 0.5, u * 0.7, W * 0.85, 500);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if ((i * 7 + j * 5 + i * j * 3) % 4 < 2) g.fillRect(W * 0.72 + i * u * 0.18, H * 0.64 + j * u * 0.18, u * 0.18, u * 0.18);
    text(g, 'SN 0042', W * 0.36, H * 0.78, u * 0.7, W * 0.5, 500);
    g.beginPath(); g.arc(u * 0.55, H - u * 0.55, u * 0.32, 0, 7); g.fill();
  }, (g) => g.translate(sxc, top + sh + 0.004, 0), { px: 48 });
  // Antenna: a folded copper track on the bare end of the board.
  const tr = mats.gold, n = 5, za = d / 2 - 0.8, xa = a + 0.4, xb = a + ant - 0.45, tw = 0.42, ht = 0.03;
  const step = (2 * za) / n;
  for (let i = 0; i <= n; i++) bag.add(tr, 'lead', box(xb - xa, ht, tw, (xa + xb) / 2, top + ht / 2, -za + i * step));
  for (let i = 0; i < n; i++) bag.add(tr, 'lead', box(tw, ht, step + tw, i % 2 ? xa + tw / 2 : xb - tw / 2, top + ht / 2, -za + (i + 0.5) * step));
  // Pin 1 mark on the module board.
  bag.add(mats.silk, 'body', can(0.3, 0.02, 0, lp[0].x - 0.95, top, lp[0].z - sgn(lp[0].z) * 0.45, 16));
}

export function breakout4(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const n = lp.length, d = 10.6, { T, r } = EDGE['breakout-4'];
  const zE = lp[0].z + lp[0].h * EDGE_AT, w = Math.abs(lp[n - 1].x - lp[0].x) + 4.4; // board edge at the middle of the pads, body toward -z
  const zc = zE - d / 2;
  const ppg = /ppg|pulse|heart|max30/i.test(`${type.props?.model} ${type.marking?.text}`);
  const top = castellated(c, w, d, zc, T, lp.map((p) => ({ x: p.x, z: p.z, s: 1 })), r, ppg ? 'purple' : 'blue');
  const names = type.props?.pinNames ?? [];
  decal(bag, w - 0.4, d - 0.4, (g, W, H) => {
    g.fillStyle = '#f0f2ee'; g.strokeStyle = '#f0f2ee'; g.lineWidth = 0.14;
    lp.forEach((p, i) => { if (names[i]) text(g, names[i], W / 2 + p.x, H - 1.95, 0.85, 2.2, 600); });
    text(g, type.marking?.text ?? type.short, W / 2, 1.0, 1.0, W * 0.55, 700);
    // Square mark at pin 1.
    g.strokeRect(W / 2 + lp[0].x - 1.2, H - 2.65, 2.4, 1.35);
  }, (g) => g.translate(0, top + 0.004, zc));
  // Two mounting holes, drawn as plated rings with a dark centre.
  for (const s of [-1, 1]) {
    bag.add(mats.gold, 'lead', at(lathe([[0.8, 0], [1.25, 0], [1.25, 0.03], [0.8, 0.03]], 24), s * (w / 2 - 1.6), top, zE - d + 1.7));
    bag.add(mats.plastic(0x0c0c0e, 0.1), 'body', can(0.8, 0.012, 0, s * (w / 2 - 1.6), top, zE - d + 1.7, 20));
  }
  const zs = zE - d / 2 - 0.9;
  const small = (x: number, z: number, cap: boolean) => {
    bag.add(cap ? mats.paint(0xa9835a) : mats.plastic(0x16171a, 0.5), 'body', box(0.7, 0.45, 0.8, x, top + 0.23, z));
    bag.add(mats.tin, 'lead', box(0.28, 0.48, 0.82, x - 0.42, top + 0.24, z), box(0.28, 0.48, 0.82, x + 0.42, top + 0.24, z));
  };
  if (ppg) {
    // Optical sensor: white shell with two dark windows. The small window holds the light source.
    const H = 1.55, z = zs, wh = mats.plastic(0xf4f4f1, 0.5), dk = mats.plastic(0x141519, 0.95);
    bag.add(wh, 'body', rbox(6.2, H, 3.6, 0.2, 0, top + H / 2, z));
    bag.add(dk, 'body', rbox(1.7, 0.1, 2.5, 0.04, -1.75, top + H + 0.0, z, 1), rbox(2.7, 0.1, 2.5, 0.04, 1.0, top + H + 0.0, z, 1));
    bag.add(mats.gold, 'glow', box(0.4, 0.03, 0.4, -1.75, top + H + 0.06, z - 0.5), box(0.4, 0.03, 0.4, -1.75, top + H + 0.06, z + 0.5));
    bag.add(mats.plastic(0x3a3f55, 0.95), 'body', box(1.25, 0.03, 1.25, 1.0, top + H + 0.06, z));
    bag.light = { hex: 0x3cff66, x: -1.75, y: top + H + 0.25, z, size: 9 };
  } else {
    // Temperature sensor: square metal lid with a vent hole.
    const H = 1.0;
    bag.add(mats.gold, 'lead', box(3.2, 0.2, 3.2, 0, top + 0.1, zs));
    bag.add(mats.steel, 'body', rbox(3, H, 3, 0.12, 0, top + H / 2 + 0.1, zs));
    bag.add(mats.plastic(0x08080a, 0.1), 'body', can(0.28, 0.02, 0, 0.75, top + H + 0.095, zs - 0.75, 16));
    decal(bag, 2, 1, (g, W, h) => { g.fillStyle = '#2a2c30'; text(g, 'T7 41', W / 2, h / 2, 0.6, W * 0.9, 500); }, (g) => g.translate(-0.2, top + H + 0.105, zs + 0.5), { px: 100 });
  }
  small(-w / 2 + 1.7, zs, false); small(-w / 2 + 1.7, zs + 1.6, false); small(w / 2 - 1.7, zs, true); small(w / 2 - 1.7, zs + 1.6, true);
}
