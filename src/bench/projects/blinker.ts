/** Project 3: an NE555 timer that flashes an LED about once per second. repair.ts reuses the board and the evaluation. */
import type { BoardDef, CircuitCtx, OutputState, PinRef, ProjectDef, Symptom, TestResult } from '../contract';
import { formatValue } from '../data/parts';
import { REVERSED_VOLTS, formatOhms, results } from '../sim/circuit';
import { boardBuilder } from '../sim/footprints';
import { type BenchResult, type LedCheck, checkLed, colourNote, missingPart, openJoint, padName, seenBrightness, shortCircuit, withWeak } from './light';
import { battery, box, capacitor, dot, electrolytic, ground, label, led, resistor, schematic, wire } from './schematic';

// ------------------------------------------------------------------- board

export const blinkerBoard: BoardDef = boardBuilder({ w: 68, h: 42, color: 'green', solderSide: 'bottom' })
  .slot('BT1', 'wire-pair', 2, {
    x: -27.5, z: 0, rot: 270, nets: ['VCC', 'GND'], want: 'Wires for a 9 V battery. The red wire goes to +', answer: 'wire-9v', given: 'wire-9v',
  })
  .slot('XU1', 'dip-8', 8, {
    x: 2, z: 0, nets: ['GND', 'TIMING', 'OUT', 'VCC', 'CTRL', 'TIMING', 'DISCH', 'VCC'],
    want: 'Socket with 8 pins. You solder the socket and not the IC, because heat can damage an IC', answer: 'soc-dip8', given: 'soc-dip8',
  })
  .slot('U1', 'dip-8', 8, { mount: 'plug', into: 'XU1', want: 'NE555 timer IC with 8 pins. Push it into the socket after you solder', answer: 'ic-ne555-dip8' })
  .slot('R1', 'axial', 2, { x: 18, z: -13, nets: ['VCC', 'DISCH'], want: 'Resistor 10 kΩ', answer: 'res-10k-axial' })
  .slot('R2', 'axial', 2, {
    x: 18, z: -6.5, nets: ['TIMING', 'DISCH'], want: 'Resistor for about 1 flash per second. Use the formula below the schematic', answer: 'res-68k-axial',
  })
  .slot('R3', 'axial', 2, { x: -11, z: 14, nets: ['LED_A', 'OUT'], want: 'Resistor 330 Ω, which limits the LED current', answer: 'res-330r-axial' })
  .slot('C1', 'radial-cap', 2, {
    x: -12, z: -10, nets: ['TIMING', 'GND'], want: 'Electrolytic capacitor 10 µF, with a voltage rating above 9 V', answer: 'cap-10u-radial',
  })
  .slot('C2', 'disc-cap', 2, { x: 16, z: 6, nets: ['CTRL', 'GND'], want: 'Ceramic capacitor 10 nF. Its code is 103', answer: 'cap-10n-disc' })
  .slot('D1', 'led-5mm', 2, { x: -25, z: 14, rot: 180, nets: ['LED_A', 'GND'], want: 'Red LED, 5 mm', answer: 'led-red-5mm' })
  .trace('VCC', [{ x: -27.5, z: -2.54 }, { x: -27.5, z: -17.5 }, { x: -24, z: -17.5 }], 0.8)
  .trace('GND', [{ x: -27.5, z: 2.54 }, { x: -27.5, z: 6.5 }, { x: -20, z: 6.5 }], 0.8)
  .autoTraces()
  .text('BLINKER 555', 20, 14, 2.1)
  .text('REV B', 20, 17, 1.3)
  .text('9 V', -21.4, 3.2, 1.5)
  .text('VCC', -24, -15.4, 1.3, 'bottom').circle(-24, -17.5, 0.9, false, 'bottom')
  .text('GND', -20, 8.6, 1.3, 'bottom').circle(-20, 6.5, 0.9, false, 'bottom')
  .text('SOLDER SIDE', 20, 17.5, 1.5, 'bottom')
  .text('BT1', -30.6, 0, 1.2, 'bottom', 90).text('U1', 2, -6.6, 1.2, 'bottom').text('C1', -12, -7.8, 1.2, 'bottom').text('C2', 16, 8.4, 1.2, 'bottom')
  .text('R1', 18, -14.6, 1.2, 'bottom').text('R2', 18, -4.6, 1.2, 'bottom').text('R3', -11, 12.2, 1.2, 'bottom').text('D1', -25, 11.8, 1.2, 'bottom')
  .probe('tp-vcc', 'VCC test point', -24, -17.5, 'VCC')
  .probe('tp-gnd', 'GND test point', -20, 6.5, 'GND')
  .build();

