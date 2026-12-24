/**
 * Solder Bench: shared contract.
 *
 * Every module of the game imports its cross-module types from this file.
 * This file has no imports and no runtime code except small constants, so the
 * simulation can run in Node without a DOM or Three.js.
 *
 * Units: millimetres, seconds, degrees Celsius, ohms, farads, volts, amperes.
 * Solder volume is in cubic millimetres. Money is in fen (1/100 of a yuan).
 *
 * Board coordinates: a point on the board plane is { x, z }. The origin is the
 * board centre. Seen from the TOP side, +x is right and +z is toward the
 * player. The same { x, z } names the same physical place on both sides; the
 * renderer mirrors the view when the board is flipped.
 */

export type Side = 'top' | 'bottom';
export interface Pt { x: number; z: number }

// ---------------------------------------------------------------- materials

export type Alloy = 'sac305' | 'sn63';
/** Temperature at which the alloy is fully liquid. */
export const LIQUIDUS: Record<Alloy, number> = { sac305: 217, sn63: 183 };
export const AMBIENT_C = 25;

export type TipKind = 'conical' | 'chisel';

// -------------------------------------------------------------------- parts

export type PackageId =
  | 'axial'        // resistor or diode with two wire leads, 10.16 mm between pads
  | 'led-5mm'      // through-hole LED, 2.54 mm between pads
  | 'radial-cap'   // electrolytic can, 2.54 mm between pads
  | 'disc-cap'     // ceramic disc, 5.08 mm between pads
  | 'dip-8'        // 2 rows of 4, 2.54 mm pitch, 7.62 mm between rows
  | 'header'       // 1 x N pin header, 2.54 mm pitch (N = pins)
  | 'to-92'        // 3 leads in a row, 2.54 mm pitch (footprint spread)
  | 'to-220'       // 3 leads in a row, 2.54 mm pitch, tab upright
  | 'coin-holder'  // CR2032 holder, 2 pins, 20.5 mm between pads
  | 'slide-switch' // 3 pins in a row, 2.54 mm pitch
  | 'terminal-2'   // 2-way screw terminal, 5.08 mm pitch
  | 'wire-pair'    // red and black wire soldered into 2 holes, 5.08 mm pitch
  | '0805'         // 2.0 x 1.25 mm chip, 2 pads
  | 'sot-23'       // 3 leads: 1 and 2 on one side, 3 on the other
  | 'sot-23-5'     // 5 leads: 1,2,3 on one side, 4,5 on the other
  | 'jst-ph-2'     // surface-mount 2-pin battery connector, 2.0 mm pitch
  | 'module-edge'  // radio module with castellated edge pads, 1.27 mm pitch, pins/2 per long side
  | 'breakout-4';  // small sensor board with 4 castellated pads in a row, 2.54 mm pitch

export type PartKind =
  | 'resistor' | 'led' | 'capacitor' | 'diode' | 'ic' | 'socket' | 'header'
  | 'transistor' | 'mosfet' | 'regulator' | 'switch' | 'holder' | 'terminal'
  | 'connector' | 'wire' | 'module' | 'sensor';

export interface PartProps {
  /** LED or body colour name. */
  color?: 'red' | 'green' | 'blue' | 'yellow' | 'white' | 'black' | 'orange';
  /** LED forward voltage. */
  vf?: number;
  /** Maximum continuous current in mA (LED), or drain current (MOSFET). */
  maxMa?: number;
  /** Maximum working voltage (capacitor, regulator input). */
  voltsMax?: number;
  /** MOSFET: gate voltage needed to switch fully on. */
  vgsOn?: number;
  /** Behaviour model that a project's evaluate() can test for, for example 'ne555', 'mcp73831', 'ldo-3v3'. */
  model?: string;
  /** Names of pins 1..n, for example ['GND','TRIG','OUT','RESET','CTRL','THRES','DISCH','VCC']. */
  pinNames?: string[];
  /** Heat limit of the part body: lead temperature above heatLimitC adds heat dose; damaged when the dose passes heatLimitS seconds. */
  heatLimitC?: number;
  heatLimitS?: number;
  /** Thick leads or a metal tab: thermal mass multiplier of the lead (default 1). */
  leadMass?: number;
}

