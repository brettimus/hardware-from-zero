/**
 * Project 7: a flat development version of a smart-ring board, several times larger than a ring.
 *
 * Power path: VBUS (5 V input pads) -> charger U1 -> VBAT (battery connector J1) -> regulator U2 -> 3V3 -> radio module M1
 * and pulse sensor S1. With no battery connected, the charger supplies VBAT from the 5 V input.
 *
 * Pinout of the radio module M1 (mod-ble-edge16), pad 1 at the back left, counting down the left side and then up the right side:
 *   1 VCC (3V3)   2 GND   3 SDA   4 SCL   5 INT   6 TX   7 RX   8 RESET
 *   9 SWDIO  10 SWCLK  11 IO1  12 IO2  13 IO3  14 IO4  15 IO5  16 GND2 (joined to GND inside the module)
 * This board uses pads 1 to 4 and 16. All other pads have their own net and no trace. They only hold the module.
 *
 * Charger: charge current in mA = 1000 / R1 in kΩ. The 40 mAh cell must charge at 20 mA to 40 mA.
 */
import type { CircuitCtx, OutputState, ProjectDef, Symptom, TestResult } from '../contract';
import { REVERSED_VOLTS, results } from '../sim/circuit';
import { boardBuilder } from '../sim/footprints';
import { type BusCheck, addressText, checkBus, pullNote, regulatorCheck } from './sensor';
import { Sheet, extraNotes, faultOf, ohmsBetween } from './switch';

// --------------------------------------------------------------------- board

const UNUSED = ['INT', 'TX', 'RX', 'RESET', 'SWDIO', 'SWCLK', 'IO1', 'IO2', 'IO3', 'IO4', 'IO5'];
const NETS = ['VBUS', 'GND', 'VBAT', '3V3', 'SDA', 'SCL', 'PROG', 'STAT', ...UNUSED];

