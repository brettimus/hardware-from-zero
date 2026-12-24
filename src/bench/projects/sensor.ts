/**
 * Project 6: a surface-mount board with a 3.3 V regulator and a temperature sensor.
 *
 * Copper nets: 5V (input test pad), 3V3 (regulator output), GND, SDA, SCL, LED (between R3 and D1).
 * The 5 V supply and the test computer connect to test pads (probe points) with clips. The board has no
 * connector: all joints are on the top side, and the only surface-mount connector is the battery connector.
 *
 * regulatorCheck(), checkBus() and pullNote() are also used by ring.ts.
 */
import type { CircuitCtx, OutputState, ProjectDef, Symptom, TestResult } from '../contract';
import { REVERSED_VOLTS, formatOhms, ledBrightness, results } from '../sim/circuit';
import { boardBuilder } from '../sim/footprints';
import { Sheet, extraNotes, faultOf } from './switch';

// --------------------------------------------------------------- shared rules

export interface RailCheck {
  /** Voltage of the 3V3 net. */
  volts: number;
  /** True when the rail is close to 3.3 V and steady. */
  good: boolean;
  /** Text for the player. */
  value: string;
  symptom: Symptom | null;
  /** True when the supply reaches its current limit. */
  limited: boolean;
  /** Voltage of the supply while it is in current limit. Undefined: a direct short. */
  limitVolts?: number;
  /** Voltage that the fault leaves at the input of the regulator when something limits the current. Undefined: the fault does not load the input. */
  pulledTo?: number;
  smoke: boolean;
}

/** Smallest capacitor that keeps this regulator steady. */
const OUT_CAP_MIN = 0.8e-6;

/**
 * What the regulator in slot `ref` makes from the net `input`. `outCap` is the slot of its output capacitor.
 * `closePads` names the places where 3.3 V pads and ground pads are side by side.
 */
export function regulatorCheck(ctx: CircuitCtx, ref: string, input: string, inputVolts: number, outCap: string, closePads: string): RailCheck {
  const rail = (volts: number, value: string, symptom: Symptom | null, more: Partial<RailCheck> = {}): RailCheck =>
    ({ volts, good: symptom === null, value, symptom, limited: false, smoke: false, ...more });
  const part = ctx.part(ref);

  if (part?.flipped && !faultOf(ctx, ref, 'regulator', ['IN', 'GND'])) {
    return rail(0, '0 V', {
      text: `The supply goes into current limit, and ${ref} gets hot.`, area: `Look at the direction of ${ref}.`,
      cause: `${ref} is the wrong way round. Its input is at ground and its ground lead is at the supply. The part is destroyed. Fit a new one with its dot at the dot on the board.`, refs: [ref],
    }, { limited: true, limitVolts: REVERSED_VOLTS, pulledTo: REVERSED_VOLTS, smoke: true });
  }
  if (ctx.shorted(input, '3V3')) {
    return rail(inputVolts, `${inputVolts.toFixed(1)} V`, {
      text: `The 3.3 V rail (the copper that supplies 3.3 V to the parts) shows ${inputVolts.toFixed(1)} V.`, area: `Look at the pads of ${ref}.`,
      cause: `Solder joins the input and the output of ${ref}, so nothing lowers the voltage. This can destroy 3.3 V parts. Remove the bridge with braid.`, refs: [ref],
    });
  }
  const fault = faultOf(ctx, ref, 'regulator', ['GND', 'OUT', 'IN']);
  if (ctx.shorted('3V3', 'GND')) {
    return rail(0, '0 V', {
      text: `The 3.3 V rail (the copper that supplies 3.3 V to the parts) shows 0 V${fault ? '' : ', and the supply is in current limit'}.`, area: 'Switch the power off. Measure between 3.3 V and ground at each part.',
      cause: `Solder joins the 3.3 V copper to ground. These pads are close to each other: ${closePads}. Add flux, and remove the bridge with braid.`, refs: [ref],
    }, fault ? {} : { limited: true, pulledTo: 0 });
  }
  if (fault) {
    const noGround = part && !part.damaged && ctx.joint(ref, 'GND') === 'open' && ctx.joint(ref, 'IN') !== 'open' && ctx.joint(ref, 'OUT') !== 'open';
    return rail(0, noGround ? 'not steady' : '0 V', {
      text: noGround ? 'The 3.3 V rail is not steady. It changes when you touch the board.' : 'The 3.3 V rail shows 0 V.',
      area: `Look at ${ref} and its three joints.`, ...fault,
    });
  }
  const volts = part!.type.props?.model === 'ldo-1v8' ? 1.8 : 3.3;
  const text = `${volts.toFixed(1)} V`;
  if (volts !== 3.3) {
    return rail(volts, text, {
      text: `The 3.3 V rail shows ${text}.`, area: `Read the code on ${ref} with a magnifier, and look it up.`,
      cause: `${ref} is a ${text} regulator (code ${part!.type.marking?.text ?? 'unknown'}). It looks the same as the 3.3 V type. Replace it with the 3.3 V type, code A33.`, refs: [ref],
    });
  }
  const cap = faultOf(ctx, outCap, 'capacitor', [1, 2]);
  const farads = ctx.part(outCap)?.type.value ?? 0;
  if (cap || farads < OUT_CAP_MIN) {
    return rail(volts, `${text}, not steady`, {
      text: 'The average voltage of the 3.3 V rail is correct, but it moves up and down quickly.', area: `Look at the capacitor at the output of ${ref}.`,
      cause: cap?.cause ?? `${outCap} is ${Math.round(farads * 1e9)} nF. This regulator needs 1 µF or more at its output. Replace ${outCap}.`, refs: cap?.refs ?? [outCap],
    });
  }
  return rail(volts, text, null);
}

