/** The 3D stage: renderer, light, camera, bench, board holder, picking. Implements Stage from api.ts. */
import {
  ACESFilmicToneMapping, Color, DirectionalLight, Group, HemisphereLight, PCFShadowMap, PMREMGenerator, Plane, Raycaster, Scene, SpotLight,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { Mesh, type Material, type WebGLRenderTarget } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BoardDef, Pt, Side } from '../contract';
import type { Stage, StageOpts, ViewId } from './api';
import { BOARD_CLEARANCE, createProps } from './benchProps';
import { CameraRig, NEAR_ANGLES, bestAngle, framePose } from './camera';
import { createMats } from './materials';

const FLIP_S = 0.5;
/** Distance from the shadow centre to the key light. It stays below the lamp head, so the lamp does not shade the board. */
const KEY_DIST = 225;
const PICK_MARGIN = 15;
/** Room light at setDim(1), as a part of the normal light, and the time constant of the change, s. */
const DARKEST = 0.35, DIM_S = 0.12;

/** The stage also has a method for harnesses: hold the board at a flip progress from 0 (top) to 1 (bottom) and draw it. */
export interface TurnableStage extends Stage { setTurn(k: number): void }

export async function createStage(opts: StageOpts): Promise<Stage> {
  const { canvas } = opts;
  const test = !!opts.test;
  const still = test || !!opts.reducedMotion;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: test });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const mats = createMats();
  const boardRoot = new Group(), toolRoot = new Group();
  boardRoot.name = 'board';
  toolRoot.name = 'tools';
  const props = createProps(mats);
  scene.add(props.root, toolRoot);
  props.holder.flipper.add(boardRoot);

  // ------------------------------------------------------------------- light
  let envTarget: WebGLRenderTarget | null = null;
  const bakeEnvironment = () => {
    envTarget?.dispose();
    const pmrem = new PMREMGenerator(renderer), room = new RoomEnvironment();
    envTarget = pmrem.fromScene(room, 0.03);
    scene.environment = envTarget.texture;
    room.dispose();
    pmrem.dispose();
  };
  bakeEnvironment();
  const key = new DirectionalLight(0xffffff, 1);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 520;
  const fill = new HemisphereLight(0xffffff, 0xffffff, 1);
  // The pool of light from the desk lamp. No shadow map: the key light gives the shadows.
  const pool = new SpotLight(0xffd6a4, 0, 0, 0.8, 1, 0);
  pool.position.copy(props.lamp);
  scene.add(key, key.target, fill, pool, pool.target);
  const keyDir = new Vector3();
  /** Strength of each light at normal room light, and the present and the wanted dim level. */
  const full = { key: 1, fill: 1, pool: 0, env: 1 }, floor = new Color(), background = new Color();
  scene.background = background;
  let dim = 0, dimGoal = 0;
  const applyLight = () => {
    const k = 1 - (1 - DARKEST) * dim;
    key.intensity = full.key * k; fill.intensity = full.fill * k; pool.intensity = full.pool * k;
    scene.environmentIntensity = full.env * k;
    background.copy(floor).multiplyScalar(k);
    props.setLight(k);
  };
  const setTheme = (dark: boolean) => {
    props.setTheme(dark);
    // Seen only below the front edge of the desk: the floor in shadow.
    floor.set(dark ? 0x0b0d15 : 0x8f8c88);
    if (dark) keyDir.copy(props.lamp).normalize(); else keyDir.set(-0.52, 0.8, -0.2).normalize();
    key.color.set(dark ? 0xffe0bd : 0xfff4e6);
    full.key = dark ? 2.5 : 2.7;
    fill.color.set(dark ? 0x8fa6e0 : 0xeaf2ff);
    fill.groundColor.set(dark ? 0x2b2233 : 0xb9a890);
    full.fill = dark ? 0.3 : 0.4;
    full.pool = dark ? 1.3 : 0;
    full.env = dark ? 0.27 : 0.42;
    applyLight();
    invalidate();
  };
  const aimShadow = () => {
    const { target, shadow } = rig.pose, c = key.shadow.camera;
    key.target.position.copy(target);
    key.position.copy(target).addScaledVector(keyDir, KEY_DIST);
    c.left = c.bottom = -shadow;
    c.right = c.top = shadow;
    c.updateProjectionMatrix();
    const texel = (2 * shadow) / 2048;
    key.shadow.normalBias = texel * 1.6;
    key.shadow.bias = -0.00012;
    // Penumbra of about 1 mm on the bench, limited so that the filter does not break up.
    key.shadow.radius = Math.min(6, Math.max(1.6, 0.35 / texel));
  };

  // ------------------------------------------------------------ board, camera
  const rig = new CameraRig();
  const camera = rig.camera;
  let bw = 60, bh = 40, bt = 1.6;
  let side: Side = 'top';
  let view: ViewId = 'bench';
  let focus: Pt = { x: 0, z: 0 };
  let angles: { yaw: number; pitch: number } | undefined;
  /** Angles that the app asked for. They replace the automatic choice. */
  let asked: { yaw: number; pitch: number } | undefined;
  /** Flip progress: 0 shows the top, 1 shows the bottom. */
  let turn = 0;
  const goalOf = () => (side === 'top' ? 0 : 1);
  /** A pose set with `setTurn` stays until the next `setSide`. */
  let held = false;
  let width = 0, height = 0;

  const along = () => bw >= bh;
  const surfaceY = () => BOARD_CLEARANCE + bt;
  const toWorld = (p: Pt, lift = 0): Vector3 => {
    const m = side === 'top' ? 1 : -1;
    return along() ? new Vector3(p.x, surfaceY() + lift, p.z * m) : new Vector3(p.x * m, surfaceY() + lift, p.z);
  };
  const toBoard = (v: Vector3): Pt => {
    const m = side === 'top' ? 1 : -1;
    return along() ? { x: v.x, z: v.z * m } : { x: v.x * m, z: v.z };
  };
  const reframe = (immediate: boolean) => {
    if (!width) return;
    rig.goTo(framePose(view, width / height, { w: bw, h: bh, y: surfaceY(), focus: toWorld(focus), angles }), immediate || still);
    aimShadow();
    invalidate();
  };
  const poseBoard = () => {
    const k = turn * turn * (3 - 2 * turn);
    props.holder.flipper.rotation.x = Math.PI * k;
    // A wide board rises while it turns, so that its edge and its tall parts clear the bench.
    const need = Math.max(10, Math.min(bw, bh) / 2 + 8 - BOARD_CLEARANCE);
    const lift = need * Math.sin(Math.PI * k), axis = BOARD_CLEARANCE + bt / 2;
    props.holder.carriage.position.y = axis + lift;
    // The posts have two sliding stages. The middle tube rises half as far as the rod inside it.
    props.holder.middle.position.y = axis + lift / 2;
    props.root.updateMatrixWorld(true);
  };

  // ------------------------------------------------- free line of sight
  const sight = new Raycaster();
  const AROUND = Array.from({ length: 8 }, (_, i) => [0.8 * Math.cos((i * Math.PI) / 4), 0.8 * Math.sin((i * Math.PI) / 4)]);
  /**
   * Choose the camera angles of a near view: the first ones from which the parts do not hide the focus.
   * A focus that is not on a joint uses rays against the part models.
   * The test uses the final side of the board, so it also works at the start of a flip.
   */
  const findAngles = () => {
    angles = undefined;
    if (view !== 'close' && view !== 'inspect') return;
    if (asked) { angles = asked; return; }
    // A joint on the solder side: the board data gives the answer. buildBoard() stores the data on its group.
    const board = boardRoot.children.find((g) => g.name === 'board')?.userData.board as BoardDef | undefined;
    if (board && side === board.solderSide) {
      let near: string | null = null, d0 = 1.8;
      for (const p of board.pads) { const d = Math.hypot(p.x - focus.x, p.z - focus.z); if (d < d0) { d0 = d; near = p.id; } }
      if (near) { angles = bestAngle(board, near, view); return; }
    }
    const bodies: Mesh[] = [];
    for (const g of boardRoot.children) if (g.visible && g.name.startsWith('part-')) g.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && m.visible && (m.material as Material).depthWrite) bodies.push(m);
    });
    if (!bodies.length) return;
    const now = turn;
    turn = goalOf();
    poseBoard();
    const at = toWorld(focus, 0.25), dir = new Vector3(), from = new Vector3();
    let least = Infinity;
    for (const a of NEAR_ANGLES[view]) {
      const y = (a.yaw * Math.PI) / 180, p = (a.pitch * Math.PI) / 180;
      dir.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
      let hits = 0;
      for (const [dx, dz] of AROUND) {
        sight.set(from.set(at.x + dx, at.y, at.z + dz), dir);
        if (sight.intersectObjects(bodies, false).length) hits++;
      }
      if (hits < least) { least = hits; angles = a; }
      // The inner half of a surface pad lies under its part, so three free places are enough.
      if (hits <= 5) break;
    }
    turn = now;
    poseBoard();
  };

  // -------------------------------------------------------------------- loop
  const listeners = new Set<(dt: number) => void>();
  let raf = 0, last = 0, continuous = false, lost = false, dead = false;
  function invalidate(): void {
    if (!raf && !lost && !dead) raf = requestAnimationFrame(tick);
  }
  function frame(dt: number): boolean {
    for (const cb of [...listeners]) cb(dt);
    let moving = false;
    const goal = goalOf();
    if (turn !== goal && !held) {
      turn = goal > turn ? Math.min(goal, turn + dt / FLIP_S) : Math.max(goal, turn - dt / FLIP_S);
      poseBoard();
      moving = turn !== goal;
    }
    if (rig.step(dt)) moving = true;
    if (dim !== dimGoal) {
      dim += (dimGoal - dim) * (1 - Math.exp(-dt / DIM_S));
      if (Math.abs(dim - dimGoal) < 0.004) dim = dimGoal; else moving = true;
      applyLight();
    }
    aimShadow();
    if (!lost && width) renderer.render(scene, camera);
    return moving;
  }
  function tick(now: number): void {
    raf = 0;
    // After a pause, `last` is 0 and the first frame counts as one normal frame.
    const dt = last ? Math.min(0.1, Math.max(0, (now - last) / 1000)) : 1 / 60;
    const again = frame(dt) || continuous;
    last = again ? now : 0;
    if (again) invalidate();
    // A listener asked for one more frame: keep the clock running.
    else if (raf) last = now;
  }

  // ------------------------------------------------------------------ resize
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = test ? 1 : Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h || (w === width && h === height && ratio === renderer.getPixelRatio())) return;
    width = w; height = h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    reframe(true);
    // Setting the size clears the canvas. Draw at once to avoid an empty frame.
    if (!lost) renderer.render(scene, camera);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0; last = 0;
  };
  const onRestored = () => {
    lost = false;
    // Three.js uploads geometry and textures again by itself. The environment was drawn on the GPU, so draw it again.
    bakeEnvironment();
    invalidate();
  };
  // Added after the listeners of the renderer, so the renderer is ready when onRestored runs.
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // ----------------------------------------------------------------- picking
  const ray = new Raycaster(), ndc = new Vector2(), plane = new Plane(new Vector3(0, 1, 0), 0), hit = new Vector3();

  const stage: TurnableStage = {
    scene, camera, renderer, mats, boardRoot, toolRoot,
    anchors: props.anchors,
    get side() { return side; },
    setBoardSize(w, h, thickness) {
      bw = w; bh = h; bt = thickness;
      const yaw = along() ? 0 : Math.PI / 2;
      props.holder.setSize(Math.max(w, h), Math.min(w, h), thickness);
      props.holder.group.rotation.y = yaw;
      boardRoot.rotation.y = -yaw;
      boardRoot.position.y = thickness / 2;
      poseBoard();
      reframe(false);
      invalidate();
    },
    setView(next: ViewId, at?: Pt | null, immediate = false, keepSide = false) {
      const keep = keepSide && next === view;
      view = next;
      if (at !== undefined) focus = at ? { x: at.x, z: at.z } : { x: 0, z: 0 };
      if (!keep) findAngles();
      reframe(immediate);
    },
    setAngles(a) { asked = a ?? undefined; },
    setSide(next, immediate = false) {
      if (next === side && !immediate) return;
      held = false;
      side = next;
      if (immediate || still) { turn = goalOf(); poseBoard(); }
      findAngles();
      reframe(immediate);
      invalidate();
    },
    get turning() { return !held && turn !== goalOf(); },
    setDim(level) {
      const next = Math.min(1, Math.max(0, level));
      if (next === dimGoal) return;
      dimGoal = next;
      if (test) { dim = next; applyLight(); }
      invalidate();
    },
    pick(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2);
      ray.setFromCamera(ndc, camera);
      plane.constant = -surfaceY();
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      if (Math.abs(hit.x) > bw / 2 + PICK_MARGIN || Math.abs(hit.z) > bh / 2 + PICK_MARGIN) return null;
      return toBoard(hit);
    },
    toWorld,
    project(p, lift = 0) {
      const r = canvas.getBoundingClientRect(), v = toWorld(p, lift).project(camera);
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    invalidate,
    setContinuous(on) { continuous = on; if (on) invalidate(); },
    onFrame(cb) { listeners.add(cb); return () => { listeners.delete(cb); }; },
    setTheme,
    resize,
    renderNow() { frame(0); },
    setTurn(k) { held = true; turn = k; poseBoard(); renderer.render(scene, camera); },
    dispose() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      listeners.clear();
      props.dispose();
      mats.dispose();
      key.dispose();
      pool.dispose();
      fill.dispose();
      envTarget?.dispose();
      scene.clear();
      renderer.dispose();
    },
  };

  stage.setBoardSize(bw, bh, bt);
  setTheme(false);
  resize();
  await renderer.compileAsync(scene, camera);
  invalidate();
  return stage;
}