const board = boardBuilder({ w: 46, h: 30, color: 'black', solderSide: 'top' })
  .slot('U1', 'sot-23-5', 5, { x: -13, z: -8.5, nets: ['STAT', 'GND', 'VBAT', 'VBUS', 'PROG'], want: 'Charger IC for one lithium cell, MCP73831 type', answer: 'ic-mcp73831-sot235' })
  .slot('R1', '0805', 2, { x: -7.6, z: -9.5, rot: 90, nets: ['GND', 'PROG'], want: 'Resistor that sets the charge current. Charge current in mA = 1000 / R1 in kΩ. The 40 mAh cell needs 20 mA to 40 mA, and more than 40 mA is not safe', answer: 'res-33k-0805' })
  .slot('C1', '0805', 2, { x: -7.6, z: -4, rot: 90, nets: ['GND', 'VBUS'], want: 'Capacitor 4.7 µF, at the 5 V input', answer: 'cap-4u7-0805' })
  .slot('C2', '0805', 2, { x: -19.5, z: -3.5, rot: 90, nets: ['VBAT', 'GND'], want: 'Capacitor 4.7 µF, at the charger output', answer: 'cap-4u7-0805' })
  .slot('U2', 'sot-23', 3, { x: -9.5, z: 4, nets: ['GND', '3V3', 'VBAT'], want: 'Regulator with a 3.3 V output, SOT-23 package', answer: 'reg-3v3-sot23' })
  .slot('C3', '0805', 2, { x: -9.5, z: 8.5, nets: ['GND', '3V3'], want: 'Capacitor 1 µF, at the regulator output', answer: 'cap-1u-0805' })
  .slot('J1', 'jst-ph-2', 2, { x: -17.4, z: 5.6, rot: 180, nets: ['VBAT', 'GND'], label: { x: -17.4, z: 1.2 }, want: 'Battery connector, surface mount. The battery is never soldered.', answer: 'conn-jst-ph2' })
  .slot('M1', 'module-edge', 16, {
    x: 3, z: -5.5, nets: ['3V3', 'GND', 'SDA', 'SCL', ...UNUSED, 'GND'], want: 'Bluetooth radio module with 16 edge pads, 1.27 mm apart', answer: 'mod-ble-edge16',
  })
  .slot('R2', '0805', 2, { x: 0.5, z: 9.5, rot: 90, nets: ['SDA', '3V3'], want: 'Resistor 4.7 kΩ, holds SDA at 3.3 V (a pull-up)', answer: 'res-4k7-0805' })
  .slot('R3', '0805', 2, { x: 4.5, z: 9.5, rot: 90, nets: ['SCL', '3V3'], want: 'Resistor 4.7 kΩ, holds SCL at 3.3 V (a pull-up)', answer: 'res-4k7-0805' })
  .slot('S1', 'breakout-4', 4, { x: 16.5, z: 3, nets: ['3V3', 'GND', 'SDA', 'SCL'], want: 'Pulse sensor board with 4 edge pads', answer: 'brk-ppg-4' })
  .text('RING', 15.8, -13.2, 1.6).text('DEVELOPMENT VERSION', 15.8, -11.4, 0.8).text('SEVERAL TIMES RING SIZE', 15.8, -10.1, 0.66)
  .text('VIN', 12.69, 5, 0.72).text('GND', 15.23, 5, 0.72).text('SDA', 17.77, 5, 0.72).text('SCL', 20.31, 5, 0.72)
  .circle(-21, -12.6, 1).text('5V IN', -17, -12.6, 1.2)
  .circle(-21, -9.4, 1).text('GND', -21, -7.6, 0.9)
  .circle(10, 12.4, 1).text('3V3', 10, 10.6, 0.9)
  .circle(14, 12.4, 1).text('SDA', 14, 10.6, 0.9)
  .circle(18, 12.4, 1).text('SCL', 18, 10.6, 0.9)
  .circle(-5, 12.4, 1).text('VBAT', -5, 14.2, 0.9)
  .trace('VBUS', [{ x: -21, z: -12.6 }, { x: -5.5, z: -12.6 }, { x: -5.5, z: -5.15 }, { x: -7.6, z: -5.15 }], 0.7)
  .trace('GND', [{ x: -21, z: -9.4 }, { x: -21, z: -8.5 }, { x: -14.5, z: -8.5 }], 0.4)
  .trace('VBAT', [{ x: -8.1, z: 4 }, { x: -5, z: 4 }, { x: -5, z: 12.4 }])
  .trace('3V3', [{ x: 12.69, z: 3 }, { x: 12.69, z: 7 }, { x: 10, z: 7 }, { x: 10, z: 12.4 }])
  .trace('SDA', [{ x: 17.77, z: 3 }, { x: 17.77, z: 8 }, { x: 14, z: 8 }, { x: 14, z: 12.4 }])
  .trace('SCL', [{ x: 20.31, z: 3 }, { x: 20.31, z: 12.4 }, { x: 18, z: 12.4 }])
  .probe('TP-5V', '5 V input pad', -21, -12.6, 'VBUS')
  .probe('TP-GND', 'Ground pad', -21, -9.4, 'GND')
  .probe('TP-VBAT', 'Battery voltage pad', -5, 12.4, 'VBAT')
  .probe('TP-3V3', '3.3 V pad', 10, 12.4, '3V3')
  .probe('TP-SDA', 'SDA pad', 14, 12.4, 'SDA')
  .probe('TP-SCL', 'SCL pad', 18, 12.4, 'SCL')
  .autoTraces()
  .build();

// ----------------------------------------------------------------- schematic

