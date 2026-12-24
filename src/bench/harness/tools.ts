/**
 * Harness for render/tools.ts, render/fx.ts and audio/sfx.ts. /bench-harness?h=tools
 * Params: tip=conical|chisel, oxide=0..1, tin=0..1, blob=0..1 (mm³), temp=<°C>, tool=solder|flux|braid|cutters|meter,
 * view=close|board|bench|inspect, focus=<pad id>, spot=pad|both|lead, side=top (surface-mount board), feed=0 (wire waits),
 * iron=stand|air|down, cold=1 (wire pushed against cold metal), used=<mm>, t=<s simulated before the picture>, snip=1, puff=1,
 * theme=dark, live=1 (runs in real time, with sound buttons).
 */
import type { BoardDef, FeedState, IronState, JointState, Spot, TipKind, TipState, ToolId } from '../contract';
import { createSfx } from '../audio/sfx';
import { getPart } from '../data/parts';
import type { ViewId } from '../render/api';
import { buildBoard } from '../render/board';
import { createFx } from '../render/fx';
import { createJointViews } from '../render/joints';
import { buildPart } from '../render/parts';
import { createStage } from '../render/stage';
import { createTools } from '../render/tools';
import { boardBuilder } from '../sim/footprints';
import { feedPoint, solderTarget, spotPoint } from '../sim/geometry';

