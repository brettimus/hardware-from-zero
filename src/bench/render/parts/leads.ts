/**
 * Sizes of leads and terminals. The part models (tht.ts, smd.ts) and the solder joints (../joints.ts) both read
 * them here, so that solder always sits on the metal that is drawn. All sizes are in mm. No Three.js.
 */
import type { PackageId } from '../../contract';

/** Lead length past the solder side of the board: wire leads, stiff pins, and wire leads after the cutters. */
export const OUT = { long: 3, rigid: 1.8, cut: 1.25 };

/** Packages with short stiff pins. The cutters never shorten them. Same split as needsTrim() in sim/world.ts. */
const STIFF: ReadonlySet<PackageId> = new Set<PackageId>(['dip-8', 'header', 'coin-holder', 'slide-switch', 'terminal-2']);
export const isStiff = (pkg: PackageId): boolean => STIFF.has(pkg);
export const leadOut = (pkg: PackageId, trimmed: boolean): number => (isStiff(pkg) ? OUT.rigid : trimmed ? OUT.cut : OUT.long);

/** Section of a lead in its hole: size along the pad row (w) and across it (d). A round lead has w = d. */
export interface LeadSection { w: number; d: number; round: boolean }
const round = (r: number): LeadSection => ({ w: 2 * r, d: 2 * r, round: true });
const flat = (w: number, d = w): LeadSection => ({ w, d, round: false });
export const LEAD = {
  resistor: round(0.28), powerDiode: round(0.38), led: flat(0.48), can: round(0.26), disc: round(0.27), dip: flat(0.48, 0.27),
  socket: flat(0.5, 0.3), header: flat(0.64), to92: flat(0.48), to220: flat(0.75, 0.5), coin: flat(0.9, 0.5), slide: flat(0.6, 0.35),
  terminal: flat(0.9, 0.7), wire: round(0.4),
};
export const isGlassDiode = (marking: string) => /4148|914|zener|glass/i.test(marking);

/** Lead section for a package. partId is the catalogue id, which tells a socket from an IC and a power diode from a small one. */
export function leadSection(pkg: PackageId, partId = ''): LeadSection {
  switch (pkg) {
    case 'axial': return partId.startsWith('dio-') && !isGlassDiode(partId) ? LEAD.powerDiode : LEAD.resistor;
    case 'led-5mm': return LEAD.led;
    case 'radial-cap': return LEAD.can;
    case 'disc-cap': return LEAD.disc;
    case 'dip-8': return partId.startsWith('soc-') ? LEAD.socket : LEAD.dip;
    case 'to-92': return LEAD.to92;
    case 'to-220': return LEAD.to220;
    case 'coin-holder': return LEAD.coin;
    case 'slide-switch': return LEAD.slide;
    case 'terminal-2': return LEAD.terminal;
    case 'wire-pair': return LEAD.wire;
    default: return LEAD.header;
  }
}

// ----------------------------------------------------------- surface mount

/** Chip parts: length, width, and the height of the metal ends per kind of part. */
export const CHIP = { L: 2, W: 1.25, resistor: 0.5, capacitor: 0.95, led: 0.42 };
/** Boards with edge contacts: radius of the half hole and board thickness. */
export const EDGE = { 'module-edge': { r: 0.3, T: 0.8 }, 'breakout-4': { r: 0.5, T: 1 } };
/** Distance from the pad centre to the module edge, as a fraction of the pad length. */
export const EDGE_AT = 0.05;

/** Thickness of a formed lead, and its width per package. */
export const GULL = { t: 0.14, 'sot-23': 0.44, 'sot-23-5': 0.4, 'jst-ph-2': 0.5 };
/** Body width of the small-outline packages, across the lead rows. */
export const SOT_W = { 'sot-23': 1.32, 'sot-23-5': 1.62 };

/** Foot of a formed lead, as distances from the part centre: where it meets the pad and where it ends. */
export function sotFoot(pkg: 'sot-23' | 'sot-23-5', padAt: number, padLen: number): { knee: number; from: number; to: number } {
  const W = SOT_W[pkg], knee = Math.max(W / 2 + 0.22, Math.min(padAt - 0.12, W / 2 + 0.4));
  return { knee, from: knee + 0.1, to: padAt + Math.min(0.28, padLen * 0.18) };
}
/** Foot of a battery connector contact, as distances outward from the pad centre. */
export const jstFoot = (padLen: number) => ({ from: 0.05, to: padLen * 0.18 });

export interface Terminal {
  /** Size across the pad, and height above the pad surface. */
  w: number;
  h: number;
  /** Outer end of the terminal, as a distance outward from the pad centre. */
  face: number;
  /** Inner end of a formed lead. Solder goes all round such a foot. Undefined for a terminal with a body behind it. */
  back?: number;
}
/** Terminal on a surface pad. padAt: distance from the part centre to the pad centre. padLen: size of the pad along its outward direction. */
export function terminal(pkg: PackageId, partId: string, padAt: number, padLen: number): Terminal {
  switch (pkg) {
    case 'sot-23': case 'sot-23-5': {
      const f = sotFoot(pkg, padAt, padLen);
      return { w: GULL[pkg], h: GULL.t + 0.01, face: f.to - padAt, back: f.from - padAt };
    }
    case 'jst-ph-2': { const f = jstFoot(padLen); return { w: GULL[pkg], h: 0.24, face: f.to, back: f.from }; }
    // The solder fills the half hole, so it starts inside the edge of the small board.
    case 'module-edge': case 'breakout-4': { const e = EDGE[pkg]; return { w: 2 * e.r, h: e.T, face: padLen * EDGE_AT - e.r * 0.6 }; }
    default: return { w: CHIP.W, h: partId.startsWith('cap') ? CHIP.capacitor : partId.startsWith('led') ? CHIP.led : CHIP.resistor, face: CHIP.L / 2 + 0.01 - padAt };
  }
}

// ---------------------------------------------------------------- 9 V snap

/**
 * Centre of the cap of the 9 V battery snap, from the middle of the wire pads, in the frame of the wire part: `side` along
 * the pads from pad 1 to pad 2, `out` away from the board, `up` above the board. The press studs point along +`side`.
 * `face`: from the centre of the cap to the face with the studs. `seat`: from that face to the top of the battery.
 * batteryPose() in ../loads.ts gives the pose of the battery from these numbers.
 */
export const SNAP_9V = { out: 29.5, side: 13, up: -6.35, face: 1.5, seat: 2.7 };