/** Limits for a pull-up at 3.3 V: 3 mA through the line, and a rise time of 1 µs with 50 pF. */
const PULL_MIN = 967;
const PULL_MAX = 23600;

export interface BusParts {
  sensor: string;
  sda: string;
  scl: string;
  /** Slot of a controller on the board that must reach the two signals, or null when a test computer reads them. */
  controller: string | null;
  /** Name for the reader in the text, for example 'The test computer'. */
  reader: string;
  /** The sensor that this board needs. */
  want: SensorModel;
}

type SensorModel = 'temp' | 'ppg';
/** Address, name and print of each sensor board. Two boards of one shape can have different functions. */
export const SENSORS: Record<SensorModel, { address: string; name: string; print: string }> = {
  temp: { address: '0x48', name: 'temperature sensor', print: 'TEMP' },
  ppg: { address: '0x57', name: 'pulse sensor', print: 'PULSE' },
};

export interface BusCheck {
  /** I2C address that answers, or null. The address belongs to the board that is really fitted. */
  address: string | null;
  /** First reason why the correct sensor gives no answer. Null: the bus works, and the sensor is the correct one. */
  fault: Symptom | null;
}

/** What the reader finds on the I2C bus. The rail must be good. */
export function checkBus(ctx: CircuitCtx, bus: BusParts): BusCheck {
  const fault = busFault(ctx, bus);
  if (fault) return { address: null, fault };
  const model = ctx.part(bus.sensor)!.type.props?.model as SensorModel;
  const [found, want] = [SENSORS[model], SENSORS[bus.want]];
  if (model === bus.want) return { address: found.address, fault: null };
  return {
    address: found.address,
    fault: {
      text: `${bus.reader} finds a device at ${found.address}, but no ${want.name} at ${want.address}.`, area: `Read the print on ${bus.sensor}.`,
      cause: `${bus.sensor} is a ${found.name}, and this board needs a ${want.name}. The two boards have the same shape, so read the print. Fit the board marked ${want.print}.`, refs: [bus.sensor],
    },
  };
}

/** Text for the I2C address. */
export const addressText = ({ address, fault }: BusCheck, want: SensorModel): string =>
  (address === null ? 'none found' : fault ? `${address} found, but this board needs ${SENSORS[want].address}` : `${address} found`);

/** A remark for pull-ups that work but are far from the 4.7 kΩ of the order. */
export function pullNote(ctx: CircuitCtx, refs: string[]): string {
  return refs.map((ref) => ({ ref, ohms: ctx.part(ref)!.type.value! })).filter(({ ohms }) => ohms < 2200 || ohms > 10_000)
    .map(({ ref, ohms }) => ` ${ref} is ${formatOhms(ohms)}, and the order asks for 4.7 kΩ. It works here with little margin.`).join('');
}