export async function mount(root: HTMLElement, q: URLSearchParams): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  root.append(canvas);
  const num = (k: string, d: number) => Number(q.get(k) ?? d), live = q.get('live') === '1', smd = q.get('side') === 'top';
  const stage = await createStage({ canvas, test: !live });
  stage.setTheme(q.get('theme') === 'dark');
  const rows: [string, string, number, number][] = smd
    ? [['U1', 'ic-mcp73831-sot235', -8, 0], ['R1', 'res-4k7-0805', 0, 4], ['C1', 'cap-100n-0805', 0, -3], ['M1', 'mod-ble-edge16', 14, 0], ['S1', 'brk-temp-4', -20, 12], ['Q1', 'reg-3v3-sot23', 0, 11]]
    : [['J1', 'hdr-1x6', 0, 0], ['R1', 'res-220r-axial', 0, 8], ['C1', 'cap-10u-radial', -12, -8], ['U1', 'soc-dip8', 14, -4]];
  const b = boardBuilder({ w: 60, h: 40, color: smd ? 'purple' : 'green', solderSide: smd ? 'top' : 'bottom' });
  rows.forEach(([ref, id, x, z], n) => { const t = getPart(id); b.slot(ref, t.package, t.pins, { x, z, want: '', answer: id, nets: Array.from({ length: t.pins }, (_, i) => `N${n}_${i}`) }); });
  const board: BoardDef = b.build();
  stage.setBoardSize(board.w, board.h, board.thickness);
  stage.setSide(board.solderSide, true);
  stage.boardRoot.add(buildBoard(board, stage.mats).group);
  for (const s of board.slots) stage.boardRoot.add(buildPart(getPart(s.answer), s, board, stage.mats).group);

  const focus = q.get('focus') ?? board.pads.find((p) => p.slot === (smd ? 'R1' : 'J1') && p.index === (smd ? 2 : 3))!.id;
  const pad = board.pads.find((p) => p.id === focus)!;
  const joints: Record<string, JointState> = {};
  for (const p of board.pads) {
    const target = solderTarget(p, board.thickness), done = p.index < pad.index || p.slot !== pad.slot;
    joints[p.id] = { id: p.id, hasLead: true, padC: 25, leadC: 25, solder: done ? target : 0, target, phase: done ? 'solid' : 'none', flux: 0, wetPad: done ? 0.95 : 0, wetLead: done ? 0.94 : 0, burnt: 0, grain: 0.06, disturbed: false, damage: 0, lifted: false, trimmed: false, peakPadC: 25, peakLeadC: 25 };
  }
  const tool = (q.get('tool') ?? 'solder') as ToolId, kind = (q.get('tip') ?? 'conical') as TipKind, feeding = tool === 'solder' && q.get('feed') !== '0', cold = q.get('cold') === '1';
  const j = joints[focus];
  if (feeding && !cold) Object.assign(j, { solder: j.target * num('fill', 0.8), phase: 'liquid', wetPad: 0.9, wetLead: 0.88, flux: 0.7, padC: 260, leadC: 245 });
  if (tool === 'braid' || tool === 'cutters' || tool === 'meter') Object.assign(j, { solder: j.target * (tool === 'braid' ? 1.6 : 1), phase: 'solid', wetPad: 0.95, wetLead: 0.95 });

  const at = spotPoint(board, focus, (q.get('spot') ?? 'both') as Spot, kind), end = feedPoint(board, focus, at);
  const tip: TipState = { kind, setC: num('temp', 350), tempC: num('temp', 350), oxide: num('oxide', 0), tinned: num('tin', 1), blob: num('blob', 0), blobFlux: 0 };
  const where = (q.get('iron') ?? (tool === 'solder' || tool === 'braid' ? 'down' : 'stand')) as IronState['where'];
  const iron: IronState = { where, ...(tool === 'braid' ? { x: pad.x, z: pad.z } : at), joint: focus, padK: 0.8, leadK: 0.8, onBraid: tool === 'braid' };
  const feed: FeedState = { active: feeding, ...end, target: 'joint', jointId: focus, melting: feeding && !cold, usedMm: 0 };
  const braidOn = tool === 'braid' && q.get('hover') !== '1' ? focus : null;
  const other = board.pads.find((p) => p.slot === pad.slot && p.index === pad.index + 2) ?? board.pads[0];
  const view = { iron, tip, feed, tool, hand: tool === 'solder' && !feeding ? 'iron' as const : 'tool' as const, aim: { x: pad.x, z: pad.z }, braidOn, board, meter: tool === 'meter' && q.get('hover') !== '1' ? { a: focus, b: other.id } : { a: null, b: null } };

  const jv = createJointViews(board, stage.mats), tools = createTools(stage, stage.mats), fx = createFx(stage), sfx = createSfx();
  stage.boardRoot.add(jv.group);
  stage.setView((q.get('view') ?? 'close') as ViewId, { x: pad.x, z: pad.z }, true);
  if (q.get('mag')) { stage.camera.zoom = num('mag', 1); stage.camera.updateProjectionMatrix(); }
  let t = 0;
  const step = (dt: number) => {
    t += dt;
    if (feed.active && feed.melting) feed.usedMm = num('used', 0) + t * 6;
    jv.update({ joints, bridges: [], tip, iron, alloy: 'sac305', braidOn }, { heatView: q.get('heat') === '1', t });
    tools.update(view, dt);
    if (feeding && !cold) fx.smoke(iron, 0.7);
    fx.update(dt);
  };
  if (q.get('puff') === '1') fx.puff(stage.toWorld(pad, 3));
  const total = num('t', 1.2);
  for (let i = 0; i < total * 60; i++) { if (q.get('snip') === '1' && i === Math.floor(total * 60) - 7) tools.snip(); step(1 / 60); }
  stage.renderNow();
  let tri = 0, meshes = 0;
  stage.toolRoot.traverse((o: any) => { if (o.isMesh) { meshes++; tri += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
  let cpu = performance.now(); for (let i = 0; i < 200; i++) step(1 / 60); cpu = (performance.now() - cpu) / 200;
  Object.assign(window, { __tools: { stage, step, sfx, info: () => ({ toolTriangles: Math.round(tri), meshes, updateMs: +cpu.toFixed(3), frame: { ...stage.renderer.info.render } }) } });

  if (live) {
    stage.onFrame(step); stage.setContinuous(true);
    const bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;left:8px;top:8px;display:flex;flex-wrap:wrap;gap:6px';
    root.append(bar);
    const btn = (label: string, fn: () => void) => { const e = document.createElement('button'); e.className = 'btn'; e.textContent = label; e.onclick = () => { sfx.unlock(); fn(); }; bar.append(e); };
    let sz = 0, bp = false, pw = false, mu = false;
    btn('Sizzle', () => { sz = sz ? 0 : 0.7; sfx.sizzle(sz); });
    btn('Beep', () => { bp = !bp; sfx.beep(bp); });
    btn('Power', () => { pw = !pw; sfx.power(pw); });
    btn('Mute', () => { mu = !mu; sfx.setMuted(mu); });
    for (const k of ['contact', 'flow', 'tink', 'snip', 'scrape', 'click', 'pop'] as const) btn(k, () => { sfx[k](); if (k === 'snip') tools.snip(); if (k === 'pop') fx.puff(stage.toWorld(pad, 3)); });
    canvas.addEventListener('pointermove', (e) => { const p = stage.pick(e.clientX, e.clientY); if (p) { view.aim = p; if (!feed.active && iron.where === 'air') Object.assign(iron, p); } });
  }
}