// --------------------------------------------------------------- schematic

/** `solve`: hide the values that the player must work out. */
export function blinkerSchematic(solve: boolean): string {
  const top = 34, low = 236;
  return schematic(`NE555 timer circuit. R1, R2 and C1 set the rate. Pin 3 drives LED D1 through R3.${solve ? ' The value of R2 is not given.' : ''}`, 400, 296,
    // Supply rails and the battery.
    wire([30, 160], [30, top], [232, top]), battery(30, 180, 'v'), wire([30, 200], [30, low], [350, low]), ground(190, low),
    label(['BT1', '9 V'], 44, 178), label('VCC', 34, 26, 'start', 11), label('GND', 34, 250, 'start', 11),
    // Timing chain on the left of the IC.
    resistor(110, 64, 'v'), wire([110, top], [110, 44]), wire([110, 84], [110, 98]), dot(110, top), dot(110, 91), wire([110, 91], [172, 91]),
    resistor(110, 116, 'v'), wire([110, 136], [110, 180]), dot(110, 144), wire([110, 144], [172, 144]), wire([150, 144], [150, 170], [172, 170]), dot(150, 144),
    electrolytic(110, 200, 'v'), wire([110, 220], [110, low]), dot(110, low),
    label(['R1', '10 kΩ'], 98, 60, 'end'), label(solve ? ['R2 = ? for', 'about 1 Hz'] : ['R2', '68 kΩ'], 98, 113, 'end'), label(['C1', '10 µF'], 92, 206, 'end'),
    // The IC. Pin numbers are outside and names are inside.
    box(172, 72, 84, 118),
    label('DISCH', 176, 95, 'start', 9.5), label('THRES', 176, 148, 'start', 9.5), label('TRIG', 176, 174, 'start', 9.5), label('OUT', 252, 135, 'end', 9.5),
    label('RESET', 196, 84, 'middle', 9.5), label('VCC', 232, 84, 'middle', 9.5), label('GND', 190, 186, 'middle', 9.5), label('CTRL', 236, 186, 'middle', 9.5),
    label(['U1', 'NE555'], 214, 107, 'middle'),
    label('7', 168, 87, 'end', 9.5), label('6', 168, 140, 'end', 9.5), label('2', 168, 183, 'end', 9.5), label('3', 260, 127, 'start', 9.5),
    label('4', 192, 66, 'end', 9.5), label('8', 228, 66, 'end', 9.5), label('1', 186, 202, 'end', 9.5), label('5', 232, 202, 'end', 9.5),
    wire([196, 72], [196, top]), dot(196, top), wire([232, 72], [232, top]), wire([190, 190], [190, low]), dot(190, low),
    // Control pin capacitor.
    wire([236, 190], [236, 196]), capacitor(236, 216, 'v'), dot(236, low), label(['C2', '10 nF'], 250, 213),
    // Output.
    wire([256, 131], [290, 131]), resistor(310, 131), wire([330, 131], [350, 131], [350, 160]), led(350, 180, 'v'), wire([350, 200], [350, low]),
    label(['R3', '330 Ω'], 310, 104, 'middle'), label(['D1', 'red'], 330, 178, 'end'),
    label('Flashes per second = 1.44 / ((R1 + 2 × R2) × C1)', 200, 280, 'middle'),
    label('R in Ω, C in F. 10 µF = 0.00001 F', 200, 293, 'middle', 10));
}

// ---------------------------------------------------------------- evaluate

/** Voltage that the output stage of an NE555 loses, and the current that the IC uses, mA. */
const OUT_DROP = 1.7;
const IC_MA = 8;
/** Rates that count as about once per second, Hz. */
const RATE: [number, number] = [0.8, 1.25];
const DESIGN = { R1: '10 kΩ', R2: '68 kΩ', C1: '10 µF' } as const;

