/**
 * The parts catalogue. Prices are per piece, in fen. A stall sells at least `minQty` pieces.
 * Prices are estimates of loose-part market prices, not quotes. Heat limits are game values.
 */
import type { PartProps, PartType } from '../contract';

// --------------------------------------------------------------- formatting

/** Three significant digits at most, without trailing zeros. */
const trim = (n: number) => String(Number(n.toPrecision(3)));

function ohms(v: number): string {
  if (v >= 1e6) return `${trim(v / 1e6)} MΩ`;
  if (v >= 1e3) return `${trim(v / 1e3)} kΩ`;
  return `${trim(v)} Ω`;
}

function farads(v: number): string {
  // The small margin keeps 1e-6 in µF when the stored float is a little below it.
  if (v >= 0.9999e-6) return `${trim(v * 1e6)} µF`;
  if (v >= 0.9999e-9) return `${trim(v * 1e9)} nF`;
  return `${trim(v * 1e12)} pF`;
}

/** '4.7 kΩ', '100 nF'. Parts without a value return their short label. */
export function formatValue(part: PartType): string {
  if (part.value === undefined) return part.short;
  if (part.kind === 'resistor') return ohms(part.value);
  if (part.kind === 'capacitor') return farads(part.value);
  return part.short;
}

/** 150 -> '¥1.50' */
export function formatYuan(fen: number): string {
  const n = Math.round(fen);
  return `${n < 0 ? '-' : ''}¥${(Math.abs(n) / 100).toFixed(2)}`;
}

// ----------------------------------------------------------------- markings

/** Colour of each digit 0..9 on a resistor. The same colour as band 3 gives the number of zeros. */
export const BAND_COLORS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];

/** First two digits and the number of zeros after them: 4700 -> [4, 7, 2]. For values of 10 or more. */
function digits(v: number): [number, number, number] {
  const n = Math.round(v);
  const zeros = Math.floor(Math.log10(n) + 1e-9) - 1;
  const two = Math.round(n / 10 ** zeros);
  return [Math.floor(two / 10), two % 10, zeros];
}

/** Four bands of a 5% resistor. */
export function bandsFor(value: number): string[] {
  return [...digits(value).map((d) => BAND_COLORS[d]), 'gold'];
}

/** Three-digit code: ohms on a chip resistor, picofarads on a disc capacitor. */
export function codeFor(value: number): string {
  return digits(value).join('');
}

// ------------------------------------------------------------------- tables

const LED_HEAT = { heatLimitC: 300, heatLimitS: 12 };
const CAN_HEAT = { heatLimitC: 350, heatLimitS: 3 };
const IC_HEAT = { heatLimitC: 300, heatLimitS: 12 };

/** '4k7' -> 4700, '100n' -> 1e-7. The letter is the decimal point. */
export function parseValue(code: string): number {
  const m = /^(\d+)([rkmpnu])(\d*)$/.exec(code);
  if (!m) throw new Error(`Bad value code: ${code}`);
  const exp = { r: 0, k: 3, m: 6, p: -12, n: -9, u: -6 }[m[2]]!;
  return Number(`${m[1]}.${m[3] || 0}e${exp}`);
}

const list: PartType[] = [];

for (const code of ['22r', '100r', '220r', '330r', '470r', '1k', '2k', '4k7', '10k', '22k', '47k', '68k', '100k']) {
  const value = parseValue(code);
  list.push({
    id: `res-${code}-axial`, kind: 'resistor', package: 'axial', pins: 2,
    name: `Resistor ${ohms(value)}, 1/4 W, 5%`, short: ohms(value), value,
    marking: { bands: bandsFor(value) }, priceFen: 5, minQty: 10,
    blurb: 'A resistor limits current or sets a voltage.',
  });
}

for (const code of ['100r', '330r', '1k', '2k', '4k7', '10k', '27k', '33k', '47k']) {
  const value = parseValue(code);
  list.push({
    id: `res-${code}-0805`, kind: 'resistor', package: '0805', pins: 2,
    name: `Chip resistor ${ohms(value)}, 0805, 1/8 W`, short: ohms(value), value,
    marking: { code: codeFor(value) }, priceFen: 2, minQty: 20,
    blurb: 'A chip resistor limits current or sets a voltage, and it is soldered flat on the board.',
  });
}

