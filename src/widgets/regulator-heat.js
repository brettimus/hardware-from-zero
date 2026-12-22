import { h, s, slider, select, message, controls, buttons, button } from './lib.js';

export const LIMIT = 125; // °C, a common maximum junction temperature
export const DEFAULTS = { vin: 5, vout: 3.3, ma: 350, theta: 100, ambient: 25, dropout: 0.35, eta: 90 };
export const PRESETS = {
  '5 V USB to 3.3 V': { vin: 5 },
  '12 V to 3.3 V': { vin: 12 },
  'Li-ion at 3.4 V to 3.3 V': { vin: 3.4 },
};

export function regulators(options = {}) {
  const { vin, vout, ma, theta, ambient, dropout, eta } = { ...DEFAULTS, ...options };
  const amps = ma / 1000;
  const heat = (loss) => ({ loss, rise: loss * theta, temp: ambient + loss * theta, hot: ambient + loss * theta > LIMIT });
  // In dropout the output follows the input, one dropout voltage below it.
  const inDropout = vin - vout < dropout - 1e-9;
  const ldoOut = inDropout ? Math.max(0, vin - dropout) : vout;
  const ldo = { inDropout, out: ldoOut, efficiency: ldoOut / vin, iin: amps, ...heat((vin - ldoOut) * amps) };
  const pOut = vout * amps;
  const e = eta / 100;
  const buck = vin > vout + 1e-9 ? { efficiency: e, iin: pOut / (e * vin), ...heat(pOut * (1 / e - 1)) } : null;
  return { ldo, buck };
}

const fixed = (v, digits) => (v + 1e-9).toFixed(digits); // 0.595 must read 0.60

export function explain(o, { ldo, buck }) {
  if (!buck) return [`The input (${o.vin.toFixed(1)} V) is not above the output (${o.vout.toFixed(1)} V). A buck cannot step up, and an LDO cannot either. You need a boost or a buck-boost converter.`, true];
  if (ldo.inDropout) return [`The LDO needs ${o.dropout.toFixed(2)} V between input and output. It has only ${(o.vin - o.vout).toFixed(2)} V, so its output falls to about ${ldo.out.toFixed(2)} V. Many buck converters also need some extra input voltage: check the datasheet.`, true];
  const drop = (o.vin - o.vout).toFixed(1);
  if (ldo.hot) return [`The LDO drops ${drop} V at ${o.ma} mA. All of that power, ${fixed(ldo.loss, 2)} W, becomes heat. A small package cannot remove it. ${buck.hot ? 'The buck is too hot also.' : 'The buck stays below the limit.'}`, true];
  if (buck.hot) return ['The buck is above the limit at this efficiency and load. The LDO is below it.', true];
  if (ldo.loss <= buck.loss) return ['The voltage difference is small, so the LDO loses no more power than the buck. The LDO is the simpler choice here.', false];
  return [`The LDO drops ${drop} V as heat: ${fixed(ldo.loss, 2)} W. The buck delivers the same output and loses ${fixed(buck.loss, 2)} W.`, false];
}