/** Rate of an NE555 as an oscillator, Hz. */
export const astableHz = (r1: number, r2: number, c: number) => 1.44 / ((r1 + 2 * r2) * c);

interface Timer {
  /** What pin 3 does. high: always on. */
  out: 'off' | 'high' | 'run';
  hz?: number;
  duty?: number;
  limited?: boolean;
  /** Voltage of the supply while it is in current limit. Undefined: a direct short. */
  limitVolts?: number;
  hot?: boolean;
  fault: Symptom | null;
}

const socket = { U1: 'XU1' };
const pins = (ref: string, ...list: (number | string)[]): PinRef[] => list.map((p) => [ref, p]);
const ALL_PINS: PinRef[] = [
  ...pins('BT1', '+', '-'), ...pins('U1', 1, 2, 3, 4, 5, 6, 7, 8), ...pins('R1', 1, 2), ...pins('R2', 1, 2), ...pins('R3', 1, 2),
  ...pins('C1', '+', '-'), ...pins('C2', 1, 2), ...pins('D1', 'A', 'K'),
];

const DARK = 'The LED stays dark.';
const STEADY = 'The LED stays on and does not blink.';
/** Supply voltage in current limit while the current goes through a part of U1, V. */
const HOT_VOLTS = 2;
const LIMIT = 'The supply is at its current limit, U1 gets hot, and the LED stays dark.';