for (const [code, volts, price, suffix] of [
  ['1u', 25, 10, ''], ['10u', 25, 12, ''], ['100u', 25, 20, ''], ['10u', 6.3, 8, '-6v3'],
] as const) {
  const value = parseValue(code);
  list.push({
    id: `cap-${code}-radial${suffix}`, kind: 'capacitor', package: 'radial-cap', pins: 2,
    name: `Electrolytic capacitor ${farads(value)}, ${volts} V`, short: farads(value), value, polarized: true,
    props: { voltsMax: volts, pinNames: ['+', '-'], ...CAN_HEAT },
    marking: { text: `${code.slice(0, -1)}uF ${volts}V` }, priceFen: price, minQty: 5,
    blurb: 'An electrolytic capacitor stores more charge than a small ceramic one, and it must be fitted the right way round.',
  });
}

for (const [code, pkg, volts, price, min] of [
  ['10n', 'disc', 50, 5, 10], ['100n', 'disc', 50, 6, 10],
  ['100n', '0805', 50, 3, 20], ['1u', '0805', 25, 5, 20], ['4u7', '0805', 16, 10, 10],
] as const) {
  const value = parseValue(code);
  const disc = pkg === 'disc';
  list.push({
    id: `cap-${code}-${pkg}`, kind: 'capacitor', package: disc ? 'disc-cap' : '0805', pins: 2,
    name: `${disc ? 'Ceramic disc' : 'Ceramic chip'} capacitor ${farads(value)}, ${volts} V${disc ? '' : ', 0805'}`,
    short: farads(value), value, props: { voltsMax: volts },
    // Ceramic chip capacitors carry no print. The drawer label is the only record of the value.
    ...(disc ? { marking: { code: codeFor(value * 1e12) } } : {}),
    priceFen: price, minQty: min,
    blurb: 'A ceramic capacitor keeps a supply or a reference voltage steady, and it can be fitted either way round.',
  });
}

for (const [color, pkg, vf, price, min] of [
  ['red', '5mm', 2.0, 10, 5], ['green', '5mm', 2.1, 10, 5], ['blue', '5mm', 3.1, 16, 5],
  ['yellow', '5mm', 2.0, 10, 5], ['white', '5mm', 3.1, 16, 5],
  ['red', '0805', 2.0, 6, 10], ['green', '0805', 2.1, 6, 10],
] as const) {
  const word = color[0].toUpperCase() + color.slice(1);
  list.push({
    id: `led-${color}-${pkg}`, kind: 'led', package: pkg === '5mm' ? 'led-5mm' : '0805', pins: 2,
    name: `${word} LED, ${pkg === '5mm' ? '5 mm' : '0805'}`, short: `${word} LED`, polarized: true,
    props: { color, vf, maxMa: 20, pinNames: ['A', 'K'], ...LED_HEAT }, priceFen: price, minQty: min,
    blurb: 'An LED gives light when current flows from its anode to its cathode, and it needs a resistor in series.',
  });
}

