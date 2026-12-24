/** Models of the through-hole packages. Every builder draws in the part frame (see common.ts). */
import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Matrix4, MeshStandardMaterial, Path, Shape, TubeGeometry, Vector2, Vector3 } from 'three';
import { BAND, COLORS, GLOW, OUT, cathode, pinLead, positive, wireLead, type Ctx } from './common';
import { LEAD, SNAP_9V, isGlassDiode } from './leads';
import { at, bend, box, can, canvasTex, circleHole, decal, lathe, rbox, rectShape, slab, sweep, text, type P3 } from './geo';

const X = new Matrix4().makeRotationZ(-Math.PI / 2); // turns the Y axis to the X axis
const alongX = (g: BufferGeometry) => g.applyMatrix4(X);

// ------------------------------------------------------------------- axial

export function axial(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const diode = type.kind === 'diode';
  const glass = diode && isGlassDiode((type.marking?.text ?? '') + type.id);
  const L = diode ? (glass ? 3.9 : 5.1) : 6.3;
  const R = diode ? (glass ? 0.95 : 1.33) : 1.18;
  const y = R + 0.12;
  // Leads: straight out of the body, one bend, down through the hole.
  for (let i = 0; i < 2; i++) {
    const p = lp[i], s = Math.sign(p.x) || (i ? 1 : -1);
    wireLead(c, i, bend([[s * (L / 2 - 0.3), y, 0], [p.x, y, 0], [p.x, -0.6, 0]], 0.9), diode && !glass ? LEAD.powerDiode : LEAD.resistor);
  }
  const mk = (pts: [number, number][], seg = 24) => at(alongX(lathe(pts, seg)), 0, y, 0);
  const ring = (x: number, w: number, r: number) =>
    mk([[r - 0.1, x - w / 2], [r + 0.012, x - w / 2], [r + 0.012, x + w / 2], [r - 0.1, x + w / 2]]);

  if (diode) {
    const kSign = Math.sign(lp[cathode(type) - 1].x) || -1;
    const h = L / 2;
    if (glass) {
      bag.add(mats.lens(0xe0702a), 'body', mk([[0, -h], [R * 0.7, -h], [R, -h + 0.35], [R, h - 0.35], [R * 0.7, h], [0, h]]));
      bag.add(mats.tin, 'lead', mk([[0, -h + 0.4], [0.5, -h + 0.4], [0.5, -0.25], [0, -0.25]], 12), mk([[0, 0.25], [0.5, 0.25], [0.5, h - 0.4], [0, h - 0.4]], 12));
      bag.add(mats.plastic(0x15151a, 0.4), 'body', ring(kSign * (h - 0.8), 0.55, R));
    } else {
      bag.add(mats.epoxy, 'body', mk([[0, -h], [R - 0.12, -h], [R, -h + 0.12], [R, h - 0.12], [R - 0.12, h], [0, h]]));
      bag.add(mats.plastic(0xd4d6d8, 0.45), 'body', ring(kSign * (h - 0.75), 0.85, R));
      const s = type.marking?.text ?? '';
      if (s) curved(c, s, 3, 1.5, R + 0.015, y, -kSign * 0.45);
    }
    return;
  }

  // Resistor: two round end caps with a thinner middle, coated in beige (carbon film) or blue (metal film, 5 bands).
  const bands = type.marking?.bands ?? [];
  const r1 = R, r0 = R * 0.83;
  const prof: [number, number][] = [[0, -3.15], [0.45, -3.13], [0.85, -2.98], [r1 - 0.06, -2.65], [r1, -2.3], [r1 - 0.05, -1.85], [r0 + 0.04, -1.45], [r0, -1.1]];
  const full = [...prof, ...prof.slice().reverse().map(([r, v]) => [r, -v] as [number, number])];
  bag.add(bands.length >= 5 ? mats.plastic(0x4d9cc4, 0.55) : mats.plastic(0xd9b98a, 0.5), 'body', mk(full));
  const rAt = (x: number) => {
    const a = Math.abs(x);
    for (let i = 0; i < prof.length - 1; i++) {
      const [ra, xa] = prof[i], [rb, xb] = prof[i + 1];
      if (a <= -xa && a >= -xb) return ra + ((rb - ra) * (a + xa)) / (xa - xb);
    }
    return r0;
  };
  const xs = bands.length >= 5 ? [-2.3, -1.15, -0.45, 0.25, 2.3] : [-2.3, -1.0, -0.15, 2.3];
  bands.slice(0, 5).forEach((b, i) => {
    const w = 0.48, x = xs[i] ?? 1.2;
    const ra = rAt(x - w / 2), rb = rAt(x + w / 2), rm = rAt(x);
    const metal = b === 'gold' || b === 'silver';
    const mat = metal ? mats.paint(BAND[b]) : mats.plastic(BAND[b] ?? 0x333333, 0.45);
    bag.add(mat, 'body', mk([[ra - 0.1, x - w / 2], [ra + 0.018, x - w / 2], [rm + 0.018, x], [rb + 0.018, x + w / 2], [rb - 0.1, x + w / 2]]));
  });
}