export interface PartMarking {
  /** Resistor colour bands, in order, for example ['red','red','brown','gold']. */
  bands?: string[];
  /** Printed code, for example '103' on a chip resistor or '104' on a disc capacitor. */
  code?: string;
  /** Printed text, for example 'NE555P' or '10uF 25V'. */
  text?: string;
}

/**
 * One catalogue entry. Id convention (lower case, hyphens):
 *   res-<value>-<pkg>   res-220r-axial, res-10k-axial, res-4k7-0805
 *   cap-<value>-<pkg>   cap-10u-radial, cap-10n-disc, cap-100n-0805
 *   led-<color>-<pkg>   led-red-5mm, led-green-0805
 *   <kind>-<model>-<pkg> ic-ne555-dip8, soc-dip8, mos-irlz44n-to220, dio-1n5819-axial
 * Values use r, k, m for ohms and p, n, u for farads, with the letter as the decimal point (4k7, 2u2).
 */
export interface PartType {
  id: string;
  kind: PartKind;
  package: PackageId;
  /** Pin count. */
  pins: number;
  /** Full name for the shop card, for example 'Resistor 220 Ω, 1/4 W'. */
  name: string;
  /** Short label, for example '220 Ω'. */
  short: string;
  /** Ohms for resistors, farads for capacitors. */
  value?: number;
  /** True when the direction of the part matters electrically. */
  polarized?: boolean;
  props?: PartProps;
  marking?: PartMarking;
  priceFen: number;
  /** Smallest quantity a stall sells. */
  minQty: number;
  /** One plain sentence that says what the part is for. */
  blurb: string;
}

// -------------------------------------------------------------------- board

export interface PadDef {
  id: string;
  x: number;
  z: number;
  /** Side on which this pad is soldered. Equal to BoardDef.solderSide. */
  side: Side;
  /** tht: ring with a hole and a lead through it. smd: flat pad with a part terminal on it. edge: flat pad under a castellated module edge. */
  kind: 'tht' | 'smd' | 'edge';
  shape: 'round' | 'rect';
  /** Size along x and along z. For a round pad both are the diameter. */
  w: number;
  h: number;
  /** Hole diameter, tht only. */
  hole?: number;
  /** Electrical net of the copper that this pad belongs to. */
  net: string;
  /** True when the pad joins a large copper area and so needs more heat. */
  plane?: boolean;
  /** Slot and 1-based pad index within the slot. */
  slot: string;
  index: number;
}

export interface SlotDef {
  /** Reference designator, for example 'R1'. Unique on the board. */
  ref: string;
  package: PackageId;
  pins: number;
  /** Centre of the footprint and its rotation in degrees about the board normal. */
  x: number;
  z: number;
  rot: 0 | 90 | 180 | 270;
  /** solder: the part has joints on `pads`. plug: the part pushes into the socket in slot `into` and has no joints. */
  mount: 'solder' | 'plug';
  into?: string;
  /** Pad ids in pad-index order 1..n. Empty for mount 'plug'. */
  pads: string[];
  /** True when a part placed the wrong way round is an error to detect. */
  polarized: boolean;
  /** What the brief says this position needs, for example 'Resistor that limits the LED to about 5 mA'. */
  want: string;
  /** Catalogue id of one correct part for this slot. Used by the emergency drawer, by bots and by tests. Never shown before the player asks. */
  answer: string;
  /** Part type supplied with the kit for this slot. When set, the player does not shop for it. */
  given?: string;
}

/** A part as placed on the board. */
export interface PlacedPart {
  ref: string;
  partId: string;
  /**
   * False: pin 1 of the part sits on pad index 1 (the reference orientation).
   * True: the part is turned 180 degrees. Pin mapping when flipped:
   *   dip-8 and module-edge: pad k holds pin ((k - 1 + n/2) mod n) + 1.
   *   every other package: pad k holds pin n + 1 - k.
   */
  flipped: boolean;
}

export interface TraceDef { net: string; side: Side; width: number; pts: Pt[] }

export type SilkDef =
  | { kind: 'text'; side: Side; x: number; z: number; text: string; size: number; rot?: number }
  | { kind: 'line'; side: Side; pts: Pt[]; width?: number }
  | { kind: 'rect'; side: Side; x: number; z: number; w: number; h: number }
  | { kind: 'circle'; side: Side; x: number; z: number; r: number; filled?: boolean };

