/**
 * Project 4: a 3.3 V signal switches a 5 V fan through a MOSFET.
 *
 * Copper nets: 5V (fan supply), 3V3 (logic test supply), GND, SIG (middle of S1), GATE, FAN- (MOSFET drain).
 * J1 = 5 V supply (pad 1 +, pad 2 -), J2 = fan (pad 1 +, pad 2 -), J3 = 3.3 V supply (pad 1 +, pad 2 -).
 *
 * S1 is an input of the test: 0 = off (lever at pad 3, ground), 1 = on (lever at pad 1, 3.3 V). evaluate() gives the result for the
 * present position. With S1 at off, `works` only says that the board does nothing wrong at off. With S1 at on, `works` says
 * that the board is correct in all positions. So the project is complete only after a result with S1 at on.
 *
 * The first part of this file has small helpers that sensor.ts and ring.ts also use.
 */
import type { CircuitCtx, OutputState, PartKind, PinRef, ProjectDef, Symptom, TestResult } from '../contract';
import { formatValue, getPart } from '../data/parts';
import { formatOhms, results } from '../sim/circuit';
import { boardBuilder } from '../sim/footprints';
import { padOfPin, pinAtPad, pinNumber } from '../sim/netlist';

// ---------------------------------------------------- helpers for evaluate()

const KIND_WORD: Partial<Record<PartKind, string>> = {
  resistor: 'a resistor', capacitor: 'a capacitor', led: 'an LED', diode: 'a diode', mosfet: 'a MOSFET', regulator: 'a regulator',
  switch: 'a switch', terminal: 'a terminal', connector: 'a connector', module: 'a radio module', sensor: 'a sensor board', ic: 'an IC',
};

export interface Fault { cause: string; refs: string[] }

/** Pad number (1-based) that holds this pin of the part in a slot. */
function padNumber(ctx: CircuitCtx, ref: string, pin: number | string): number {
  const p = ctx.part(ref)!;
  return padOfPin(p.type.package, p.type.pins, p.flipped, pinNumber(p.type, pin));
}

/** The pin that sits on a pad. Use it where the place on the board matters and the direction of the part does not. */
export function atPad(ctx: CircuitCtx, ref: string, pad: number): PinRef {
  const p = ctx.part(ref);
  return [ref, p ? pinAtPad(p.type.package, p.type.pins, p.flipped, pad) : pad];
}

/** The first reason why a part cannot do its job: missing, wrong kind, damaged, or an open joint at one of `pins`. */
export function faultOf(ctx: CircuitCtx, ref: string, kind: PartKind, pins: readonly (number | string)[]): Fault | null {
  const p = ctx.part(ref);
  if (!p) return { cause: `${ref} is missing. Place ${KIND_WORD[kind] ?? 'the part'} there and solder it.`, refs: [ref] };
  if (p.type.kind !== kind) {
    return { cause: `${ref} holds the wrong kind of part (${p.type.short}). Replace it with ${KIND_WORD[kind] ?? 'the correct part'}.`, refs: [ref] };
  }
  if (p.damaged) {
    // Too much heat, or a wrong connection under power. The direction can still be wrong for the new part.
    const turn = p.flipped && p.type.polarized ? ' This one is also the wrong way round, so turn the new one.' : '';
    return { cause: `${ref} is damaged, and it no longer works. Fit a new part of the same kind.${turn}`, refs: [ref] };
  }
  const open = pins.filter((pin) => ctx.joint(ref, pin) === 'open').map((pin) => padNumber(ctx, ref, pin)).sort((a, b) => a - b);
  if (open.length === 0) return null;
  const list = open.length === 1 ? `pad ${open[0]}` : `pads ${open.slice(0, -1).join(', ')} and ${open.at(-1)}`;
  return {
    cause: open.length === 1
      ? `The joint at ${ref} ${list} does not conduct. Add flux, heat the pad and the lead of the part together, and feed fresh solder wire.`
      : `The joints at ${ref} ${list} do not conduct. Add flux, heat each pad and the lead of the part together, and feed fresh solder wire.`,
    refs: open.map((k) => `${ref}.${k}`),
  };
}

/** Value of a good resistor between two board nets, or null when no such resistor connects them. */
export function ohmsBetween(ctx: CircuitCtx, ref: string, a: string, b: string): number | null {
  if (faultOf(ctx, ref, 'resistor', [1, 2])) return null;
  const fits = (ctx.on([ref, 1], a) && ctx.on([ref, 2], b)) || (ctx.on([ref, 1], b) && ctx.on([ref, 2], a));
  return fits ? ctx.part(ref)!.type.value ?? null : null;
}

/**
 * Sentences for a board that works although something is not right: open joints that this test does not need,
 * weak joints, a bridge with no effect, or no good capacitor at the input (`inputCap` is its slot).
 * These remarks cost nothing.
 */