/** Text printed on the upper front of a cylinder that lies along X. */
function curved(c: Ctx, s: string, w: number, arc: number, r: number, y: number, x: number): void {
  const map = canvasTex(w, arc, 90, (g) => { g.fillStyle = '#d8dadc'; text(g, s, w / 2, arc / 2, 0.8, w - 0.1); });
  const mat = new MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const seg = 8, a0 = 0.5, da = arc / r;
  const g = new BufferGeometry(), P: P3[] = [], N: P3[] = [], U: [number, number][] = [], I: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + da * (i / seg - 0.5); // angle from vertical toward +z
    for (const e of [-1, 1]) { P.push([x + (e * w) / 2, y + Math.cos(a) * r, Math.sin(a) * r]); N.push([0, Math.cos(a), Math.sin(a)]); U.push([(e + 1) / 2, 1 - i / seg]); }
    if (i < seg) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  g.setAttribute('position', new Float32BufferAttribute(P.flat(), 3));
  g.setAttribute('normal', new Float32BufferAttribute(N.flat(), 3));
  g.setAttribute('uv', new Float32BufferAttribute(U.flat(), 2));
  g.setIndex(I);
  c.bag.own.push(map, mat);
  c.bag.add(mat, 'body', g);
}

// --------------------------------------------------------------------- led

/** The positive lead of a new LED or electrolytic capacitor is this much longer than the other lead. */
const LONG_LEAD = 2.4;
/** The end of the long lead of a preview is just above the board. */
const raised = (c: Ctx) => c.T + OUT.long + LONG_LEAD + 0.15;

export function led5(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const name = type.props?.color ?? 'red';
  const lens = mats.lens(COLORS[name]);
  const k = cathode(type) - 1, a = 1 - k;
  const ks = Math.sign(lp[k].x) || -1;
  const y = 1.6; // the lens sits a little above the board, on its lead stops
  const R = 2.35;
  // Flange with the flat side at the cathode. It is a little wider than on a real LED, so that the flat side shows from above.
  const cut = 2.5, Rf = 3.1, th = Math.acos(cut / Rf);
  const f = new Shape();
  f.absarc(0, 0, Rf, th, Math.PI * 2 - th, false);
  f.closePath();
  const fl = slab(f, 1, 0, 0.08, 20);
  if (ks < 0) fl.rotateY(Math.PI);
  bag.add(lens, 'lens', at(fl, 0, y, 0));
  // Dark line on the flat side. It covers the face and the upper edge of the rim, so it shows from the front and from above.
  const chord = 2 * Math.sqrt(Rf * Rf - cut * cut);
  bag.add(mats.plastic(0x101114, 0.25), 'body', box(0.42, 1.12, chord - 0.1, ks * (cut + 0.05), y + 0.5, 0));
  const dome: [number, number][] = [[R, 1], [R, 6.1]];
  for (let i = 1; i <= 8; i++) { const t = (i / 8) * Math.PI / 2; dome.push([R * Math.cos(t), 6.1 + R * Math.sin(t)]); }
  bag.add(lens, 'lens', at(lathe(dome, 32), 0, y, 0));
  // Lead frame inside the lens: the large cup is the cathode, the thin post is the anode.
  bag.add(mats.tin, 'lead',
    plate([[ks * 1.55, 1.2], [ks * 0.95, 1.2], [ks * 0.95, 2.7], [ks * -0.45, 3.9], [ks * -0.45, 4.6], [ks * 1.1, 4.6], [ks * 1.55, 3.6]], 0.5, y),
    plate([[-ks * 1.5, 1.2], [-ks * 0.95, 1.2], [-ks * 0.95, 3.9], [-ks * 0.72, 4.6], [-ks * 1.5, 4.6]], 0.5, y),
  );
  bag.add(mats.ceramic, 'glow', box(0.55, 0.25, 0.4, ks * 0.25, y + 4.72, 0));
  for (const i of [k, a]) {
    const p = lp[i], x = Math.sign(p.x) * 1.27;
    wireSquare(c, i, [[x, y + 0.4, 0], [x, y - 0.4, 0], [p.x, 0.5, 0], [p.x, -0.6, 0]], i === a ? LONG_LEAD : 0);
    if (Math.abs(p.x - x) < 0.3) bag.add(mats.tin, 'lead', box(0.95, 0.35, 0.45, p.x, y - 0.75, 0)); // lead stop
  }
  bag.light = { hex: GLOW[name], x: 0, y: y + 4.9, z: 0, size: 26 };
  bag.raise = raised(c);
}