/** A named place where the player can put a multimeter probe. Every pad is also a probe place (id = pad id). */
export interface ProbePoint { id: string; label: string; x: number; z: number; side: Side; net: string }

export interface BoardDef {
  w: number;
  h: number;
  thickness: number;
  color: 'green' | 'purple' | 'black' | 'blue' | 'tan';
  /** The one side on which all joints of this board are made. Through-hole boards use 'bottom'; surface-mount boards use 'top'. */
  solderSide: Side;
  pads: PadDef[];
  slots: SlotDef[];
  traces: TraceDef[];
  silk: SilkDef[];
  probes: ProbePoint[];
}

// -------------------------------------------------------------- simulation

export interface TipState {
  kind: TipKind;
  /** Set point and present temperature. */
  setC: number;
  tempC: number;
  /** 0 = clean metal, 1 = black oxide that barely passes heat. */
  oxide: number;
  /** 0 = bare plating, 1 = covered with a thin film of fresh solder. */
  tinned: number;
  /** Solder carried on the tip (mm³) and the flux still alive in it (0..1). */
  blob: number;
  blobFlux: number;
}

export interface IronState {
  /** stand: in its holder. air: held above the board. down: resting on the board at (x, z). */
  where: 'stand' | 'air' | 'down';
  x: number;
  z: number;
  /** Joint that the tip touches, with thermal coupling 0..1 to the pad and to the lead. Null joint when the tip touches bare board. */
  joint: string | null;
  padK: number;
  leadK: number;
  /** True when wick braid lies between the tip and the joint. */
  onBraid: boolean;
}

export interface FeedState {
  /** True while the player pushes the solder wire in. */
  active: boolean;
  x: number;
  z: number;
  /** What the wire end touches. joint: pad, lead or solder of jointId. tip: the iron tip. board: bare board. */
  target: 'joint' | 'tip' | 'board';
  jointId: string | null;
  /** True when the touched surface is hot enough and the wire is melting. */
  melting: boolean;
  /** Total wire used in this session, mm of 0.8 mm wire. */
  usedMm: number;
}

export interface JointState {
  /** Same as the pad id. */
  id: string;
  /** True when a part lead or terminal is present at this pad. */
  hasLead: boolean;
  padC: number;
  leadC: number;
  /** Solder on the joint, and the amount that makes an ideal joint here. */
  solder: number;
  target: number;
  /** none: no solder. liquid: molten. solid: frozen. */
  phase: 'none' | 'liquid' | 'solid';
  /** Active flux, 0..1. */
  flux: number;
  /** How far solder has wetted each surface, 0..1. */
  wetPad: number;
  wetLead: number;
  /** Charred flux residue, 0..1. */
  burnt: number;
  /** Surface texture of the solder: 0 = smooth, 1 = rough and grainy. */
  grain: number;
  /** True when the joint moved while it froze. */
  disturbed: boolean;
  /** Heat damage to the pad bond, 0..1. The pad lifts at 1. */
  damage: number;
  lifted: boolean;
  /** tht only: true after the lead is cut short. */
  trimmed: boolean;
  /** Highest pad and lead temperature while solder was fed or liquid in the latest heating. Used for feedback. */
  peakPadC: number;
  peakLeadC: number;
  /** Number of times this joint was heated above the melting point after it arrived on the board already soldered (a repair job). Absent or 0 for a joint that the player made. */
  reheats?: number;
}

export interface BridgeState { a: string; b: string; solder: number }

export interface PartHeat {
  dose: number;
  damaged: boolean;
  /** dose as a fraction of the limit of the part, 0..1 and above. */
  frac?: number;
}

export type Defect =
  | 'lifted-pad' | 'part-damaged' | 'bridge' | 'no-solder' | 'cold-pad' | 'cold-lead'
  | 'disturbed' | 'starved' | 'excess' | 'burnt' | 'untrimmed';

export type Electrical = 'ok' | 'weak' | 'open';

export interface JointReport {
  id: string;
  grade: 'good' | 'usable' | 'rework';
  score: number;
  /** The first cause, in the fixed order of the Defect list above, or null for a good joint. */
  defect: Defect | null;
  /** All defects found, in the same order. */
  defects: Defect[];
  electrical: Electrical;
  /** One sentence that states what happened, with numbers where they help. */
  cause: string;
  /** One sentence that states what to do next time or how to repair it. */
  fix: string;
}