/** First reason why no device answers on the I2C bus. Null: a device answers. */
function busFault(ctx: CircuitCtx, bus: BusParts): Symptom | null {
  const say = (area: string, cause: string, refs: string[]): Symptom => ({ text: `${bus.reader} finds no sensor.`, area, cause, refs });

  if (ctx.shorted('SDA', 'SCL')) {
    return say('Measure between SDA and SCL with the power off.', 'Solder joins the two signal wires SDA and SCL. Each wire needs its own copper. Add flux, and remove the bridge with braid.',
      bus.controller ? [bus.controller, bus.sensor] : [bus.sensor]);
  }
  for (const [name, pull] of [['SDA', bus.sda], ['SCL', bus.scl]]) {
    for (const [net, word] of [['GND', 'ground'], ['3V3', '3.3 V'], ['5V', '5 V']]) {
      if (ctx.shorted(name, net)) {
        return say(`Measure between ${name} and ${word} with the power off.`, `Solder joins ${name} to ${word}, so the signal cannot change. Add flux, and remove the bridge with braid.`, [pull, bus.sensor]);
      }
    }
  }
  const sensor = faultOf(ctx, bus.sensor, 'sensor', ['VIN', 'GND', 'SDA', 'SCL']);
  if (sensor) return say(`Look at ${bus.sensor} and its four joints.`, sensor.cause, sensor.refs);
  if (ctx.part(bus.sensor)!.flipped) {
    return say(`Look at the direction of ${bus.sensor}.`, `${bus.sensor} is the wrong way round, so its supply leads are on the signal wires. Remove it, and match the names on it to the names on the board.`, [bus.sensor]);
  }
  if (bus.controller) {
    const c = faultOf(ctx, bus.controller, 'module', ['SDA', 'SCL']);
    if (c) return say(`Look at pads 3 and 4 of ${bus.controller}.`, c.cause, c.refs);
  }
  for (const [name, pull] of [['SDA', bus.sda], ['SCL', bus.scl]]) {
    const f = faultOf(ctx, pull, 'resistor', [1, 2]);
    const area = `Look at the pull-up resistor on ${name}.`;
    if (f) return say(area, `Nothing pulls ${name} up to 3.3 V. ${f.cause}`, f.refs);
    const r = ctx.part(pull)!.type.value ?? 0;
    if (r > PULL_MAX) return say(area, `${pull} is ${formatOhms(r)}. This is too weak, so ${name} rises too slowly. Use 4.7 kΩ.`, [pull]);
    if (r < PULL_MIN) return say(area, `${pull} is ${formatOhms(r)}. This is too strong, so the sensor cannot pull ${name} down to 0 V. Use 4.7 kΩ.`, [pull]);
  }
  return null;
}

// --------------------------------------------------------------------- board

const NETS = ['5V', 'GND', '3V3', 'SDA', 'SCL', 'LED'] as const;

