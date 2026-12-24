/** Keeps the 3D objects in step with the session: board, parts, joints, tools, loads and effects. Draws state and never changes it. */
import { BoxGeometry, CatmullRomCurve3, Group, Mesh, Quaternion, TubeGeometry, Vector3 } from 'three';
import type { FeedState, IronState, IWorld, JointState, OutputState, PlacedPart, ProjectDef, Pt, SessionView, SlotDef, TestResult, TipState } from '../contract';
import { AMBIENT_C, LIQUIDUS } from '../contract';
import { getPart } from '../data/parts';
import type { Stage } from '../render/api';
import { buildBoard } from '../render/board';
import { createFx, type Fx } from '../render/fx';
import { createJointViews } from '../render/joints';
import { BATTERY_9V, batteryPose, buildLoad, FAN_WIRE_END, LIPO, lipoPose, type LoadView } from '../render/loads';
import { buildPart, COIN_SEAT_Y, type PartView } from '../render/parts';
import { createTools, type Tools } from '../render/tools';
import { solderTarget } from '../sim/geometry';
import { needsTrim } from '../sim/world';

export interface Ghost { ref: string; partId: string; flipped: boolean }

export interface BenchScene {
  readonly fx: Fx;
  readonly tools: Tools;
  sync(view: SessionView, dt: number, opts: { heat: boolean; ghost: Ghost | null; toolAim: Pt | null }): void;
  /** World points that the camera must also show while the board is tested. */
  loadPoints(view: SessionView): Vector3[];
  /** A part fails: a dark puff, and then thin smoke for WISP_S. `waitForTop`: start when the parts side is up. */
  burn(ref: string, waitForTop: boolean): void;
  /** The powered board shows light or radio waves. */
  readonly glow: boolean;
  /** True while something that the session started still moves: the fan, a blinking light, or smoke. */
  readonly lively: boolean;
  dispose(): void;
}

/** Distance between the 9 V battery and its snap while the power is off, mm. */
const BATTERY_GAP = 9;
/** The same for the plug of the pouch cell. */
const CELL_GAP = 9;
/** Time that a failed part gives thin smoke, s, and the longest wait for the board to turn over, s. */
const WISP_S = 2, TURN_S = 1.5;
const STAND: IronState = { where: 'stand', x: 0, z: 0, joint: null, padK: 0, leadK: 0, onBraid: false };
const NO_FEED: FeedState = { active: false, x: 0, z: 0, target: 'board', jointId: null, melting: false, usedMm: 0 };