export function extraNotes(ctx: CircuitCtx, slots: readonly { ref: string; pins: number; answer: string }[], nets: readonly string[], inputCap?: string): string {
  const cap = inputCap ? faultOf(ctx, inputCap, 'capacitor', [1, 2]) : null;
  const pads = (state: 'open' | 'weak') => slots.filter(({ ref }) => ctx.part(ref) && !(cap && ref === inputCap))
    .flatMap(({ ref, pins }) => Array.from({ length: pins }, (_, i) => i + 1).filter((k) => ctx.joint(...atPad(ctx, ref, k)) === state).map((k) => `${ref} pad ${k}`));
  const say = (list: string[], one: string, many: string) => (list.length === 0 ? ''
    : ` ${list.length === 1 ? 'One joint' : `${list.length} joints`} ${list.length === 1 ? one : many}: ${list.slice(0, 3).join(', ')}${list.length > 3 ? ' and others' : ''}.`);
  const joined = nets.some((a, i) => nets.slice(i + 1).some((b) => ctx.shorted(a, b)));
  const small = inputCap && !cap ? ctx.part(inputCap)!.type : null;
  const asked = small ? getPart(slots.find((x) => x.ref === inputCap)!.answer) : null;
  return [
    small && asked && small.value! < asked.value! / 2 ? ` ${inputCap} is ${formatValue(small)}, and the order asks for ${formatValue(asked)}. A larger capacitor keeps the input voltage steadier.` : '',
    cap ? ` The 5 V input has no working capacitor, so the input voltage can jump when a long cable is used. ${cap.cause}` : '',
    say(pads('open'), 'does not conduct, but this test does not need it', 'do not conduct, but this test does not need them'),
    say(pads('weak'), 'is weak and can fail later', 'are weak and can fail later'),
    joined ? ' Solder joins two pads that must stay apart. It does not stop this test, but remove it.' : '',
  ].join('');
}

// ------------------------------------------------------ helpers for schematics

/** Collects lines and text for a schematic. Lines use the text colour. A symbol starts at (x, y) and goes right or down. */
export class Sheet {
  private lines: string[] = [];
  private solid: string[] = [];
  private words: string[] = [];

  wire(d: string): this { this.lines.push(d); return this; }
  dot(x: number, y: number): this { this.solid.push(`<circle cx="${x}" cy="${y}" r="2.8"/>`); return this; }
  text(x: number, y: number, s: string, o: { anchor?: 'start' | 'middle' | 'end'; bold?: boolean; size?: number } = {}): this {
    this.words.push(`<text x="${x}" y="${y}"${o.anchor && o.anchor !== 'start' ? ` text-anchor="${o.anchor}"` : ''}${o.bold ? ' font-weight="700"' : ''}${o.size ? ` font-size="${o.size}"` : ''}>${s}</text>`);
    return this;
  }
  /** Reference in bold with one or more lines under it. */
  label(x: number, y: number, ref: string, lines: string[] = [], anchor: 'start' | 'middle' | 'end' = 'start'): this {
    this.text(x, y, ref, { anchor, bold: true });
    lines.forEach((s, i) => this.text(x, y + 14 * (i + 1), s, { anchor }));
    return this;
  }
  /** Resistor, 40 long. */
  resistor(x: number, y: number, dir: 'h' | 'v'): this {
    return this.wire(dir === 'h'
      ? `M${x} ${y}h5l2.5-6 5 12 5-12 5 12 5-12 5 12 2.5-6h5`
      : `M${x} ${y}v5l-6 2.5 12 5-12 5 12 5-12 5 12 5-6 2.5v5`);
  }
  /** Capacitor to the net below it, 30 long. */
  capacitor(x: number, y: number): this { return this.wire(`M${x} ${y}v12m-10 0h20m-20 6h20m-10 0v12`); }
  /** Diode, 30 long, vertical. up: current flows up, toward the smaller y. */
  diode(x: number, y: number, up: boolean, light = false): this {
    this.wire(up ? `M${x} ${y}v8m-9 0h18m-9 0l-9 14h18zm0 14v8` : `M${x} ${y}v8m-9 0h18l-9 14zm0 14h18m-9 0v8`);
    if (light) this.wire(`M${x + 13} ${y + 12}l9-7m-5 0h5v5M${x + 15} ${y + 20}l9-7m-5 0h5v5`);
    return this;
  }
  ground(x: number, y: number): this { return this.wire(`M${x} ${y}v7m-9 0h18m-15 4h12m-9 4h6`); }
  /** Supply symbol: a bar with the name of the net above it. */
  rail(x: number, y: number, name: string): this { return this.wire(`M${x} ${y}v-8m-9 0h18`).text(x, y - 13, name, { anchor: 'middle', bold: true }); }
  /** Name of a net at the end of a wire. The same name in two places means a connection. */
  net(x: number, y: number, name: string, side: 'left' | 'right'): this {
    const s = side === 'right' ? 1 : -1;
    const w = name.length * 8 + 8;
    return this.wire(`M${x} ${y}l${s * 6}-9h${s * w}v18h${s * -w}z`).text(x + s * (8 + w / 2 - 3), y + 4.5, name, { anchor: 'middle' });
  }
  /** Open circle: a place where a cable or a test lead connects. */
  terminal(x: number, y: number): this { return this.wire(`M${x - 4} ${y}a4 4 0 1 0 8 0a4 4 0 1 0-8 0`); }
  box(x: number, y: number, w: number, h: number): this { return this.wire(`M${x} ${y}h${w}v${h}h${-w}z`); }
  /** The value that the player must find: a question mark in a frame. */
  question(x: number, y: number): this { return this.wire(`M${x - 9} ${y - 10}h18v20h-18z`).text(x, y + 5.5, '?', { anchor: 'middle', bold: true, size: 16 }); }