const board = boardBuilder({ w: 44, h: 30, color: 'purple', solderSide: 'top' })
  .slot('U1', 'sot-23', 3, { x: -8, z: -5, nets: ['GND', '3V3', '5V'], want: 'Regulator with a 3.3 V output, SOT-23 package', answer: 'reg-3v3-sot23' })
  .slot('C1', '0805', 2, { x: -14.5, z: -5, rot: 90, nets: ['GND', '5V'], want: 'Capacitor 1 µF, at the regulator input', answer: 'cap-1u-0805' })
  .slot('C2', '0805', 2, { x: -8, z: 0.5, nets: ['GND', '3V3'], want: 'Capacitor 1 µF, at the regulator output. A smaller value lets the output voltage move.', answer: 'cap-1u-0805' })
  .slot('R3', '0805', 2, { x: -14, z: 6, nets: ['3V3', 'LED'], want: 'Resistor that sets the LED current to about 4 mA', answer: 'res-330r-0805' })
  .slot('D1', '0805', 2, { x: -14, z: 10.5, rot: 180, nets: ['LED', 'GND'], polarized: true, want: 'Green LED, 0805: shows that the 3.3 V supply is on', answer: 'led-green-0805' })
  .slot('R1', '0805', 2, { x: 2, z: 2, rot: 90, nets: ['SDA', '3V3'], want: 'Resistor 4.7 kΩ, holds SDA at 3.3 V (a pull-up)', answer: 'res-4k7-0805' })
  .slot('R2', '0805', 2, { x: 6, z: 2, rot: 90, nets: ['SCL', '3V3'], want: 'Resistor 4.7 kΩ, holds SCL at 3.3 V (a pull-up)', answer: 'res-4k7-0805' })
  .slot('U2', 'breakout-4', 4, { x: 14.5, z: 1, nets: ['3V3', 'GND', 'SDA', 'SCL'], want: 'Temperature sensor board with 4 edge pads', answer: 'brk-temp-4' })
  .text('TEMPERATURE', 1.5, -12.8, 1.5).text('SENSOR', 1.5, -10.9, 1.5)
  .text('VIN', 10.69, 3.2, 0.72).text('GND', 13.23, 3.2, 0.72).text('SDA', 15.77, 3.2, 0.72).text('SCL', 18.31, 3.2, 0.72)
  .circle(-19, -11.5, 1).text('5V IN', -14.8, -11.5, 1.3)
  .circle(-19, 0, 1).text('GND', -19, 2, 1.1)
  .circle(-3, 11.5, 1).text('3V3', -3, 9.4, 1.1)
  .circle(8, 11.5, 1).text('SDA', 8, 9.4, 1.1)
  .circle(13, 11.5, 1).text('SCL', 13, 9.4, 1.1)
  .circle(18.5, 11.5, 1).text('GND', 18.5, 9.4, 1.1)
  .trace('5V', [{ x: -19, z: -11.5 }, { x: -19, z: -8 }, { x: -14.5, z: -8 }, { x: -14.5, z: -6.15 }], 0.9)
  .trace('GND', [{ x: -19, z: 0 }, { x: -14.5, z: 0 }, { x: -14.5, z: -3.85 }], 0.9)
  .trace('3V3', [{ x: -3, z: 11.5 }, { x: -3, z: 0.5 }, { x: -6.85, z: 0.5 }], 0.6)
  .trace('SDA', [{ x: 2, z: 3.15 }, { x: 2, z: 7.4 }, { x: 8, z: 7.4 }, { x: 8, z: 11.5 }])
  .trace('SCL', [{ x: 6, z: 3.15 }, { x: 6, z: 5.6 }, { x: 18.31, z: 5.6 }, { x: 18.31, z: 1 }]).trace('SCL', [{ x: 13, z: 5.6 }, { x: 13, z: 11.5 }])
  .trace('GND', [{ x: -15.15, z: 10.5 }, { x: -17.6, z: 10.5 }, { x: -17.6, z: 13.7 }, { x: 18.5, z: 13.7 }, { x: 18.5, z: 11.5 }], 0.9)
  .probe('TP-5V', '5 V input pad', -19, -11.5, '5V')
  .probe('TP-GND', 'Ground pad', -19, 0, 'GND')
  .probe('TP-3V3', '3.3 V pad', -3, 11.5, '3V3')
  .probe('TP-SDA', 'SDA pad', 8, 11.5, 'SDA')
  .probe('TP-SCL', 'SCL pad', 13, 11.5, 'SCL')
  .probe('TP-GND2', 'Second ground pad', 18.5, 11.5, 'GND')
  .autoTraces()
  .build();

// ----------------------------------------------------------------- schematic