export function createScene(stage: Stage, project: ProjectDef): BenchScene {
  const { board } = project;
  const { mats } = stage;
  const model = buildBoard(board, mats);
  const joints = createJointViews(board, mats);
  const fx = createFx(stage);
  const tools = createTools(stage, mats);
  stage.boardRoot.add(model.group, joints.group);

  const slots = new Map(board.slots.map((s) => [s.ref, s]));
  const pads = new Map(board.pads.map((p) => [p.id, p]));
  const parts = new Map<string, { partId: string; view: PartView; rigid: boolean }>();
  let ghost: { key: string; view: PartView } | null = null;
  let time = 0;
  const burns = new Map<string, { wait: number; left: number; puffed: boolean }>();

  const coldTip: TipState = { kind: project.tips[0] ?? 'conical', setC: 350, tempC: AMBIENT_C, oxide: 0, tinned: 1, blob: 0, blobFlux: 0 };
  /** Joints before the world exists, and joints whose part the player took out or turned. */
  const blank: Record<string, JointState> = Object.fromEntries(board.pads.map((p) => [p.id, {
    id: p.id, hasLead: false, padC: AMBIENT_C, leadC: AMBIENT_C, solder: 0, target: solderTarget(p, board.thickness), phase: 'none' as const,
    flux: 0, wetPad: 0, wetLead: 0, burnt: 0, grain: 0, disturbed: false, damage: 0, lifted: false, trimmed: false, peakPadC: 0, peakLeadC: 0,
  }]));
  let world: IWorld | null = null;
  /** Parts as they were when the present world was made. */
  let worldParts: Record<string, PlacedPart> = {};
  /** Stiff pins count as short in the simulation, but the cutters did not touch them. They keep their full length here. */
  const fullLength = new WeakMap<JointState, JointState>();
  const uncut = (j: JointState): JointState => {
    let v = fullLength.get(j);
    if (!v) fullLength.set(j, (v = Object.create(j, { trimmed: { value: false } }) as JointState));
    return v;
  };

  // ------------------------------------------------------------------ loads

  interface Load { ref: string; view: LoadView; show(v: SessionView, dt: number): void; wires?: Mesh[] }
  const loads: Load[] = [];
  const bench = new Group();
  bench.name = 'loads';
  stage.scene.add(bench);
  let lively = false;
  /** The pouch cell moves to its connector. */
  let moving = false;

  const tested = (v: SessionView) => v.phase === 'test' || v.phase === 'done';

  /** The board passed its test, so the battery of the project can go in. */
  const cellShows = (v: SessionView) => !!v.power.battery || (!!project.battery && v.phase === 'test' && !!v.power.last?.works);

  for (const s of board.slots) {
    if (s.package === 'coin-holder') {
      // The cell goes in the holder when the power is on.
      const view = buildLoad('coin-cell', mats);
      loads.push({ ref: s.ref, view, show(v) {
        const holder = parts.get(s.ref)?.view.group;
        view.group.visible = !!holder && tested(v) && !!v.power.result && (v.power.on || v.phase === 'done');
        if (holder && view.group.parent !== holder) { holder.add(view.group); view.group.position.set(0, COIN_SEAT_Y, 0); }
      } });
    } else if (s.package === 'wire-pair') {
      const view = buildLoad('battery-9v', mats);
      bench.add(view.group);
      // The battery lies on a small block, so that its contacts are at the height of the snap.
      const block = new Mesh(new BoxGeometry(BATTERY_9V.H - 8, 1, BATTERY_9V.D), mats.plastic(0x2a2c30, 0.7));
      block.castShadow = block.receiveShadow = true;
      bench.add(block);
      let near = 0;
      loads.push({ ref: s.ref, view, wires: [block], show(v) {
        view.group.visible = block.visible = tested(v) && v.side === 'top' && !!parts.get(s.ref);
        if (!view.group.visible) return;
        // It moves to the snap when the power is on.
        const on = v.power.on || (v.phase === 'done' && !!v.power.result);
        near += ((on ? 1 : 0) - near) * 0.25;
        if (Math.abs(near - +on) < 0.002) near = +on;
        const pose = batteryPose(stage, board, s.ref, (1 - near) * BATTERY_GAP);
        view.group.position.copy(pose.position);
        view.group.quaternion.copy(pose.quaternion);
        block.visible = pose.rest > 0.2;
        block.scale.y = Math.max(0.1, pose.rest);
        const along = new Vector3(0, 1, 0).applyQuaternion(pose.quaternion);
        block.rotation.y = -Math.atan2(along.z, along.x);
        block.position.set(pose.centre.x, pose.rest / 2, pose.centre.z);
      } });
    } else if (project.id === 'switch' && s.ref === 'J2') {
      const view = buildLoad('fan', mats);
      bench.add(view.group);
      // In front of the board holder and to its right, so that the knob and the iron stand do not hide it.
      const at = new Vector3(board.w / 2 + 38, 0, 38);
      view.group.position.copy(at);
      // Its two wires go round the holder and up into the screw terminal.
      const wires = [0, 1].map((i) => {
        const pad = pads.get(s.pads[i])!, end = stage.toWorld(pad);
        const from = new Vector3(at.x + FAN_WIRE_END[0], FAN_WIRE_END[1], at.z + FAN_WIRE_END[2] - i * 1.5);
        const pts = [from, new Vector3(from.x + 3, 0.8, from.z + 5 - i), new Vector3(from.x - 5, 0.8, from.z + 11 - i * 1.4), new Vector3(at.x - 12, 0.8, at.z + 13 - i * 1.4),
          new Vector3(end.x + 23, 9, 31 - i * 1.4), new Vector3(end.x + 15, 21, end.z + 9), new Vector3(end.x + 10, end.y + 4.5, end.z + 0.6), new Vector3(end.x + 4.2, end.y + 3.4, end.z)];
        const m = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts, false, 'centripetal'), 70, 0.6, 8), mats.plastic(i === 0 ? 0xcf1f1c : 0x1a1b1d, 0.5));
        m.castShadow = true;
        bench.add(m);
        return m;
      });
      loads.push({ ref: s.ref, view, wires, show(v) {
        const show = tested(v) && v.side === 'top';
        view.group.visible = show;
        for (const w of wires) w.visible = show;
        view.setOn(v.power.on && !!v.power.result?.outputs.some((o) => o.kind === 'motor' && o.ref === s.ref && o.on));
      } });
    } else if (s.package === 'jst-ph-2') {
      // The battery connects last. After a test that passed, it lies in front of its connector, and the action `battery` pushes the plug in.
      const view = buildLoad('lipo', mats);
      bench.add(view.group);
      // The cell lies on a block, so that its plug is at the height of the connector.
      const block = new Mesh(new BoxGeometry(LIPO.W + 6, 1, LIPO.L + 4), mats.plastic(0x2a2c30, 0.7));
      block.castShadow = block.receiveShadow = true;
      bench.add(block);
      let near = 0;
      loads.push({ ref: s.ref, view, wires: [block], show(v, dt) {
        const on = !!v.power.battery;
        view.group.visible = tested(v) && v.side === 'top' && cellShows(v) && !!parts.get(s.ref);
        block.visible = view.group.visible;
        if (!view.group.visible) { near = +on; return; }
        near = dt > 0 ? near + (+on - near) * Math.min(1, dt * 6) : near;
        moving = Math.abs(near - +on) > 0.002;
        if (!moving) near = +on;
        const pose = lipoPose(stage, board, s.ref, (1 - near) * CELL_GAP);
        view.group.position.copy(pose.position);
        view.group.quaternion.copy(pose.quaternion);
        block.scale.y = pose.rest;
        block.quaternion.copy(pose.quaternion);
        block.position.set(pose.centre.x, pose.rest / 2, pose.centre.z);
      } });
    }
  }

  // ------------------------------------------------------------------- sync

  let drawnResult: TestResult | null = null;
  let drawnOn = false;
  /** The powered board has a light or a radio, so the room light goes down. */
  let glow = false;

  function syncParts(view: SessionView): void {
    for (const [ref, p] of parts) {
      if (view.placed[ref]?.partId !== p.partId) { p.view.dispose(); parts.delete(ref); drawnResult = null; }
    }
    for (const [ref, p] of Object.entries(view.placed)) {
      let have = parts.get(ref);
      if (!have) {
        const type = getPart(p.partId);
        have = { partId: p.partId, view: buildPart(type, slots.get(ref)!, board, mats), rigid: !needsTrim(type.package) };
        stage.boardRoot.add(have.view.group);
        parts.set(ref, have);
        drawnResult = null;
      }
      have.view.setFlipped(p.flipped);
      const input = view.inputs?.[ref];
      if (input !== undefined) have.view.setInput?.(input);
      // The session clears the damage when the player takes the part out. A turned part stays damaged.
      have.view.setDamaged(!!view.world?.partHeat[ref]?.damaged);
    }
  }
  const same = (view: SessionView, ref: string) => {
    const a = worldParts[ref], b = view.placed[ref];
    return !!a && a.partId === b?.partId && a.flipped === b.flipped;
  };

  function syncOutputs(view: SessionView): void {
    // The battery supplies the board as the bench supply did.
    const { power } = view;
    const result = !tested(view) ? null : power.on ? power.result : power.battery ? power.last ?? power.result : view.phase === 'done' ? power.result : null;
    if (result === drawnResult && power.on === drawnOn) return;
    drawnResult = result;
    drawnOn = power.on;
    const by = new Map<string, OutputState>();
    for (const o of result?.outputs ?? []) if (o.kind === 'led' || o.kind === 'wave' || o.kind === 'radio') by.set(o.ref, o);
    const moves = (o: OutputState) => (o.kind === 'led' && !!o.blinkHz && o.blinkHz < 25) || o.kind === 'wave' || (o.kind === 'radio' && o.advertising) || (o.kind === 'motor' && o.on && power.on);
    lively = !!result?.outputs.some(moves);
    glow = by.size > 0;
    for (const [ref, p] of parts) p.view.setOutput(by.get(ref) ?? null);
  }

  function syncJoints(view: SessionView, heat: boolean): void {
    if (view.world !== world) {
      world = view.world;
      worldParts = { ...view.placed };
    }
    const shown: Record<string, JointState> = {};
    for (const p of board.pads) {
      const part = parts.get(p.slot);
      const live = world?.joints[p.id];
      if (live && part && same(view, p.slot)) {
        shown[p.id] = part.rigid ? uncut(live) : live;
        if (!part.rigid) part.view.setTrimmed(p.index, live.trimmed);
      } else {
        blank[p.id].hasLead = !!part;
        blank[p.id].lifted = !!live?.lifted;
        blank[p.id].damage = live?.damage ?? 0;
        shown[p.id] = blank[p.id];
        part?.view.setTrimmed(p.index, false);
      }
    }
    joints.update({
      joints: shown, bridges: (world?.bridges ?? []).filter((b) => shown[b.a].solder > 0 || shown[b.b].solder > 0),
      tip: world?.tip ?? coldTip, iron: world?.iron ?? STAND, alloy: project.alloy, braidOn: world?.braidOn ?? null,
    }, { heatView: heat, t: time });
  }

  /** Place where smoke leaves a part: its top on the parts side, or the board over it while the solder side is up. */
  function smokeAt(ref: string): Vector3 {
    const part = parts.get(ref)?.view, s = slots.get(ref) ?? board.slots[0];
    if (!part || stage.side !== 'top') return stage.toWorld({ x: s.x, z: s.z }, 1);
    return part.top();
  }
  const upright = new Vector3(), pose = new Quaternion();
  function syncBurns(dt: number): void {
    for (const [ref, b] of burns) {
      if (!b.puffed) {
        // The board can still turn over when the power goes on.
        b.wait -= dt;
        if (b.wait > 0 && upright.set(0, 1, 0).applyQuaternion(stage.boardRoot.getWorldQuaternion(pose)).y < 0.97) continue;
        b.puffed = true;
        fx.puff(smokeAt(ref));
      }
      b.left -= dt;
      if (b.left <= 0) burns.delete(ref); else fx.wisp(smokeAt(ref), dt);
    }
  }

  /** Flux smoke rises where flux burns now. */
  function syncSmoke(): void {
    if (!world) return;
    const burn = burning(world);
    if (burn) fx.smoke(burn.at, burn.level);
  }

  return {
    fx, tools,
    get glow() { return glow; },
    get lively() { return lively || moving || burns.size > 0; },
    sync(view, dt, { heat, ghost: want, toolAim }) {
      time += dt;
      syncParts(view);
      syncJoints(view, heat);
      syncOutputs(view);
      const key = want ? `${want.ref}|${want.partId}|${want.flipped}` : '';
      if (key !== (ghost?.key ?? '')) {
        ghost?.view.dispose();
        ghost = null;
        if (want) {
          const v = buildPart(getPart(want.partId), slots.get(want.ref)!, board, mats);
          v.setFlipped(want.flipped);
          v.setGhost(true);
          stage.boardRoot.add(v.group);
          ghost = { key, view: v };
        }
      }
      for (const p of parts.values()) p.view.tick(time);
      for (const l of loads) { l.show(view, dt); l.view.tick(time); }
      tools.update({
        iron: world?.iron ?? STAND, tip: world?.tip ?? coldTip, feed: world?.feed ?? NO_FEED, tool: view.tool, hand: view.hand,
        aim: toolAim, braidOn: world?.braidOn ?? null, board, meter: view.phase === 'test' || view.phase === 'solder' ? view.meter : { a: null, b: null },
      }, dt);
      if (dt > 0) { syncSmoke(); syncBurns(dt); }
      fx.update(dt);
    },
    loadPoints(view) {
      const out: Vector3[] = [];
      if (project.id === 'switch') out.push(new Vector3(board.w / 2 + 62, 0, 54), new Vector3(board.w / 2 + 54, 30, 38));
      if (board.slots.some((s) => s.package === 'wire-pair')) out.push(new Vector3(-board.w / 2 - 42, 28, 0));
      // The pouch cell lies in front of the board after a test that passed.
      const cell = project.battery && (view.power.battery || view.power.last?.works) ? board.slots.find((s) => s.package === 'jst-ph-2') : undefined;
      if (cell) out.push(lipoPose(stage, board, cell.ref, CELL_GAP + 14).position);
      return out;
    },
    burn(ref, waitForTop) { if (!burns.has(ref)) burns.set(ref, { wait: waitForTop ? TURN_S : 0, left: WISP_S, puffed: false }); },
    dispose() {
      ghost?.view.dispose();
      for (const l of loads) { l.view.dispose(); l.wires?.forEach((w) => { w.geometry.dispose(); w.removeFromParent(); }); }
      for (const p of parts.values()) p.view.dispose();
      parts.clear();
      bench.removeFromParent();
      tools.dispose();
      fx.dispose();
      joints.dispose();
      model.dispose();
      model.group.removeFromParent();
    },
  };
}

/** Where flux burns now, and how strongly (0 to 1). The strongest place counts. */
export function burning(world: IWorld): { at: Pt; level: number } | null {
  let best: { at: Pt; level: number } | null = null;
  const { iron, feed, tip } = world;
  for (const p of world.board.pads) {
    const j = world.joints[p.id];
    const heat = Math.max(j.padC, j.leadC);
    if (j.flux <= 0.02 || heat < 150) continue;
    const level = Math.min(1, j.flux * 0.55 * Math.min(1, (heat - 150) / 110) + (feed.melting && feed.jointId === p.id ? 0.4 : 0));
    if (level > 0.04 && (!best || level > best.level)) best = { at: p, level };
  }
  if (iron.where !== 'stand' && tip.blobFlux > 0.05 && tip.tempC > LIQUIDUS[world.alloy]) {
    const level = Math.min(1, tip.blobFlux);
    if (!best || level > best.level) best = { at: iron, level };
  }
  return best;
}