export interface TraceSample {
  t: number;
  padC: number;
  leadC: number;
  tipC: number;
  contact: boolean;
  /** 0 none, 1 feeding the joint, 2 feeding the tip. */
  feed: 0 | 1 | 2;
  solder: number;
}

export type SimEvent =
  | { type: 'contact'; joint: string | null }
  | { type: 'lift' }
  | { type: 'melt-start'; target: 'joint' | 'tip'; joint: string | null }
  | { type: 'melt-stop' }
  | { type: 'wire-cold'; joint: string | null }
  | { type: 'flow'; joint: string }
  | { type: 'freeze'; joint: string }
  | { type: 'disturbed'; joint: string }
  | { type: 'bridge'; a: string; b: string }
  | { type: 'bridge-cleared'; a: string; b: string }
  | { type: 'pad-lifted'; joint: string }
  | { type: 'part-damaged'; ref: string }
  /** The heat dose of a part passed 60% of its limit. Sent once per heating, again only after the part cooled below 40%. */
  | { type: 'part-hot'; ref: string }
  /** The damage of a pad passed 0.5. Sent once per joint. */
  | { type: 'pad-hot'; joint: string }
  | { type: 'flux-burnt'; joint: string }
  | { type: 'tip-blob' }
  | { type: 'wicked'; joint: string };

export interface WorldInit {
  board: BoardDef;
  alloy: Alloy;
  /** Parts on the board, with their catalogue entries. */
  parts: { placed: PlacedPart; type: PartType }[];
  /** Starting joint and bridge states, for a board that arrives already soldered. */
  preset?: { joints?: Record<string, Partial<JointState>>; bridges?: BridgeState[] };
  seed: number;
  /** What the player has in this project, so that report sentences only suggest repairs that are possible. */
  help?: { tools: ToolId[]; freeRetry: boolean };
  /** Condition of the tip when the project starts. Default: clean and tinned. */
  tip?: { oxide?: number; tinned?: number };
}

/** The physical state of one board on the bench while the player solders it. Implemented in sim/world.ts. */
export interface IWorld {
  readonly board: BoardDef;
  readonly alloy: Alloy;
  readonly time: number;
  readonly tip: TipState;
  readonly iron: IronState;
  readonly feed: FeedState;
  readonly joints: Record<string, JointState>;
  readonly bridges: BridgeState[];
  readonly partHeat: Record<string, PartHeat>;
  /** Joint that wick braid lies on, or null. */
  readonly braidOn: string | null;

  /** Advance the simulation. Any dt is accepted; the world runs fixed substeps inside. */
  step(dt: number): void;
  /** Events since the last call, oldest first. */
  takeEvents(): SimEvent[];

  /** Move the iron in the air above p. No thermal effect. */
  ironHover(p: Pt): void;
  /** Rest the tip on the board at p. The world finds the joint and the coupling from the geometry. */
  ironDown(p: Pt): void;
  /** Lift the tip off the board. Braid under the tip lifts with it. */
  ironUp(): void;
  /** Put the iron back in its stand. */
  ironHome(): void;
  setTemp(c: number): void;
  setTip(kind: TipKind): void;
  /** Wipe the tip on brass wool: removes the blob and loose oxide, and most of the tinning. */
  wipe(): void;
  /** Melt a little fresh solder onto the tip: restores tinning. Uses wire. */
  tin(): void;
  /** Push the wire end in at p (call every frame while pushing). Null stops the feed. */
  feedAt(p: Pt | null): void;
  applyFlux(jointId: string): void;
  layBraid(jointId: string | null): void;
  trim(jointId: string): void;
  /** Move or knock a part, for example when the board is flipped. Liquid joints of that part become disturbed. Null means every part. */
  nudge(ref: string | null): void;
  /** Remove all solder from a joint and restore the pad, for practice levels only. */
  resetJoint(jointId: string): void;

  report(jointId: string): JointReport;
  reports(): JointReport[];
  electrical(jointId: string): Electrical;
  trace(jointId: string): TraceSample[];
}

// ------------------------------------------------------------------ circuit

export type PinRef = [ref: string, pin: number | string];