/** Plate in the XY plane, d mm thick, centred on z = 0. */
function plate(pts: [number, number][], d: number, y0 = 0): BufferGeometry {
  const s = new Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y + y0) : s.moveTo(x, y + y0)));
  const g = slab(s, d, -d / 2, 0, 6);
  return g.rotateX(-Math.PI / 2);
}

function wireSquare(c: Ctx, pin: number, path: P3[], extra: number): void {
  const p = c.lp[pin], { w } = LEAD.led;
  const y1 = -c.T - OUT.cut, y2 = -c.T - OUT.long - extra;
  c.bag.add(c.mats.tin, 'lead', sweep([...path, [p.x, y1, p.z]], [0, 0, 1], { w, t: w }));
  c.bag.tail(pin, c.mats.tin, box(w, y1 - y2, w, p.x, (y1 + y2) / 2, p.z));
}

// -------------------------------------------------------------- capacitors

export function radialCap(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const F = type.value ?? 10e-6;
  const [D, H] = F >= 400e-6 ? [8, 12] : F >= 90e-6 ? [6.3, 11] : [5, 11];
  const R = D / 2, y = 0.25;
  const neg = 2 - positive(type); // index of the negative pin
  const ns = Math.sign(lp[neg].x) || 1;
  const blue = type.props?.color === 'blue';
  const base = blue ? '#17357e' : type.props?.color === 'black' ? '#1b1b1f' : '#1d2a4e';
  // Sleeve: printed plastic that wraps the can, with the stripe on the negative side.
  const W = Math.PI * D;
  const parts = (type.marking?.text ?? type.short).split(/\s+/);
  const map = canvasTex(W, H, 56, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // The stripe is wide enough to show from the front whichever way round the part is.
    const sx = w * (ns > 0 ? 0.75 : 0.25), sw = D * 0.8;
    g.fillStyle = '#d5d9de'; g.fillRect(sx - sw / 2, 0, sw, h);
    g.fillStyle = base;
    for (let i = 0; i < 4; i++) g.fillRect(sx - sw * 0.36, 1.35 + i * ((h - 2.3) / 3.2), sw * 0.72, 0.55);
    g.fillStyle = '#e9e4cf';
    for (const x of [0, w / 2, w]) {
      parts.slice(0, 3).forEach((s, i) => text(g, s.replace(/^(\d+)u/i, '$1µ'), x, h * 0.34 + i * D * 0.36, D * (i ? 0.2 : 0.25), D * 0.7, 700));
    }
  });
  const sleeve = new MeshStandardMaterial({ map, roughness: 0.38 });
  bag.own.push(map, sleeve);
  const roll = (H2: number) => {
    const g = new CylinderGeometry(R, R, H2, 36, 1, true);
    g.rotateY(Math.PI); // the middle of the texture faces +z
    return g;
  };
  bag.add(sleeve, 'body', at(roll(H - 0.9), 0, y + 0.45 + (H - 0.9) / 2, 0));
  const skin = mats.plastic(blue ? 0x17357e : 0x1d2a4e, 0.55);
  // Rolled edges of the sleeve, the rubber plug, and the bare aluminium top with its pressure-relief cross.
  bag.add(skin, 'body',
    at(lathe([[R - 0.7, 0.1], [R - 0.35, 0], [R, 0.45]], 36), 0, y, 0),
    at(lathe([[R, H - 0.45], [R - 0.14, H - 0.12], [R - 0.45, H], [R - 0.62, H - 0.06]], 36), 0, y, 0));
  bag.add(mats.rubber, 'body', can(R - 0.5, 0.4, 0, 0, y + 0.05, 0, 24));
  bag.add(mats.steel, 'body', can(R - 0.5, 0.3, 0, 0, y + H - 0.38, 0, 32));
  const g = mats.plastic(0x6d7278, 0.3);
  for (const a of [0.78, -0.78]) bag.add(g, 'body', box(D * 0.6, 0.02, 0.16).rotateY(a).translate(0, y + H - 0.075, 0));
  for (let i = 0; i < 2; i++) {
    const p = lp[i], s = Math.sign(p.x) || 1, x = s * (D >= 8 ? 1.75 : 1);
    wireLead(c, i, bend([[x, y + 0.2, 0], [x, 0.2, 0], [p.x, -0.05, 0], [p.x, -0.7, 0]], 0.15, 2), LEAD.can, i === neg ? 0 : LONG_LEAD);
  }
  bag.raise = raised(c);
}

