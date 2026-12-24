/**
 * The real project data on the real stage: board, answer parts, simulated joints and tools. /bench-harness?h=real
 *   p=practice|light|blinker|switch|repair|sensor|ring   side=top|bottom (default: solder side)   view=board|close|inspect|bench
 *   focus=<pad id>   mag=<camera zoom>   heat=1   theme=dark
 *   solder=0 (bare board with parts)   parts=0   bad=padOnly|leadOnly|tipFeed|tooLong|tooShort|tooMuch with on=<pad id,pad id> (default: focus)
 *   tools=1 (iron on the focus joint, wire feeding)   tool=flux|braid|cutters|meter (that tool on the focus joint)   tip=conical|chisel
 *   hover=1 (iron in the air above the place where pad and lead meet)   battery=1 (loads of the board, connected, with side=top)
 *   dab=<0..1> or snip=<0..1> (part of the motion)   wait=1 (iron down, wire not feeding)
 *   flip=<0..1> (pose of the board during a flip)   bw=, bh= (empty board of another size, for the holder)
 */
import { BoxGeometry, Mesh } from 'three';
import type { BoardDef, FeedState, IronState, PlacedPart, Side, SimEvent, Spot, TipKind, ToolId } from '../contract';
import { getPart } from '../data/parts';
import { getProject } from '../projects';
import type { ViewId } from '../render/api';
import { buildBoard } from '../render/board';
import { createFx } from '../render/fx';
import { createJointViews } from '../render/joints';
import { batteryPose, buildLoad } from '../render/loads';
import { buildPart, COIN_SEAT_Y, type PartView } from '../render/parts';
import { createStage, type TurnableStage } from '../render/stage';
import { createTools } from '../render/tools';
import { badJoint, solderAll, wait, type BadKind } from '../sim/bots';
import { feedPoint, spotPoint } from '../sim/geometry';
import { createWorld } from '../sim/world';