export default function mount(root) {
  const o = { ...DEFAULTS };
  const bind = (key, spec) => slider({ ...spec, value: o[key], onchange: (v) => { o[key] = v; draw(); } });
  const vin = bind('vin', { label: 'Input voltage', min: 3, max: 24, step: 0.1, format: (v) => `${v.toFixed(1)} V` });
  const ma = bind('ma', { label: 'Load current', min: 1, max: 1000, format: (v) => `${v} mA` });
  const eta = bind('eta', { label: 'Buck efficiency (assumed)', min: 70, max: 95, format: (v) => `${v}%` });
  const vout = select({ label: 'Output voltage', value: '3.3', options: ['1.8', '3.3', '5.0'].map((v) => [v, `${v} V`]), onchange: (v) => { o.vout = Number(v); draw(); } });
  const svg = s('svg', { viewBox: '0 0 640 340', role: 'img' });
  const table = h('table', { class: 'data', style: 'display:table;margin-top:1rem' });
  const msg = message();

  const yOf = (t) => 300 - Math.max(0, Math.min(200, t)) * 1.3;
  const text = (x, y, label, attrs = {}) => s('text', { x, y, 'font-size': 20, fill: 'currentColor', ...attrs }, label);
  function thermometer(x, name, r, notes) {
    const color = !r ? '--line' : r.hot ? '--bad' : '--mat';
    const y = r ? yOf(r.temp) : 300;
    const tx = x + 78;
    return [
      s('rect', { x, y: 34, width: 56, height: 272, rx: 6, style: 'fill:var(--panel);stroke:var(--soft);stroke-width:2' }),
      r && s('rect', { x: x + 6, y, width: 44, height: 300 - y, style: `fill:var(${color})` }),
      r && r.temp > 200 && s('path', { d: `M${x + 28} 6 l13 20 h-26z`, style: 'fill:var(--bad)' }),
      s('line', { x1: x - 8, x2: x + 64, y1: yOf(LIMIT), y2: yOf(LIMIT), style: 'stroke:var(--ink);stroke-width:3;stroke-dasharray:7 5' }),
      text(tx, 56, name, { 'font-weight': 700, 'font-size': 24 }),
      text(tx, 100, r ? `${fixed(r.temp, 0)} °C` : 'No output', { 'font-weight': 700, 'font-size': r ? 36 : 26 }),
      text(tx, 132, r ? `${fixed(r.loss, r.loss < 0.1 ? 3 : 2)} W of heat` : ''),
      ...notes.map((line, i) => text(tx, 180 + i * 26, line, { 'font-weight': 700, style: 'fill:var(--bad)' })),
    ].filter(Boolean);
  }

  function draw() {
    const r = regulators(o);
    const { ldo, buck } = r;
    const hot = ['too hot for a', 'small package'];
    svg.replaceChildren(
      ...[0, 50, 100, 150, 200].map((t) => text(52, yOf(t) + 7, t, { 'text-anchor': 'end', style: 'fill:var(--soft)' })),
      text(52, yOf(LIMIT) + 7, LIMIT, { 'text-anchor': 'end', 'font-weight': 700 }),
      text(52, 18, '°C', { 'text-anchor': 'end', style: 'fill:var(--soft)' }),
      ...thermometer(80, 'LDO', ldo, [...(ldo.inDropout ? ['in dropout:', 'output not', 'regulated'] : []), ...(ldo.hot ? hot : [])]),
      ...thermometer(370, 'Buck', buck, !buck ? ['a buck cannot', 'step up'] : buck.hot ? hot : []),
    );
    svg.setAttribute('aria-label', `Estimated part temperature. LDO ${fixed(ldo.temp, 0)} °C. Buck ${buck ? `${fixed(buck.temp, 0)} °C` : 'has no output'}.`);
    const rows = [
      ['Heat loss', (p) => `${fixed(p.loss, 3)} W`],
      ['Efficiency', (p) => `${fixed(p.efficiency * 100, 0)}%`],
      ['Input current', (p) => `${fixed(p.iin * 1000, 0)} mA`],
      ['Temperature rise', (p) => `${fixed(p.rise, 1)} °C`],
    ];
    const cell = (tag, value) => h(tag, { style: 'min-width:0;text-align:left;padding:0.4rem 0.6rem 0.4rem 0;border-bottom:1px solid var(--line)' }, value);
    table.replaceChildren(
      h('thead', {}, h('tr', {}, cell('th', ''), cell('th', 'LDO'), cell('th', 'Buck'))),
      h('tbody', {}, rows.map(([name, f]) => h('tr', {}, cell('th', name), cell('td', f(ldo)), cell('td', buck ? f(buck) : 'none')))),
    );
    msg.set(...explain(o, r));
  }

  const presets = Object.entries(PRESETS).map(([name, p]) => button(name, () => {
    Object.assign(o, { vin: p.vin, vout: 3.3, ma: DEFAULTS.ma });
    vin.set(o.vin);
    ma.set(o.ma);
    vout.value = vout.node.querySelector('select').value = '3.3';
    draw();
  }));

  root.append(
    svg,
    h('p', { class: 'small', style: 'margin-top:0.4rem' }, 'LDO: linear regulator. Buck: switching regulator. Bars: estimated part temperature. Dashed line: 125 °C, a common limit. Check the datasheet of your part.'),
    msg.node,
    buttons(...presets),
    controls(vin.node, vout.node, ma.node, eta.node),
    table,
    h('details', { style: 'margin-top:1rem' },
      h('summary', {}, 'Assumed part data'),
      controls(
        bind('theta', { label: 'Thermal resistance', min: 20, max: 300, step: 5, format: (v) => `${v} °C/W` }).node,
        bind('ambient', { label: 'Air temperature', min: -20, max: 60, format: (v) => `${v} °C` }).node,
        bind('dropout', { label: 'LDO dropout', min: 0.05, max: 1.5, step: 0.05, format: (v) => `${v.toFixed(2)} V` }).node,
      ),
      h('p', { class: 'small', style: 'margin-top:0.8rem' }, 'Thermal resistance is the temperature rise for each watt of heat. These values are assumed: read the datasheet. The buck uses the same thermal resistance as the LDO, for comparison only.'),
      h('p', { class: 'small', style: 'margin-top:0.5rem' }, 'Dropout is the smallest input-to-output difference at which an LDO can hold its output voltage. This model uses a fixed dropout and a fixed buck efficiency. In a real part, both change with the load current. A real part also has a thermal shutdown, which usually turns it off before it reaches the highest temperatures shown here.')),
  );
  draw();
}