  svg(w: number, h: number, title: string, desc: string): string {
    return `<svg viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">`
      + `<title>${title}</title><desc>${desc}</desc><path d="${this.lines.join('')}"/>`
      + `<g fill="currentColor" stroke="none" font-size="12">${this.solid.join('')}${this.words.join('')}</g></svg>`;
  }
}

// --------------------------------------------------------------------- board

const NETS = ['5V', 'GND', '3V3', 'SIG', 'GATE', 'FAN-'] as const;

const board = boardBuilder({ w: 66, h: 46, color: 'blue', solderSide: 'bottom' })
  .slot('Q1', 'to-220', 3, {
    x: 3, z: -13, nets: ['GATE', 'FAN-', 'GND'], plane: [3], answer: 'mos-irlz44n-to220',
    want: 'Logic-level MOSFET (a switch that the voltage at its gate controls). The gate gets 3.3 V. For this small fan, the on-resistance must be specified at a gate voltage of 4.5 V or less.',
  })
  .slot('R1', 'axial', 2, { x: -9, z: 1, nets: ['SIG', 'GATE'], want: 'Resistor 100 Ω, between the signal and the gate', answer: 'res-100r-axial' })
  .slot('R2', 'axial', 2, { x: 6, z: 8, nets: ['GATE', 'GND'], plane: [2], want: 'Resistor 10 kΩ, from the gate to ground (a pull-down)', answer: 'res-10k-axial' })
  .slot('D1', 'axial', 2, {
    x: 18, z: 0, rot: 270, nets: ['FAN-', '5V'], polarized: true, answer: 'dio-1n5819-axial',
    want: 'Diode for at least 1 A. It gives the fan current a path when the switch opens.',
  })
  .slot('S1', 'slide-switch', 3, { x: -9, z: 14, nets: ['3V3', 'SIG', 'GND'], want: 'Slide switch: signal on or off', answer: 'sw-slide' })
  .slot('J1', 'terminal-2', 2, { x: -27, z: -11, rot: 270, nets: ['5V', 'GND'], plane: [2], want: '2-way screw terminal for the 5 V supply', answer: 'term-2' })
  .slot('J2', 'terminal-2', 2, { x: 27, z: 0, rot: 90, nets: ['5V', 'FAN-'], want: '2-way screw terminal for the fan', answer: 'term-2' })
  .slot('J3', 'terminal-2', 2, { x: -27, z: 11, rot: 270, nets: ['3V3', 'GND'], plane: [2], want: '2-way screw terminal for the 3.3 V logic supply', answer: 'term-2' })
  .text('FAN SWITCH', -14, -20.5, 2)
  .text('5V IN', -16.2, -11, 1.4).text('+', -20.6, -13.5, 2).text('-', -20.6, -8.5, 2)
  .text('3V3 LOGIC', -26, 20.5, 1.4).text('+', -20.6, 8.5, 2).text('-', -20.6, 13.5, 2)
  .text('FAN', 27, 7.4, 1.6).text('+', 20.9, 3.4, 1.8).text('-', 21.4, -2.5, 1.8)
  .text('ON', -11.9, 18.2, 1.4).text('OFF', -5.8, 18.2, 1.4)
  .text('G', 0.5, -9.4, 1.2).text('D', 3, -9.4, 1.2).text('S', 5.6, -9.4, 1.2)
  .text('SOLDER SIDE', 0, 21, 1.6, 'bottom')
  .text('Q1', 8.6, -13, 1.2, 'bottom').text('R1', -9, 2.9, 1.2, 'bottom').text('R2', 6, 10.2, 1.2, 'bottom').text('D1', 20, 0, 1.2, 'bottom')
  .text('S1', -9, 17, 1.2, 'bottom')
  .text('J1', -30.2, -11, 1.2, 'bottom').text('+', -30.2, -13.54, 1.8, 'bottom').text('-', -30.2, -8.46, 1.8, 'bottom')
  .text('J2', 29.4, 0, 1.2, 'bottom').text('+', 24.6, 2.54, 1.8, 'bottom').text('-', 24.6, -2.54, 1.8, 'bottom')
  .text('J3', -30.2, 11, 1.2, 'bottom').text('+', -30.2, 8.46, 1.8, 'bottom').text('-', -30.2, 13.54, 1.8, 'bottom')
  .probe('TP-5V', '5 V test point', 18, -17.5, '5V')
  .probe('TP-GND', 'Ground test point', 24, 17, 'GND')
  .probe('TP-GATE', 'Gate test point', -3.92, -5, 'GATE')
  .probe('TP-FAN', 'Fan minus test point', 10, -5.08, 'FAN-')
  .probe('TP-3V3', '3.3 V test point', -17, 8.46, '3V3')
  .circle(18, -17.5, 1, false, 'bottom').text('5V', 18, -15.2, 1.3, 'bottom')
  .circle(24, 17, 1, false, 'bottom').text('GND', 24, 14.8, 1.3, 'bottom')
  .circle(-3.92, -5, 1, false, 'bottom').text('GATE', -8, -5, 1.3, 'bottom')
  .circle(10, -5.08, 1, false, 'bottom').text('FAN-', 10, -7.2, 1.3, 'bottom')
  .circle(-17, 8.46, 1, false, 'bottom').text('3V3', -17, 6.2, 1.3, 'bottom')
  .trace('5V', [{ x: -27, z: -13.54 }, { x: -27, z: -17.5 }, { x: 31.3, z: -17.5 }, { x: 31.3, z: 2.54 }, { x: 27, z: 2.54 }, { x: 27, z: 5.08 }, { x: 18, z: 5.08 }], 0.9)
  .trace('3V3', [{ x: -27, z: 8.46 }, { x: -11.54, z: 8.46 }, { x: -11.54, z: 14 }], 0.6)
  .trace('GATE', [{ x: 0.46, z: -13 }, { x: 0.46, z: -10 }, { x: -3.92, z: -10 }, { x: -3.92, z: 1 }], 0.6)
  .trace('FAN-', [{ x: 3, z: -13 }, { x: 3, z: -5.08 }, { x: 18, z: -5.08 }, { x: 22, z: -5.08 }, { x: 22, z: -2.54 }, { x: 27, z: -2.54 }], 0.9)
  .autoTraces()
  .build();