/** What a project's evaluate() can ask about the assembled board. Implemented in sim/circuit.ts. */
export interface CircuitCtx {
  supply: { volts: number; limitMa: number };
  /** The part in a slot, or null when the slot is empty. */
  part(ref: string): { type: PartType; flipped: boolean; damaged: boolean } | null;
  /** State of the joint that holds this pin of this part (after the flip mapping). 'open' when there is no part. */
  joint(ref: string, pin: number | string): Electrical;
  /** Net that the pin reaches through its joint, after bridges merge nets. Null when the joint is open. */
  net(ref: string, pin: number | string): string | null;
  /** True when both pins reach the same merged net. */
  same(a: PinRef, b: PinRef): boolean;
  /** True when the pin reaches the named board net (after bridges). */
  on(a: PinRef, net: string): boolean;
  /** True when two board nets are joined by a bridge. */
  shorted(netA: string, netB: string): boolean;
  /** True when any joint on the path is 'weak'. Weak joints work at first and fail in the tap test. */
  weak(...pins: PinRef[]): boolean;
  /** Seeded random number, 0..1. */
  rng(): number;
  /** Position of a control that the player can move during the test (ProjectDef.inputs). 0 when the project has no such input. */
  input?(ref: string): 0 | 1;
}

export type OutputState =
  | { kind: 'led'; ref: string; on: boolean; brightness: number; blinkHz?: number; burnt?: boolean }
  | { kind: 'motor'; ref: string; on: boolean }
  | { kind: 'smoke'; ref: string }
  | { kind: 'radio'; ref: string; advertising: boolean; name?: string }
  | { kind: 'wave'; ref: string; ok: boolean; bpm?: number }
  | { kind: 'text'; ref: string; label: string; value: string; ok: boolean };

export interface Symptom {
  /** What the player can observe, for example 'The LED stays dark.' */
  text: string;
  /** Hint step 2: where to look. */
  area: string;
  /** Hint step 3: the cause and the repair. */
  cause: string;
  /** Slots or pads involved. */
  refs: string[];
}

export interface TestResult {
  works: boolean;
  supply: { volts: number; ma: number; limited: boolean };
  outputs: OutputState[];
  /** Empty when the board works. */
  symptoms: Symptom[];
  /** One sentence shown when the board works, for example 'The LED blinks about once per second.' */
  summary: string;
}

export interface MeterReading {
  mode: 'continuity';
  /** Resistance in ohms. Infinity when open. */
  ohms: number;
  beep: boolean;
  /** One short sentence that explains the reading, for example 'These two pads share a copper trace.' */
  note: string;
}

// ------------------------------------------------------------------ project

export type ToolId = 'solder' | 'flux' | 'braid' | 'cutters' | 'meter';

export interface StallItem { partId: string; /** Label on the drawer. May be vague or absent, so that the player reads the marking. */ label?: string }
export interface StallDef { id: string; name: string; blurb: string; items: StallItem[] }

export interface CoachStep {
  id: string;
  /** Shown when this condition first becomes true. The session defines the condition names; see game/coach.ts. */
  when: string;
  text: string;
}

export interface ProjectDef {
  id: string;
  /** 1-based order in the level list. */
  n: number;
  title: string;
  /** One sentence under the title. */
  tagline: string;
  /** What the player learns: 2 to 4 short lines. */
  lessons: string[];
  /** The customer order or the reason for the build: 1 to 3 short sentences. */
  story: string;
  /** Related chapters of the site. */
  chapters: { slug: string; label: string }[];
  board: BoardDef;
  alloy: Alloy;
  supply: { volts: number; limitMa: number; label: string };
  /** Inline SVG markup of the schematic, viewBox based, drawn with currentColor. */
  schematic: string;
  /** Null when all parts are supplied. */
  shop: { budgetFen: number; stalls: StallDef[] } | null;
  /** Parts already on the board and joints already made, for a repair job. */
  preset?: { placed: PlacedPart[]; joints?: Record<string, Partial<JointState>>; bridges?: BridgeState[] };
  tools: ToolId[];
  tips: TipKind[];
  help: {
    /** live: pad and lead temperatures show while soldering. replay: only in the inspection replay. */
    heatView: 'live' | 'replay';
    /** True when one press removes the solder from a joint so that the player can try again. */
    freeRetry: boolean;
  };
  coach: CoachStep[];
  /** Tip condition at the start, for a project that teaches tip care first. */
  startTip?: { oxide?: number; tinned?: number };
  rules?: {
    /** True: the player can turn or remove a soldered part only after the solder is removed from all of its joints (each joint below 20% of its target). */
    desolderFirst?: boolean;
  };
  /** Controls on the board that the player can move during the test, for example a slide switch. `states` are the labels of position 0 and position 1. Every input starts at 0. */
  inputs?: { ref: string; label: string; states: [string, string] }[];
  /**
   * A battery that the player connects as the last step. The action is possible when the latest test passed and the supply is off.
   * `ref` is the connector slot. `text` is the sentence shown after the battery is in, for example 'The board runs from the battery. The radio advertises.'
   */
  battery?: { ref: string; text: string };
  /** Decide what the powered board does. Pure and deterministic for a given ctx. */
  evaluate(ctx: CircuitCtx): TestResult;
}

