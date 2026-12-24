/**
 * Component models. buildPart() returns the model of one part, placed on its slot.
 *
 * Copies of the same part share geometry, textures and materials. Each view keeps its own
 * materials only while it needs them: ghost, lit, or scorched.
 */
import {
  AdditiveBlending, Box3, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three';
import type { Material } from 'three';
import type { BoardDef, OutputState, PackageId, PartType, SlotDef } from '../contract';
import type { Mats } from './api';
import { Bag, type Model, type Tag } from './parts/geo';
import type { Ctx } from './parts/common';
import { isStiff } from './parts/leads';
import { buildDamage } from './parts/damage';
import * as tht from './parts/tht';
import * as smd from './parts/smd';

export { COIN_SEAT_Y, SOCKET_H } from './parts/tht';
export { SNAP_9V } from './parts/leads';

export interface PartView {
  /** In the board frame. */
  group: Group;
  /** Turn the part 180 degrees on its pads. */
  setFlipped(flipped: boolean): void;
  /** Translucent preview before placement. An LED or an electrolytic capacitor stands above its place, so that its long lead shows. */
  setGhost(on: boolean): void;
  /** Cut the lead at a pad short, or show it at full length. padIndex is the 1-based PadDef.index. Stiff pins (sockets, headers, terminals) never get shorter. */
  setTrimmed(padIndex: number, trimmed: boolean): void;
  /** Light the part (led, wave), make it blink, show it burnt, or show radio waves (radio). Null switches it off. */
  setOutput(o: OutputState | null): void;
  /** Slide switch only: position of the lever. 1 is toward board pad 1 of the slot, 0 is away from it. It starts at 0. Other parts have no such method. */
  setInput?(value: 0 | 1): void;
  /** World position of the middle of the top of the part. */
  top(): Vector3;
  /** Look of a part that heat or too much current destroyed: a black body with its damage, and soot on the board. */
  setDamaged(on: boolean): void;
  /** Advance the blink and the radio waves. t is in seconds. */
  tick(t: number): void;
  dispose(): void;
}

const BUILD: Record<PackageId, (c: Ctx) => void> = {
  axial: tht.axial, 'led-5mm': tht.led5, 'radial-cap': tht.radialCap, 'disc-cap': tht.discCap, 'dip-8': tht.dip, header: tht.header,
  'to-92': tht.to92, 'to-220': tht.to220, 'coin-holder': tht.coinHolder, 'slide-switch': tht.slideSwitch, 'terminal-2': tht.terminal2,
  'wire-pair': tht.wirePair, '0805': smd.chip0805, 'sot-23': smd.sot23, 'sot-23-5': smd.sot235, 'jst-ph-2': smd.jst,
  'module-edge': smd.moduleEdge, 'breakout-4': smd.breakout4,
};

/** Number of pads in the row that pin 1 starts. */
function firstRow(pkg: PackageId, n: number): number {
  if (pkg === 'dip-8' || pkg === 'module-edge') return n / 2;
  if (pkg === 'sot-23') return 2;
  if (pkg === 'sot-23-5') return 3;
  return n;
}

interface Frame { x: number; z: number; rot: number; lp: Ctx['lp'] }

/**
 * Place the part frame from the real pad positions: the origin is the middle of the pads and
 * local +x runs from pad 1 along its row. Local +z is the front of a one-row part (toward the
 * player at rot 0), as in sim/footprints.ts.
 */
function frameOf(slot: SlotDef, board: BoardDef): Frame {
  const src = slot.mount === 'plug' ? board.slots.find((s) => s.ref === slot.into) ?? slot : slot;
  const pads = src.pads.map((id) => board.pads.find((p) => p.id === id)!).filter(Boolean);
  if (pads.length < 2) throw new Error(`Slot ${slot.ref} has no pads`);
  const xs = pads.map((p) => p.x), zs = pads.map((p) => p.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const a = pads[0], b = pads[firstRow(slot.package, pads.length) - 1];
  let rot = Math.atan2(-(b.z - a.z), b.x - a.x);
  // The battery connector opens toward the back of its footprint; its model is drawn with the opening at +z.
  if (slot.package === 'jst-ph-2') rot += Math.PI;
  const c = Math.cos(rot), s = Math.sin(rot);
  const quarter = Math.abs(s) > 0.7;
  const lp = pads.map((p) => {
    const dx = p.x - cx, dz = p.z - cz;
    return { x: dx * c - dz * s, z: dx * s + dz * c, w: quarter ? p.h : p.w, h: quarter ? p.w : p.h };
  });
  return { x: cx, z: cz, rot, lp };
}

// ------------------------------------------------------------ shared models

interface Shared { model: Model; refs: number }
const shared = new WeakMap<Mats, Map<string, Shared>>();

/**
 * Materials of the parts. A wall that the camera sees almost edge-on covers less than one pixel, and its depth there is
 * not exact. Parts below the board then show as thin dark lines on it. The slope factor moves only such walls back.
 */
const sunk = new WeakMap<Mats, Map<Material, Material>>();
function sink(m: Material): Material { m.polygonOffset = true; m.polygonOffsetFactor = 0.75; m.polygonOffsetUnits = 0; return m; }
function partMat(base: Material, own: { dispose(): void }[], mats: Mats): Material {
  if (base.polygonOffset || own.includes(base)) return base.polygonOffset ? base : sink(base);
  let map = sunk.get(mats);
  if (!map) sunk.set(mats, (map = new Map()));
  let m = map.get(base);
  if (!m) map.set(base, (m = sink(base.clone())));
  return m;
}

function acquire(type: PartType, slot: SlotDef, board: BoardDef, f: Frame, mats: Mats): { model: Model; release(): void } {
  let m = shared.get(mats);
  if (!m) shared.set(mats, (m = new Map()));
  const plug = slot.mount === 'plug';
  const key = JSON.stringify([type.id, type.marking, type.props?.color, plug, board.thickness, f.lp.map((p) => [p.x, p.z, p.w, p.h].map((v) => Math.round(v * 100)))]);
  let s = m.get(key);
  if (!s) {
    const bag = new Bag();
    const build = type.package === 'dip-8' && type.kind === 'socket' ? tht.dipSocket : BUILD[type.package];
    build({ bag, type, mats, lp: f.lp, T: board.thickness, y0: plug ? tht.SOCKET_H : 0, plug });
    m.set(key, (s = { model: bag.done(), refs: 0 }));
  }
  s.refs++;
  const ent = s, map = m;
  let live = true;
  return {
    model: s.model,
    release() {
      if (!live) return;
      live = false;
      if (--ent.refs > 0) return;
      map.delete(key);
      ent.model.meshes.forEach((x) => x.geo.dispose());
      ent.model.tails.forEach((x) => x?.geo.dispose());
      ent.model.own.forEach((x) => x.dispose());
      if (!map.size) { sunk.get(mats)?.forEach((x) => x.dispose()); sunk.delete(mats); }
    },
  };
}

// --------------------------------------------------------------------- glow

let glowTex: CanvasTexture | null = null;
let glowRefs = 0;
function glow(): CanvasTexture {
  if (!glowTex) {
    const el = document.createElement('canvas');
    el.width = el.height = 128;
    const c = el.getContext('2d')!, g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [o, a] of [[0, 0.75], [0.15, 0.5], [0.32, 0.22], [0.6, 0.06], [1, 0]]) g.addColorStop(o, `rgba(255,255,255,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    glowTex = new CanvasTexture(el);
  }
  return glowTex;
}

/** Below this OutputState.brightness the eye sees no light from an LED. It is about 0.5 mA, the limit that the texts of the projects use. */
const SEEN = 0.22;
/** Strength of the drawn glow, 0..1, for an OutputState.brightness. 0 means that no light shows. */
export const glowOf = (brightness: number): number => (brightness < SEEN ? 0 : 0.18 + 0.82 * Math.pow(Math.min(1, (brightness - SEEN) / (0.8 - SEEN)), 0.9));

/** Radio waves: rings that grow from the antenna and fade. Period of one ring in s, largest radius in mm. */
const WAVES = 3, WAVE_S = 2.1, WAVE_R = 13;

// --------------------------------------------------------------------- view

export function buildPart(type: PartType, slot: SlotDef, board: BoardDef, mats: Mats): PartView {
  const f = frameOf(slot, board);
  const { model, release } = acquire(type, slot, board, f, mats);
  const group = new Group(), turn = new Group();
  group.name = `part-${slot.ref}`;
  group.position.set(f.x, 0, f.z);
  group.rotation.y = f.rot;
  group.add(turn);

  interface Item { mesh: Mesh; mat: Material; tag: Tag }
  const items: Item[] = [];
  const put = (m: { geo: Mesh['geometry']; mat: Material; tag: Tag }): Mesh => {
    const mat = partMat(m.mat, model.own, mats), mesh = new Mesh(m.geo, mat);
    const clear = mat.transparent;
    mesh.castShadow = !clear || m.tag === 'lens';
    mesh.receiveShadow = true;
    turn.add(mesh);
    items.push({ mesh, mat, tag: m.tag });
    return mesh;
  };
  model.meshes.forEach(put);
  const tails = model.tails.map((t) => (t ? put(t) : null));

  let flipped = false, ghost = false, damaged = false, out: OutputState | null = null, time = 0;
  const trimmed = new Set<number>();
  const n = slot.pins || f.lp.length;
  const padOfPin = (k: number) => {
    if (!flipped) return k;
    if (type.package === 'dip-8' || type.package === 'module-edge') return ((k - 1 + n / 2) % n) + 1;
    return n + 1 - k;
  };

  // Materials that this view changes. The key says what the variant is for.
  const variants = new Map<string, Material>();
  const variant = (base: Material, what: string, edit: (m: any) => void): Material => {
    const k = base.uuid + what;
    let m = variants.get(k);
    if (!m) { m = base.clone(); edit(m); variants.set(k, m); }
    return m;
  };
  const scorch = new Color(0x1a120c);
  const lit: MeshStandardMaterial[] = [];

  // Halo and the light that falls on the board. Created when first lit.
  let halo: { sprite: Sprite; pool: Mesh; mats: [SpriteMaterial, MeshBasicMaterial] } | null = null;
  const makeHalo = () => {
    const L = model.light!;
    const map = glow();
    glowRefs++;
    const o = { map, color: L.hex, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false } as const;
    const sm = new SpriteMaterial(o), pm = new MeshBasicMaterial(o);
    const sprite = new Sprite(sm), pool = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pm);
    sprite.position.set(L.x, L.y, L.z);
    sprite.renderOrder = pool.renderOrder = 3;
    pool.position.set(L.x, 0.12, L.z);
    pool.scale.set(L.size * 1.7, 1, L.size * 1.7);
    turn.add(sprite, pool);
    return { sprite, pool, mats: [sm, pm] as [SpriteMaterial, MeshBasicMaterial] };
  };

  // Rings of the radio. Created when the radio first sends.
  let waves: Mesh<RingGeometry, MeshBasicMaterial>[] | null = null;
  const sending = () => !!model.radio && !ghost && !damaged && out?.kind === 'radio' && out.advertising;
  const makeWaves = () => {
    const geo = new RingGeometry(0.87, 1, 56).rotateX(-Math.PI / 2), { x, y, z } = model.radio!;
    return Array.from({ length: WAVES }, () => {
      const m = new Mesh(geo, new MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, depthWrite: false, toneMapped: false }));
      m.position.set(x, y + 2.4, z); // above the metal can
      m.renderOrder = 5;
      turn.add(m);
      return m;
    });
  };

  // Soot, cracks and an open can. Created when the part first fails.
  let marks: { group: Group; dispose(): void } | null = null;

  const burnt = () => out?.kind === 'led' && !!out.burnt;
  const glowing = () => !!model.light && !burnt() && !ghost && ((out?.kind === 'led' && out.on && glowOf(out.brightness) > 0) || (out?.kind === 'wave' && out.ok));

  function dress(): void {
    lit.length = 0;
    const dark = damaged || burnt(), on = glowing();
    for (const it of items) {
      let m = it.mat;
      if (on && (it.tag === 'lens' || it.tag === 'glow')) {
        m = variant(m, 'lit', (v) => { v.emissive = new Color(model.light!.hex); v.emissiveIntensity = 0; if (it.tag === 'lens') v.opacity = 0.9; });
        lit.push(m as MeshStandardMaterial);
      }
      if (dark && it.tag !== 'lead') {
        m = variant(m, 'burnt', (v) => {
          v.color.lerp(scorch, it.tag === 'lens' ? 0.93 : 0.72);
          v.roughness = Math.min(1, v.roughness + 0.4);
          if (v.clearcoat) v.clearcoat = 0.1;
          if (it.tag === 'lens') v.opacity = 0.93;
          if (v.emissive) v.emissiveIntensity = 0;
        });
      }
      if (ghost) m = variant(m, 'ghost', (v) => { v.opacity = (v.transparent ? v.opacity : 1) * (model.raise && it.tag === 'lead' ? 0.95 : 0.6); v.transparent = true; v.depthWrite = false; });
      if (type.package === 'wire-pair' && flipped && (it.tag === 'red' || it.tag === 'black')) {
        // A wire pair does not turn on the board: the two colours change places.
        const other = items.find((o) => o.tag === (it.tag === 'red' ? 'black' : 'red'))!;
        m = ghost ? variant(other.mat, 'ghost', (v) => { v.opacity = 0.6; v.transparent = true; v.depthWrite = false; }) : other.mat;
      }
      it.mesh.material = m;
      it.mesh.renderOrder = ghost ? 4 : it.tag === 'lens' ? 2 : 0; // a preview draws over the silkscreen
      it.mesh.castShadow = !ghost && (!it.mat.transparent || it.tag === 'lens');
    }
    const spoilt = dark && !ghost;
    if (spoilt && !marks) turn.add((marks = buildDamage(type, model.meshes, mats)).group);
    if (marks) marks.group.visible = spoilt;
    if (on && !halo) halo = makeHalo();
    if (halo) halo.sprite.visible = halo.pool.visible = on;
    if (sending() && !waves) waves = makeWaves();
    waves?.forEach((m) => { m.visible = sending(); });
    shine();
  }

  function shine(): void {
    if (waves && sending()) waves.forEach((m, i) => {
      const p = (time / WAVE_S + (i + 0.35) / WAVES) % 1;
      m.scale.setScalar(1.2 + (WAVE_R - 1.2) * p);
      m.material.opacity = 0.9 * Math.min(1, p * 8) * (1 - p) ** 1.3;
    });
    if (!glowing()) return;
    let e = 1;
    if (out?.kind === 'led') {
      e = glowOf(out.brightness);
      if (out.blinkHz && (time * out.blinkHz) % 1 >= 0.5) e = 0;
    } else if (out?.kind === 'wave') {
      // The sensor light rises a little with each heartbeat.
      const p = (time * (out.bpm ?? 70)) / 60 % 1;
      e = 0.7 + 0.3 * Math.exp(-p * 5);
    }
    for (const m of lit) m.emissiveIntensity = 1.15 * e + 0.05;
    const L = model.light!;
    halo!.mats[0].opacity = 0.7 * e;
    halo!.mats[1].opacity = 0.9 * e;
    const s = L.size * (0.6 + 0.4 * e);
    halo!.sprite.scale.set(s, s, 1);
  }

  dress();

  function showTails(): void {
    tails.forEach((m, i) => { if (m) m.visible = !trimmed.has(padOfPin(i + 1)); });
  }

  let lever: 0 | 1 = 0;
  /** The lever keeps its place on the board when the switch is turned, because the print beside it names the two positions. */
  function showLever(): void {
    if (model.slide === undefined) return;
    const x = model.slide * (lever ? 1 : -1) * (flipped ? -1 : 1);
    for (const it of items) if (it.tag === 'slider') it.mesh.position.x = x;
  }
  showLever();

  return {
    group,
    setFlipped(v) {
      if (v === flipped) return;
      flipped = v;
      if (type.package === 'wire-pair') dress(); else turn.rotation.y = v ? Math.PI : 0;
      showTails();
      showLever();
    },
    setGhost(v) { if (v !== ghost) { ghost = v; turn.position.y = v ? model.raise ?? 0 : 0; dress(); } },
    setTrimmed(padIndex, v) { if (v && !isStiff(type.package)) trimmed.add(padIndex); else trimmed.delete(padIndex); showTails(); },
    setOutput(o) { out = o; dress(); },
    ...(model.slide === undefined ? {} : { setInput(v: 0 | 1) { lever = v; showLever(); } }),
    setDamaged(v) { if (v !== damaged) { damaged = v; dress(); } },
    top() {
      const b = new Box3();
      turn.updateWorldMatrix(true, false);
      for (const it of items) if (it.tag !== 'lead') { it.mesh.geometry.computeBoundingBox(); b.union(it.mesh.geometry.boundingBox!); }
      if (b.isEmpty()) return group.getWorldPosition(new Vector3());
      return turn.localToWorld(new Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2));
    },
    tick(t) { time = t; shine(); },
    dispose() {
      group.removeFromParent();
      variants.forEach((m) => m.dispose());
      variants.clear();
      marks?.dispose();
      waves?.[0].geometry.dispose();
      waves?.forEach((m) => m.material.dispose());
      if (halo) {
        halo.pool.geometry.dispose(); halo.mats.forEach((m) => m.dispose());
        if (--glowRefs === 0) { glowTex?.dispose(); glowTex = null; }
      }
      release();
    },
  };
}