const schematic = new Sheet()
  // input
  .terminal(18, 60).label(12, 40, '5V IN').wire('M22 60H92').dot(50, 60).wire('M50 60V74').capacitor(50, 74).ground(50, 104).label(66, 88, 'C1', ['1 µF'])
  // regulator
  .box(92, 40, 74, 46).text(129, 33, 'U1  3.3 V', { anchor: 'middle', bold: true }).text(98, 64, 'IN').text(160, 64, 'OUT', { anchor: 'end' }).text(129, 81, 'GND', { anchor: 'middle' })
  .wire('M129 86V104').ground(129, 104)
  // output
  .wire('M166 60H258').dot(184, 60).wire('M184 60V74').capacitor(184, 74).ground(184, 104).label(200, 88, 'C2', ['1 µF'])
  .rail(222, 60, '3V3')
  .wire('M258 60V68').resistor(258, 68, 'v').wire('M258 108V114').diode(258, 114, false, true).wire('M258 144V150').ground(258, 150)
  .question(280, 82).label(296, 80, 'R3', ['LED current', 'about 4 mA']).label(288, 134, 'D1', ['green'])
  // sensor and pull-ups
  .box(270, 192, 100, 88).label(320, 184, 'U2', [], 'middle').text(278, 212, 'VIN').text(278, 232, 'SDA').text(278, 252, 'SCL').text(278, 272, 'GND').text(362, 234, 'temp.', { anchor: 'end' }).text(362, 249, 'sensor', { anchor: 'end' })
  .rail(246, 192, '3V3').wire('M246 192V208H270').wire('M270 268H236V276').ground(236, 276)
  .rail(130, 162, '3V3').rail(180, 162, '3V3').wire('M130 162V170').wire('M180 162V170').resistor(130, 170, 'v').resistor(180, 170, 'v')
  .label(118, 184, 'R1', ['4.7 kΩ'], 'end').label(192, 184, 'R2', ['4.7 kΩ'])
  .wire('M130 210V228').wire('M180 210V248').dot(130, 228).dot(180, 248).wire('M52 228H270').wire('M52 248H270')
  .net(52, 228, 'SDA', 'left').net(52, 248, 'SCL', 'left').text(10, 278, 'to the test computer')
  .svg(390, 300, 'Schematic of the temperature sensor board', 'U1 makes 3.3 V from the 5 V input. C1 and C2 are at its input and output. R3 and the LED D1 are in series from 3.3 V to ground. R1 and R2 connect SDA and SCL to 3.3 V. The sensor U2 connects to 3.3 V, ground, SDA and SCL.');

// ---------------------------------------------------------------- evaluation

/** Smallest LED current that is easy to see, mA. */
const LED_MIN_MA = 0.5;
/** The order asks for about 4 mA. Outside this range the summary has a remark. */
const LED_ORDER: [number, number] = [2, 8];