// ----------------------------------------------------------------- schematic

const schematic = new Sheet()
  // 3.3 V logic supply
  .label(14, 92, 'J3', ['3.3 V'], 'start').terminal(20, 126).terminal(20, 176)
  .text(30, 122, '+').text(30, 172, '−').wire('M24 126H76V136').wire('M24 176H46').ground(46, 176)
  // slide switch: 3.3 V above, ground below
  .label(62, 92, 'S1', ['ON / OFF']).terminal(76, 140).terminal(76, 170).terminal(100, 155).wire('M97 152L80 142').wire('M76 174V184').ground(76, 184)
  // gate resistor and pull-down
  .wire('M104 155H116').resistor(116, 155, 'h').label(136, 128, 'R1', ['100 Ω'], 'middle').wire('M156 155H216').dot(178, 155)
  .wire('M178 155V166').resistor(178, 166, 'v').wire('M178 206V212').ground(178, 212).label(190, 184, 'R2', ['10 kΩ'])
  // MOSFET
  .wire('M216 138V165').wire('M222 136V146M222 148V158M222 160V170').wire('M222 141H240V112').wire('M222 165H240V212').wire('M222 153H240V165').wire('M225 153l7-4v8z').ground(240, 212)
  .label(254, 162, 'Q1', ['logic-level', 'type']).question(266, 138)
  // fan and flyback diode
  .rail(240, 38, '5V').wire('M240 38V60').wire('M224 76a16 16 0 1 0 32 0a16 16 0 1 0-32 0').text(240, 80.5, 'M', { anchor: 'middle', bold: true }).wire('M240 92V112')
  .label(216, 70, 'J2', ['fan'], 'end').text(229, 57, '+', { anchor: 'middle' }).text(229, 105, '−', { anchor: 'middle' })
  .dot(240, 46).dot(240, 104).wire('M240 46H300V60').diode(300, 60, true).wire('M300 90V104H240').label(316, 72, 'D1', ['1 A or more'])
  // 5 V supply
  .label(326, 192, 'J1', ['5 V']).terminal(364, 176).terminal(364, 218).text(374, 180, '+').text(374, 222, '−')
  .rail(340, 160, '5V').wire('M340 160V176H360').wire('M360 218H340').ground(340, 218)
  .svg(400, 240, 'Schematic of the fan switch', 'S1 connects R1 to 3.3 V or to ground. R1 goes to the gate of Q1, and R2 goes from the gate to ground. The fan is between 5 V and the drain of Q1. D1 is across the fan, with its cathode at 5 V. The source of Q1 is at ground.');

// ---------------------------------------------------------------- evaluation

type Position = 'on' | 'off' | 'between';
type Fan = 'full' | 'slow' | 'stop';

const FAN_MA = 150;
const LOGIC_V = 3.3;
/**
 * Simplified game rule for this 0.15 A fan. props.vgsOn is the lowest gate voltage at which the data sheet specifies
 * the on-resistance (4 V for the IRLZ44N, 10 V for the IRF540N). Below it the MOSFET is only partly on, with a
 * resistance that nobody promises. The fan needs little current, so the game accepts this share of that voltage.
 * A larger load at 3.3 V needs a part that is specified at 2.5 V.
 */
const GATE_SHARE = 0.7;
/** Below this share of vgsOn, the MOSFET does not conduct enough to move the fan. */
const GATE_SLOW = 0.25;
/** Average gate voltage of a MOSFET that is joined to its own drain: about the threshold voltage. */
const SELF_BIAS: Fan = 'slow';

/**
 * Voltage at a pin while S1 is in a position, when copper, solder or the closed contact of S1 ties the pin
 * to a supply or to ground. Ground wins, because each supply limits its current. Null: nothing ties the pin.
 */
function levelAt(ctx: CircuitCtx, pin: PinRef, pos: Position, logic: boolean): number | null {
  const direct = (p: PinRef): number | null =>
    ctx.on(p, 'GND') ? 0 : ctx.on(p, '5V') ? ctx.supply.volts : logic && ctx.on(p, '3V3') ? LOGIC_V : null;
  const own = direct(pin);
  if (pos === 'between' || !ctx.part('S1') || !ctx.same(pin, atPad(ctx, 'S1', 2))) return own;
  const other = direct(atPad(ctx, 'S1', pos === 'on' ? 1 : 3));
  return own === null ? other : other === null ? own : Math.min(own, other);
}

