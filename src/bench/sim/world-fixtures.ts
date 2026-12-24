/** Small boards for the unit tests of the simulation. */
import type { Alloy, BoardDef, PackageId, PadDef, PartProps, PartType, SlotDef, WorldInit } from '../contract';
import { createWorld } from './world';

interface SlotSpec { ref: string; pkg: PackageId; x: number; z: number; pads: Omit<PadDef, 'id' | 'side' | 'net' | 'slot' | 'index'>[] }

function board(side: 'top' | 'bottom', specs: SlotSpec[]): BoardDef {
  const pads: PadDef[] = [];
  const slots: SlotDef[] = specs.map((s) => {
    const ids = s.pads.map((p, i) => {
      const id = `${s.ref}.${i + 1}`;
      pads.push({ ...p, id, side, net: p.plane ? 'GND' : `N-${id}`, slot: s.ref, index: i + 1 });
      return id;
    });
    return { ref: s.ref, package: s.pkg, pins: ids.length, x: s.x, z: s.z, rot: 0, mount: 'solder', pads: ids, polarized: false, want: '', answer: '' };
  });
  return { w: 60, h: 40, thickness: 1.6, color: 'green', solderSide: side, pads, slots, traces: [], silk: [], probes: [] };
}

const round = (x: number, z: number, w: number, hole: number, plane = false) => ({ x, z, w, h: w, hole, plane, kind: 'tht' as const, shape: 'round' as const });
const rect = (kind: 'smd' | 'edge', x: number, z: number, w: number, h: number) => ({ x, z, w, h, kind, shape: 'rect' as const });

/** J1: header with 6 pins. D1: LED. R1: resistor whose pad 2 is on a ground plane. */
export const thtBoard = (): BoardDef => board('bottom', [
  { ref: 'J1', pkg: 'header', x: 0, z: 0, pads: [0, 1, 2, 3, 4, 5].map((i) => round((i - 2.5) * 2.54, 0, 1.8, 1)) },
  { ref: 'D1', pkg: 'led-5mm', x: 0, z: 10, pads: [round(-1.27, 10, 1.8, 0.9), round(1.27, 10, 1.8, 0.9)] },
  { ref: 'R1', pkg: 'axial', x: 0, z: -10, pads: [round(-5.08, -10, 2, 0.9), round(5.08, -10, 2, 0.9, true)] },
]);

/** U1: module edge with 4 pads per side at 1.27 mm. C1: 0805. Q1: SOT-23. */
export const smdBoard = (): BoardDef => board('top', [
  { ref: 'U1', pkg: 'module-edge', x: 0, z: 0, pads: [-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => rect('edge', s * 5.4, (i - 1.5) * 1.27, 2, 0.8))) },
  { ref: 'C1', pkg: '0805', x: 0, z: 12, pads: [rect('smd', -1.15, 12, 1.5, 1.4), rect('smd', 1.15, 12, 1.5, 1.4)] },
  { ref: 'Q1', pkg: 'sot-23', x: 15, z: 12, pads: [rect('smd', 13.6, 11.05, 1.5, 0.8), rect('smd', 13.6, 12.95, 1.5, 0.8), rect('smd', 16.4, 12, 1.5, 0.8)] },
]);

const type = (pkg: PackageId, pins: number, props?: PartProps): PartType =>
  ({ id: pkg, kind: 'resistor', package: pkg, pins, name: pkg, short: pkg, props, priceFen: 1, minQty: 1, blurb: '' });

export interface TestOpts { alloy?: Alloy; seed?: number; omit?: string[]; props?: Record<string, PartProps>; preset?: WorldInit['preset'] }

export function testInit(def: BoardDef, o: TestOpts = {}): WorldInit {
  const props: Record<string, PartProps> = { D1: { heatLimitC: 315, heatLimitS: 3 }, ...o.props };
  return {
    board: def, alloy: o.alloy ?? 'sac305', seed: o.seed ?? 7, preset: o.preset,
    parts: def.slots.filter((s) => !o.omit?.includes(s.ref)).map((s) => ({
      placed: { ref: s.ref, partId: s.package, flipped: false }, type: type(s.package, s.pins, props[s.ref]),
    })),
  };
}
export const thtWorld = (o?: TestOpts) => createWorld(testInit(thtBoard(), o));
export const smdWorld = (o?: TestOpts) => createWorld(testInit(smdBoard(), o));
