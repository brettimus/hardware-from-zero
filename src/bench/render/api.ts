/**
 * Solder Bench: render-layer contract. Types only.
 *
 * World units are millimetres. Y is up. The bench surface is the plane y = 0 in world space.
 *
 * Board frame (the local frame of Stage.boardRoot): local x = board x, local z = board z
 * (see contract.ts), local y = 0 is the TOP surface of the board and y = -thickness is the
 * BOTTOM surface. Things on the top side extend toward +y; things on the bottom side extend
 * toward -y. The stage turns boardRoot over to show the bottom side, so builders of board
 * content never deal with the flip.
 */
import type * as THREE from 'three';
import type { Pt, Side } from '../contract';

export type ViewId = 'bench' | 'board' | 'close' | 'inspect';

/** Shared materials. Builders take a Mats argument and never create their own look for these surfaces. */
export interface Mats {
  /** Bright solder. Joint meshes clone it to vary roughness per joint. */
  solder: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  /** Gold-coloured pad finish. */
  gold: THREE.MeshStandardMaterial;
  /** Tinned part leads and header pins. */
  tin: THREE.MeshStandardMaterial;
  /** Chromed iron barrel and tip plating. */
  steel: THREE.MeshStandardMaterial;
  /** Black epoxy of IC bodies. */
  epoxy: THREE.MeshStandardMaterial;
  /** Beige ceramic of chip parts and resistor bodies. */
  ceramic: THREE.MeshStandardMaterial;
  /** White silkscreen ink. */
  silk: THREE.MeshStandardMaterial;
  /** Board laminate edge. */
  fr4: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  /** Solder mask in a board colour. Cached per colour. */
  mask(color: 'green' | 'purple' | 'black' | 'blue' | 'tan'): THREE.MeshPhysicalMaterial;
  /** Opaque plastic in any colour. Cached per colour and gloss. */
  plastic(hex: number, gloss?: number): THREE.MeshStandardMaterial;
  /** Tinted clear plastic, for LED lenses. Cached per colour. */
  lens(hex: number): THREE.MeshPhysicalMaterial;
  /** Painted metal, for example an electrolytic can sleeve. Cached. */
  paint(hex: number): THREE.MeshStandardMaterial;
  dispose(): void;
}

export interface StageOpts {
  canvas: HTMLCanvasElement;
  /** Test mode: device pixel ratio 1, preserveDrawingBuffer, no camera easing. */
  test?: boolean;
  reducedMotion?: boolean;
}

export interface Stage {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly mats: Mats;
  /** Holds the board and everything fixed to it. See the board frame above. */
  readonly boardRoot: THREE.Group;
  /** Holds tools and effects that live in world space. */
  readonly toolRoot: THREE.Group;
  /** World positions of fixed bench places. */
  readonly anchors: { stand: THREE.Vector3; wool: THREE.Vector3; spool: THREE.Vector3; tray: THREE.Vector3; supply: THREE.Vector3 };
  readonly side: Side;
  /** Size the board holder and the camera framing for a board of w x h mm. Call before the first frame of a project. */
  setBoardSize(w: number, h: number, thickness: number): void;
  /**
   * Move the camera to a preset. `focus` is a board point to centre on in 'close'.
   * In the near views the camera chooses the side of the board from which no part hides the focus.
   * `keepSide`: the camera keeps its present angles, for a view that moves with the pointer. It has no effect when the preset changes.
   */
  setView(view: ViewId, focus?: Pt | null, immediate?: boolean, keepSide?: boolean): void;
  /** Camera angles in degrees for all near views, from the next setView() on. Null: the stage chooses them. */
  setAngles(a: { yaw: number; pitch: number } | null): void;
  /** Turn the board over, with an animation unless immediate. */
  setSide(side: Side, immediate?: boolean): void;
  /** True while the board turns from one side to the other. The app ignores board presses during this time. */
  readonly turning: boolean;
  /** Dim the room light so that LEDs and other lights on the board are clear. 0 = normal light, 1 = darkest (about 35% of the normal light). Eased over about 0.4 s. */
  setDim(level: number): void;
  /** Screen point to board point on the visible surface. Null when the ray misses the board plane by more than a 15 mm margin. */
  pick(clientX: number, clientY: number): Pt | null;
  /** World position of a board point on the visible surface, `lift` mm above it. */
  toWorld(p: Pt, lift?: number): THREE.Vector3;
  /** Client pixel position of a board point on the visible surface. */
  project(p: Pt, lift?: number): { x: number; y: number };
  /** Ask for one frame. Rendering is on demand. */
  invalidate(): void;
  /** Render every frame while true (soldering in progress, animations). */
  setContinuous(on: boolean): void;
  /** Called before each rendered frame with the frame time in seconds. Returns an unsubscribe function. */
  onFrame(cb: (dt: number) => void): () => void;
  setTheme(dark: boolean): void;
  resize(): void;
  /** Render one frame now. For tests. */
  renderNow(): void;
  dispose(): void;
}

/** Implemented in render/stage.ts as: export async function createStage(opts: StageOpts): Promise<Stage> */
export type CreateStage = (opts: StageOpts) => Promise<Stage>;
