import { h, s, slider, select, readouts, message, button, controls, buttons, si } from './lib.js';

/** All values in V and ohm. rl = Infinity means no load. */
export function divider({ vin, r1, r2, rl = Infinity }) {
  const r2eff = rl === Infinity ? r2 : (r2 * rl) / (r2 + rl);
  const vout = vin * r2eff / (r1 + r2eff);
  const vout0 = vin * r2 / (r1 + r2);
  const current = vin / (r1 + r2eff);
  return {
    r2eff, vout, vout0, current,
    errorPct: vout0 > 0 ? (vout0 - vout) / vout0 * 100 : 0,
    source: r1 * r2 / (r1 + r2), // resistance that a load sees at Vout
    heat1: current * (vin - vout),
    heat2: vout * vout / r2,
  };
}

/** Ideal ADC. One step is vref / 2^bits, and the code is the number of full steps, up to 2^bits - 1. */
export function adc(vout, vref, bits) {
  const step = vref / 2 ** bits;
  return { step, max: 2 ** bits - 1, code: Math.min(2 ** bits - 1, Math.floor(vout / step + 1e-6)) };
}

export const presets = [
  ['Battery monitor', { vin: 4.2, r1: 1e6, r2: 1e6, rl: 1e4, load: false }],
  ['5 V to 3.3 V logic', { vin: 5, r1: 1e3, r2: 2e3, rl: 1e4, load: false }],
  ['Divider as power supply (wrong)', { vin: 5, r1: 1e3, r2: 2e3, rl: 33, load: true }],
];

const volts = (v) => (v > 0 && v < 0.1 ? si(v, 'V') : `${v.toFixed(2)} V`);
const round3 = (v) => Number(v.toPrecision(3)); // compute with the same value that the slider shows