function timer(ctx: CircuitCtx): Timer {
  const off = (fault: Symptom, more: Partial<Timer> = {}): Timer => ({ out: 'off', fault, ...more });
  const high = (fault: Symptom): Timer => ({ out: 'high', fault });
  const hot = (area: string, cause: string, refs: string[], limitVolts = REVERSED_VOLTS) => off({ text: LIMIT, area, cause, refs }, { limited: true, hot: true, limitVolts });
  const isOpen = (p: PinRef) => ctx.joint(...p) === 'open';
  const bridge = (a: string, b: string, k1: number, k2: number, text: string): Symptom => ({
    text, area: `Look at the solder side of the socket, near pins ${k1} and ${k2}.`,
    cause: `Solder joins ${a} to ${b}. Remove the bridge with flux and braid.`, refs: [`XU1.${k1}`, `XU1.${k2}`],
  });

  // The supply.
  const missing = ['BT1', 'XU1', 'U1', 'R1', 'R2', 'C1'].filter((ref) => !ctx.part(ref));
  const noChip = missing.length === 1 && missing[0] === 'U1';
  if (missing.includes('BT1')) return off(missingPart(missing));
  const wireOpen = pins('BT1', '+', '-').find(isOpen);
  if (wireOpen) return off(openJoint(ctx, wireOpen));
  if (ctx.shorted('VCC', 'GND')) return off(shortCircuit(['BT1', 'XU1']), { limited: true });
  if (noChip) {
    return off({
      text: DARK, area: 'Look at the socket.',
      cause: 'U1 is not in its socket. Switch the power off and push it in, with the notch of U1 at the notch of the socket.', refs: ['U1'],
    });
  }
  if (missing.length) return off(missingPart(missing));
  const U1 = ctx.part('U1')!;
  const C1 = ctx.part('C1')!;
  if (ctx.on(['BT1', '+'], 'GND')) {
    return hot('Compare the colours of the battery wires with the + and − marks on the board.',
      'The battery wires are exchanged, so U1 gets its supply the wrong way round. Exchange the red and the black wire.', ['BT1']);
  }

  // The direction of the IC.
  if (U1.flipped) {
    return hot('Look at the notch on U1. It must be at the notch of the socket.',
      'U1 is turned by 180 degrees, so the supply reaches the wrong pins. Switch the power off, pull U1 out of the socket and turn it.', ['U1']);
  }

  // The type of the IC and its two supply pins.
  if (U1.damaged) {
    return off({ text: DARK, area: 'Look at U1.', cause: 'U1 is damaged and no longer works. Fit a new IC of the same kind.', refs: ['U1'] });
  }
  if (U1.type.props?.model !== 'ne555') {
    return off({ text: DARK, area: 'Read the type number on U1.', cause: `U1 is ${U1.type.short}, which is not a timer. An IC with 8 pins can have any function. Fit an NE555.`, refs: ['U1'] });
  }
  const openPin = (k: number, text: string) => openJoint(ctx, ['U1', k], text, 'XU1');
  for (const k of [8, 1]) if (isOpen(['U1', k])) return off(openPin(k, DARK));

  // Bridges. Each one has its own effect.
  if (ctx.shorted('OUT', 'VCC') && !isOpen(['U1', 3])) {
    return off(bridge('OUT', 'VCC', 3, 4, LIMIT), { limited: true, hot: true, limitVolts: HOT_VOLTS });
  }
  if (ctx.shorted('DISCH', 'VCC') && !isOpen(['U1', 7])) {
    return off(bridge('DISCH', 'VCC', 7, 8, LIMIT), { limited: true, hot: true, limitVolts: HOT_VOLTS });
  }
  if (ctx.shorted('OUT', 'GND') && !isOpen(['U1', 3])) return off(bridge('OUT', 'GND', 3, 1, LIMIT), { limited: true, hot: true, limitVolts: HOT_VOLTS });
  if (ctx.shorted('TIMING', 'GND')) {
    return high({
      text: STEADY, area: 'Look between the two joints of C1, and between pins 1 and 2 of the socket.',
      cause: 'Solder joins the copper of pins 2 and 6 to GND, so C1 cannot charge. Remove the bridge with flux and braid.', refs: ['C1', 'XU1'],
    });
  }
  if (ctx.shorted('TIMING', 'VCC')) return off(bridge('TIMING', 'VCC', 2, 4, DARK));
  if (ctx.shorted('CTRL', 'TIMING')) return off(bridge('CTRL', 'TIMING', 5, 6, DARK));
  if (ctx.shorted('CTRL', 'GND') || ctx.shorted('CTRL', 'VCC') || ctx.shorted('CTRL', 'OUT') || ctx.shorted('CTRL', 'DISCH')) {
    return off({ text: DARK, area: 'Look at pin 5 of the socket and at C2.', cause: 'Solder joins the copper of pin 5 (CTRL) to other copper. Remove the bridge with flux and braid.', refs: ['XU1', 'C2'] });
  }
  if (ctx.shorted('OUT', 'TIMING')) {
    return high(bridge('TIMING', 'OUT', 2, 3, 'The LED looks steady. It blinks too fast to see.'));
  }
  if (ctx.shorted('DISCH', 'TIMING')) {
    return high(bridge('TIMING', 'DISCH', 6, 7, 'The LED looks steady. It goes dark for a time that is too short to see.'));
  }

  // Open joints. Each pin has its own function.
  if (isOpen(['U1', 2])) return off(openPin(2, 'The LED stays dark. The timer does not start.'));
  if (isOpen(['U1', 6])) return high(openPin(6, STEADY));
  for (const p of [...pins('R1', 1, 2), ...pins('R2', 1, 2)]) if (isOpen(p)) return high(openJoint(ctx, p, STEADY));
  if (isOpen(['U1', 7])) return off(openPin(7, 'The LED lights once, and then it stays dark.'));
  for (const p of pins('C1', '+', '-')) if (isOpen(p)) return high(openJoint(ctx, p, 'The LED looks steady. It blinks too fast to see.'));

  // A reversed electrolytic capacitor leaks. R1 and R2 allow only about 0.1 mA, so it does not get hot, and it survives.
  if (!C1.damaged && ctx.on(['C1', '+'], 'GND')) {
    return high({
      text: 'The LED does not blink at the correct rate. It stays on.', area: 'Look at the top side. Compare the stripe on C1 with the + mark on the board.',
      cause: 'C1 is the wrong way round. It leaks and cannot hold its charge, so the timer never reaches the end of a cycle. The stripe marks the negative lead, which goes to GND. '
        + 'Remove C1 and turn it. The resistors keep the current small here, so C1 survives. Directly across a supply, the same mistake can make a capacitor burst.',
      refs: ['C1'],
    });
  }

  // The rate from the values that are really on the board.
  const R1 = ctx.part('R1')!;
  const R2 = ctx.part('R2')!;
  const r1 = R1.type.value;
  const r2 = R2.type.value;
  const c = C1.type.value;
  for (const [ref, p] of [['R1', R1], ['R2', R2]] as const) {
    if (p.type.kind !== 'resistor') return high({ text: STEADY, area: `Read the marking on the part at ${ref}.`, cause: `The part at ${ref} is not a resistor. Fit ${DESIGN[ref]}.`, refs: [ref] });
  }
  if (C1.damaged || !r1 || !r2 || !c) {
    const turn = ctx.on(['C1', '+'], 'GND') ? ' Turn it, so that the stripe (the negative lead) is at GND.' : '';
    return high({
      text: 'The LED looks steady. It blinks too fast to see.', area: 'Look at the top of C1.', refs: ['C1'],
      cause: `C1 is damaged. Its top is bulged and it no longer stores charge. Fit a new capacitor of the same kind.${turn}`,
    });
  }
  if ((ctx.supply.volts / r1) * 1000 > ctx.supply.limitMa) {
    return hot('Read the colour bands of R1.', `R1 is ${formatValue(R1.type)}. It limits the current into pin 7, and this value is far too small. Fit ${DESIGN.R1}.`, ['R1'], (r1 * ctx.supply.limitMa) / 1000);
  }
  const hz = astableHz(r1, r2, c);
  const run: Timer = { out: 'run', hz, duty: (r1 + r2) / (r1 + 2 * r2), fault: null };
  if (isOpen(['U1', 4])) return { ...run, fault: openPin(4, 'The LED blinks, but it stops at random times.') };
  if (hz >= RATE[0] && hz <= RATE[1]) return run;

  const [a, b, d] = [formatValue(R1.type), formatValue(R2.type), formatValue(C1.type)];
  const wrong = ([['R1', a], ['R2', b], ['C1', d]] as const).filter(([ref, v]) => v !== DESIGN[ref]);
  const swapped = a === DESIGN.R2 && b === DESIGN.R1;
  const cause = swapped ? 'R1 and R2 are in each other\'s places. Exchange them.'
    : `${wrong.map(([ref, v]) => `${ref} is ${v}, and the design needs ${DESIGN[ref]}`).join('. ')}.`;
  return {
    ...run,
    fault: {
      text: hz > 25 ? 'The LED looks steady. It blinks too fast to see.'
        : hz > 1 ? `The LED blinks too fast, about ${hz.toFixed(1)} times per second.`
        : `The LED blinks too slowly, about once in ${(1 / hz).toFixed(1)} seconds.`,
      area: 'R1, R2 and C1 set the rate. Read the bands of R1 and R2, and the print on C1.', cause, refs: swapped ? ['R1', 'R2'] : wrong.map(([ref]) => ref),
    },
  };
}