const schematic = new Sheet()
  // charger
  .terminal(16, 50).label(10, 30, '5V IN').wire('M20 50H96').dot(40, 50).wire('M40 50V62').capacitor(40, 62).ground(40, 92).label(54, 76, 'C1', ['4.7 µF'])
  .box(96, 32, 92, 70).text(142, 25, 'U1  charger', { anchor: 'middle', bold: true }).text(102, 54, 'VDD').text(182, 54, 'VBAT', { anchor: 'end' }).text(182, 88, 'PROG', { anchor: 'end' }).text(134, 97, 'VSS', { anchor: 'middle' })
  .wire('M134 102V108').ground(134, 108)
  .wire('M188 84H206V94').resistor(206, 94, 'v').wire('M206 134V138').ground(206, 138).question(184, 118).label(220, 126, 'R1', ['charge current', '20 to 40 mA,', 'mA = 1000 / kΩ'])
  // battery
  .wire('M188 50H356').dot(236, 50).wire('M236 50V62').capacitor(236, 62).ground(236, 92).label(250, 76, 'C2', ['4.7 µF']).net(356, 50, 'VBAT', 'right')
  .dot(328, 50).wire('M328 50V88').terminal(332, 92).terminal(332, 120).wire('M328 120H316V126').ground(316, 126).text(342, 96, '+').text(342, 124, '−').label(354, 92, 'J1', ['battery', 'plugs in', 'last'])
  // regulator
  .net(66, 200, 'VBAT', 'left').wire('M66 200H96').box(96, 180, 74, 46).text(133, 173, 'U2  3.3 V', { anchor: 'middle', bold: true }).text(102, 204, 'IN').text(164, 204, 'OUT', { anchor: 'end' }).text(133, 221, 'GND', { anchor: 'middle' })
  .wire('M133 226V234').ground(133, 234)
  .wire('M170 200H216').dot(190, 200).wire('M190 200V212').capacitor(190, 212).ground(190, 242).label(206, 228, 'C3', ['1 µF']).rail(216, 200, '3V3')
  // pull-ups
  .rail(290, 200, '3V3').rail(350, 200, '3V3').wire('M290 200V204').wire('M350 200V204').resistor(290, 204, 'v').resistor(350, 204, 'v')
  .label(304, 218, 'R2', ['4.7 kΩ']).label(364, 218, 'R3', ['4.7 kΩ']).wire('M290 244V256').wire('M350 244V256').text(290, 270, 'SDA', { anchor: 'middle' }).text(350, 270, 'SCL', { anchor: 'middle' })
  // module and sensor, joined by the bus
  .box(56, 292, 110, 96).text(111, 285, 'M1  radio module', { anchor: 'middle', bold: true }).text(62, 316, '1 VCC').text(62, 376, '2 GND').text(160, 336, 'SDA 3', { anchor: 'end' }).text(160, 356, 'SCL 4', { anchor: 'end' }).text(160, 376, 'GND2 16', { anchor: 'end' })
  .rail(36, 306, '3V3').wire('M36 306V312H56').wire('M56 372H36V378').ground(36, 378).wire('M166 372H186V378').ground(186, 378)
  .box(262, 292, 110, 96).text(317, 285, 'S1  pulse sensor', { anchor: 'middle', bold: true }).text(366, 316, 'VIN', { anchor: 'end' }).text(366, 376, 'GND', { anchor: 'end' }).text(268, 336, 'SDA').text(268, 356, 'SCL')
  .rail(396, 306, '3V3').wire('M396 306V312H372').wire('M372 372H396V378').ground(396, 378)
  .wire('M166 332H262').wire('M166 352H262').text(214, 326, 'SDA', { anchor: 'middle' }).text(214, 367, 'SCL', { anchor: 'middle' })
  .svg(416, 404, 'Schematic of the ring development board', 'The charger U1 takes 5 V and supplies the battery net VBAT. R1 at its PROG pin sets the charge current: the current in mA is 1000 divided by R1 in kΩ. It must be 20 mA to 40 mA. J1 connects the battery to VBAT. The regulator U2 makes 3.3 V from VBAT for the radio module M1 and the pulse sensor S1. SDA and SCL connect M1 and S1, and R2 and R3 connect these two wires to 3.3 V.');