/** Gate voltage, or null when nothing sets it. */
function gateVolts(ctx: CircuitCtx, pos: Position, logic: boolean): number | null {
  const gate: PinRef = ['Q1', 'G'];
  if (ctx.net(...gate) === null) return null;
  const tied = levelAt(ctx, gate, pos, logic);
  if (tied !== null) return tied;
  let sum = 0;
  let share = 0;
  for (const ref of ['R1', 'R2']) {
    if (faultOf(ctx, ref, 'resistor', [1, 2])) continue;
    const near = ctx.same([ref, 1], gate) ? 1 : ctx.same([ref, 2], gate) ? 2 : 0;
    const volts = near ? levelAt(ctx, [ref, 3 - near], pos, logic) : null;
    if (volts === null) continue;
    const g = 1 / ctx.part(ref)!.type.value!;
    sum += volts * g;
    share += g;
  }
  return share > 0 ? sum / share : null;
}

const FAN_TEXT: Record<Fan, string> = { full: 'the fan turns', slow: 'the fan turns slowly', stop: 'the fan stands still' };
/** Values for R1 and R2 that agree with the order, ohms. Other values can work, and the summary then has a remark. */
const R1_MAX = 470;
const R2_RANGE: [number, number] = [4700, 47_000];

function evaluate(ctx: CircuitCtx): TestResult {
  const { ok, fail } = results(ctx);
  const pos = ctx.input?.('S1') === 1 ? 'on' : 'off';
  const motor = (on: boolean): OutputState => ({ kind: 'motor', ref: 'J2', on });
  const stop = (s: Symptom, ma = 0, limited = false, more: OutputState[] = [], limitVolts?: number) => fail([s], [motor(false), ...more], ma, limited, limitVolts);
  /** With S1 at off the fan must stand still, so a fan that stands still is not a fault. */
  const still = () => ok('S1 is at off, and the fan stands still. That is correct. Slide S1 to on to test the fan.',
    [motor(false), { kind: 'text', ref: 'S1', label: 'S1 at off', value: FAN_TEXT.stop, ok: true }], 0);

  // An empty place is a fault in both positions.
  const missing = board.slots.filter((x) => !ctx.part(x.ref)).map((x) => x.ref);
  if (pos === 'off' && missing.length) {
    return stop({
      text: 'The board is not complete.', area: `Look at the empty places on the board: ${missing.join(', ')}.`,
      cause: `${missing.join(', ')} ${missing.length > 1 ? 'have' : 'has'} no part. Fit the missing ${missing.length > 1 ? 'parts' : 'part'} and solder ${missing.length > 1 ? 'them' : 'it'}.`, refs: missing,
    });
  }

  // The supplies.
  const j1 = faultOf(ctx, 'J1', 'terminal', [1, 2]);
  if (j1) return pos === 'off' ? still() : stop({ text: 'The fan does not turn. The supply shows 0 mA.', area: 'Look at the 5 V supply terminal, J1.', ...j1 });
  if (ctx.shorted('5V', 'GND')) {
    return stop({
      text: 'The supply goes into current limit at once. The fan does not turn.', area: 'Look for solder between the 5 V copper and the ground copper.',
      cause: 'Solder joins 5 V to ground. Switch the power off and remove the bridge with flux and braid.', refs: ['J1'],
    }, 0, true);
  }
  if (ctx.shorted('5V', '3V3')) {
    return stop({
      text: 'The 3.3 V supply shows 5 V.', area: 'Look for solder between the 5 V copper and the 3.3 V copper.',
      cause: 'Solder joins the two supplies. 5 V can destroy a 3.3 V controller. Remove the bridge with flux and braid.', refs: ['J1', 'J3'],
    });
  }
  if (ctx.shorted('3V3', 'GND')) {
    return stop({
      text: 'The 3.3 V supply goes into current limit, and its voltage falls to about 0 V. The fan does not turn.', area: 'Look at S1 and J3.',
      cause: 'Solder joins 3.3 V to ground. Remove the bridge with flux and braid.', refs: ['S1', 'J3'],
    });
  }

  // The power path: 5 V, fan, drain, source, ground.
  const j2 = faultOf(ctx, 'J2', 'terminal', [1, 2]);
  const q1 = faultOf(ctx, 'Q1', 'mosfet', ['G', 'D', 'S']);
  const turned = ctx.part('Q1')?.flipped === true;
  const fanLive = !j2 && !ctx.shorted('5V', 'FAN-');
  const alwaysOn = ctx.shorted('FAN-', 'GND');
  const conducts = !faultOf(ctx, 'Q1', 'mosfet', ['D', 'S']) && !turned;
  const selfBias = ctx.shorted('GATE', 'FAN-');
  const vgsOn = ctx.part('Q1')?.type.props?.vgsOn ?? Infinity;

  const j3 = faultOf(ctx, 'J3', 'terminal', [1, 2]);
  const volts = (pos: Position) => gateVolts(ctx, pos, !j3);
  const open: Position[] = [];
  const channel = (pos: Position): Fan => {
    if (alwaysOn) return 'full';
    if (!conducts) return 'stop';
    if (selfBias) return SELF_BIAS;
    const v = volts(pos);
    if (v === null) {
      open.push(pos);
      return ctx.rng() < 0.5 ? 'full' : 'stop';
    }
    return v >= vgsOn * GATE_SHARE ? 'full' : v >= vgsOn * GATE_SLOW ? 'slow' : 'stop';
  };
  const chan = { on: channel('on'), off: channel('off'), between: channel('between') };
  const fan = (pos: Position): Fan => (fanLive ? chan[pos] : 'stop');

  // The path past the fan: a reversed diode, or solder across the fan.
  const dio = faultOf(ctx, 'D1', 'diode', ['A', 'K']);
  const reversed = !dio && ctx.on(['D1', 'A'], '5V') && ctx.on(['D1', 'K'], 'FAN-');
  const bypass = ctx.shorted('5V', 'FAN-');
  if ((reversed || bypass) && chan[pos] !== 'stop') {
    const small = reversed && (ctx.part('D1')!.type.props?.maxMa ?? 0) < ctx.supply.limitMa;
    const states: OutputState[] = reversed ? [{ kind: 'text', ref: 'D1', label: 'D1', value: 'gets hot', ok: false }] : [];
    if (small) states.push({ kind: 'smoke', ref: 'D1' });
    return stop(reversed ? {
      text: `With S1 at ${pos}, the supply goes into current limit and D1 gets hot. The fan does not turn.`,
      area: 'Look at the parts across the fan terminal.',
      cause: `D1 is the wrong way round. It conducts from 5 V past the fan and through Q1 to ground. ${small ? 'This small diode is now destroyed. Fit a new 1 A diode' : 'Remove it, and fit it'} with the band at the 5 V side.`,
      refs: ['D1'],
    } : {
      text: `With S1 at ${pos}, the supply goes into current limit. The fan does not turn.`, area: 'Look at the two wires of the fan.',
      cause: 'Solder joins the two sides of the fan. The current goes past the fan. Remove the bridge with flux and braid.', refs: ['J2', 'D1'],
    }, 0, true, states, reversed ? 0.6 : undefined);
  }

  const clamp = !dio && !reversed;
  const [on, off, between] = [fan('on'), fan('off'), fan('between')];
  const maOf = (f: Fan) => (f === 'full' ? FAN_MA : f === 'slow' ? 20 : 0);
  const always: Symptom | null = alwaysOn ? {
    text: 'The fan turns all the time. S1 does not stop it.', area: 'Look at the leads of Q1.', refs: ['Q1'],
    cause: 'Solder joins the drain of Q1 to ground, so the current goes past the MOSFET. Remove the bridge with flux and braid.',
  } : selfBias && conducts ? {
    text: 'The fan turns slowly all the time. S1 has little effect.', area: 'Look at the leads of Q1.', refs: ['Q1'],
    cause: 'Solder joins the gate and the drain of Q1. Remove the bridge with flux and braid.',
  } : null;
  const offFault = (): Symptom => ({
    text: 'The fan turns also when S1 is at off.', area: 'Look at S1 and at the gate of Q1.', refs: ['S1', 'R1'],
    cause: 'The gate stays at a high voltage. Solder joins it to a supply. Remove the bridge with flux and braid.', ...(faultOf(ctx, 'S1', 'switch', [3]) ?? {}),
  });
  /** Nothing holds the gate at 0 V while S1 connects it to nothing. */
  const floating = (text: string): Symptom => {
    const r2 = faultOf(ctx, 'R2', 'resistor', [1, 2]);
    return {
      text: `${text} The result changes when you touch the board.`, area: 'Look at the parts between the gate of Q1 and ground.', refs: r2?.refs ?? ['R2'],
      cause: `Nothing sets the gate voltage, so it drifts. R2 must hold the gate at 0 V. ${r2?.cause ?? 'Check R2.'}`,
    };
  };
  const signalShort: Symptom = {
    text: 'With S1 at off, the 3.3 V supply goes into current limit. Between the two positions of S1, the fan keeps turning.', area: 'Look at the leads of S1.', refs: ['S1'],
    cause: 'Solder joins the middle lead of S1 to its 3.3 V lead. Remove the bridge with flux and braid.',
  };

  if (pos === 'off') {
    const loose = open.includes('off') && fanLive && !q1;
    const s = (fanLive ? always : null)
      ?? (ctx.shorted('SIG', '3V3') && !j3 && ctx.on(atPad(ctx, 'S1', 3), 'GND') ? signalShort : null)
      ?? (loose ? floating(`S1 is at off, and ${off === 'stop' ? 'the fan stands still this time, but it can also run' : 'the fan runs, although nothing tells it to'}.`) : null)
      ?? (off !== 'stop' ? offFault() : null);
    if (!s) return still();
    return fail([s], [motor(off !== 'stop'), { kind: 'text', ref: 'S1', label: 'S1 at off', value: FAN_TEXT[off], ok: off === 'stop' && !loose }], maOf(off));
  }

  const outputs: OutputState[] = [
    motor(on !== 'stop'),
    { kind: 'text', ref: 'S1', label: 'S1 at on', value: FAN_TEXT[on], ok: on === 'full' },
    { kind: 'text', ref: 'S1', label: 'S1 between its positions', value: `${FAN_TEXT[between]}${open.includes('between') && fanLive ? ', this time' : ''}`, ok: between === 'stop' && !open.includes('between') },
  ];
  if (on === 'full') {
    outputs.push({ kind: 'text', ref: 'D1', label: 'Voltage at the MOSFET when the fan switches off', value: clamp ? 'about 5.5 V' : 'a short peak above 55 V', ok: clamp });
  }
  const ma = maOf(on);
  const symptoms: Symptom[] = [];
  const seen = 'S1 is at on, but the fan does not turn.';

  if (on !== 'full' && !selfBias) {
    if (j2) symptoms.push({ text: seen, area: 'Look at the fan terminal, J2.', ...j2 });
    else if (q1) symptoms.push({ text: on === 'stop' ? seen : 'The fan does not follow S1.', area: 'Look at Q1.', ...q1 });
    else if (turned) {
      symptoms.push({
        text: seen, area: 'Look at Q1.', refs: ['Q1'],
        cause: 'Q1 is the wrong way round, so its gate is at ground. Remove it, and fit it with its printed side toward the letters G, D and S on the board.',
      });
    } else {
      const v = volts('on');
      const vText = v === null ? 'no fixed voltage' : `${v.toFixed(1)} V`;
      const slow = on === 'slow' ? 'S1 is at on, but the fan only just moves.' : seen;
      const bad = j3 ?? faultOf(ctx, 'S1', 'switch', [1, 2]) ?? faultOf(ctx, 'R1', 'resistor', [1, 2]);
      if (ctx.shorted('SIG', 'GND') || ctx.shorted('GATE', 'GND')) {
        symptoms.push({
          text: ctx.shorted('SIG', 'GND') ? `${seen} The 3.3 V supply goes into current limit.` : seen,
          area: 'Look between S1 and the gate of Q1.', refs: ['S1', 'R1', 'R2'],
          cause: 'Solder joins the signal to ground, so the gate stays at 0 V. Remove the bridge with flux and braid.',
        });
      } else if (bad) {
        symptoms.push({ text: slow, area: 'Follow the 3.3 V signal from J3 through S1 and R1 to the gate of Q1.', ...bad });
      } else if (v !== null && v < LOGIC_V * 0.85) {
        symptoms.push({
          text: slow, area: 'Measure the voltage at the gate of Q1.', refs: ['R1', 'R2'],
          cause: `R1 is ${formatOhms(ctx.part('R1')!.type.value!)} and R2 is ${formatOhms(ctx.part('R2')!.type.value!)}. Together they divide the signal, and the gate gets only ${vText}. Use 100 Ω for R1 and 10 kΩ for R2.`,
        });
      } else {
        symptoms.push({
          text: slow, area: 'Read the type number on Q1 and look up its gate voltage.', refs: ['Q1'],
          cause: `Q1 is an ${ctx.part('Q1')!.type.short}. Its data sheet specifies the on-resistance at a gate voltage of ${vgsOn} V, and the gate gets only ${vText}. This small fan needs at least ${GATE_SHARE * 100}% of the specified voltage, by a simplified rule of the game. Use a logic-level MOSFET, which is specified at 4.5 V or less.`,
        });
      }
    }
  }
  // A result with S1 at on also names a fault that shows only at another position.
  if (always) symptoms.push(always);
  else if (on === 'full' && ctx.shorted('SIG', '3V3')) symptoms.push(signalShort);
  else if (on === 'full' && !open.includes('off') && off !== 'stop') symptoms.push(offFault());
  else if (open.length > 0 && fanLive && !q1) {
    symptoms.push(floating(`While S1 is between its two positions, ${between === 'stop' ? 'the fan stops this time, but it can also run' : 'the fan runs, although nothing tells it to'}.`));
  } else if (on === 'full' && between !== 'stop') {
    symptoms.push({
      text: 'The fan keeps turning while S1 is between its two positions.', area: 'Look at the gate of Q1.', refs: ['S1', 'R1'],
      cause: 'Solder joins the gate or the signal to a supply. Remove the bridge with flux and braid.',
    });
  }
  if (on === 'full' && !clamp) {
    symptoms.push({
      text: 'The fan works, but the voltage at the MOSFET jumps above 55 V each time the fan switches off. This can destroy Q1.',
      area: 'Look at the diode across the fan terminal.', cause: dio?.cause ?? 'D1 does not connect across the fan. Check its joints.', refs: dio?.refs ?? ['D1'],
    });
  }
  if (symptoms.length > 0) return fail(symptoms, outputs, ma);

  const partly = vgsOn > LOGIC_V && vgsOn < Infinity && !alwaysOn
    ? ` The data sheet of Q1 specifies its on-resistance at ${vgsOn} V, so at 3.3 V it is only partly on. That is enough for this 0.15 A fan, by a simplified rule of the game. For a larger load at 3.3 V, choose a MOSFET that is specified at 2.5 V.` : '';
  const diode = ctx.part('D1')!.type;
  const thin = (diode.props?.maxMa ?? 0) < 1000 ? ` D1 is a ${diode.short}, which is made for only ${diode.props?.maxMa} mA. A 1 A diode is safer for a fan.` : '';
  const r1 = ctx.part('R1')!.type.value!;
  const r2 = ctx.part('R2')!.type.value!;
  const values = [
    r1 > R1_MAX ? ` R1 is ${formatOhms(r1)}, and the order asks for 100 Ω. The gate voltage changes more slowly, so Q1 gets warmer when it switches often.` : '',
    r2 > R2_RANGE[1] ? ` R2 is ${formatOhms(r2)}, and the order asks for 10 kΩ. A larger value holds the gate at 0 V less firmly, so electrical noise can switch the fan.` : '',
    r2 < R2_RANGE[0] ? ` R2 is ${formatOhms(r2)}, and the order asks for 10 kΩ. A smaller value takes more current from the 3.3 V signal.` : '',
  ].join('');
  return ok(`The fan turns when S1 is at on. It stops when S1 is at off or between its positions.${values}${partly}${thin}${extraNotes(ctx, board.slots, NETS)}`, outputs, ma);
}

