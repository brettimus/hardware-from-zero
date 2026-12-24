/** Project 5: a customer's blinker that arrives with three faults. */
import type { BridgeState, JointState, PlacedPart, ProjectDef } from '../contract';
import { mulberry32 } from '../sim/circuit';
import { solderTarget } from '../sim/geometry';
import { blinkerBoard, blinkerSchematic, evaluateBlinker } from './blinker';

export type RepairFault = 'bridge' | 'cold-joint' | 'reversed-led' | 'reversed-capacitor' | 'starved-joint';
export const REPAIR_FAULTS: readonly RepairFault[] = ['bridge', 'cold-joint', 'reversed-led', 'reversed-capacitor', 'starved-joint'];

/** Where each soldering fault can be. No place is in two lists, so the faults never overlap. */
const BRIDGES: [string, string][] = [['XU1.2', 'XU1.3'], ['XU1.6', 'XU1.7'], ['XU1.7', 'XU1.8']];
const COLD = ['R2.1', 'R3.1', 'R1.2', 'BT1.1'];
const STARVED = ['R1.1', 'R3.2', 'XU1.4', 'BT1.2'];

/** The three faults for a seed, and the preset that has them. The same seed always gives the same board. */
export function repairFaults(seed: number): { faults: RepairFault[]; preset: NonNullable<ProjectDef['preset']> } {
  const rng = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const left = [...REPAIR_FAULTS];
  const faults: RepairFault[] = [];
  while (faults.length < 3) faults.push(...left.splice(Math.floor(rng() * left.length), 1));

  const joints: Record<string, Partial<JointState>> = {};
  const target: Record<string, number> = {};
  for (const pad of blinkerBoard.pads) {
    target[pad.id] = solderTarget(pad, blinkerBoard.thickness);
    joints[pad.id] = {
      solder: target[pad.id] * (0.9 + 0.25 * rng()), phase: 'solid', wetPad: 0.95, wetLead: 0.95, burnt: 0.08, grain: 0.1 + 0.1 * rng(), trimmed: true,
    };
  }
  const bridges: BridgeState[] = [];
  if (faults.includes('bridge')) {
    const [a, b] = pick(BRIDGES);
    for (const id of [a, b]) joints[id].solder = target[id] * 1.3;
    bridges.push({ a, b, solder: target[a] * 0.4 });
  }
  if (faults.includes('cold-joint')) {
    const id = pick(COLD);
    Object.assign(joints[id], { wetLead: 0.08, grain: 0.7, peakPadC: 244, peakLeadC: 148 });
  }
  if (faults.includes('starved-joint')) {
    const id = pick(STARVED);
    joints[id].solder = target[id] * 0.24;
  }
  const placed: PlacedPart[] = blinkerBoard.slots.map((s) => ({
    ref: s.ref, partId: s.answer,
    flipped: (s.ref === 'D1' && faults.includes('reversed-led')) || (s.ref === 'C1' && faults.includes('reversed-capacitor')),
  }));
  return { faults, preset: { placed, joints, bridges } };
}

export function makeRepairProject(seed: number): ProjectDef {
  return {
    id: 'repair', n: 5, title: 'Repair a blinker',
    tagline: 'A customer built this blinker, and it does not work. It has three faults.',
    lessons: [
      'Look and measure before you heat anything.',
      'Flux and braid remove solder from a joint or a bridge. Lift the braid and the iron together.',
      'Each time you heat a pad, you can damage it.',
      'A socket protects the IC. Take the IC out before you heat the socket.',
    ],
    story: 'A customer soldered this blinker at home. The parts are the correct types, but the board does not work. Find the three faults, and repair only what is wrong. A part with solder on its joints does not come out: to turn a part, first remove the solder from both of its joints with flux, braid and the iron. Before you heat a joint of the socket, take the IC out of the socket. Heat can damage it. Push it in again after the last joint of the socket is repaired.',
    chapters: [
      { slug: 'bench-and-safety', label: 'Your bench and safety' },
      { slug: 'ordering-and-bring-up', label: 'Ordering and first power-on' },
    ],
    board: blinkerBoard, alloy: 'sac305',
    supply: { volts: 9, limitMa: 100, label: '9 V, as from a 9 V battery' },
    schematic: blinkerSchematic(false), shop: null,
    preset: repairFaults(seed).preset,
    rules: { desolderFirst: true },
    tools: ['solder', 'flux', 'braid', 'cutters', 'meter'],
    tips: ['conical', 'chisel'],
    help: { heatView: 'replay', freeRetry: false },
    coach: [
      { id: 'repair-inspect', when: 'first-inspect', text: 'Compare D1 and C1 with the + marks. Then look at every joint for a bridge, a gap round the lead (metal leg), or too little solder.' },
      { id: 'repair-start', when: 'start-solder', text: 'Take U1 out of its socket before you heat the socket. To turn a part, first remove the solder from both joints: flux, braid, iron.' },
      { id: 'repair-contact', when: 'old-joint-no-flux', text: 'This joint has old solder with no fresh flux. Use the flux pen on it before you heat it.' },
      { id: 'repair-dirty', when: 'tip-dirty', text: 'The tip is dark with oxide. Wipe it, and then tin it.' },
      { id: 'repair-bad', when: 'first-bad-joint', text: 'Read the cause on the result card. Let the pad cool before you heat it again, because too much heat lifts the pad from the board.' },
      { id: 'repair-before', when: 'before-power', text: 'Check that U1 is in its socket, with its notch at the notch of the socket. Then measure from VCC to GND. The meter must not keep beeping.' },
      { id: 'repair-fail', when: 'power-fail', text: 'Switch the power off. Repair one fault, and then test again.' },
      { id: 'repair-ok', when: 'power-ok', text: 'The blinker works. Tap the board. A joint with too little solder can still fail.' },
    ],
    evaluate: evaluateBlinker,
  };
}

export const repairProject: ProjectDef = makeRepairProject(1);
