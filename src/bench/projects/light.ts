/**
 * Project 2: a coin cell, a resistor and an LED.
 * This file also holds the checks that the blinker shares: the LED circuit, weak joints and the tap test.
 */
import type { CircuitCtx, OutputState, PinRef, ProjectDef, Symptom, TestResult } from '../contract';
import { formatValue } from '../data/parts';
import { formatOhms, ledBrightness, ledCurrentMa, results } from '../sim/circuit';
import { boardBuilder } from '../sim/footprints';
import { padOfPin, pinNumber } from '../sim/netlist';
import { battery, label, led, resistor, schematic, wire } from './schematic';

// ----------------------------------------------------------- shared checks

/** A TestResult with the weak joints of the board. They conduct now, and they open in the tap test. */
export interface BenchResult extends TestResult {
  /** Pad ids of weak joints, for example ['R1.2']. */
  weakJoints: string[];
}

/** The same board after a tap: every weak joint is open. evaluate(tapped(ctx)) gives the result of the tap test. */
export function tapped(ctx: CircuitCtx): CircuitCtx {
  const gone = (p: PinRef) => ctx.joint(...p) === 'weak';
  return {
    ...ctx,
    joint: (ref, pin) => (gone([ref, pin]) ? 'open' : ctx.joint(ref, pin)),
    net: (ref, pin) => (gone([ref, pin]) ? null : ctx.net(ref, pin)),
    same: (a, b) => !gone(a) && !gone(b) && ctx.same(a, b),
    on: (a, net) => !gone(a) && ctx.on(a, net),
    weak: () => false,
  };
}

/** Index of the pad that holds a pin of the placed part. A pin that the part does not have gives the number as it is. */
function padIndex(ctx: CircuitCtx, [ref, pin]: PinRef): number {
  const p = ctx.part(ref);
  try {
    return padOfPin(p!.type.package, p!.type.pins, p!.flipped, pinNumber(p!.type, pin));
  } catch {
    return Number(pin) || 1;
  }
}
/** 'R1 pad 2'. `slot` gives the name of the socket for a part that is plugged in. */
export const padName = (ctx: CircuitCtx, p: PinRef, slot = p[0]) => `${slot} pad ${padIndex(ctx, p)}`;

/** Add the weak joints to a result. `sockets` maps a plugged part to the slot that has its joints. */
export function withWeak(ctx: CircuitCtx, result: TestResult, pins: PinRef[], sockets: Record<string, string> = {}): BenchResult {
  const weakJoints = pins.filter((p) => ctx.part(p[0]) && ctx.weak(p)).map((p) => `${sockets[p[0]] ?? p[0]}.${padIndex(ctx, p)}`);
  return { ...result, weakJoints };
}

export const missingPart = (refs: string[]): Symptom => ({
  text: 'The LED stays dark.', area: `Look at the empty places on the board: ${refs.join(', ')}.`,
  cause: `${refs.join(' and ')} ${refs.length > 1 ? 'have' : 'has'} no part. Fit the missing part and solder it.`, refs,
});

export const openJoint = (ctx: CircuitCtx, p: PinRef, text = 'The LED stays dark.', slot = p[0]): Symptom => ({
  text, area: `Measure from each lead of ${slot} to the copper track of the same joint. No beep means that the joint is open. A beep does not prove that the joint is good, so read the resistance too.`,
  cause: `The joint at ${padName(ctx, p, slot)} does not conduct. Heat the pad and the lead together, and then add solder.`, refs: [`${slot}.${padIndex(ctx, p)}`],
});

/** An LED with a series resistor, from the net `feed` to GND. The net `mid` is between the resistor and the LED. */
export interface LedCircuit { feed: string; mid: string; r: string; d: string; volts: number; fit: string }
export interface LedCheck {
  /** Current while the feed is on. */
  ma: number;
  /** On and easy to see. An LED that is too bright is lit and has a symptom. */
  lit: boolean;
  /** On, but too weak to see. */
  dim: boolean;
  burnt: boolean;
  /** Null when the LED gives enough light. */
  symptom: Symptom | null;
}