export function discCap(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const R = 2.9, y = 1.7 + R;
  const body = lathe([[0, -1.05], [1.4, -1.0], [2.2, -0.86], [2.65, -0.55], [R, 0], [2.65, 0.55], [2.2, 0.86], [1.4, 1.0], [0, 1.05]], 36);
  body.rotateX(Math.PI / 2);
  const coat = mats.plastic(0xc98a3c, 0.35);
  bag.add(coat, 'body', at(body, 0, y, 0));
  for (let i = 0; i < 2; i++) {
    const p = lp[i], s = Math.sign(p.x) || 1;
    // The coating runs a short way down each lead.
    bag.add(coat, 'body', at(lathe([[0, 0], [0.32, 0.1], [0.55, 0.9], [0.75, 1.9], [0, 2.2]], 12), s * 1.75, y - 3.05, 0));
    wireLead(c, i, bend([[s * 1.75, y - 2.4, 0], [s * 1.75, y - 3.2, 0], [p.x, 0.75, 0], [p.x, -0.6, 0]], 0.5), LEAD.disc);
  }
  const code = type.marking?.code ?? type.marking?.text ?? '';
  if (code) for (const s of [1, -1]) {
    decal(bag, 3.2, 1.7, (g, w, h) => { g.fillStyle = '#221409'; text(g, code, w / 2, h / 2, 1.15, w * 0.95, 700); },
      (g) => { g.rotateX(Math.PI / 2); g.translate(0, y + 0.1, 1.07); if (s < 0) g.rotateY(Math.PI); });
  }
}

// --------------------------------------------------------------------- dip

export function dip(c: Ctx): void {
  const { bag, type, mats, lp, y0 } = c;
  const n = lp.length, half = n / 2;
  const L = half * 2.54 - 0.5, row = Math.abs(lp[0].z - lp[n - 1].z) || 7.62;
  const W = 6.35, H = 3.3, y = y0 + (c.plug ? 0.25 : 0.5);
  // Body: two halves with a small draft angle, and a half-round notch at the pin 1 end.
  const top = rectShape(L, W, 0.12), notch = 0.85;
  const s = new Shape();
  s.moveTo(-L / 2, -W / 2).lineTo(L / 2, -W / 2).lineTo(L / 2, W / 2).lineTo(-L / 2, W / 2).lineTo(-L / 2, notch);
  s.absarc(-L / 2, 0, notch, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(-L / 2, -W / 2);
  const lift = 0.7;
  const taper = (g: BufferGeometry, y1: number, y2: number, k: number) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, (p.getY(i) - y1) / (y2 - y1)));
      p.setZ(i, p.getZ(i) * (1 - k * t));
      if (Math.abs(p.getX(i)) > L / 2 - 0.2) p.setX(i, p.getX(i) * (1 - k * 0.6 * t));
    }
    g.computeVertexNormals();
    return g;
  };
  bag.add(mats.epoxy, 'body',
    taper(slab(top, H / 2, y), y + H / 2, y, 0.05),
    taper(slab(top, H / 2 - lift, y + H / 2), y + H / 2, y + H, 0.07),
    taper(slab(s, lift, y + H - lift, 0, 10), y + H / 2, y + H, 0.07));
  // Pins: wide shoulder, then a narrow tip.
  const yP = y + H / 2;
  for (let i = 0; i < n; i++) {
    const p = lp[i], sz = Math.sign(p.z) || 1, z = p.z || (sz * row) / 2;
    const end = c.plug ? y0 - 1.5 : -0.7;
    bag.add(mats.tin, 'lead', sweep(bend([[p.x, yP, sz * (W / 2 - 0.3)], [p.x, yP, z], [p.x, y + 0.1, z]], 0.3, 2), [1, 0, 0], { w: 1.45, t: 0.26 }));
    if (c.plug) bag.add(mats.tin, 'lead', box(0.48, y + 0.1 - end, 0.26, p.x, (y + 0.1 + end) / 2, z));
    else pinLead(c, i, y + 0.12, LEAD.dip);
  }
  // Marking: read with the notch on the left; pin 1 dot at the lower left.
  const dw = L - 0.6, dh = 5;
  decal(bag, dw, dh, (g, w, h) => {
    g.fillStyle = '#c9cbc8';
    const t = type.marking?.text ?? type.short;
    text(g, t, w / 2 + 0.5, h * 0.4, 1.25, w * 0.72, 500);
    text(g, 'CN 2430', w / 2 + 0.5, h * 0.72, 0.8, w * 0.6, 400);
    g.beginPath(); g.arc(0.75, h - 0.85, 0.42, 0, 7); g.fill();
  }, (g) => g.translate(0, y + H + 0.004, 0));
}

export const SOCKET_H = 4.2;

