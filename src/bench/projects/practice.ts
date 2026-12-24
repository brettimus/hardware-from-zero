/** Project 1: solder a pin header on a practice board. All parts are supplied. */
import type { CircuitCtx, OutputState, PinRef, ProjectDef, Symptom, TestResult } from '../contract';
import { results } from '../sim/circuit';
import { boardBuilder } from '../sim/footprints';
import { type BenchResult, withWeak } from './light';
import { box, label, schematic, wire } from './schematic';

/** Net of each pad, in pad order. */
const NETS = ['VCC', 'GND', 'SDA', 'SCL', 'TX', 'RX'];
const PAD_X = NETS.map((_, i) => (i - 2.5) * 2.54);
/** The tracks spread out, so that the test points are easy to reach with a probe. */
const TEST_X = NETS.map((_, i) => (i - 2.5) * 5.2);

function makeBoard() {
  const b = boardBuilder({ w: 36, h: 26, color: 'tan', solderSide: 'bottom' })
    .slot('J1', 'header', 6, { x: 0, z: -5, nets: NETS, want: 'Pin header with 6 pins', answer: 'hdr-1x6', given: 'hdr-1x6' })
    .text('PRACTICE BOARD', 0, 9.5, 1.8)
    .text('PIN 1', -10.8, -8, 1.3)
    .text('SOLDER SIDE', 0, -10, 1.6, 'bottom');
  NETS.forEach((net, i) => {
    b.trace(net, [{ x: PAD_X[i], z: -5 }, { x: PAD_X[i], z: -1.5 }, { x: TEST_X[i], z: 2.5 }, { x: TEST_X[i], z: 5.5 }], 0.8)
      .trace(net, [{ x: TEST_X[i] - 0.01, z: 5.5 }, { x: TEST_X[i] + 0.01, z: 5.5 }], 2.2)
      .text(net, TEST_X[i], 8.3, 1.4, 'bottom')
      .text(net, TEST_X[i], 5, 1.4)
      .probe(`tp-${net.toLowerCase()}`, `${net} test point`, TEST_X[i], 5.5, net);
  });
  return b.build();
}

const drawing = schematic('Pin header J1. Each of its 6 leads connects to one test point.', 260, 170,
  box(50, 18, 46, 138),
  ...NETS.flatMap((net, i) => {
    const y = 34 + i * 21;
    return [wire([96, y], [170, y]), `<circle cx="174" cy="${y}" r="4"/>`, label(String(i + 1), 86, y + 4, 'end'), label(net, 188, y + 4)];
  }),
  label('J1', 42, 90, 'end'));

const PINS: PinRef[] = NETS.map((_, i) => ['J1', i + 1]);

/** A small tester on the header has one test lamp for each lead, and it looks for leads that are joined. */
export function evaluatePractice(ctx: CircuitCtx): BenchResult {
  return withWeak(ctx, run(ctx), PINS);
}

function run(ctx: CircuitCtx): TestResult {
  const { ok, fail } = results(ctx);
  const report = (lit: (pad: number) => boolean, shorts: string[]): OutputState[] => [
    ...NETS.map((net, i): OutputState => ({ kind: 'text', ref: 'J1', label: `Test lamp ${i + 1} (${net})`, value: lit(i + 1) ? 'on' : 'dark', ok: lit(i + 1) })),
    { kind: 'text', ref: 'J1', label: 'Leads joined by solder', value: shorts.length ? shorts.join(', ') : 'none', ok: shorts.length === 0 },
  ];
  const header = ctx.part('J1');
  if (!header) {
    return fail([{ text: 'The tester finds no leads.', area: 'Look at J1.', cause: 'The pin header is not on the board. Place it and solder it.', refs: ['J1'] }], report(() => false, []), 0);
  }
  // The header has no direction, so count by pad and not by pin.
  const pinAt = (pad: number) => (header.flipped ? 7 - pad : pad);
  const open = NETS.map((_, i) => i + 1).filter((pad) => ctx.joint('J1', pinAt(pad)) === 'open');
  const joined: [number, number][] = [];
  for (let a = 1; a <= 6; a++) for (let b = a + 1; b <= 6; b++) {
    // Name neighbours only: a bridge over three pads is two pairs.
    if (ctx.shorted(NETS[a - 1], NETS[b - 1]) && !joined.some(([, y]) => y > a && y < b && ctx.shorted(NETS[a - 1], NETS[y - 1]))) joined.push([a, b]);
  }
  const short = ctx.shorted('VCC', 'GND');
  // In current limit the supply voltage is too low for the lamps.
  const outputs = report((pad) => !short && !open.includes(pad), joined.map(([a, b]) => `${a} and ${b}`));
  const symptoms: Symptom[] = [];

  if (short) {
    symptoms.push({
      text: 'The supply is at its current limit, and the test lamps stay dark.', area: 'Look between J1 pad 1 (VCC) and J1 pad 2 (GND).',
      cause: 'Solder joins VCC to GND. This is a short circuit. Go back to Inspect, press Try again on both joints, and use less solder wire.', refs: ['J1'],
    });
  } else if (joined.length) {
    const [a, b] = joined[0];
    symptoms.push({
      text: 'The tester finds two leads that are joined.', area: `Look between J1 pad ${a} and J1 pad ${b}.`,
      cause: `Solder joins ${NETS[a - 1]} to ${NETS[b - 1]}. This is a bridge. Go back to Inspect, press Try again on both joints, and use less solder wire.`, refs: ['J1'],
    });
  }
  if (open.length) {
    const many = open.length > 1;
    symptoms.push({
      text: `${many ? `${open.length} test lamps stay` : 'One test lamp stays'} dark.`, area: `Measure from each lead to its test point. Look at ${open.map((k) => `J1 pad ${k}`).join(', ')}.`,
      cause: `The solder does not bond to both the pad and the lead at ${open.map((k) => `J1 pad ${k}`).join(', ')}. Go back to Inspect, press Try again on each of these joints, heat the pad and the lead together, and then feed the solder wire.`, refs: ['J1'],
    });
  }
  const powered = !open.includes(1) && !open.includes(2);
  const ma = short && powered ? Infinity : powered ? 6 - open.length : 0;
  if (symptoms.length) return fail(symptoms, outputs, ma);
  return ok('All 6 test lamps are on. Every lead conducts, and no two leads are joined.', outputs, ma);
}