/** Works for every board with the blinker nets, so that the repair job can use it too. */
export function evaluateBlinker(ctx: CircuitCtx): BenchResult {
  return withWeak(ctx, run(ctx), ALL_PINS, socket);
}

function run(ctx: CircuitCtx): TestResult {
  const { ok, fail } = results(ctx);
  const t = timer(ctx);
  const d1: LedCheck = isOutOpen(ctx)
    ? { ma: 0, lit: false, dim: false, burnt: false, symptom: openJoint(ctx, ['U1', 3], DARK, 'XU1') }
    : checkLed(ctx, { feed: 'OUT', mid: 'LED_A', r: 'R3', d: 'D1', volts: ctx.supply.volts - OUT_DROP, fit: '330 Ω' });
  const driven = t.out !== 'off';
  const burnt = driven && d1.burnt;
  // An LED that is too dim to see is still on.
  const on = driven && (d1.lit || d1.dim);

  const lamp: OutputState = {
    kind: 'led', ref: 'D1', on, brightness: on ? seenBrightness(d1) : 0,
    ...(on && t.out === 'run' ? { blinkHz: t.hz } : {}), ...(burnt ? { burnt: true } : {}),
  };
  const outputs: OutputState[] = [lamp];
  if (t.hot) outputs.push({ kind: 'text', ref: 'U1', label: 'U1 temperature', value: 'too hot to touch', ok: false });

  // The timer needs current only while it has a supply. With no fault in the supply path it uses IC_MA.
  const alive = driven || (t.fault?.refs[0].startsWith('XU1') && !['U1', 'BT1'].some((ref) => !ctx.part(ref)) && ctx.joint('U1', 1) !== 'open' && ctx.joint('U1', 8) !== 'open');
  const ma = t.limited ? Infinity : (alive ? IC_MA : 0) + (driven && Number.isFinite(d1.ma) ? d1.ma * (t.duty ?? 1) : driven ? Infinity : 0);

  // A dark LED hides what the timer does, so its own fault comes first.
  // An LED that is too bright still shows the rate, so both faults can be seen.
  const symptoms: Symptom[] = [];
  if (t.fault && !driven) symptoms.push(t.fault);
  if (driven && d1.symptom) symptoms.push(d1.symptom);
  if (driven && t.fault && (!d1.symptom || d1.lit)) symptoms.push(t.fault);
  if (symptoms.length) return fail(symptoms, outputs, ma, t.limited, t.limitVolts);

  outputs.push(...colourNote(ctx, 'D1', 'red'), ...filterNote(ctx));
  return ok(`The LED blinks about once per second (${t.hz!.toFixed(2)} Hz).${valueNotes(ctx, d1.ma)}`, outputs, ma);
}