export function dipSocket(c: Ctx): void {
  const { bag, mats, lp } = c;
  const n = lp.length, half = n / 2, L = half * 2.54, row = Math.abs(lp[0].z - lp[n - 1].z) || 7.62;
  const W = row + 2.5, H = SOCKET_H, y = 0.35;
  const black = mats.plastic(0x1d1e20, 0.35);
  // Frame with an open middle and a notch at the pin 1 end.
  const s = new Shape(), r = 1.0;
  s.moveTo(-L / 2, -W / 2).lineTo(L / 2, -W / 2).lineTo(L / 2, W / 2).lineTo(-L / 2, W / 2).lineTo(-L / 2, r);
  s.absarc(-L / 2, 0, r, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(-L / 2, -W / 2);
  const hole = (w: number, d: number, x: number, z: number) => new Path(rectShape(w, d).getPoints(1).map((p) => new Vector2(p.x + x, p.y + z)));
  const slots = new Shape(s.getPoints(8));
  s.holes.push(hole(L - 3.6, row - 2.9, 0.6, 0));
  slots.holes.push(hole(L - 3.6, row - 2.9, 0.6, 0), ...lp.map((p) => hole(1.5, 0.75, p.x, p.z)));
  bag.add(black, 'body', slab(s, H - 1.2, y, 0, 8), slab(slots, 1.2 - y, y + H - 1.2, 0, 8));
  lp.forEach((p, i) => {
    // Two spring contacts inside each slot.
    for (const e of [-1, 1]) bag.add(mats.tin, 'lead', sweep([[p.x, y + H - 1.15, p.z + e * 0.12], [p.x, H - 0.05, p.z + e * 0.33]], [1, 0, 0], { w: 1.2, t: 0.1 }));
    pinLead(c, i, y + 0.3, LEAD.socket);
  });
}

// ------------------------------------------------------------------ header

export function header(c: Ctx): void {
  const { bag, mats, lp, type } = c;
  const black = mats.plastic(type.props?.color ? COLORS[type.props.color] : 0x1b1c1e, 0.4);
  // One outline for the whole strip, with a notch between two pins. Separate cells would have walls inside the strip. A wall
  // that the camera sees exactly edge-on gets a wrong depth, and then it shows as a thin line through the board.
  const k = 0.55, a = 1.27, row = [...lp].sort((p, q) => p.x - q.x), s = new Shape(), side = (z: number, list: typeof row) => list.forEach((p, i) => {
    const d = z < 0 ? a : -a;
    if (i === 0 && z < 0) s.moveTo(p.x - d, z + k); else s.lineTo(p.x - d, z - Math.sign(z) * k);
    s.lineTo(p.x - d + Math.sign(d) * k, z).lineTo(p.x + d - Math.sign(d) * k, z);
    if (i === list.length - 1) s.lineTo(p.x + d, z - Math.sign(z) * k);
  });
  side(-a, row); side(a, row.slice().reverse()); s.closePath();
  bag.add(black, 'body', at(slab(s, 2.54, 0.05, 0.08), 0, 0, lp[0].z));
  lp.forEach((p, i) => {
    const { w } = LEAD.header, h = 8.6;
    bag.add(mats.gold, 'lead', at(box(w, h - 0.5 + 0.1, w), p.x, (h - 0.5) / 2, p.z), at(new CylinderGeometry(0.2, w / Math.SQRT2, 0.5, 4, 1).rotateY(Math.PI / 4), p.x, h - 0.25, p.z));
    pinLead(c, i, 0.1, LEAD.header, mats.gold);
  });
}

// ------------------------------------------------------------- transistors

export function to92(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const y = 4.2, H = 4.7, R = 2.35, flat = 1.35;
  const th = Math.acos(flat / R), s = new Shape();
  // Shape y is board z; the flat face looks toward +z.
  s.absarc(0, 0, R, Math.PI / 2 + th, Math.PI * 2.5 - th, false);
  s.closePath();
  bag.add(mats.epoxy, 'body', slab(s, H, y, 0.1, 24));
  lp.forEach((p, i) => {
    const x0 = (i - 1) * 1.27;
    wireSquare(c, i, bend([[x0, y + 0.2, 0], [x0, y - 0.6, 0], [p.x, 1.6, 0], [p.x, -0.6, 0]], 0.35, 2), 0);
  });
  const lines = (type.marking?.text ?? type.short).split(/\s+/);
  decal(bag, 3.3, 3.6, (g, w) => {
    g.fillStyle = '#cfd1cd';
    lines.slice(0, 3).forEach((l, i) => text(g, l, w / 2, 1 + i * 1.15, 0.85, w * 0.92, 500));
  }, (g) => g.rotateX(Math.PI / 2).translate(0, y + H / 2, flat + 0.01));
}

export function to220(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const y = 4.2, W = 10.1, H = 9.0, tabH = 6.4, zb = -2.9;
  // Body: moulded block whose front edges slope. Tab: metal plate at the back with a screw hole.
  const body = rbox(W, H, 3.3, 0.35, 0, y + H / 2, zb + 1.3 + 1.6, 2);
  bag.add(mats.epoxy, 'body', body);
  const s = new Shape(), t = tabH + H - 0.4, k = 1;
  s.moveTo(-W / 2 + 0.1, 0.4).lineTo(W / 2 - 0.1, 0.4).lineTo(W / 2 - 0.1, H + 1.5).lineTo(W / 2 - 0.6, H + 2).lineTo(W / 2 - 0.6, t - k + 0.4).lineTo(W / 2 - 0.6 - k, t + 0.4)
    .lineTo(-W / 2 + 0.6 + k, t + 0.4).lineTo(-W / 2 + 0.6, t - k + 0.4).lineTo(-W / 2 + 0.6, H + 2).lineTo(-W / 2 + 0.1, H + 1.5).closePath();
  s.holes.push(circleHole(0, H + 3.4, 1.85));
  const tab = slab(s, 1.3, 0, 0.08, 14).rotateX(-Math.PI / 2); // plate in XY
  // rotateX(-90°) maps the slab's y (thickness) to -z and its z to +y.
  bag.add(mats.tin, 'lead', at(tab, 0, y, zb + 1.3));
  // Ejector dimple and the seam where the tab enters the plastic.
  const dim = mats.plastic(0x0d0d0f, 0.2);
  bag.add(dim, 'body', can(0.75, 0.02, 0, 0, 0, 0, 20).rotateX(Math.PI / 2).translate(-3.2, y + H - 1.6, zb + 4.55));
  lp.forEach((p, i) => {
    const x0 = (i - 1) * 2.54;
    bag.add(mats.tin, 'lead', sweep([[x0, y + 0.3, 0], [x0, 1.2, 0]], [1, 0, 0], { w: 1.3, t: 0.5 }));
    wireSquareW(c, i, [[x0, 1.3, 0], [p.x, 0.6, 0], [p.x, -0.4, 0]]);
  });
  const lines = (type.marking?.text ?? type.short).split(/\s+/);
  decal(bag, 8.4, 5, (g, w) => {
    g.fillStyle = '#d2d4d0';
    lines.slice(0, 2).forEach((l, i) => text(g, l, w / 2, 1.3 + i * 1.8, 1.35, w * 0.95, 500));
    if (lines.length < 2) text(g, 'P430K', w / 2, 3.2, 1.0, w * 0.6, 400);
  }, (g) => g.rotateX(Math.PI / 2).translate(0, y + H / 2 - 0.7, zb + 4.56));
}
function wireSquareW(c: Ctx, pin: number, path: P3[]): void {
  const p = c.lp[pin], { w, d } = LEAD.to220, y1 = -c.T - OUT.cut, y2 = -c.T - OUT.long;
  c.bag.add(c.mats.tin, 'lead', sweep([...path, [p.x, y1, p.z]], [0, 0, 1], { w: d, t: w }));
  c.bag.tail(pin, c.mats.tin, box(w, y1 - y2, d, p.x, (y1 + y2) / 2, p.z));
}

// ---------------------------------------------------------- holder, switch

/** Height above the board at which a CR2032 cell rests in the holder (bottom face of the cell). */
export const COIN_SEAT_Y = 1.4;

export function coinHolder(c: Ctx): void {
  const { bag, type, mats, lp } = c;
  const ps = Math.sign(lp[positive(type) - 1].x) || 1;
  const pitch = Math.abs(lp[1].x - lp[0].x);
  const R0 = 10.35, H = 4.6, R1 = Math.min(11.6, pitch / 2 + 1.2);
  const black = mats.plastic(0x1f2023, 0.35);
  // Cup with a low front so that the cell can be pushed out, and square shoulders at the two pins.
  const base = new Shape();
  base.absarc(0, 0, R1, 0, Math.PI * 2, false);
  bag.add(black, 'body', slab(base, 1.0, 0.1, 0, 30));
  const g0 = 0.62; // half angle of each opening
  const arc = (from: number, to: number) => {
    const s = new Shape();
    s.absarc(0, 0, R1, from, to, false);
    s.absarc(0, 0, R0, to, from, true);
    s.closePath();
    return s;
  };
  bag.add(black, 'body',
    slab(arc(Math.PI / 2 + g0, Math.PI * 1.5 - g0), H, 0.1, 0, 14),
    slab(arc(-Math.PI / 2 + g0, Math.PI / 2 - g0), H, 0.1, 0, 14),
    slab(arc(-Math.PI / 2 - g0, -Math.PI / 2 + g0), 2.2, 0.1, 0, 10));
  for (const s of [-1, 1]) bag.add(black, 'body', rbox(2.4, H, 7.5, 0.25, s * (R1 - 0.55), 0.1 + H / 2, 0, 1));
  // Positive contact: a clip that presses on the edge and top of the cell. Negative contact: a spring on the floor.
  bag.add(mats.tin, 'lead',
    sweep(bend([[ps * (R1 + 0.2), 0.9, 0], [ps * (R1 + 0.2), H + 0.55, 0], [ps * (R0 - 0.3), H + 0.55, 0], [ps * (R0 - 3.1), H - 0.15, 0], [ps * (R0 - 4), H + 0.35, 0]], 0.4, 3), [0, 0, 1], { w: 4.4, t: 0.25 }),
    sweep(bend([[-ps * (R1 + 0.2), 0.9, 0], [-ps * (R1 + 0.2), H + 0.3, 0], [-ps * (R1 - 1.2), H + 0.3, 0]], 0.3, 2), [0, 0, 1], { w: 3, t: 0.25 }),
    sweep(bend([[-ps * (R0 - 0.2), 1.15, 0], [-ps * 3.5, 1.15, 0], [ps * 1.2, 2.15, 0], [ps * 3.2, 1.3, 0]], 1, 4), [0, 0, 1], { w: 3.4, t: 0.22 }));
  for (let i = 0; i < 2; i++) pinLead(c, i, 1.2, LEAD.coin);
  // Moulded polarity signs, picked out in white.
  for (const [s, ch] of [[ps, '+'], [-ps, '−']] as const) {
    decal(bag, 2, 2, (g, w, h) => { g.fillStyle = '#eceff2'; text(g, ch, w / 2, h / 2, 1.9, w, 700); }, (g) => g.translate(s * (R1 - 0.62), H + 0.11, 2.75));
  }
  decal(bag, 9, 2.2, (g, w, h) => { g.fillStyle = '#9b9fa6'; text(g, 'CR2032', w / 2, h / 2, 1.5, w, 600); }, (g) => g.translate(0, 1.115, 6));
}

export function slideSwitch(c: Ctx): void {
  const { bag, mats, lp } = c;
  const W = 8.6, D = 4.4, H = 3.7, y = 0.45;
  // Folded metal can over a black plastic base, with a slot for the slider.
  const s = rectShape(W, D, 0.25);
  const slot = rectShape(6.4, 1.9, 0.15);
  s.holes.push(slot);
  bag.add(mats.tin, 'body', slab(s, 0.3, y + H - 0.3), box(W, H - 0.3, 0.3, 0, y + (H - 0.3) / 2, D / 2 - 0.15), box(W, H - 0.3, 0.3, 0, y + (H - 0.3) / 2, -D / 2 + 0.15),
    box(0.3, H - 0.3, D, W / 2 - 0.15, y + (H - 0.3) / 2, 0), box(0.3, H - 0.3, D, -W / 2 + 0.15, y + (H - 0.3) / 2, 0));
  const black = mats.plastic(0x18191b, 0.4);
  bag.add(black, 'body', box(W - 0.5, 0.9, D - 0.5, 0, 0.5, 0), box(6.8, 1, 2.4, 0, y + H - 1.2, 0));
  // Slider with grip ridges, in the middle of its travel. buildPart() moves it to one end. It is light and narrow, and it moves
  // far, so that the two positions are clearly different in the view of the whole board.
  const cap = mats.plastic(0xf4f1e6, 0.45);
  bag.slide = Math.sign(lp[0].x) * 2.05 || -2.05;
  bag.add(cap, 'slider', rbox(2.1, 4, 1.7, 0.18, 0, y + H + 1.1, 0));
  bag.add(black, 'slider', ...[-0.6, 0, 0.6].map((d) => box(0.26, 0.2, 1.7, d, y + H + 3.15, 0)));
  lp.forEach((_, i) => pinLead(c, i, y + 0.3, LEAD.slide));
}

// -------------------------------------------------------- terminal, wires

export function terminal2(c: Ctx): void {
  const { bag, mats, lp, type } = c;
  const n = lp.length, W = n * 5.08, D = 7.8, H = 10;
  const col = type.props?.color ?? 'green';
  const body = mats.plastic(col === 'green' ? 0x23804a : COLORS[col], 0.45);
  const dark = mats.plastic(0x101411, 0.1);
  // Side profile (x of the shape = z, y = height), extruded across the width: sloped front at the top.
  const s = new Shape();
  s.moveTo(-D / 2, 0.15).lineTo(D / 2, 0.15).lineTo(D / 2, 6.6).lineTo(2.7, H).lineTo(-2.7, H).lineTo(-D / 2, 8.4).closePath();
  const g = slab(s, W, -W / 2, 0.12); // spans x' = z, y' = -W/2..W/2, z' = height
  // Turn the slab: its x -> z, its y -> x, its z -> y.
  g.applyMatrix4(new Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  bag.add(body, 'body', g);
  lp.forEach((p, i) => {
    // Screw in a round recess.
    bag.add(dark, 'body', can(2.02, 0.03, 0, p.x, H - 0.01, 0, 24));
    bag.add(mats.steel, 'lead', can(1.75, 0.3, 0.12, p.x, H - 0.02, 0, 24));
    bag.add(dark, 'body', box(3.0, 0.03, 0.55).rotateY(0.5 + i * 0.7).translate(p.x, H + 0.28, 0));
    // Wire entry in the front face, with the metal cage and its clamp plate inside.
    const z = D / 2;
    bag.add(dark, 'body', box(3.5, 3.9, 0.03, p.x, 3.2, z + 0.005));
    bag.add(mats.steel, 'lead', box(3.0, 0.45, 0.12, p.x, 1.75, z), box(0.4, 3.0, 0.12, p.x - 1.3, 3.1, z), box(0.4, 3.0, 0.12, p.x + 1.3, 3.1, z), box(3.0, 0.7, 0.12, p.x, 4.45, z));
    pinLead(c, i, 0.4, LEAD.terminal);
  });
  for (let i = 1; i < n; i++) bag.add(dark, 'body', box(0.14, 6.3, 0.02, -W / 2 + i * 5.08, 3.4, D / 2 + 0.005), box(0.14, 0.02, 5.3, -W / 2 + i * 5.08, H + 0.005, 0));
}

export function wirePair(c: Ctx): void {
  const { bag, mats, lp, type } = c;
  const red = mats.plastic(0xcf1f1c, 0.5), blk = mats.plastic(0x1a1b1d, 0.5);
  const pos = positive(type) - 1, W = SNAP_9V, z0 = lp[0].z;
  for (let i = 0; i < 2; i++) {
    const p = lp[i], o = (Math.sign(p.x) || 1) * 0.75;
    // Bare strands go through the hole. The insulation starts just above the board. The pair goes over the edge of the
    // board beside the clamp of the holder, and down to the end of the snap, one wire above the other.
    wireLead(c, i, [[p.x, 1.6, z0]], LEAD.wire);
    const pts: P3[] = [[p.x, 0.9, z0], [p.x, 2.6, z0], [p.x * 0.9 + 1, 4.9, z0 + 1.7], [5.6 + o, 5.6, z0 + 4.6 - o * 0.6], [9.8 + o * 0.6, 3.6, z0 + 8.6 - o * 0.8],
      [W.side - 0.6, W.up + 5.2 - o, z0 + 11.8 - o * 0.3], [W.side, W.up + 1 - o, z0 + W.out - 15.6], [W.side, W.up - o, z0 + W.out - 12]];
    const curve = new CatmullRomCurve3(pts.map((q) => new Vector3(...q)), false, 'centripetal');
    bag.add(i === pos ? red : blk, i === pos ? 'red' : 'black', new TubeGeometry(curve, 56, 0.72, 10, false), can(0.72, 0.02, 0, p.x, 0.88, z0, 10));
  }
  // Snap for a 9 V battery: a soft cap with two press studs, 12.7 mm apart. It is drawn flat with its studs up, then
  // turned so that the studs point along the board edge. The six-sided stud takes the plus contact of the battery.
  const cap = mats.plastic(0x1c1d20, 0.45), F = W.face;
  const turn = new Matrix4().set(0, 1, 0, W.side, 0, 0, 1, W.up, 1, 0, 0, z0 + W.out, 0, 0, 0, 1);
  const put = (g: BufferGeometry) => g.applyMatrix4(turn);
  bag.add(cap, 'body', put(slab(rectShape(25, 13, 5.5), 2 * F, -F, 0.35, 8)), put(rbox(3.4, 2.6, 4.4, 0.5, -12.4, 0, 0)));
  bag.add(mats.tin, 'lead',
    // Male stud, and the wider female stud with its open centre.
    put(at(lathe([[2.9, 0], [2.9, 0.3], [2.35, 0.45], [2.5, 1.7], [2.2, 2.1], [0, 2.1]], 24), -6.35, F, 0)),
    put(at(lathe([[3.6, 0], [3.6, 0.3], [3.05, 0.4], [3.55, 1.9], [3.35, 2.2], [2.75, 2.1], [2.55, 0.5], [0, 0.5]], 6), 6.35, F, 0)));
}