/** With less current than this the light is too weak to see in a lit room. */
const MIN_LED_MA = 0.6;
/**
 * Game rule: an LED fails at once above this many times its continuous rating. Below it, the LED is too bright and
 * ages fast. A real LED has no fixed limit, and it can last longer.
 */
const BURN_FACTOR = 3;

/** What the LED does while its feed is on. */
export function checkLed(ctx: CircuitCtx, { feed, mid, r, d, volts, fit }: LedCircuit): LedCheck {
  const bad = (text: string, area: string, cause: string, refs: string[], ma = 0, more: Partial<LedCheck> = {}): LedCheck =>
    ({ ma, lit: false, dim: false, burnt: false, ...more, symptom: { text, area, cause, refs } });
  const none = (symptom: Symptom): LedCheck => ({ ma: 0, lit: false, dim: false, burnt: false, symptom });
  const DARK = 'The LED stays dark.';
  const FLASH = 'The LED flashes once, and then it stays dark.';

  const R = ctx.part(r);
  const D = ctx.part(d);
  const gone = [r, d].filter((ref) => !ctx.part(ref));
  if (!R || !D) return none(missingPart(gone));

  const bypass = ctx.shorted(feed, mid);
  if (!bypass) {
    const p = ([[r, 1], [r, 2]] as PinRef[]).find((q) => ctx.joint(...q) === 'open');
    if (p) return none(openJoint(ctx, p));
    if (R.type.kind !== 'resistor' || !R.type.value) {
      return bad(DARK, `Read the marking on the part at ${r}.`, `The part at ${r} is not a resistor. Fit ${fit}.`, [r]);
    }
  }
  const ohms = bypass ? 0 : R.type.value!;
  if (ctx.shorted(mid, 'GND')) {
    return bad(DARK, `Look between the two joints of ${d}.`,
      `Solder joins the two pads of ${d}, so the current goes past the LED. Remove the bridge with flux and braid.`,
      [`${d}.1`, `${d}.2`], ohms > 0 ? (volts / ohms) * 1000 : Infinity);
  }
  const p = ([[d, 'A'], [d, 'K']] as PinRef[]).find((q) => ctx.joint(...q) === 'open');
  if (p) return none(openJoint(ctx, p));
  if (D.type.kind !== 'led') return bad(DARK, `Look at the part at ${d}.`, `The part at ${d} is not an LED.`, [d]);
  const { vf = 2, maxMa = 20 } = D.type.props ?? {};
  const ma = ledCurrentMa(volts, vf, ohms);
  const reversed = ctx.on([d, 'A'], 'GND');
  if (D.damaged) {
    // The cause of the damage can still be there. A new LED would fail too.
    const first = bypass ? ` First remove the solder that joins the two sides of ${r}, or the new LED fails too.`
      : ma > maxMa ? ` First fit ${fit} at ${r}, or the new LED can fail too.` : '';
    return bad(DARK, `Look at ${d}.`,
      `${d} is damaged and gives no light. Too much heat or too much current does this. Fit a new LED of the same kind${reversed ? ', and turn it: the long lead (anode) goes to the resistor' : ''}.${first}`,
      first ? [d, r] : [d]);
  }
  if (reversed) {
    return bad(DARK, `Look at the direction of the parts between the supply and GND. Start with ${d}.`,
      `${d} is the wrong way round. The long lead (anode) goes to the resistor, and the flat side (cathode) goes to GND. Remove the old solder from both joints, turn it, and solder it again.`, [d]);
  }
  if (ma > maxMa) {
    const area = `Look at the part that limits the LED current: ${r}.`;
    const why = bypass ? `Solder joins the two sides of ${r}, so nothing limits the current` : `${r} is ${formatValue(R.type)}, so about ${Math.round(ma)} mA flows`;
    if (ma <= BURN_FACTOR * maxMa) {
      return bad('The LED is too bright.', area, `${why}. This LED is made for at most ${maxMa} mA all the time, so it ages fast. Fit ${fit}.`, [r], ma, { lit: true });
    }
    // A failed LED is open, so no current flows after the flash.
    return bad(FLASH, area,
      `${why}. This LED is made for at most ${maxMa} mA all the time. In the game it fails at once. A real LED can last longer. ${bypass ? 'Remove the bridge' : `Fit ${fit}`}, and fit a new LED of the same kind.`,
      [r, d], 0, { burnt: true });
  }
  if (ma === 0) {
    return bad(DARK, `Compare the supply voltage with the voltage that ${d} needs.`,
      `This LED needs about ${vf} V, and the circuit gives it only ${volts} V. Fit a red LED, which needs about 2 V.`, [d]);
  }
  if (ma < MIN_LED_MA) {
    return bad('The LED is so dim that you cannot see its light.', `Read the colour bands of ${r}.`,
      `${r} is ${formatValue(R.type)}, so only ${ma.toFixed(2)} mA flows. Fit ${fit}.`, [r], ma, { dim: true });
  }
  return { ma, lit: true, dim: false, burnt: false, symptom: null };
}

