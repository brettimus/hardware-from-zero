/**
 * Harness for render/joints.ts. /bench-harness?h=joints
 * Params: heat=1, anim=1 (one joint goes from empty to good in 3 s), t=<s> (freeze the animation at a time),
 * side=bottom, zoom=<joint id>, view=close|inspect|board, labels=0.
 */
import { BoxGeometry, CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { BoardDef, BridgeState, IronState, JointState, PadDef, SlotDef, TipState } from '../contract';
import { createJointViews } from '../render/joints';
import type { ViewId } from '../render/api';
import { createStage } from '../render/stage';

const J = (id: string, o: Partial<JointState> = {}): JointState => ({
  id, hasLead: true, padC: 25, leadC: 25, solder: 0, target: 1, phase: 'none', flux: 0, wetPad: 0, wetLead: 0, burnt: 0, grain: 0,
  disturbed: false, damage: 0, lifted: false, trimmed: false, peakPadC: 25, peakLeadC: 25, ...o,
});
const solid = { phase: 'solid' as const };
interface Item { id: string; label: string; j: Partial<JointState>; pkg?: '0805' | 'sot-23' | 'module-edge'; group?: string }
const ITEMS: Item[] = [
  { id: 'none', label: 'No solder', j: {} },
  { id: 'good', label: 'Good', j: { ...solid, solder: 1, wetPad: 0.96, wetLead: 0.95, grain: 0.05 } },
  { id: 'coldlead', label: 'Cold lead', j: { ...solid, solder: 0.9, wetPad: 0.9, wetLead: 0.08, grain: 0.25, leadC: 150, padC: 235 } },
  { id: 'coldpad', label: 'Cold pad', j: { ...solid, solder: 0.9, wetPad: 0.06, wetLead: 0.9, grain: 0.25, leadC: 240, padC: 140 } },
  { id: 'starved', label: 'Starved', j: { ...solid, solder: 0.3, wetPad: 0.75, wetLead: 0.8, grain: 0.05 } },
  { id: 'excess', label: 'Excess', j: { ...solid, solder: 2.4, wetPad: 0.95, wetLead: 0.95, grain: 0.05 } },
  { id: 'disturbed', label: 'Disturbed', j: { ...solid, solder: 1.1, wetPad: 0.9, wetLead: 0.85, grain: 0.7, disturbed: true } },
  { id: 'burnt', label: 'Burnt', j: { ...solid, solder: 1, wetPad: 0.85, wetLead: 0.8, grain: 0.4, burnt: 0.9, damage: 0.5 } },
  { id: 'lifted', label: 'Lifted pad', j: { ...solid, solder: 0.9, wetPad: 0.9, wetLead: 0.9, grain: 0.25, burnt: 0.3, damage: 1, lifted: true } },
  { id: 'liquid', label: 'Liquid', j: { phase: 'liquid', solder: 1, wetPad: 0.96, wetLead: 0.95, flux: 0.7, padC: 262, leadC: 246 } },
  { id: 'b1', label: 'Bridge, 2.54 mm', j: { ...solid, solder: 1.7, wetPad: 0.95, wetLead: 0.9, grain: 0.05 }, group: 'b' },
  { id: 'b2', label: '', j: { ...solid, solder: 1.6, wetPad: 0.95, wetLead: 0.9, grain: 0.05 }, group: 'b' },
  { id: 'sgood', label: 'Chip: good', pkg: '0805', j: { ...solid, solder: 1, wetPad: 0.95, wetLead: 0.95, grain: 0.05 } },
  { id: 'spoor', label: 'Chip: left pad cold, right terminal cold', pkg: '0805', j: { ...solid, solder: 0.9, wetPad: 0.1, wetLead: 0.9, grain: 0.3 } },
  { id: 'sexcess', label: 'Chip: left excess, right starved', pkg: '0805', j: { ...solid, solder: 2.6, wetPad: 0.95, wetLead: 0.95, grain: 0.05 } },
  { id: 'flux', label: 'Flux only', j: { flux: 0.9, padC: 150, leadC: 90 } },
];

export async function mount(root: HTMLElement, params: URLSearchParams) {
  const heat = params.get('heat') === '1', anim = params.get('anim') === '1', bottom = params.get('side') === 'bottom', zoom = params.get('zoom');
  if (params.get('trim') === '1') for (const it of ITEMS) it.j.trimmed = true;
  const pads: PadDef[] = [], slots: SlotDef[] = [], joints: Record<string, JointState> = {}, at: Record<string, { x: number; z: number }> = {};
  const X0 = -15, DX = 6, side = bottom ? 'bottom' as const : 'top' as const;
  ITEMS.forEach((it, i) => {
    let col = i % 5, row = Math.floor(i / 5), x = X0 + col * DX + 3, z = (row - 1) * 6.4;
    if (it.id === 'b1') { x = X0 + 1.73; z = 6.4; } else if (it.id === 'b2') { x = X0 + 4.27; z = 6.4; } else if (i > 11) { x = X0 + (i - 11) * DX + 3; z = 6.4; }
    if (bottom) z = -z;
    const slot = (ref: string, pkg: SlotDef['package'], ids: string[]): SlotDef => ({ ref, package: pkg, pins: ids.length, x, z, rot: 0, mount: 'solder', pads: ids, polarized: false, want: '', answer: '' });
    at[it.id] = { x, z };
    if (it.pkg) {
      const ids = [it.id, it.id + '2'];
      ids.forEach((id, k) => pads.push({ id, x: x + (k ? 1.15 : -1.15), z, side, kind: 'smd', shape: 'rect', w: 1.5, h: 1.4, net: id, slot: it.id, index: k + 1 }));
      slots.push(slot(it.id, it.pkg, ids));
      joints[ids[0]] = J(ids[0], it.j);
      joints[ids[1]] = J(ids[1], it.id === 'spoor' ? { ...it.j, wetPad: 0.9, wetLead: 0.08 } : it.id === 'sexcess' ? { ...it.j, solder: 0.3 } : it.j);
    } else {
      pads.push({ id: it.id, x, z, side, kind: 'tht', shape: it.id === 'b1' ? 'rect' : 'round', w: 1.8, h: 1.8, hole: 1, net: it.id, slot: it.id, index: 1 });
      slots.push(slot(it.id, 'header', [it.id]));
      joints[it.id] = J(it.id, it.j);
    }
  });
  const board: BoardDef = { w: 33, h: 21, thickness: 1.6, color: 'green', solderSide: side, pads, slots, traces: [], silk: [], probes: [] };

  root.innerHTML = '<canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><div class="lab" style="position:absolute;inset:0;pointer-events:none"></div>';
  const canvas = root.querySelector('canvas')!, lab = root.querySelector<HTMLElement>('.lab')!;
  const stage = await createStage({ canvas, test: true }), { mats, boardRoot: br } = stage;
  stage.setTheme((params.get('theme') ?? 'light') === 'dark');
  stage.setBoardSize(board.w, board.h, board.thickness);
  stage.setSide(side, true);
  const views = createJointViews(board, mats);
  br.add(views.group);
  // A plain test board: mask slab, pads, dark holes, leads.
  const slab = new Mesh(new BoxGeometry(33, 1.6, 21), mats.mask('green')); slab.position.y = -0.8; slab.receiveShadow = true; br.add(slab);
  const face = new Group(); br.add(face); if (bottom) { face.rotation.x = Math.PI; face.position.y = -1.6; }
  const dark = new MeshBasicMaterial({ color: 0x0a0a0a });
  for (const p of pads) {
    const z = bottom ? -p.z : p.z;
    if (p.kind === 'tht') {
      const ring = new Mesh(p.shape === 'round' ? new RingGeometry(0.5, 0.9, 48).rotateX(-Math.PI / 2) : new BoxGeometry(1.8, 0.05, 1.8).translate(0, -0.025, 0), mats.gold);
      ring.position.set(p.x, 0.05, z); ring.receiveShadow = true;
      const hole = new Mesh(new CircleGeometry(0.5, 40).rotateX(-Math.PI / 2), dark); hole.position.set(p.x, p.shape === 'round' ? 0.045 : 0.052, z);
      const lead = new Mesh(new BoxGeometry(0.62, 2.4, 0.62), mats.tin); lead.position.set(p.x, (params.get('trim') === '1' ? 1 : 1.8) - 1.2, z); lead.castShadow = true; lead.receiveShadow = true;
      face.add(ring, hole, lead);
    } else {
      const m = new Mesh(new BoxGeometry(p.w, 0.05, p.h), mats.gold); m.position.set(p.x, 0.025, z); m.receiveShadow = true; face.add(m);
    }
  }
  for (const s of slots) if (s.package === '0805') {
    const z = bottom ? -s.z : s.z, body = new Mesh(new BoxGeometry(1.3, 0.46, 1.2), mats.epoxy); body.position.set(s.x, 0.29, z);
    const ends = [-1, 1].map((k) => { const m = new Mesh(new BoxGeometry(0.4, 0.5, 1.25), mats.tin); m.position.set(s.x + k * 0.8, 0.3, z); m.castShadow = true; return m; });
    face.add(body, ...ends);
  }
  // The whole board fills the frame; with zoom, the camera is one of the presets of the game.
  if (zoom) stage.setView((params.get('view') ?? 'close') as ViewId, at[zoom] ?? { x: 0, z: 0 }, true);
  else stage.setView('board', null, true);
  stage.renderNow();
  if (zoom) { stage.camera.zoom = Number(params.get('mag') ?? 1); stage.camera.updateProjectionMatrix(); }
  if (!zoom) { const cam = stage.camera; cam.zoom = 1.28; cam.updateProjectionMatrix(); }
  if (params.get('labels') !== '0') for (const it of ITEMS) {
    if (!it.label) continue;
    const p = at[it.id], v = stage.project({ x: p.x + (it.group ? 1.27 : 0), z: p.z + (bottom ? -2 : 2) });
    const d = document.createElement('div'); d.textContent = it.label;
    d.style.cssText = `position:absolute;left:${v.x}px;top:${v.y}px;transform:translate(-50%,0);font:600 13px var(--body);color:#fff;background:#1a1b3acc;padding:2px 7px;border-radius:4px;max-width:170px;text-align:center`;
    lab.append(d);
  }
  const bridges: BridgeState[] = [{ a: 'b1', b: 'b2', solder: 1.1 }];
  const tip: TipState = { kind: 'conical', setC: 350, tempC: 350, oxide: 0, tinned: 1, blob: 0, blobFlux: 0 };
  const iron: IronState = { where: 'stand', x: 0, z: 0, joint: null, padK: 0, leadK: 0, onBraid: false };
  const world = { joints, bridges, tip, iron, alloy: 'sac305' as const, braidOn: null };
  const a = joints.none;
  const pose = (t: number) => {
    if (!anim) return;
    const k = Math.min(1, t / 3), warm = Math.min(1, k * 2.5), fill = Math.max(0, Math.min(1, (k - 0.35) / 0.4)), cool = Math.max(0, (k - 0.85) / 0.15);
    a.padC = 25 + 235 * warm - 100 * cool; a.leadC = 25 + 220 * Math.min(1, k * 2.1) - 100 * cool; a.solder = fill; a.wetPad = Math.min(0.96, fill * 1.4); a.wetLead = Math.min(0.95, fill * 1.2);
    a.phase = fill <= 0 ? 'none' : cool > 0.5 ? 'solid' : 'liquid'; a.flux = fill > 0 ? 0.8 * (1 - cool) : 0;
  };
  let last = 0;
  const frame = (t: number) => { pose(t); views.update(world, { heatView: heat, t }); last = t; stage.renderNow(); };
  const fixed = params.get('t');
  if (fixed !== null) for (let t = 0; t <= Number(fixed) + 1e-6; t += 1 / 30) { pose(t); views.update(world, { heatView: heat, t }); }
  const t0 = performance.now(); frame(fixed !== null ? Number(fixed) : 0);
  const cpu = performance.now() - t0;
  Object.assign(window, { __joints: { world, frame, views, stage, cpu, info: () => ({ cpu, tri: stage.renderer.info.render.triangles, calls: stage.renderer.info.render.calls }), get last() { return last; } } });
  if (anim && fixed === null) { const go = () => { frame(((performance.now() - t0) / 1000) % 4.5); requestAnimationFrame(go); }; requestAnimationFrame(go); }
}