const IC555 = ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THRES', 'DISCH', 'VCC'];
const I2C4 = ['VIN', 'GND', 'SDA', 'SCL'];
const reg = (volts: string, code: string, model: string): PartType => ({
  id: `reg-${volts.replace('.', 'v')}-sot23`, kind: 'regulator', package: 'sot-23', pins: 3,
  name: `Voltage regulator ${volts} V, SOT-23`, short: `${volts} V regulator`, polarized: true,
  props: { model, voltsMax: 6, maxMa: 200, pinNames: ['GND', 'OUT', 'IN'], ...IC_HEAT },
  marking: { text: code }, priceFen: 25, minQty: 2,
  blurb: `A regulator turns a higher supply voltage into a steady ${volts} V.`,
});
/** `vgsOn` is the lowest gate voltage at which the data sheet specifies the on-resistance. It is not a voltage for 'fully on'. */
const mosfet = (type: string, vgsOn: number, maxMa: number, priceFen: number, blurb: string): PartType => ({
  id: `mos-${type.toLowerCase()}-to220`, kind: 'mosfet', package: 'to-220', pins: 3,
  name: `MOSFET ${type}, TO-220`, short: type, polarized: true,
  props: { model: 'nmos', vgsOn, maxMa, pinNames: ['G', 'D', 'S'], leadMass: 1.8, ...IC_HEAT },
  marking: { text: type }, priceFen, minQty: 1,
  blurb,
});
const diode = (type: string, voltsMax: number, maxMa: number, vf: number, priceFen: number, minQty: number, blurb: string): PartType => ({
  id: `dio-${type.toLowerCase()}-axial`, kind: 'diode', package: 'axial', pins: 2,
  name: `Diode ${type}, ${voltsMax} V`, short: type, polarized: true,
  props: { vf, maxMa, voltsMax, pinNames: ['A', 'K'], ...IC_HEAT }, marking: { text: type }, priceFen, minQty, blurb,
});
const plain = (id: string, kind: PartType['kind'], pkg: PartType['package'], pins: number, name: string, short: string,
  priceFen: number, minQty: number, blurb: string, props?: PartProps, extra?: Partial<PartType>): PartType =>
  ({ id, kind, package: pkg, pins, name, short, priceFen, minQty, blurb, ...(props ? { props } : {}), ...extra });