export default function mount(root) {
  const text = (x, y, str, attrs = {}) => s('text', { x, y, 'font-size': 22, fill: 'currentColor', ...attrs }, str);
  const svg = s('svg', { viewBox: '0 0 640 400', role: 'img' });

  const ohm = (v) => si(v, 'Ω');
  const vin = slider({ label: 'Vin, input voltage', min: 0, max: 12, step: 0.1, value: 4.2, format: (v) => `${v.toFixed(1)} V`, onchange: update });
  const r1 = slider({ label: 'R1, top resistor', min: 100, max: 1e7, value: 1e6, scale: 'log', format: ohm, onchange: update });
  const r2 = slider({ label: 'R2, bottom resistor', min: 100, max: 1e7, value: 1e6, scale: 'log', format: ohm, onchange: update });
  const rl = slider({ label: 'RL, load resistance', min: 10, max: 1e8, value: 1e4, scale: 'log', format: ohm, onchange: update });
  const load = h('input', { type: 'checkbox', onchange: update });
  const bits = select({ label: 'ADC bits', options: [[10, '10'], [12, '12'], [16, '16']], value: 12, onchange: update });
  const vref = h('input', { type: 'number', min: 0.5, max: 12, step: 0.1, value: 3.3, style: 'width:6rem;padding:0.35rem', oninput: update });
  const out = readouts(['Vout', 'Vout with no load', 'Error from the load', 'Current from Vin', 'ADC code', 'One ADC step']);
  const msg = message();

  root.append(svg, out.node, msg.node,
    buttons(...presets.map(([label, p]) => button(label, () => {
      vin.set(p.vin); r1.set(p.r1); r2.set(p.r2); rl.set(p.rl);
      load.checked = p.load;
      update();
    }))),
    controls(vin.node, r1.node, r2.node),
    h('label', { style: 'display:block;margin-top:0.9rem' }, load, ' Connect a load'),
    controls(rl.node),
    h('details', { style: 'margin-top:0.9rem' }, h('summary', {}, 'ADC settings'),
      controls(bits.node, h('label', { class: 'w-control' }, h('span', {}, 'Reference voltage, V'), vref)),
      h('p', { class: 'small soft', style: 'margin-top:0.6rem' }, 'An ADC (analog-to-digital converter) changes a voltage into a whole number, the code. The reference voltage is the top of its range. This is an ideal ADC. A real ADC has errors, and its usable range can be smaller. For example, the ESP32-S3 datasheet specifies its widest range only up to 2.9 V.')));

  function resistor(x, y, name, value, on = true) {
    return [
      s('rect', { x: x - 17, y, width: 34, height: 84, 'stroke-width': 3, style: `fill:var(${on ? '--pink' : '--paper'});stroke:var(--ink)` }),
      text(x - 28, y + 36, name, { 'text-anchor': 'end', 'font-weight': 700 }),
      text(x - 28, y + 64, value, { 'text-anchor': 'end' }),
    ];
  }

  function draw(d, v, ref, loaded) {
    const top = 60, bottom = 350, X = 140, XL = 310, node = 200;
    const level = (u) => bottom - (v > 0 ? u / v : 0) * (bottom - top);
    const yOut = level(d.vout), y0 = level(d.vout0), yRef = level(ref);
    const over = d.vout > ref;
    const line = (path, extra = '') => s('path', { d: path, 'stroke-width': 3, style: `fill:none;stroke:var(--ink);${extra}` });
    svg.replaceChildren(
      // circuit
      line(`M${X} 48V360`), line(`M${X} ${node}H340`),
      loaded ? line(`M${XL} ${node}V340H${X}`) : '',
      line(`M${X - 24} 360H${X + 24}M${X - 16} 368H${X + 16}M${X - 8} 376H${X + 8}`),
      text(X + 34, 376, '0 V'),
      text(X, 34, `Vin ${v.toFixed(1)} V`, { 'text-anchor': 'middle', 'font-weight': 700 }),
      s('circle', { cx: X, cy: 48, r: 6, style: 'fill:var(--ink)' }),
      ...resistor(X, 88, 'R1', ohm(round3(r1.value))),
      ...resistor(X, 232, 'R2', ohm(round3(r2.value))),
      ...(loaded ? resistor(XL, 232, 'load', ohm(round3(rl.value))) : []),
      s('circle', { cx: X, cy: node, r: 6, style: 'fill:var(--ink)' }),
      s('circle', { cx: 340, cy: node, r: 7, 'stroke-width': 3, style: 'fill:var(--paper);stroke:var(--ink)' }),
      text(X + 24, node - 14, `Vout ${volts(d.vout)}`, { 'font-weight': 700 }),
      // bar: the full height is Vin
      s('rect', { x: 460, y: top, width: 64, height: bottom - top, style: 'fill:var(--panel)' }),
      s('rect', { x: 460, y: yOut, width: 64, height: bottom - yOut, style: `fill:var(${over ? '--bad' : '--mat'})` }),
      s('rect', { x: 460, y: top, width: 64, height: bottom - top, 'stroke-width': 3, style: 'fill:none;stroke:var(--ink)' }),
      text(492, 34, 'Vin', { 'text-anchor': 'middle' }),
      text(492, 376, '0 V', { 'text-anchor': 'middle' }),
      text(534, Math.min(yOut + 8, bottom), volts(d.vout), { 'font-weight': 700 }),
      ...(loaded && yOut - y0 > 54 ? [
        s('path', { d: `M460 ${y0}H530`, 'stroke-width': 3, 'stroke-dasharray': '7 5', style: 'stroke:var(--ink)' }),
        text(534, y0 + 2, volts(d.vout0)), text(534, y0 + 24, 'no load', { 'font-size': 19 }),
      ] : []),
      ...(ref < v ? [
        s('path', { d: `M446 ${yRef}H524`, 'stroke-width': 4, style: 'stroke:var(--ink)' }),
        text(440, yRef - 4, 'ADC limit', { 'text-anchor': 'end', 'font-size': 19 }),
        text(440, yRef + 18, `${ref} V`, { 'text-anchor': 'end', 'font-size': 19 }),
      ] : []),
    );
    svg.setAttribute('aria-label', `Voltage divider. Vin ${v.toFixed(1)} V, Vout ${volts(d.vout)}${loaded ? `, with a load of ${ohm(rl.value)}` : ', no load'}.`);
  }

  function update() {
    const loaded = load.checked;
    rl.node.hidden = !loaded;
    const v = vin.value;
    const ref = Number(vref.value) > 0 ? Number(vref.value) : 3.3;
    const d = divider({ vin: v, r1: round3(r1.value), r2: round3(r2.value), rl: loaded ? round3(rl.value) : Infinity });
    const a = adc(d.vout, ref, Number(bits.value));
    draw(d, v, ref, loaded);
    out.set('Vout', volts(d.vout));
    out.set('Vout with no load', volts(d.vout0));
    out.set('Error from the load', `${d.errorPct.toFixed(1)} %`);
    out.set('Current from Vin', si(d.current, 'A'));
    out.set('ADC code', `${a.code} of ${a.max}`);
    out.set('One ADC step', si(a.step, 'V'));

    const heat = Math.max(d.heat1, d.heat2);
    if (v === 0) msg.set('Vin is 0 V, so Vout is 0 V.');
    else if (d.vout > ref && d.vout < ref * 1.02) msg.set(`Vout is ${si(d.vout - ref, 'V')} above the ADC range, so the code stays at ${a.max}. This is acceptable for a 3.3 V logic input. To measure the voltage, make R2 smaller.`, true);
    else if (d.vout > ref) msg.set(`Vout is above the ADC range. The code stays at ${a.max}, and the voltage can damage the pin. Make R2 smaller or R1 larger.`, true);
    else if (heat > 0.25) msg.set(`One resistor changes ${si(heat, 'W')} into heat. That is too much for a common 250 mW resistor. Use larger resistances.`, true);
    else if (loaded && d.errorPct > 5) msg.set(`The load is in parallel with R2 and pulls Vout from ${volts(d.vout0)} down to ${volts(d.vout)}. At ${volts(d.vout0)} this load would take ${si(d.vout0 / rl.value, 'A')}. Smaller values for R1 and R2 make the error smaller. To supply power, use a voltage regulator, not a divider.`, true);
    else if (loaded) msg.set(`The load is light: its resistance is much larger than R1 in parallel with R2 (${ohm(d.source)}). Vout falls by only ${d.errorPct.toFixed(1)} %.`);
    else if (d.source > 1e4) msg.set(`The two resistors take only ${si(d.current, 'A')}. They also deliver very little current to the ADC. A 100 nF capacitor from Vout to ground helps the ADC read correctly.`);
    else msg.set(`With no load, R2 gets ${(d.vout0 / v * 100).toFixed(0)} % of Vin. The resistors always take ${si(d.current, 'A')} from Vin.`);
  }
  update();
}