export const practiceProject: ProjectDef = {
  id: 'practice', n: 1, title: 'Six practice joints',
  tagline: 'Solder a pin header with 6 leads. You can try each joint again.',
  lessons: [
    'Heat the pad and the lead (the metal leg of a part) together, and then add solder.',
    'Touch the solder wire to the joint, not to the iron.',
    'Keep the tip (the end of the iron) clean and covered with solder.',
  ],
  story: 'This is a practice board. The pin header and the solder wire are supplied. The pins of the header are its leads. The panel shows the temperature of the pad and of the lead while you work. '
    + 'The last user put the iron away with a dark, dry tip. Clean it before the first joint. '
    + 'The iron starts with a conical tip, because many irons come with a fine conical tip. The chapter about your bench recommends a chisel tip, and project 4 shows why. You can use both tips in every project.',
  chapters: [{ slug: 'bench-and-safety', label: 'Your bench and safety' }],
  board: makeBoard(), alloy: 'sac305',
  supply: { volts: 3.3, limitMa: 50, label: '3.3 V bench supply with a tester that has one lamp for each lead' },
  schematic: drawing, shop: null,
  startTip: { oxide: 0.9, tinned: 0 },
  tools: ['solder', 'meter'], tips: ['conical', 'chisel'],
  help: { heatView: 'live', freeRetry: true },
  coach: [
    { id: 'practice-placed', when: 'placed-all', text: 'The header is in place. Turn the board over to reach the joints.' },
    { id: 'practice-flipped', when: 'flipped', text: 'This is the solder side. Each lead (the metal leg of a part) comes through a ring of copper, which is called a pad. The tip of the iron must touch both.' },
    { id: 'practice-start', when: 'start-solder', text: 'The tip is dark and dry, so it passes little heat. Press Wipe, then press Tin. Then rest the tip where the pad and the lead meet. Feed the solder wire when both are above 217 °C.' },
    { id: 'practice-feed', when: 'first-feed', text: 'Feed for about 1 second. Stop when the solder covers the pad.' },
    { id: 'practice-tip', when: 'fed-tip', text: 'The solder melted on the tip. Its flux, which helps solder to bond, burns off there. Touch the wire to the pad and the lead.' },
    { id: 'practice-lift', when: 'first-lift', text: 'Keep the board still until the solder is solid. This takes 1 to 3 seconds.' },
    { id: 'practice-freeze', when: 'first-freeze', text: 'The solder is solid. A good joint has smooth sides that rise from the pad to the lead.' },
    { id: 'practice-bad', when: 'first-bad-joint', text: 'This joint is not good yet. Read the cause on the result card. Then press Try again.' },
    { id: 'practice-inspect', when: 'first-inspect', text: 'Select a joint to see its report and its temperatures. Judge the shape, not the shine.' },
    { id: 'practice-before', when: 'before-power', text: 'Measure from VCC to GND first. The meter must not beep. Then switch the power on. One test lamp must light for each lead.' },
    { id: 'practice-fail', when: 'power-fail', text: 'Switch the power off. The tester names the leads to look at.' },
    { id: 'practice-ok', when: 'power-ok', text: 'All 6 test lamps are on. Tap the board to find joints that are weak.' },
  ],
  evaluate: evaluatePractice,
};