// ------------------------------------------------------------------ session

export type Phase = 'brief' | 'shop' | 'place' | 'solder' | 'inspect' | 'test' | 'done';

/** Where the tip sits on a joint when the player uses the keyboard. */
export type Spot = 'pad' | 'both' | 'lead';

export type Action =
  | { type: 'phase'; phase: Phase }
  // shop
  | { type: 'buy'; partId: string; qty: number }
  | { type: 'unbuy'; partId: string; qty: number }
  // place
  | { type: 'place'; ref: string; partId: string; flipped?: boolean }
  | { type: 'turn'; ref: string }
  | { type: 'unplace'; ref: string }
  | { type: 'flip' }
  // pointer path
  | { type: 'aim'; p: Pt | null }
  | { type: 'press' }
  | { type: 'release' }
  // keyboard path
  | { type: 'select'; joint: string }
  | { type: 'spot'; spot: Spot }
  | { type: 'feed-target'; target: 'joint' | 'tip' }
  // iron and tools
  | { type: 'lift' }
  | { type: 'wipe' }
  | { type: 'tin' }
  | { type: 'temp'; c: number }
  | { type: 'tip'; kind: TipKind }
  | { type: 'tool'; tool: ToolId }
  | { type: 'retry'; joint: string }
  | { type: 'trim-all' }
  // test
  | { type: 'probe'; a: string; b: string }
  | { type: 'power'; on: boolean }
  | { type: 'tap' }
  | { type: 'hint' }
  /** Move a control of ProjectDef.inputs. With the power on, the test result is calculated again. */
  | { type: 'input'; ref: string; value: 0 | 1 }
  /** Plug the battery of ProjectDef.battery in. Refused unless the latest test passed and the power is off. */
  | { type: 'battery' }
  | { type: 'finish' };

export type GameEvent =
  | SimEvent
  | { type: 'phase'; phase: Phase }
  | { type: 'bought'; partId: string }
  | { type: 'placed'; ref: string }
  | { type: 'unplaced'; ref: string }
  | { type: 'flipped'; side: Side }
  | { type: 'wipe' }
  | { type: 'tin' }
  | { type: 'flux'; joint: string }
  | { type: 'braid'; joint: string | null }
  | { type: 'snip'; joint: string }
  | { type: 'probe'; reading: MeterReading }
  | { type: 'power'; on: boolean; result: TestResult | null }
  | { type: 'input'; ref: string; value: 0 | 1 }
  | { type: 'battery' }
  | { type: 'coach'; id: string; text: string }
  /** Something happened that the player should know, for example 'The bridge is gone.' Shown for a few seconds and announced. */
  | { type: 'notice'; text: string }
  | { type: 'refused'; reason: string };

export interface Habits {
  /** Each is true when the player showed the habit at least once in this project, false when the player broke it, undefined when it did not come up. */
  wipedTip?: boolean;
  tinnedTip?: boolean;
  heatedBoth?: boolean;
  fedJoint?: boolean;
  solderOffFirst?: boolean;
  checkedShorts?: boolean;
  trimmedLeads?: boolean;
  ironHome?: boolean;
}

export interface Score {
  /** 0..3: works at power-on; every joint good and every lead cut; within budget with no damaged part. */
  stars: number;
  works: boolean;
  /** Every joint has grade good, and every through-hole lead that can be cut is cut. */
  allGood: boolean;
  thrifty: boolean;
  jointAvg: number;
  spentFen: number;
  /** One plain sentence for each missing star, that names the joints or parts, for example 'J1 pad 4 and R1 pad 2 are not good.' Empty with 3 stars. */
  missing?: string[];
}