// ---------------------------------------------------------------- evaluation

/** Largest safe charge current for the cell, and the lowest current for a normal charge time, mA. */
const CELL_MAX_MA = 40;
const SLOW_MA = 15;
/** The charger IC cannot give more than this. */
const CHIP_MAX_MA = 500;
/** Smallest capacitor that keeps the charger output steady with no battery. */
const VBAT_CAP_MIN = 0.8e-6;

const timesOver = (ma: number): string => {
  const n = ma / CELL_MAX_MA;
  return n > 10 ? 'more than ten times' : n >= 1.95 ? `about ${Math.round(n)} times` : 'more than';
};

interface Charge { ma: number; value: string; ok: boolean; symptom: Symptom | null; /** False: the charger is off and gives no voltage. */ runs: boolean }

/** What R1 and the pads around the PROG pin make of the charge current. U1 must be good. */
function chargeCurrent(ctx: CircuitCtx): Charge {
  const off = (cause: string, refs: string[]): Charge => ({
    ma: 0, value: '0 mA, charger off', ok: false, runs: false,
    symptom: { text: 'The board is dead. The battery voltage pad shows 0 V, although 5 V is present.', area: 'Look at R1 and at pad 5 of U1, the PROG pin.', cause, refs },
  });
  const tooHigh = (ma: number, cause: string, value = `${Math.round(ma)} mA`): Charge => ({
    ma, value: `${value} (limit of this cell: ${CELL_MAX_MA} mA)`, ok: false, runs: true,
    symptom: {
      text: `The charge current is set to ${value}. The cell would be charged at ${timesOver(ma)} its limit of ${CELL_MAX_MA} mA. Do not connect the battery.`,
      area: 'Look at R1, the resistor at the PROG pin of U1.', cause, refs: ['R1'],
    },
  });

  if (ctx.shorted('PROG', 'GND')) {
    return tooHigh(CHIP_MAX_MA, 'Solder joins the PROG pin to ground, past R1. The charger then gives as much current as it can. Remove the bridge with flux and braid.', `${CHIP_MAX_MA} mA or more`);
  }
  if (ctx.shorted('PROG', 'STAT')) {
    return tooHigh(CHIP_MAX_MA, 'Solder joins pads 1 and 5 of U1. Pad 1 is at 0 V while the charger works, so the current goes past R1. Remove the bridge with flux and braid.', `${CHIP_MAX_MA} mA or more`);
  }
  for (const [net, word] of [['VBUS', '5 V'], ['VBAT', 'the battery voltage']]) {
    if (ctx.shorted('PROG', net)) return off(`Solder joins the PROG pin of U1 to ${word}, so the charger switches itself off. Remove the bridge with flux and braid.`, ['U1']);
  }
  const fault = faultOf(ctx, 'U1', 'ic', ['PROG']) ?? faultOf(ctx, 'R1', 'resistor', [1, 2]);
  if (fault) return off(`The charger switches itself off when nothing connects PROG to ground. ${fault.cause}`, fault.refs);
  const ohms = ohmsBetween(ctx, 'R1', 'PROG', 'GND');
  if (ohms === null) return off('R1 does not connect PROG to ground. Look for solder in the wrong place near R1.', ['R1']);

  const asked = 1e6 / ohms;
  const ma = Math.min(CHIP_MAX_MA, asked);
  if (asked > CELL_MAX_MA) {
    const k = Number((ohms / 1000).toPrecision(3));
    return tooHigh(ma, `R1 is ${k} kΩ. The current in mA is 1000 divided by R1 in kΩ, so R1 asks for ${Math.round(asked)} mA. Many charger boards use 2 kΩ, but they are made for much larger cells. Use 27 kΩ to 47 kΩ.`);
  }
  return { ma, value: `${Math.round(ma)} mA, safe for this cell`, ok: true, symptom: null, runs: true };
}

