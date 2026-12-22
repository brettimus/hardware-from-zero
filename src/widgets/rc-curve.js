import { h, s, slider, readouts, message, controls, buttons, button, si } from './lib.js';

export const DEFAULTS = { r: 1e4, c: 1e-6, vs: 3.3, f: 0.75, discharge: false };
export const SPIKE = { amps: 0.1, duration: 10e-9, cap: 0.1e-6, henry: 5e-9, edge: 1e-9 };
export const PRESETS = {
  'Reset delay 10 kΩ, 1 µF': { r: 1e4, c: 1e-6 },
  'Button debounce 10 kΩ, 100 nF': { r: 1e4, c: 1e-7 },
};

export function rc({ r, c, vs, f, discharge }) {
  const tau = r * c;
  return {
    tau,
    v: (t) => vs * (discharge ? Math.exp(-t / tau) : 1 - Math.exp(-t / tau)),
    cross: -tau * Math.log(discharge ? f : 1 - f),
  };
}
/** Smallest time of the form 1, 2 or 5 x 10^n that shows at least 5 tau. */
export function timeWindow(tau) {
  const need = 5 * tau * (1 - 1e-9);
  const decade = 10 ** Math.floor(Math.log10(need));
  return [1, 2, 5, 10].map((k) => k * decade).find((w) => w >= need);
}
export function sag({ amps, duration, cap, henry, edge }) {
  return { capacitance: (amps * duration) / cap, inductance: (henry * amps) / edge };
}

const secs = (t) => (t >= 1 ? `${Number(t.toPrecision(3))} s` : si(t, 's'));
const volts = (v) => `${(v + 1e-9).toFixed(v < 9.995 ? 2 : 1)} V`;