export async function mount(root: HTMLElement, q: URLSearchParams): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  root.append(canvas);
  const num = (k: string, d: number) => Number(q.get(k) ?? d), on = (k: string) => q.get(k) === '1';
  const project = getProject(q.get('p') ?? 'light');
  const stage = await createStage({ canvas, test: true });
  stage.setTheme(q.get('theme') === 'dark');
  const board: BoardDef = q.get('bw') ? { ...project.board, w: num('bw', 60), h: num('bh', 40), pads: [], slots: [], traces: [], silk: [], probes: [] } : project.board;
  stage.setBoardSize(board.w, board.h, board.thickness);
  stage.setSide((q.get('side') ?? board.solderSide) as Side, true);

  const placed: PlacedPart[] = project.preset && !q.get('bw') ? project.preset.placed : board.slots.map((s) => ({ ref: s.ref, partId: s.given ?? s.answer, flipped: false }));
  const world = createWorld({ board, alloy: project.alloy, parts: q.get('parts') === '0' ? [] : placed.map((p) => ({ placed: p, type: getPart(p.partId) })), preset: project.preset, seed: 3 });
  const focus = board.pads.find((p) => p.id === q.get('focus')) ?? board.pads[0];
  const bad = q.get('bad') as BadKind | null, badOn = bad ? (q.get('on') ?? focus.id).split(',') : [];
  if (q.get('solder') !== '0' && !project.preset) solderAll(world);
  if (on('fixed')) solderAll(world);
  for (const id of badOn) { world.resetJoint(id); world.wipe(); world.tin(); badJoint(world, id, bad!); }
  world.ironHome();
  wait(world, 5);

  stage.boardRoot.add(buildBoard(board, stage.mats).group);
  const parts: Record<string, PartView> = {};
  if (q.get('parts') !== '0') for (const p of placed) {
    const slot = board.slots.find((s) => s.ref === p.ref)!, v = (parts[p.ref] = buildPart(getPart(p.partId), slot, board, stage.mats));
    v.setFlipped(p.flipped);
    slot.pads.forEach((id, i) => v.setTrimmed(i + 1, world.joints[id].trimmed));
    v.tick(0);
    stage.boardRoot.add(v.group);
  }
  const joints = createJointViews(board, stage.mats), tools = createTools(stage, stage.mats), fx = createFx(stage);
  stage.boardRoot.add(joints.group);

  if (on('battery')) for (const s of board.slots) {
    if (s.package === 'wire-pair') {
      const v = buildLoad('battery-9v', stage.mats), pose = batteryPose(stage, board, s.ref, num('gap', 0));
      v.group.position.copy(pose.position); v.group.quaternion.copy(pose.quaternion); stage.scene.add(v.group);
      const block = new Mesh(new BoxGeometry(16, pose.rest, 20), stage.mats.plastic(0x2a2c30, 0.7));
      block.position.set(pose.centre.x, pose.rest / 2, pose.centre.z); block.castShadow = block.receiveShadow = true; stage.scene.add(block);
    } else if (s.package === 'jst-ph-2') {
      // The same place as in app/scene.ts for a connector at rot 180.
      const v = buildLoad('lipo', stage.mats), p = stage.toWorld(s); v.group.position.set(p.x, p.y + 0.4, p.z + 38); stage.scene.add(v.group);
    } else if (s.package === 'coin-holder') { const v = buildLoad('coin-cell', stage.mats); v.group.position.set(0, COIN_SEAT_Y, 0); parts[s.ref].group.add(v.group); }
  }

  // Live work on the focus joint.
  const tool = (q.get('tool') ?? 'solder') as ToolId, tip = (q.get('tip') ?? (focus?.plane ? 'chisel' : 'conical')) as TipKind;
  let t = 0;
  const heatView = on('heat');
  const events: SimEvent[] = [];
  const view = () => ({
    iron: world.iron as IronState, tip: world.tip, feed: world.feed as FeedState, tool, hand: tool === 'solder' && !world.feed.active ? 'iron' as const : 'tool' as const,
    aim: on('hover') ? { x: world.iron.x, z: world.iron.z } : on('tools') || q.get('tool') ? { x: focus.x, z: focus.z } : null, braidOn: world.braidOn, board, meter: tool === 'meter' ? { a: focus.id, b: null } : { a: null, b: null },
  });
  const step = (dt: number) => {
    world.step(dt); t += dt;
    events.push(...world.takeEvents());
    joints.update(world, { heatView, t }); tools.update(view(), dt); fx.update(dt);
  };
  joints.update(world, { heatView, t });
  if (on('hover')) {
    world.setTip(tip); world.wipe(); world.tin();
    const at = spotPoint(board, focus.id, (q.get('spot') ?? 'both') as Spot, tip);
    for (let i = 0; i < 90; i++) { world.ironHover(at); step(1 / 60); }
  } else if (on('tools') || tool === 'braid') {
    if (tool !== 'braid') world.resetJoint(focus.id);
    world.setTip(tip); world.wipe(); world.tin();
    for (let i = 0; i < 90; i++) step(1 / 60);
    if (tool === 'braid') { world.applyFlux(focus.id); world.layBraid(focus.id); for (let i = 0; i < 30; i++) step(1 / 60); }
    const at = spotPoint(board, focus.id, 'both', tip), j = world.joints[focus.id];
    world.ironDown(at);
    if (tool === 'braid') for (let i = 0; i < num('t', 1) * 60; i++) step(1 / 60);
    else {
      for (let i = 0; i < 300 && !(j.padC > 225 && j.leadC > 225); i++) step(1 / 60);
      if (!on('wait')) { const end = feedPoint(board, focus.id, at); for (let i = 0; i < 300 && j.solder < j.target * num('fill', 0.7); i++) { world.feedAt(end); step(1 / 60); } }
    }
  } else if (q.get('tool')) {
    for (let i = 0; i < 90; i++) step(1 / 60);
    if (q.get('dab')) { tools.dab?.(); for (let i = 0; i < num('dab', 0.5) * 0.36 * 120; i++) step(1 / 120); }
    if (q.get('snip')) { tools.snip(); for (let i = 0; i < num('snip', 0.5) * 0.24 * 120; i++) step(1 / 120); }
  } else for (let i = 0; i < 4; i++) step(1 / 60);

  stage.setView((q.get('view') ?? 'board') as ViewId, focus ? { x: focus.x, z: focus.z } : null, true);
  if (q.get('mag')) { stage.camera.zoom = num('mag', 1); stage.camera.updateProjectionMatrix(); }
  if (q.get('flip')) (stage as TurnableStage).setTurn(num('flip', 0.5));
  stage.renderNow();

  /** Numbers for the report: frame cost, CPU time and joint grades. */
  const info = () => {
    const n = 200, r = stage.renderer.info;
    const time = (fn: () => void) => { const t0 = performance.now(); for (let i = 0; i < n; i++) fn(); return +((performance.now() - t0) / n).toFixed(4); };
    stage.renderNow();
    const frame = { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures };
    stage.renderer.shadowMap.autoUpdate = false; stage.renderNow();
    const noShadow = { calls: r.render.calls, triangles: r.render.triangles };
    stage.renderer.shadowMap.autoUpdate = true;
    const count = (o: { traverseVisible(cb: (m: any) => void): void }) => { let m = 0; o.traverseVisible((x) => { if (x.isMesh || x.isPoints || x.isSprite) m++; }); return m; };
    const idle = time(() => joints.update(world, { heatView, t }));
    const live = { ...world.joints }, id = focus.id;
    let k = 0;
    const changing = time(() => { k++; joints.update({ ...world, joints: { ...live, [id]: { ...live[id], solder: live[id].target * (0.5 + 0.4 * Math.sin(k)), phase: 'liquid' } }, bridges: world.bridges, tip: world.tip, iron: world.iron, alloy: world.alloy, braidOn: null }, { heatView, t: (t += 1) }); });
    const byPart = Object.fromEntries(Object.entries(parts).map(([ref, v]) => [ref, count(v.group)]));
    return { frame, noShadow, meshes: { board: count(stage.boardRoot), joints: count(joints.group), tools: count(stage.toolRoot), all: count(stage.scene) }, byPart, jointCpuMs: { idle, oneChanging: changing }, grades: world.reports().map((r) => `${r.id} ${r.grade} ${r.score}${r.defect ? ' ' + r.defect : ''}`), bridges: world.bridges, events: events.map((e) => e.type) };
  };
  const pads = () => board.slots.map((s) => `${s.ref} ${s.package} ${s.answer} (${s.x},${s.z}) r${s.rot} ${s.mount} ` + board.pads.filter((p) => p.slot === s.ref).map((p) => `${p.id}:${p.shape[0]}${p.w}x${p.h}${p.hole ? '/' + p.hole : ''}${p.plane ? 'P' : ''}`).join(' '));
  Object.assign(window, { __real: { stage, world, board, parts, joints, tools, step, info, pads } });
}