/** Everything the renderer and the interface need to draw one frame. */
export interface SessionView {
  project: ProjectDef;
  phase: Phase;
  /** Null before the place phase. */
  world: IWorld | null;
  /** Side of the board that faces the player. */
  side: Side;
  tool: ToolId;
  /** Which hand the pointer moves now. */
  hand: 'iron' | 'tool';
  aim: Pt | null;
  /** Keyboard selection. */
  selection: { joint: string | null; spot: Spot; feedTarget: 'joint' | 'tip' };
  walletFen: number;
  spentFen: number;
  /** Parts owned and not yet placed: part id to count. */
  inventory: Record<string, number>;
  placed: Record<string, PlacedPart>;
  meter: { a: string | null; b: string | null; reading: MeterReading | null };
  /** `result` is the result while the power is on. `last` is the latest result of a power-on of the present board, kept after power-off and cleared when the board changes. */
  power: { on: boolean; result: TestResult | null; last?: TestResult | null; hintLevel: 0 | 1 | 2 | 3; /** True after the battery of ProjectDef.battery is plugged in. */ battery?: boolean };
  /** Positions of ProjectDef.inputs. */
  inputs?: Record<string, 0 | 1>;
  /** Set when the latest test failed and the board has not changed since: the parts and pads of the first symptom, and its text. The place and solder steps mark them and move the camera to them. */
  repair?: { refs: string[]; text: string } | null;
  /** Joints with solid solder, joints in total, and the nearest joint that still has no solder (null when none). Only joints that have a lead count. */
  progress?: { done: number; total: number; next: string | null };
  /** A plug part (an IC for a socket) that can go in now: its socket is soldered and nothing more needs heat there. Null when none. */
  plug?: { ref: string; into: string } | null;
  /** Set while the player takes a part off a board where the solder must come off first: the part, and its joints that still hold it. Null in all other cases. */
  removing?: { ref: string; left: string[] } | null;
  /** Through-hole leads that are still long and can be cut (pad ids). */
  untrimmed?: string[];
  /** Joints whose result card the player has already seen since their latest heating. The inspection does not ask the player to judge these. */
  seen?: string[];
  /** One short line that says what the next press does, for example 'Hold to feed solder into the joint.' */
  prompt: string;
  /**
   * The one action that `prompt` asks for, as a code: wipe, tin, rest, feed, lift, next-joint, retry, cut-all, flux, braid, turn:<ref>,
   * remove:<ref>, place, plug:<ref>, flip, solder, inspect, test, measure, power-on, power-off, input:<ref>, battery, finish, shop,
   * replace:<ref>. The interface gives the main style to the button of this action only. Absent while the player must wait.
   */
  mainAction?: string;
  /** The part that the place step is about: a destroyed part, a part that the player wants to take off, the part last placed or turned, or the first part of `repair.refs`. Null when none. */
  focusPart?: string | null;
  /** Joint of the result card that shows now and has a "Try again" button. The app sets it, not the session. */
  card?: string | null;
  coach: { id: string; text: string } | null;
  habits: Habits;
  /** Set in phase 'done'. */
  score: Score | null;
  /** True in phase 'done' when a star is missing: the player can go back to an earlier step and repair the board. */
  canReopen?: boolean;
}

/** One play-through of one project. Implemented in game/session.ts. Pure: no DOM, no Three.js. */
export interface ISession {
  view(): SessionView;
  dispatch(action: Action): void;
  /** Advance time. Steps the world and the session timers. */
  step(dt: number): void;
  on(listener: (e: GameEvent) => void): () => void;
  /** Canonical points for the keyboard path and for tests. */
  spotPoint(joint: string, spot: Spot): Pt;
  feedPoint(joint: string): Pt;
}

// --------------------------------------------------------------------- save

export const SAVE_KEY = 'hardware-notes-bench';

export interface SaveData {
  v: 1;
  levels: Record<string, { stars: number; best: number; done: boolean }>;
  habits: Habits;
  settings: { sound: boolean; heatView: boolean; slow: boolean; reducedMotion: boolean | null };
}