/** Brightness for the picture and the list. An LED that is too dim to see stays below the limit for visible light in the test panel. */
export const seenBrightness = ({ ma, dim }: Pick<LedCheck, 'ma' | 'dim'>) => (dim ? Math.min(0.04, ledBrightness(ma)) : ledBrightness(ma));

/** A note when the LED works but has another colour than the order says. */
export function colourNote(ctx: CircuitCtx, ref: string, want: string): OutputState[] {
  const color = ctx.part(ref)?.type.props?.color;
  return !color || color === want ? [] : [{ kind: 'text', ref, label: 'LED colour', value: `${color}. The order says ${want}`, ok: false }];
}

// ------------------------------------------------------------------- board

const board = boardBuilder({ w: 53, h: 30, color: 'purple', solderSide: 'bottom' })
  .slot('BT1', 'coin-holder', 2, {
    x: -9, z: 0, nets: ['VCC', 'GND'], want: 'Holder for a CR2032 coin cell (3 V)', answer: 'hold-cr2032',
  })
  .slot('R1', 'axial', 2, {
    x: 15, z: -7, nets: ['VCC', 'LED_A'], want: 'Resistor for about 5 mA. Work out (3 V − 2 V) / 5 mA, and take the nearest larger value', answer: 'res-220r-axial',
  })
  .slot('D1', 'led-5mm', 2, { x: 15, z: 1.5, rot: 180, nets: ['LED_A', 'GND'], want: 'Red LED, 5 mm. It has about 2 V across it', answer: 'led-red-5mm' })
  .trace('VCC', [{ x: 9.92, z: -7 }, { x: 9.92, z: -12.5 }, { x: 6, z: -12.5 }])
  .trace('LED_A', [{ x: 20.08, z: -7 }, { x: 23, z: -7 }, { x: 23, z: 1.5 }, { x: 16.27, z: 1.5 }])
  .trace('GND', [{ x: 13.73, z: 1.5 }, { x: 13.73, z: 9.5 }, { x: 10, z: 9.5 }])
  .autoTraces()
  .text('COIN LIGHT', 15, 8.2, 1.9)
  .text('REV A', 15, 11, 1.3)
  .text('VCC', 6, -10.4, 1.3, 'bottom').circle(6, -12.5, 0.9, false, 'bottom')
  .text('GND', 10, 11.6, 1.3, 'bottom').circle(10, 9.5, 0.9, false, 'bottom')
  .text('LED+', 23, -9.4, 1.2, 'bottom').circle(23, -7, 0.9, false, 'bottom')
  .text('SOLDER SIDE', -9, 11.5, 1.5, 'bottom')
  .probe('tp-vcc', 'VCC test point', 6, -12.5, 'VCC')
  .probe('tp-gnd', 'GND test point', 10, 9.5, 'GND')
  .probe('tp-led', 'LED+ test point', 23, -7, 'LED_A')
  .text('BT1', -9, 2.6, 1.2, 'bottom').text('R1', 15, -5.2, 1.2, 'bottom').text('D1', 15, 3.8, 1.2, 'bottom')
  .build();