function evaluate(ctx: CircuitCtx): TestResult {
  const { ok, fail } = results(ctx);
  const text = (ref: string, label: string, value: string, good: boolean): OutputState => ({ kind: 'text', ref, label, value, ok: good });
  const dark: OutputState = { kind: 'led', ref: 'D1', on: false, brightness: 0 };
  const noAnswer = text('U2', 'I2C address', 'none found', false);

  if (ctx.shorted('5V', 'GND')) {
    return fail([{
      text: 'The supply goes into current limit at once.', area: 'Switch the power off. Measure between 5 V and ground.',
      cause: 'Solder joins the 5 V copper to ground. Look at C1 and U1, and remove the bridge with braid.', refs: ['C1', 'U1'],
    }], [text('U1', '3.3 V rail', '0 V', false), dark, noAnswer], 0, true);
  }

  const rail = regulatorCheck(ctx, 'U1', '5V', ctx.supply.volts, 'C2', 'pads 1 and 2 of U1, the pads of C2, and pads 1 and 2 of U2');
  const symptoms: Symptom[] = rail.symptom ? [rail.symptom] : [];
  const railOut = text('U1', '3.3 V rail', rail.value, rail.good);

  // LED: the current that the rail can drive through R3 and D1.
  const r3 = faultOf(ctx, 'R3', 'resistor', [1, 2]);
  const d1 = faultOf(ctx, 'D1', 'led', ['A', 'K']);
  const led = ctx.part('D1');
  const vf = led?.type.props?.vf ?? 2;
  const reversed = !d1 && ctx.on(['D1', 'A'], 'GND') && !ctx.shorted('LED', 'GND');
  const direct = !d1 && !reversed && ctx.shorted('3V3', 'LED');
  const lit = !d1 && !reversed && !ctx.shorted('LED', 'GND') && (direct || !r3) && rail.volts > vf;
  const ledMa = lit && !direct ? ((rail.volts - vf) / ctx.part('R3')!.type.value!) * 1000 : 0;
  const burnt = lit && direct;
  const ledOut: OutputState = burnt ? { ...dark, burnt: true } : ledMa >= LED_MIN_MA ? { kind: 'led', ref: 'D1', on: true, brightness: ledBrightness(ledMa) } : dark;
  // With no voltage on the rail, a dark LED says nothing about the LED.
  if (rail.volts > vf) {
    const area = 'Look at R3 and D1.';
    if (burnt) {
      symptoms.push({ text: 'The LED flashed once and went dark.', area, cause: 'Solder joins 3.3 V to the LED, so nothing limited the current. In the game the LED fails at once. Remove the bridge, and fit a new LED of the same kind.', refs: ['R3', 'D1'] });
    } else if (ctx.shorted('LED', 'GND')) {
      symptoms.push({ text: 'The LED stays dark.', area, cause: 'Solder joins the two pads of D1, so the current goes past the LED. Remove the bridge with braid.', refs: ['D1'] });
    } else if (d1 ?? r3) {
      const f = (d1 ?? r3)!;
      // The bridge that destroyed the LED can still be there.
      const again = led?.damaged && ctx.shorted('3V3', 'LED') ? ' First remove the solder that joins 3.3 V to the LED, or the new LED fails too.' : '';
      symptoms.push({ text: 'The LED stays dark.', area, cause: f.cause + again, refs: again ? ['D1', 'R3'] : f.refs });
    } else if (reversed) {
      symptoms.push({ text: 'The LED stays dark.', area, cause: 'D1 is the wrong way round. Turn it so that its mark, the cathode, is at the thick line on the board.', refs: ['D1'] });
    } else if (ledMa < LED_MIN_MA) {
      symptoms.push({ text: 'The LED is too dim to see.', area, cause: `R3 is ${formatOhms(ctx.part('R3')!.type.value!)}, so the LED gets only ${ledMa.toFixed(2)} mA. Use 330 Ω.`, refs: ['R3'] });
    }
  }

  const bus = rail.good ? checkBus(ctx, { sensor: 'U2', sda: 'R1', scl: 'R2', controller: null, reader: 'The test computer', want: 'temp' }) : null;
  if (bus?.fault) symptoms.push(bus.fault);
  const outputs: OutputState[] = [railOut, ledOut, bus ? text('U2', 'I2C address', addressText(bus, 'temp'), !bus.fault) : noAnswer];
  if (rail.smoke) outputs.push({ kind: 'smoke', ref: 'U1' });
  if (bus?.address) outputs.push(bus.fault ? text('U2', 'Temperature', 'no reading', false) : text('U2', 'Temperature', '24.5 °C', true));

  // Solder across the LED leaves only R3 between 3.3 V and ground.
  const past = rail.volts > 0 && !r3 && ctx.shorted('LED', 'GND') ? (rail.volts / ctx.part('R3')!.type.value!) * 1000 : 0;
  const ma = rail.volts > 0 ? 1.2 + ledMa + past : 0;
  if (symptoms.length > 0) return fail(symptoms, outputs, ma, rail.limited, rail.limitVolts);
  const asked = ledMa > LED_ORDER[1] || ledMa < LED_ORDER[0]
    ? ` R3 is ${formatOhms(ctx.part('R3')!.type.value!)}, so the LED gets ${ledMa.toFixed(ledMa < 10 ? 1 : 0)} mA. The order asks for about 4 mA. Use 330 Ω.` : '';
  return ok(`The 3.3 V rail is correct, the LED is on, and the sensor answers at address 0x48.${asked}${pullNote(ctx, ['R1', 'R2'])}${extraNotes(ctx, board.slots, NETS, 'C1')}`, outputs, ma);
}

// ------------------------------------------------------------------- project