export default function mount(root) {
  const text = (x, y, label, attrs = {}) => s('text', { x, y, 'font-size': 20, fill: 'currentColor', ...attrs }, label);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Panel 1: charge and discharge curve
  const o = { ...DEFAULTS };
  const bind = (state, key, redraw, spec) => slider({ ...spec, value: state[key], onchange: (v) => { state[key] = v; redraw(); } });
  const r = bind(o, 'r', draw, { label: 'Resistor R', min: 100, max: 1e6, scale: 'log', format: (v) => si(v, 'Ω') });
  const c = bind(o, 'c', draw, { label: 'Capacitor C', min: 1e-9, max: 1e-3, scale: 'log', format: (v) => si(v, 'F') });
  const f = bind(o, 'f', draw, { label: 'Threshold, part of supply', min: 0.1, max: 0.95, step: 0.01, format: (v) => `${Math.round(v * 100)}%` });
  const vs = bind(o, 'vs', draw, { label: 'Supply voltage', min: 1, max: 12, step: 0.1, format: (v) => `${v.toFixed(1)} V` });
  const svg = s('svg', { viewBox: '0 0 640 392', role: 'img' });
  const out = readouts(['time constant τ = R × C', 'time to threshold', 'voltage after 1 τ', 'peak current']);
  const msg = message();
  const modes = [['Charge', false], ['Discharge', true]].map(([label, value]) => button(label, () => { o.discharge = value; draw(); }));

  const L = 74, R = 566, T = 36, B = 316;
  function draw() {
    const m = rc(o);
    const end = timeWindow(m.tau);
    const x = (t) => L + (t / end) * (R - L);
    const y = (v) => B - (v / o.vs) * (B - T);
    const d = Array.from({ length: 201 }, (_, i) => `${i ? 'L' : 'M'}${x((i / 200) * end).toFixed(1)} ${y(m.v((i / 200) * end)).toFixed(1)}`).join('');
    const vf = o.f * o.vs;
    const guide = 'stroke:var(--soft);stroke-width:2;stroke-dasharray:6 5';
    svg.replaceChildren(
      s('rect', { x: L, y: T, width: R - L, height: B - T, style: 'fill:var(--panel)' }),
      s('path', { d: `M${L} ${T}V${B}H${R}`, style: 'fill:none;stroke:var(--ink);stroke-width:2' }),
      text(L - 8, T + 7, `${o.vs.toFixed(1)} V`, { 'text-anchor': 'end' }),
      text(L - 8, B + 7, '0 V', { 'text-anchor': 'end' }),
      s('line', { x1: L, x2: R, y1: y(vf), y2: y(vf), style: 'stroke:var(--bad);stroke-width:2;stroke-dasharray:8 5' }),
      text(R + 6, y(vf) + 7, volts(vf), { style: 'fill:var(--bad)' }),
      s('line', { x1: x(m.cross), x2: x(m.cross), y1: T - 8, y2: y(vf), style: guide }),
      s('line', { x1: x(m.tau), x2: x(m.tau), y1: y(m.v(m.tau)), y2: B, style: guide }),
      s('path', { d, style: 'fill:none;stroke:var(--mat);stroke-width:4;stroke-linejoin:round' }),
      s('circle', { cx: x(m.tau), cy: y(m.v(m.tau)), r: 7, style: 'fill:var(--yellow);stroke:var(--ink);stroke-width:2' }),
      s('circle', { cx: x(m.cross), cy: y(vf), r: 7, style: 'fill:var(--bad);stroke:var(--paper);stroke-width:2' }),
      text(clamp(x(m.cross), L + 75, R - 75), 20, `${Math.round(o.f * 100)}% at ${secs(m.cross)}`, { 'text-anchor': 'middle', 'font-weight': 700, style: 'fill:var(--bad)' }),
      text(clamp(x(m.tau), L + 40, R), B + 28, `1 τ = ${secs(m.tau)}`, { 'text-anchor': 'middle', 'font-weight': 700 }),
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => [
        s('line', { x1: x((i / 5) * end), x2: x((i / 5) * end), y1: B, y2: B + 6, style: 'stroke:var(--ink);stroke-width:2' }),
        text(x((i / 5) * end), B + 60, i ? secs((i / 5) * end) : '0', { 'text-anchor': 'middle', style: 'fill:var(--soft)' }),
      ]),
    );
    const verb = o.discharge ? 'fall' : 'rise';
    svg.setAttribute('aria-label', `Capacitor voltage against time. The voltage takes ${secs(m.cross)} to ${verb} to ${volts(vf)}.`);
    modes.forEach((b, i) => { b.classList.toggle('main', !!i === o.discharge); b.setAttribute('aria-pressed', !!i === o.discharge); });
    out.set('time constant τ = R × C', secs(m.tau));
    out.set('time to threshold', secs(m.cross));
    out.set('voltage after 1 τ', `${volts(m.v(m.tau))} (${o.discharge ? '36.8' : '63.2'}%)`);
    out.set('peak current', si(o.vs / o.r, 'A'));
    msg.set(`The voltage does not jump. It needs ${secs(m.cross)} to ${verb} to ${Math.round(o.f * 100)}% of the supply. If you double R or C, this time doubles. After 5 τ (${secs(5 * m.tau)}) the change is more than 99% complete.`);
  }
  const presets = Object.entries(PRESETS).map(([name, p]) => button(name, () => {
    Object.assign(o, DEFAULTS, p);
    for (const [key, input] of Object.entries({ r, c, f, vs })) input.set(o[key]);
    draw();
  }));

  // Panel 2: supply sag at a chip pin
  const q = { ...SPIKE };
  const bars = s('svg', { viewBox: '0 0 640 190', role: 'img', style: 'margin-top:0.8rem' });
  const note = message();
  function drawBars() {
    const v = sag(q);
    const max = Math.max(v.capacitance, v.inductance);
    const bar = (top, label, value, color) => [
      text(4, top + 20, label),
      text(636, top + 20, si(value, 'V'), { 'text-anchor': 'end', 'font-weight': 700 }),
      s('rect', { x: 4, y: top + 32, width: 632, height: 36, style: 'fill:var(--panel)' }),
      s('rect', { x: 4, y: top + 32, width: Math.max(2, (value / max) * 632), height: 36, style: `fill:var(${color})` }),
    ];
    bars.replaceChildren(
      ...bar(0, 'Sag because the capacitor empties', v.capacitance, '--mat'),
      ...bar(100, 'Spike because the connection has inductance', v.inductance, '--bad'),
    );
    bars.setAttribute('aria-label', `Sag from capacitance ${si(v.capacitance, 'V')}. Spike from inductance ${si(v.inductance, 'V')}.`);
    const ratio = v.inductance / v.capacitance;
    note.set(ratio > 1.05
      ? `The connection causes ${Number(ratio.toPrecision(2))} times more disturbance than the capacitor value. Here, placement matters more than the exact value. Put the capacitor close to the pin.`
      : ratio < 0.95
        ? 'Here, the capacitor empties too much. The capacitance is the larger problem. Use a larger capacitor, and keep the connection short.'
        : 'Here, the two effects are about equal. Use a short connection and enough capacitance.');
  }
  const spike = (key, spec) => bind(q, key, drawBars, spec).node;

  root.append(
    svg, out.node, msg.node, buttons(...modes, ...presets), controls(r.node, c.node, f.node, vs.node),
    h('h4', { style: 'margin-top:2rem;padding-top:1.4rem;border-top:1px solid var(--line)' }, 'Supply sag at a chip pin'),
    h('p', { style: 'margin-top:0.5rem' }, 'A chip takes a short current spike. A decoupling capacitor next to the chip supplies it. Two effects disturb the supply voltage. Inductance is the property of a conductor that opposes a fast change in current.'),
    bars, note.node,
    controls(
      spike('henry', { label: 'Connection inductance', min: 0.5e-9, max: 20e-9, step: 0.5e-9, format: (v) => si(v, 'H') }),
      spike('cap', { label: 'Decoupling capacitor', min: 1e-9, max: 1e-5, scale: 'log', format: (v) => si(v, 'F') }),
    ),
    h('details', { style: 'margin-top:1rem' },
      h('summary', {}, 'Current spike and formulas'),
      controls(
        spike('amps', { label: 'Spike current', min: 0.01, max: 0.5, step: 0.01, format: (v) => si(v, 'A') }),
        spike('duration', { label: 'Spike duration', min: 1e-9, max: 1e-6, scale: 'log', format: (v) => si(v, 's') }),
        spike('edge', { label: 'Edge time', min: 0.5e-9, max: 10e-9, step: 0.5e-9, format: (v) => si(v, 's') }),
      ),
      h('p', { class: 'small', style: 'margin-top:0.8rem' }, 'Sag = current × duration ÷ capacitance. Spike = inductance × current ÷ edge time. Edge time is the time the current takes to rise. The first formula assumes an ideal capacitor. The second is a simple estimate.')),
  );
  draw();
  drawBars();
}