/** The charger is set for this current. No battery is connected in this test, so nobody measures it. */
const CHARGE = 'Charge current setting';

function evaluate(ctx: CircuitCtx): TestResult {
  const { ok, fail } = results(ctx);
  const text = (ref: string, label: string, value: string, good: boolean): OutputState => ({ kind: 'text', ref, label, value, ok: good });
  interface State { rail?: OutputState; charge?: OutputState; cell?: OutputState; plug?: OutputState; bus?: BusCheck | null; radio?: boolean; bpm?: number }
  /** The results in the order of the stages: charger, its output voltage, battery connector, 3.3 V, radio, sensor. */
  const show = (s: State): OutputState[] => [
    s.charge ?? text('U1', CHARGE, 'not known', false),
    ...(s.cell ? [s.cell] : []),
    ...(s.plug ? [s.plug] : []),
    s.rail ?? text('U2', '3.3 V rail', '0 V', false),
    s.radio ? { kind: 'radio', ref: 'M1', advertising: true, name: 'ring-dev' } : { kind: 'radio', ref: 'M1', advertising: false },
    text('S1', 'I2C address of the pulse sensor', s.bus ? addressText(s.bus, 'ppg') : 'none found', !!s.bus && !s.bus.fault),
    s.bpm ? { kind: 'wave', ref: 'S1', ok: true, bpm: s.bpm } : { kind: 'wave', ref: 'S1', ok: false },
  ];
  const limit = (net: string, cause: string, refs: string[]) => fail([{
    text: 'The supply goes into current limit at once.', area: `Switch the power off. Measure between ${net} and ground.`, cause, refs,
  }], show({}), 0, true);

  // Stage 1: the input and the charger.
  if (ctx.shorted('VBUS', 'GND')) return limit('5 V', 'Solder joins the 5 V copper to ground. Look at C1 and U1, and remove the bridge with flux and braid.', ['C1', 'U1']);
  const u1 = faultOf(ctx, 'U1', 'ic', ['VDD', 'VSS']);
  if (!u1 && ctx.part('U1')!.flipped) {
    return fail([{
      text: 'The supply goes into current limit, and U1 gets hot.', area: 'Look at the direction of U1.',
      cause: 'U1 is the wrong way round, so 5 V is on its ground lead. The part is destroyed. Fit a new one with its dot at the dot on the board.', refs: ['U1'],
    }], [...show({}), { kind: 'smoke', ref: 'U1' }], 0, true, REVERSED_VOLTS);
  }
  if (ctx.shorted('VBUS', 'VBAT')) {
    return fail([{
      text: 'The battery voltage pad shows 5 V. A lithium cell must never get more than 4.2 V. Do not connect the battery.', area: 'Look at pads 3 and 4 of U1.',
      cause: 'Solder joins the input and the output of the charger, so nothing controls the charge. Remove the bridge with flux and braid.', refs: ['U1'],
    }], show({ charge: text('U1', CHARGE, 'not controlled', false) }), 8);
  }
  const chargerFault = faultOf(ctx, 'U1', 'ic', ['VDD', 'VSS', 'VBAT']);
  if (chargerFault) {
    return fail([{ text: 'The board is dead. The battery voltage pad shows 0 V, although 5 V is present.', area: 'Look at the charger U1 and its joints.', ...chargerFault }],
      show({ charge: text('U1', CHARGE, '0 mA', false) }), 0);
  }

  // One board can have several faults. Only the first one shows, because a later stage counts only after the stage before it is correct.
  const symptoms: Symptom[] = [];
  const failed = (outputs: OutputState[], ma: number, limited = false, limitVolts?: number) => fail(symptoms.slice(0, 1), outputs, ma, limited, limitVolts);
  const charge = chargeCurrent(ctx);
  if (charge.symptom) symptoms.push(charge.symptom);
  const chargeOut = text('U1', CHARGE, charge.value, charge.ok);

  // A short behind the charger. The charger gives its set current and no more, so its output voltage falls. The supply
  // reaches its own limit only when the charger is set to more than the supply can give.
  const rail = regulatorCheck(ctx, 'U2', 'VBAT', 4.2, 'C3', 'pads 1 and 2 of U2, the pads of C3, pads 1 and 2 of M1, and pads 1 and 2 of S1');
  const atGround = ctx.shorted('VBAT', 'GND');
  if (charge.runs && (atGround || rail.pulledTo !== undefined)) {
    const setMa = Math.round(charge.ma), over = charge.ma >= ctx.supply.limitMa;
    const why = over ? 'The supply is in current limit.' : `The charger U1 limits the current to ${setMa} mA, so the supply does not reach its limit.`;
    const volts = atGround ? 0 : rail.pulledTo!;
    const reversed = !atGround && volts > 0;
    // The charge setting is the first stage, so its symptom stays first.
    if (charge.symptom) symptoms[0] = { ...charge.symptom, text: `${charge.symptom.text}${over ? ' The supply is in current limit.' : ''}` };
    symptoms.push(atGround ? {
      text: `The battery voltage and the 3.3 V rail are both near 0 V. ${why}`, area: 'Switch the power off. Measure between the battery voltage pad and ground.',
      cause: 'Solder joins the battery copper to ground. Look at C2, J1 and U1, and remove the bridge with flux and braid.', refs: ['C2', 'J1', 'U1'],
    } : reversed ? {
      text: `The battery voltage is only about ${volts.toFixed(1)} V, and the 3.3 V rail shows 0 V. ${why}`, area: rail.symptom!.area,
      cause: over ? rail.symptom!.cause : 'U2 is the wrong way round. Its input is at ground and its ground lead is at the battery voltage. The small current did not destroy it. Remove it, and fit it with its dot at the dot on the board.', refs: rail.symptom!.refs,
    } : { ...rail.symptom!, text: `The battery voltage and the 3.3 V rail are both near 0 V. ${why}` });
    const outs = show({ charge: chargeOut, cell: text('C2', 'Battery voltage', reversed ? `about ${volts.toFixed(1)} V` : 'near 0 V', false) });
    if (reversed && over) outs.push({ kind: 'smoke', ref: 'U2' });
    return failed(outs, charge.ma, over, reversed ? volts : undefined);
  }

  // The output voltage of the charger.
  const c2 = faultOf(ctx, 'C2', 'capacitor', [1, 2]);
  const c2Farads = ctx.part('C2')?.type.value ?? 0;
  const unsteady = charge.runs && (c2 !== null || c2Farads < VBAT_CAP_MIN);
  if (unsteady) {
    symptoms.push({
      text: 'The battery voltage moves up and down quickly.', area: 'Look at the capacitor at the output of the charger.', refs: c2?.refs ?? ['C2'],
      cause: c2?.cause ?? `C2 is ${Math.round(c2Farads * 1e9)} nF. The charger needs about 4.7 µF at its output. Replace C2.`,
    });
  }
  const cell = text('C2', 'Battery voltage', unsteady ? '4.2 V, not steady' : '4.2 V', !unsteady);

  // The battery connector. The player checks it with the meter, because the battery is not connected yet.
  const j1 = faultOf(ctx, 'J1', 'connector', [1, 2]);
  const crossed = !j1 && ctx.part('J1')!.flipped;
  const plug = text('J1', 'Battery connector', j1 ? 'no contact' : crossed ? 'plus and minus are swapped' : 'plus and minus are correct', !j1 && !crossed);
  if (j1) symptoms.push({ text: 'The meter finds no path from the battery connector to the board.', area: 'Look at the two joints of J1.', ...j1 });
  if (crossed) {
    symptoms.push({
      text: 'The battery connector has plus and minus swapped. A battery would destroy the board. Do not connect it.', area: 'Look at the direction of J1.',
      cause: 'J1 is the wrong way round. Remove it, and put its plus side at the + on the board.', refs: ['J1'],
    });
  }
  if (!charge.runs) return failed(show({ charge: chargeOut, plug }), 0);

  // Stage 2: the 3.3 V rail.
  if (rail.symptom) symptoms.push(rail.symptom);
  const railOut = text('U2', '3.3 V rail', rail.value, rail.good);
  if (!rail.good) {
    return failed(show({ rail: railOut, charge: chargeOut, cell, plug }), rail.volts > 0 ? 3 : 0);
  }

  // Stage 3: the radio module.
  const m1 = faultOf(ctx, 'M1', 'module', ['VCC']);
  const noGround = !m1 && ctx.joint('M1', 'GND') === 'open' && ctx.joint('M1', 'GND2') === 'open';
  const silent = (cause: string, refs: string[]) => symptoms.push({ text: 'The radio does not appear on the phone.', area: 'Look at the supply pads of M1: pad 1 is 3.3 V, and pads 2 and 16 are ground.', cause, refs });
  let radio = false;
  if (m1) silent(m1.cause, m1.refs);
  else if (ctx.part('M1')!.flipped) silent('M1 is the wrong way round, so its supply pads are on unused copper. Remove it, and put its dot at the dot on the board.', ['M1']);
  else if (noGround) silent('Neither of the two ground pads of M1 conducts. Add flux, and solder pads 2 and 16 again.', ['M1.2', 'M1.16']);
  else if (ctx.shorted('RESET', 'GND')) silent('Solder joins the RESET pad of M1 to ground, so the module never starts. Remove the bridge with flux and braid.', ['M1.8']);
  else radio = true;

  // Stage 4: the sensor. The radio module reads it, so a silent module hides the state of the bus.
  const bus = radio ? checkBus(ctx, { sensor: 'S1', sda: 'R2', scl: 'R3', controller: 'M1', reader: 'The radio module', want: 'ppg' }) : null;
  if (bus?.fault) symptoms.push(bus.fault);
  const address = !!bus && !bus.fault;
  const bpm = address ? 62 + Math.floor(ctx.rng() * 16) : undefined;
  const outputs = show({ rail: railOut, charge: chargeOut, cell, plug, bus, radio, bpm });
  const ma = 2 + (radio ? 6 : 0) + (bus?.address ? 3 : 0);
  if (symptoms.length > 0) return failed(outputs, ma);

  const slow = charge.ma < SLOW_MA ? ` The charge current of ${Math.round(charge.ma)} mA is safe but slow: a 40 mAh cell needs more than ${Math.floor(CELL_MAX_MA / charge.ma)} hours.` : '';
  return ok(`The radio sends its name, and the sensor finds a pulse.${slow}${pullNote(ctx, ['R2', 'R3'])}${extraNotes(ctx, board.slots, NETS, 'C1')} The battery comes last, after all these checks and with the supply off. Never solder a battery: the heat can set it on fire.`, outputs, ma);
}