export const sensorProject: ProjectDef = {
  id: 'sensor', n: 6,
  title: 'Temperature sensor board',
  tagline: 'Your first board with parts that lie flat on the copper.',
  lessons: [
    'Small pads need little heat and a very short feed of solder wire.',
    'The solder wire contains flux, which is enough for one clean joint. Use the flux pen for close pads and for each repair.',
    'Check for short circuits with the meter before you connect the power.',
    'Two parts can look the same and do different jobs. Read the code.',
  ],
  story: 'A greenhouse owner wants to log the temperature. The board makes 3.3 V from a 5 V supply and reads a sensor over I2C, a bus with two signal wires. For the test, the 5 V supply and a test computer connect to the round test pads with clips. '
    + 'In this game each part stays in place. On a real bench, melt a little solder on one pad, hold the part with tweezers, and heat that solder again to fix the part. Then solder the other pads.',
  chapters: [
    { slug: 'buses-and-datasheets', label: 'Buses, schematics and datasheets' },
    { slug: 'power-and-batteries', label: 'Power: regulators, lithium cells and the power budget' },
    { slug: 'ordering-and-bring-up', label: 'Ordering, assembly and first power-on' },
  ],
  board,
  alloy: 'sac305',
  supply: { volts: 5, limitMa: 100, label: '5 V bench supply, limited to 100 mA' },
  schematic,
  shop: {
    budgetFen: 1200,
    stalls: [
      {
        id: 'grains', name: 'Rice Grain Parts', blurb: 'Chip parts on cut tape. Resistors have a printed code. Capacitors have no print, so the drawer label is all you get.',
        items: [
          { partId: 'res-330r-0805' }, { partId: 'res-4k7-0805' }, { partId: 'res-47k-0805' }, { partId: 'res-10k-0805' }, { partId: 'res-100r-0805' },
          { partId: 'cap-100n-0805' }, { partId: 'cap-1u-0805' }, { partId: 'res-4k7-axial', label: 'Resistor with long leads' },
        ],
      },
      {
        id: 'codes', name: 'Three Letter Chips', blurb: 'Tiny regulators. All of them look the same, so look closely at the printed code.',
        items: [{ partId: 'reg-1v8-sot23', label: 'Regulator with 3 leads' }, { partId: 'reg-3v3-sot23', label: 'Regulator with 3 leads' }, { partId: 'ic-mcp73831-sot235', label: 'Small IC with 5 leads' }],
      },
      {
        id: 'senses', name: 'Light and Sense', blurb: 'LEDs and small sensor boards.',
        items: [{ partId: 'led-green-0805' }, { partId: 'led-green-5mm' }, { partId: 'brk-temp-4' }, { partId: 'brk-ppg-4' }],
      },
    ],
  },
  tools: ['solder', 'flux', 'braid', 'meter'],
  tips: ['conical', 'chisel'],
  help: { heatView: 'replay', freeRetry: false },
  coach: [
    { id: 'start', when: 'start-solder', text: 'These parts lie flat on their pads. Rest the tip where the bare pad meets the lead (the metal end of the part). The flux in the wire is enough for a clean joint.' },
    { id: 'feed', when: 'first-feed', text: 'A pad of this size needs less than 1 mm³ of solder. Feed for about 1 second at a chip part, and for about half a second at U1. Then take the solder wire away.' },
    { id: 'close', when: 'close-pads', text: 'These pads are close together. Use the flux pen and the conical tip. Feed for only about half a second, so that no solder joins two pads.' },
    { id: 'bad', when: 'first-bad-joint', text: 'Read the cause on the result card. For too much solder, add flux, lay braid on the joint, rest the iron on the braid, and lift both together. For too little, add flux and feed a little more.' },
    { id: 'placed', when: 'placed-all', text: 'Check the directions of U1, U2 and D1 now. The mark on D1 is at its cathode (the negative side) and must be at the thick line on the board, away from the +. Read the print on U2 too.' },
    { id: 'power', when: 'before-power', text: 'Measure 5 V to ground, and then 3.3 V to ground. The meter must not keep beeping. A beep that continues means a short circuit. On a real board, one short beep can be a capacitor that charges.' },
    { id: 'fail', when: 'power-fail', text: 'Switch the power off, and look at the stages in order. First the 3.3 V rail (the copper that supplies 3.3 V to the parts), then the LED, then the sensor. A later step cannot work before the earlier one is correct.' },
    { id: 'works', when: 'power-ok', text: 'The temperature sensor has the address 0x48. A scan of all addresses is a good first test for each new I2C board.' },
  ],
  evaluate,
};