const drawing = schematic('Coin cell BT1, resistor R1 and LED D1 in one loop. The value of R1 is not given.', 310, 170,
  battery(60, 90, 'v'), wire([60, 70], [60, 40], [120, 40]), resistor(140, 40),
  wire([160, 40], [220, 40], [220, 70]), led(220, 90, 'v'), wire([220, 110], [220, 145], [60, 145], [60, 110]),
  label(['BT1', '3 V'], 44, 88, 'end'), label('R1 = ? for about 5 mA', 140, 24, 'middle'),
  label(['D1', 'red LED', 'about 2 V'], 246, 80), label('VCC', 60, 32, 'middle', 11), label('GND', 140, 160, 'middle', 11));

// ---------------------------------------------------------------- evaluate

const PINS: PinRef[] = [['BT1', '+'], ['BT1', '-'], ['R1', 1], ['R1', 2], ['D1', 'A'], ['D1', 'K']];

export function evaluateLight(ctx: CircuitCtx): BenchResult {
  return withWeak(ctx, run(ctx), PINS);
}

function run(ctx: CircuitCtx): TestResult {
  const { ok, fail } = results(ctx);
  const volts = ctx.supply.volts;
  const dark: OutputState = { kind: 'led', ref: 'D1', on: false, brightness: 0 };

  const missing = ['BT1', 'R1', 'D1'].filter((ref) => !ctx.part(ref));
  if (missing.length) return fail([missingPart(missing)], [dark], 0);
  const cell = PINS.slice(0, 2).find((p) => ctx.joint(...p) === 'open');
  if (cell) return fail([openJoint(ctx, cell)], [dark], 0);
  if (ctx.shorted('VCC', 'GND')) return fail([shortCircuit(['BT1'])], [dark], Infinity);
  if (ctx.on(['BT1', '+'], 'GND')) {
    return fail([{
      text: 'The LED stays dark.', area: 'Compare the + mark on the holder with the + mark on the board.',
      cause: 'The holder is the wrong way round, so plus and minus are exchanged. Remove it, turn it and solder it again.', refs: ['BT1'],
    }], [dark], 0);
  }
  const d1 = checkLed(ctx, { feed: 'VCC', mid: 'LED_A', r: 'R1', d: 'D1', volts, fit: '220 Ω' });
  if (d1.symptom) {
    return fail([d1.symptom], [{ ...dark, ...(d1.burnt ? { burnt: true } : {}), ...(d1.dim || d1.lit ? { on: true, brightness: seenBrightness(d1) } : {}) }], d1.ma);
  }
  const how = d1.ma < 2 ? 'The LED gives a dim light' : 'The LED gives a steady light';
  const strong = d1.ma > 8 ? ' The order asks for about 5 mA, so the cell is empty sooner. Use 220 Ω.' : '';
  return ok(`${how}. The current is ${d1.ma.toFixed(1)} mA with ${formatOhms(ctx.part('R1')!.type.value!)} at R1.${strong}`,
    [{ kind: 'led', ref: 'D1', on: true, brightness: ledBrightness(d1.ma) }, ...colourNote(ctx, 'D1', 'red')], d1.ma);
}

/** A solder bridge from VCC to GND. */
export const shortCircuit = (refs: string[]): Symptom => ({
  text: 'The supply is at its current limit, and the LED stays dark.',
  area: 'Switch the power off. Measure from VCC to GND, and look for solder between two joints.',
  cause: 'Solder joins VCC to GND. This is a short circuit. Remove the bridge with flux and braid.', refs,
});

// ----------------------------------------------------------------- project