list.push(
  plain('ic-ne555-dip8', 'ic', 'dip-8', 8, 'Timer IC NE555, DIP-8', 'NE555', 60, 1,
    'A 555 timer switches its output on and off at a rate that two resistors and a capacitor set.',
    { model: 'ne555', voltsMax: 16, pinNames: IC555, ...IC_HEAT }, { polarized: true, marking: { text: 'NE555P' } }),
  plain('ic-lm358-dip8', 'ic', 'dip-8', 8, 'Dual amplifier IC LM358, DIP-8', 'LM358', 50, 1,
    'An LM358 holds two amplifiers that make small voltages larger.',
    { model: 'lm358', voltsMax: 32, pinNames: ['OUT1', 'IN1-', 'IN1+', 'GND', 'IN2+', 'IN2-', 'OUT2', 'VCC'], ...IC_HEAT },
    { polarized: true, marking: { text: 'LM358P' } }),
  plain('soc-dip8', 'socket', 'dip-8', 8, 'IC socket, DIP-8', 'DIP-8 socket', 20, 1,
    'A socket is soldered to the board so that the IC can be pushed in later without heat.', { color: 'black' }),
  diode('1N5819', 40, 1000, 0.45, 12, 5, 'This diode lets current flow one way only, with a low voltage loss, at up to 1 A.'),
  diode('1N4148', 100, 200, 0.7, 4, 10, 'This small diode lets current flow one way only, at up to 0.2 A.'),
  mosfet('IRLZ44N', 4, 47000, 180, 'This logic-level MOSFET is a switch that the voltage at its gate controls. Its on-resistance is specified at a gate voltage of 4 V and 5 V. At 3.3 V it is only partly on, which is enough for the 0.15 A fan of project 4. For a larger load at 3.3 V, choose a part that is specified at 2.5 V.'),
  mosfet('IRF540N', 10, 33000, 160, 'This MOSFET is a switch that the voltage at its gate controls. Its on-resistance is specified only at a gate voltage of 10 V. At 3.3 V it passes little current or none.'),
  reg('3.3', 'A33', 'ldo-3v3'),
  reg('1.8', 'A18', 'ldo-1v8'),
  plain('ic-mcp73831-sot235', 'ic', 'sot-23-5', 5, 'Battery charger IC MCP73831, SOT-23-5', 'MCP73831', 120, 1,
    'This IC charges one lithium cell, and one resistor sets the charge current.',
    { model: 'mcp73831', voltsMax: 6, maxMa: 500, pinNames: ['STAT', 'VSS', 'VBAT', 'VDD', 'PROG'], ...IC_HEAT },
    { polarized: true, marking: { text: 'KDNN' } }),
  plain('hdr-1x6', 'header', 'header', 6, 'Pin header, 1 × 6, 2.54 mm', '6-pin header', 20, 1,
    'A pin header lets you plug jumper wires onto a board.'),
  plain('hdr-1x4', 'header', 'header', 4, 'Pin header, 1 × 4, 2.54 mm', '4-pin header', 15, 1,
    'A pin header lets you plug jumper wires onto a board.'),
  plain('hold-cr2032', 'holder', 'coin-holder', 2, 'Coin cell holder, CR2032', 'CR2032 holder', 50, 1,
    'This holder connects a 3 V coin cell that you can take out and replace.',
    { pinNames: ['+', '-'], leadMass: 1.6 }, { polarized: true }),
  plain('sw-slide', 'switch', 'slide-switch', 3, 'Slide switch, 3 leads', 'Slide switch', 30, 1,
    'A slide switch connects its middle lead to one of the two outer leads.', { pinNames: ['A', 'COM', 'B'], leadMass: 1.2 }),
  plain('term-2', 'terminal', 'terminal-2', 2, 'Screw terminal, 2-way, 5.08 mm', '2-way terminal', 40, 1,
    'A screw terminal holds two wires without solder.', { color: 'green', leadMass: 1.5 }),
  plain('wire-9v', 'wire', 'wire-pair', 2, '9 V battery snap with two wires', '9 V battery wires', 80, 1,
    'This snap fits a 9 V battery and has a red wire for plus and a black wire for minus.',
    { pinNames: ['+', '-'], leadMass: 1.2 }, { polarized: true }),
  plain('conn-jst-ph2', 'connector', 'jst-ph-2', 2, 'Battery connector JST PH, 2-pin, surface mount', 'JST battery connector', 30, 2,
    'This connector lets you plug a small battery in, so that no battery is soldered.',
    { pinNames: ['+', '-'], leadMass: 1.2 }, { polarized: true }),
  plain('mod-ble-edge16', 'module', 'module-edge', 16, 'Bluetooth radio module, 16 edge pads', 'Radio module', 1800, 1,
    'This module holds a processor and a Bluetooth radio, and it is soldered by the pads along its edges.',
    { model: 'ble', voltsMax: 3.6, pinNames: ['VCC', 'GND', 'SDA', 'SCL', 'INT', 'TX', 'RX', 'RESET', 'SWDIO', 'SWCLK', 'IO1', 'IO2', 'IO3', 'IO4', 'IO5', 'GND2'], ...IC_HEAT },
    { polarized: true, marking: { text: 'BLE-16' } }),
  plain('brk-ppg-4', 'sensor', 'breakout-4', 4, 'Pulse sensor breakout, 4 pads', 'Pulse sensor', 900, 1,
    'This sensor shines light into a finger and measures how the reflected light changes with each heartbeat. Its I2C address is 0x57.',
    { model: 'ppg', voltsMax: 5, pinNames: I2C4, ...IC_HEAT }, { polarized: true, marking: { text: 'PULSE' } }),
  plain('brk-temp-4', 'sensor', 'breakout-4', 4, 'Temperature sensor breakout, 4 pads', 'Temperature sensor', 350, 1,
    'This sensor measures temperature and sends the reading over two signal wires. Its I2C address is 0x48.',
    { model: 'temp', voltsMax: 5, pinNames: I2C4, ...IC_HEAT }, { polarized: true, marking: { text: 'TEMP' } }),
);

/** All entries in catalogue order. Kept for the test that checks for repeated ids. */
export const PART_LIST: readonly PartType[] = list;
export const PARTS: Record<string, PartType> = Object.fromEntries(list.map((p) => [p.id, p]));

export function getPart(id: string): PartType {
  if (!Object.hasOwn(PARTS, id)) throw new Error(`Unknown part: ${id}`);
  return PARTS[id];
}