// ------------------------------------------------------------------- project

export const switchProject: ProjectDef = {
  id: 'switch', n: 4,
  title: 'Fan switch',
  tagline: 'A 3.3 V signal switches a 5 V fan on and off.',
  lessons: [
    'A MOSFET lets a small signal control a larger current.',
    'Read the gate voltage at which the data sheet specifies a MOSFET. It must fit your signal and your load.',
    'A pad on a large copper area needs a chisel tip. A chisel tip is also the better choice for most other joints.',
    'A diode across a motor must point the right way.',
  ],
  story: 'A customer has a hot equipment box and a controller with a 3.3 V output. That output can give only a few milliamperes, and the 5 V fan needs 150 mA. Build a board that switches the fan. The slide switch S1 takes the place of the controller for the test.',
  chapters: [
    { slug: 'capacitors-diodes-mosfets', label: 'Capacitors, diodes and MOSFET switches' },
    { slug: 'bench-and-safety', label: 'Your bench: tools, measurement and safety' },
  ],
  board,
  alloy: 'sac305',
  supply: { volts: 5, limitMa: 500, label: '5 V supply for the fan, limited to 500 mA, and 3.3 V for the signal' },
  schematic,
  shop: {
    budgetFen: 900,
    stalls: [
      {
        id: 'legs', name: 'Three Leads Counter', blurb: 'Transistors and diodes in small bags. The shape is the same, so read the print.',
        items: [
          { partId: 'mos-irf540n-to220', label: 'Power MOSFET, strong' }, { partId: 'mos-irlz44n-to220', label: 'Power MOSFET' },
          { partId: 'dio-1n4148-axial', label: 'Small glass diode' }, { partId: 'dio-1n5819-axial', label: 'Black diode' },
          { partId: 'reg-3v3-sot23', label: 'Small part with 3 leads' },
        ],
      },
      {
        id: 'strips', name: 'Strip and Band', blurb: 'Resistors in strips of 10. Some drawers have lost their labels, so read the colour bands.',
        items: [
          { partId: 'res-100r-axial' }, { partId: 'res-1k-axial' }, { partId: 'res-10k-axial' }, { partId: 'res-100k-axial' },
          { partId: 'res-220r-axial', label: '220 Ω' }, { partId: 'res-10k-0805', label: 'Chip resistor' },
        ],
      },
      {
        id: 'hardware', name: 'Clamp and Slide', blurb: 'Terminals, switches and connectors, one piece at a time.',
        items: [{ partId: 'term-2' }, { partId: 'sw-slide' }, { partId: 'hdr-1x4' }, { partId: 'conn-jst-ph2' }],
      },
    ],
  },
  tools: ['solder', 'flux', 'braid', 'cutters', 'meter'],
  tips: ['conical', 'chisel'],
  help: { heatView: 'replay', freeRetry: false },
  coach: [
    { id: 'start', when: 'start-solder', text: 'Solder the leads (the metal legs of the parts). Some pads join a large copper area, called a ground plane. It carries heat away from the joint.' },
    { id: 'plane', when: 'plane-pad', text: 'This pad is on the ground plane. Use the chisel tip. Its flat face touches more metal than the conical tip, so it passes more heat.' },
    { id: 'dirty', when: 'tip-dirty', text: 'The tip is dark with oxide, which blocks heat. Wipe the tip, and then melt a little fresh solder on it.' },
    { id: 'bad', when: 'first-bad-joint', text: 'Read the cause on the result card. On a pad of the ground plane the cause is often too little heat, not too little solder.' },
    { id: 'placed', when: 'placed-all', text: 'Check two directions now. The band on D1 must be at the thick line on the board. The printed side of Q1 must face the letters G, D and S.' },
    { id: 'power', when: 'before-power', text: 'Measure between 5 V and ground first. The meter must not keep beeping. S1 starts at off. After power-on, slide S1 to on.' },
    { id: 'fail', when: 'power-fail', text: 'Switch the power off. Follow the signal in order: 3.3 V at J3, then S1, then R1, then the gate of Q1. Then follow the fan current from 5 V to ground.' },
    { id: 'works', when: 'power-ok', text: 'The gate takes almost no current. The 3.3 V signal only sets a voltage, and the 5 V supply gives the fan current.' },
  ],
  inputs: [{ ref: 'S1', label: 'S1', states: ['off', 'on'] }],
  evaluate,
};