// ------------------------------------------------------------------- project

export const ringProject: ProjectDef = {
  id: 'ring', n: 7,
  title: 'Ring development board',
  tagline: 'The electronics of a smart ring, made large enough to solder by hand.',
  lessons: [
    'Pads that are 1.27 mm apart (from centre to centre) need flux, little solder and a careful check.',
    'One resistor sets the charge current. A wrong value can make the battery catch fire.',
    'Test a new board in stages: supply first, then the radio, then the sensor.',
    'Plug the battery in last, with the supply off. Never solder a battery.',
  ],
  story: 'A small team wants to build a smart ring that measures the pulse. This flat board has the same functions, so the team can test its software now. A real ring is much smaller, uses a flexible board, and is assembled by machine.',
  chapters: [
    { slug: 'ring-case-study', label: 'Case study: the open smart ring' },
    { slug: 'power-and-batteries', label: 'Power: regulators, lithium cells and the power budget' },
    { slug: 'sensors-and-signals', label: 'Sensors and signals: what the ring measures' },
    { slug: 'ordering-and-bring-up', label: 'Ordering, assembly and first power-on' },
  ],
  board,
  alloy: 'sac305',
  supply: { volts: 5, limitMa: 100, label: '5 V bench supply, limited to 100 mA' },
  schematic,
  shop: {
    budgetFen: 4200,
    stalls: [
      {
        id: 'air', name: 'Quiet Air Radio', blurb: 'Radio modules and sensor boards. These parts cost the most, so check the pad count first.',
        items: [{ partId: 'mod-ble-edge16' }, { partId: 'brk-ppg-4' }, { partId: 'brk-temp-4' }],
      },
      {
        id: 'charge', name: 'Charge and Regulate', blurb: 'Parts for small batteries. The seller packs the same resistor with every charger.',
        items: [
          { partId: 'ic-mcp73831-sot235', label: 'Charger IC with 5 leads' }, { partId: 'reg-1v8-sot23', label: 'Regulator with 3 leads' }, { partId: 'reg-3v3-sot23', label: 'Regulator with 3 leads' },
          { partId: 'conn-jst-ph2' }, { partId: 'term-2' }, { partId: 'res-2k-0805', label: 'Usual resistor for chargers' },
        ],
      },
      {
        id: 'tape', name: 'Cut Tape Corner', blurb: 'Chip resistors and capacitors in strips. Read the three digits on each resistor.',
        items: [
          { partId: 'res-1k-0805' }, { partId: 'res-4k7-0805' }, { partId: 'res-10k-0805' }, { partId: 'res-33k-0805' }, { partId: 'res-47k-0805' },
          { partId: 'cap-100n-0805' }, { partId: 'cap-1u-0805' }, { partId: 'cap-4u7-0805' },
        ],
      },
    ],
  },
  tools: ['solder', 'flux', 'braid', 'meter'],
  tips: ['conical', 'chisel'],
  help: { heatView: 'replay', freeRetry: false },
  coach: [
    { id: 'start', when: 'start-solder', text: 'Solder the small parts first and the connector last. Heat the pad and the lead (the metal end of the part) together. Use the flux pen on close pads.' },
    { id: 'close', when: 'close-pads', text: 'These pads are close together. Use fresh flux and the conical tip. From centre to centre, the pads of U1 are 0.95 mm apart: feed for only about half a second. The pads of M1 are 1.27 mm apart: feed for a little less than 1 second.' },
    { id: 'bad', when: 'first-bad-joint', text: 'Read the cause on the result card. If solder joins two pads, add flux, lay braid on the joint, and rest the iron on the braid. Then lift the braid and the iron together.' },
    { id: 'placed', when: 'placed-all', text: 'Read the code on R1 and the print on S1 again. For R1, divide 1000 by its value in kΩ. The result is the charge current in mA, and it must be 20 to 40.' },
    { id: 'inspect', when: 'first-inspect', text: 'Check the edge pads of M1 one by one. Look for solder between pads 1 and 2, and between pads 3 and 4.' },
    { id: 'power', when: 'before-power', text: 'Measure 5 V, battery voltage and 3.3 V, each to ground. The meter must not keep beeping. On a real board, one short beep can be a capacitor that charges. The battery stays unplugged until all stages pass.' },
    { id: 'fail', when: 'power-fail', text: 'Switch the power off. Follow the power in order: 5 V, then the battery voltage pad, then 3.3 V, then the radio, then the sensor. The first wrong result shows the area.' },
    { id: 'works', when: 'power-ok', text: 'All stages pass on the bench supply. Switch the power off. Then press "Plug in the battery". On a real bench, first check the plus and minus of the battery plug with the meter.' },
  ],
  battery: { ref: 'J1', text: 'The board runs from the battery now. The radio sends its name.' },
  evaluate,
};