export const lightProject: ProjectDef = {
  id: 'light', n: 2, title: 'Coin cell light',
  tagline: 'One LED, one resistor and a 3 V cell. You buy the parts yourself.',
  lessons: [
    'An LED lets current flow in one direction only.',
    'A resistor sets the LED current. You can calculate its value.',
    'Colour bands show the value of a resistor.',
  ],
  story: 'A neighbour wants a small red light for a model house. It must run from one coin cell (CR2032). Buy the parts, solder them and test the light. '
    + 'The iron starts with a conical tip, as many irons do. The chapter about your bench recommends a chisel tip, and project 4 shows why. Both tips are on the bench.',
  chapters: [
    { slug: 'voltage-current-power', label: 'Voltage, current and power' },
    { slug: 'bench-and-safety', label: 'Your bench and safety' },
  ],
  board, alloy: 'sac305',
  supply: { volts: 3, limitMa: 50, label: '3 V, as from a CR2032 coin cell' },
  schematic: drawing,
  shop: {
    budgetFen: 300,
    stalls: [
      {
        id: 'bands', name: 'Colour Band Counter', blurb: 'Resistors in strips of 10. The drawers do not show the values, so read the bands.',
        items: [
          { partId: 'res-22k-axial', label: 'Resistors, 1/4 W' }, { partId: 'res-220r-axial', label: 'Resistors, 1/4 W' },
          { partId: 'res-22r-axial', label: 'Resistors, 1/4 W' }, { partId: 'res-1k-axial', label: 'Resistors, 1/4 W' },
          { partId: 'res-100r-axial', label: 'Resistors, 1/4 W' },
        ],
      },
      {
        id: 'lamps', name: 'Small Lights', blurb: 'LEDs in bags of 5. Each colour needs a different voltage.',
        items: [
          { partId: 'led-blue-5mm', label: 'Blue, 5 mm' }, { partId: 'led-red-5mm', label: 'Red, 5 mm' }, { partId: 'led-green-5mm', label: 'Green, 5 mm' },
          { partId: 'led-white-5mm', label: 'White, 5 mm' }, { partId: 'led-red-0805', label: 'Red, 0805 chip' },
        ],
      },
      {
        id: 'holders', name: 'Battery Corner', blurb: 'Holders and wires for batteries, sold one at a time.',
        items: [{ partId: 'wire-9v', label: '9 V battery wires' }, { partId: 'hold-cr2032', label: 'CR2032 holder' }],
      },
    ],
  },
  tools: ['solder', 'flux', 'braid', 'cutters', 'meter'],
  tips: ['conical', 'chisel'],
  help: { heatView: 'replay', freeRetry: false },
  coach: [
    { id: 'light-placed', when: 'placed-all', text: 'Check D1 now. The long lead (metal leg) goes to the + print. The flat side of the LED is at the other side.' },
    { id: 'light-start', when: 'start-solder', text: 'Solder the leads (the metal legs of the parts) on this side. The + marks the pad for the long lead of D1.' },
    { id: 'light-dirty', when: 'tip-dirty', text: 'The tip is dark with oxide and passes little heat. Wipe it, and then tin it.' },
    { id: 'light-tip', when: 'fed-tip', text: 'The solder melted on the tip. Its flux burns off there. Touch the wire to the pad and the lead.' },
    { id: 'light-bad', when: 'first-bad-joint', text: 'This joint needs work. Read the cause on the result card before you heat it again. Press Details to see its temperatures.' },
    { id: 'light-inspect', when: 'long-leads', text: 'Cut all long leads before the test, because a long lead can touch another lead. On a real bench, hold the lead while you cut. The cut end can hit an eye.' },
    { id: 'light-before', when: 'before-power', text: 'Measure from VCC to GND before you switch the power on. The meter must not beep.' },
    { id: 'light-fail', when: 'power-fail', text: 'Switch the power off. Check the direction of D1 and BT1, then the bands of R1, then each joint.' },
    { id: 'light-ok', when: 'power-ok', text: 'The light works. Tap the board to find joints that are weak.' },
  ],
  evaluate: evaluateLight,
};