/** Remarks for values that work and do not agree with the order. They cost nothing. */
function valueNotes(ctx: CircuitCtx, ledMa: number): string {
  const c1Max = ctx.part('C1')!.type.props?.voltsMax ?? Infinity;
  const c2 = ctx.part('C2')?.type.value ?? 0;
  // The timer charges C1 to two thirds of the supply voltage.
  const peak = (ctx.supply.volts * 2) / 3;
  return [
    c1Max <= ctx.supply.volts ? ` C1 is made for at most ${c1Max} V, and it gets up to ${peak} V here. The margin is too small. The order asks for more than 9 V.` : '',
    ledMa < 10 ? ` R3 is ${formatOhms(ctx.part('R3')!.type.value!)}, so the LED gets only ${ledMa.toFixed(1)} mA. The order asks for 330 Ω, which gives more light.` : '',
    c2 > 20e-9 ? ` C2 is ${formatValue(ctx.part('C2')!.type)}. The order asks for 10 nF, but this value works too.` : '',
  ].join('');
}

const isOutOpen = (ctx: CircuitCtx) => ctx.part('U1') !== null && ctx.joint('U1', 3) === 'open';

/** Without C2 the timer still runs, but noise can change the rate. */
function filterNote(ctx: CircuitCtx): OutputState[] {
  const open = ctx.part('C2') ? [...pins('C2', 1, 2), ...pins('U1', 5)].find((p) => ctx.joint(...p) === 'open') : null;
  if (open === undefined) return [];
  const where = open === null ? 'C2 has no part' : `the joint at ${padName(ctx, open, open[0] === 'U1' ? 'XU1' : 'C2')} is open`;
  return [{ kind: 'text', ref: 'C2', label: 'Noise filter C2', value: `not connected, because ${where}`, ok: false }];
}

// ----------------------------------------------------------------- project

export const blinkerProject: ProjectDef = {
  id: 'blinker', n: 3, title: '555 blinker',
  tagline: 'A timer IC flashes an LED about once per second from a 9 V battery.',
  lessons: [
    'Pin 1 of an IC is next to the notch. Solder the empty socket first, and push the IC in last.',
    'An electrolytic capacitor has a positive and a negative lead (a lead is the metal leg of a part), and a highest safe voltage.',
    'Two resistors and one capacitor set the rate. You can calculate it.',
    'Joints that are 2.54 mm apart need the correct amount of solder.',
  ],
  story: 'A bicycle shop wants a blinking light for its window. The light must flash about once per second. The board, the socket and the battery wires are supplied. You choose the other parts. The IC stays out while you solder, because heat can damage it. The socket protects it.',
  chapters: [
    { slug: 'capacitors-diodes-mosfets', label: 'Capacitors, diodes and MOSFETs' },
    { slug: 'voltage-current-power', label: 'Voltage, current and power' },
    { slug: 'pcb-design', label: 'Circuit board design' },
  ],
  board: blinkerBoard, alloy: 'sac305',
  supply: { volts: 9, limitMa: 100, label: '9 V, as from a 9 V battery' },
  schematic: blinkerSchematic(true),
  shop: {
    budgetFen: 600,
    stalls: [
      {
        id: 'strips', name: 'Resistor Row', blurb: 'Resistors in strips of 10. Some drawers have lost their labels, so read the bands.',
        items: [
          { partId: 'res-330r-axial', label: '330 Ω' }, { partId: 'res-1k-axial', label: '1 kΩ' }, { partId: 'res-10k-axial' },
          { partId: 'res-22k-axial', label: 'Resistors, 5%' }, { partId: 'res-68k-axial', label: 'Resistors, 5%' }, { partId: 'res-47k-axial', label: 'Resistors, 5%' },
          { partId: 'res-100k-axial', label: 'Resistors, 5%' },
        ],
      },
      {
        id: 'cans', name: 'Capacitor Cabinet', blurb: 'Read the value and the voltage on each can. A disc shows a code of three digits.',
        items: [
          { partId: 'cap-1u-radial', label: 'Electrolytic, 25 V' }, { partId: 'cap-10u-radial-6v3', label: '10 µF, low price' }, { partId: 'cap-10u-radial', label: '10 µF' },
          { partId: 'cap-100u-radial', label: 'Electrolytic, 25 V' }, { partId: 'cap-100n-disc', label: 'Ceramic disc' }, { partId: 'cap-10n-disc', label: 'Ceramic disc' },
        ],
      },
      {
        id: 'chips', name: 'Eight Pin Exchange', blurb: 'ICs sold one at a time, and LEDs in bags of 5. Read the type number before you buy an IC.',
        items: [
          { partId: 'ic-lm358-dip8', label: 'IC, 8 pins' }, { partId: 'ic-ne555-dip8', label: 'IC, 8 pins' },
          { partId: 'led-red-5mm', label: 'Red, 5 mm' }, { partId: 'led-yellow-5mm', label: 'Yellow, 5 mm' }, { partId: 'led-green-5mm', label: 'Green, 5 mm' },
        ],
      },
    ],
  },
  tools: ['solder', 'flux', 'braid', 'cutters', 'meter'],
  tips: ['conical', 'chisel'],
  help: { heatView: 'replay', freeRetry: false },
  coach: [
    { id: 'blinker-placed', when: 'placed-all', text: 'Check two directions now. The stripe of C1 must be away from the +. The long lead of D1 goes to the + print, and its flat side is at the other side.' },
    { id: 'blinker-start', when: 'start-solder', text: 'This board has 22 joints. Solder the low parts first: the resistors. Then solder the socket without the IC, and then the tall parts. "Next joint" follows this order.' },
    { id: 'blinker-tip', when: 'fed-tip', text: 'The solder melted on the tip. Touch the wire to the pad and the lead.' },
    { id: 'blinker-dirty', when: 'tip-dirty', text: 'The tip is dark with oxide. Wipe it, and then tin it.' },
    { id: 'blinker-bad', when: 'first-bad-joint', text: 'Read the cause on the result card. For too much solder or a bridge, use flux and braid. Lift the braid and the iron together.' },
    { id: 'blinker-inspect', when: 'first-inspect', text: 'Look between the joints of the socket. Two neighbours must not share solder.' },
    { id: 'blinker-before', when: 'before-power', text: 'Measure from VCC to GND first. The meter must not keep beeping. Check that the notch of U1 is at the notch of the socket.' },
    { id: 'blinker-fail', when: 'power-fail', text: 'Switch the power off. What the LED does tells you where to look first.' },
    { id: 'blinker-ok', when: 'power-ok', text: 'The blinker works. Tap the board to find joints that are weak.' },
  ],
  evaluate: evaluateBlinker,
};
