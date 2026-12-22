import { h, s, slider, readouts, message, button, controls, buttons, si } from './lib.js';

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];

/** Smallest E12 resistor value that is >= r. The small factor absorbs floating point error. */
export function nextE12(r) {
  if (!(r > 0)) return NaN;
  let decade = 10 ** (Math.floor(Math.log10(r)) - 1);
  for (;; decade *= 10) {
    const m = E12.find((m) => m * decade >= r * (1 - 1e-9));
    if (m) return Number((m * decade).toPrecision(3));
  }
}

/** Voltages in V, targetMa in mA. Results in ohm, A and W. */
export function ledCircuit(vs, vf, targetMa) {
  const vr = Number((vs - vf).toFixed(6));
  if (vr <= 0) return { conducts: false, vr: 0, rExact: NaN, rStd: NaN, current: 0, pResistor: 0, pLed: 0 };
  const rExact = vr / (targetMa / 1000);
  const rStd = nextE12(rExact);
  const current = vr / rStd;
  return { conducts: true, vr, rExact, rStd, current, pResistor: vr * vr / rStd, pLed: vf * current };
}

// The current loop is a rectangle, clockwise from the pin.
const L = 130, T = 100, R = 480, B = 300;
const LOOP = 2 * (R - L + B - T);
export function loopPoint(d) {
  d = ((d % LOOP) + LOOP) % LOOP;
  const w = R - L, v = B - T;
  if (d < w) return [L + d, T];
  if (d < w + v) return [R, T + d - w];
  if (d < 2 * w + v) return [R - (d - w - v), B];
  return [L, B - (d - 2 * w - v)];
}

const DOTS = 20;
const SPEED = 12; // drawing units per second for each mA

export default function mount(root) {
  const text = (x, y, str, attrs = {}) => s('text', { x, y, 'font-size': 25, fill: 'currentColor', ...attrs }, str);
  const wire = 'fill:none;stroke:var(--ink)';

  const dots = Array.from({ length: DOTS }, () => s('circle', { r: 6, style: 'fill:var(--mat)' }));
  const supply = text(24, 180, '', { 'font-weight': 700 });
  const pin = s('rect', { x: L - 13, y: T - 13, width: 26, height: 26, 'stroke-width': 3 });
  const pinText = text(L, 70, '', { 'text-anchor': 'middle' });
  const body = s('rect', { x: 235, y: T - 20, width: 130, height: 40, 'stroke-width': 3, style: 'fill:var(--pink);stroke:var(--ink)' });
  const rValue = text(300, 68, '', { 'text-anchor': 'middle', 'font-weight': 700 });
  const rVolts = text(300, 153, '', { 'text-anchor': 'middle' });
  const glow = s('circle', { cx: R, cy: 200, r: 60, style: 'fill:var(--yellow)' });
  const led = s('path', { d: `M${R - 28} 176H${R + 28}L${R} 224Z`, 'stroke-width': 3, 'stroke-linejoin': 'round' });
  const ledVolts = text(548, 220, '');
  const svg = s('svg', { viewBox: '8 40 612 310', role: 'img' },
    glow,
    s('path', { d: `M${L} ${T}H${R}V${B}H${L}Z`, 'stroke-width': 3, style: wire }),
    dots,
    s('rect', { x: 14, y: 140, width: 150, height: 120, rx: 6, 'stroke-width': 3, style: 'fill:var(--panel);stroke:var(--ink)' }),
    supply, text(24, 212, 'supply'), text(24, 243, 'or MCU pin', { 'font-size': 23 }),
    pin, pinText, body, rValue, rVolts, led,
    s('path', { d: `M${R - 28} 224H${R + 28}`, 'stroke-width': 4, style: wire }),
    text(548, 190, 'LED', { 'font-weight': 700 }), ledVolts,
    s('path', { d: `M300 ${B}V322M276 322H324M284 330H316M292 338H308`, 'stroke-width': 3, style: wire }),
    text(338, 338, 'ground, 0 V'));

  const vs = slider({ label: 'Supply voltage', min: 1.8, max: 12, step: 0.1, value: 3.3, format: (v) => `${v.toFixed(1)} V`, onchange: update });
  const vf = slider({ label: 'LED forward voltage', min: 1.6, max: 3.6, step: 0.1, value: 2, format: (v) => `${v.toFixed(1)} V`, onchange: update });
  const target = slider({ label: 'Target current', min: 1, max: 30, step: 0.5, value: 5, format: (v) => `${v.toFixed(1)} mA`, onchange: update });
  const preset = (label, v) => button(label, () => { vf.set(v); update(); });
  const limit = h('input', { type: 'number', min: 1, max: 1000, step: 1, value: 20, style: 'width:6rem;padding:0.35rem', oninput: update });
  const removed = h('input', { type: 'checkbox', onchange: update });
  const out = readouts(['Exact resistor', 'Standard resistor', 'Current', 'Heat in the resistor', 'Power in the LED']);
  const msg = message();

  root.append(svg, out.node, msg.node,
    controls(vs.node, vf.node, target.node),
    buttons(preset('Red 2.0 V', 2), preset('Green 2.2 V', 2.2), preset('Blue or white 3.0 V', 3)),
    h('p', { class: 'small soft', style: 'margin-top:0.4rem' }, 'The LED voltages are assumed round values. Read the LED datasheet.'),
    h('label', { style: 'display:block;margin-top:0.9rem' }, removed, ' Remove the resistor'),
    h('details', { style: 'margin-top:0.9rem' }, h('summary', {}, 'Pin current limit'),
      h('label', { class: 'w-control', style: 'margin-top:0.6rem' }, h('span', {}, 'Limit in mA (assumed, read your MCU datasheet)'), limit),
      h('p', { class: 'small soft', style: 'margin-top:0.5rem' }, 'An MCU is a microcontroller: a small computer on one chip. The standard resistor is the next higher value in the E12 series, a common set of 12 resistor values for each power of ten.')));

  let speed = 0;
  function update() {
    const c = ledCircuit(vs.value, vf.value, target.value);
    const ma = c.current * 1000;
    const max = Number(limit.value) > 0 ? Number(limit.value) : 20;
    const bare = removed.checked;
    const over = bare || ma > max * (1 + 1e-9);

    supply.textContent = `${vs.value.toFixed(1)} V`;
    pin.setAttribute('style', `stroke:var(--ink);fill:var(${over ? '--bad' : '--good'})`);
    pinText.textContent = bare ? '' : `${ma.toFixed(1)} mA`;
    body.toggleAttribute('hidden', bare);
    rValue.textContent = bare ? 'no resistor' : c.conducts ? si(c.rStd, 'Ω') : 'resistor';
    rVolts.textContent = bare ? '' : `takes ${c.vr.toFixed(1)} V`;
    ledVolts.textContent = bare ? '' : `${Math.min(vs.value, vf.value).toFixed(1)} V`;
    glow.setAttribute('opacity', bare ? 0 : Math.min(0.9, Math.sqrt(ma / 30)));
    led.setAttribute('style', `stroke:var(--ink);fill:var(${bare ? '--bad' : c.conducts ? '--yellow' : '--paper'})`);
    speed = bare ? 0 : ma * SPEED;
    for (const d of dots) d.toggleAttribute('hidden', speed === 0);

    out.node.hidden = bare;
    out.set('Exact resistor', c.conducts ? si(c.rExact, 'Ω') : '–');
    out.set('Standard resistor', c.conducts ? si(c.rStd, 'Ω') : '–');
    out.set('Current', `${ma.toFixed(1)} mA`);
    out.set('Heat in the resistor', `${(c.pResistor * 1000).toFixed(1)} mW`);
    out.set('Power in the LED', `${(c.pLed * 1000).toFixed(1)} mW`);

    const volts = `${c.vr.toFixed(1)} V`;
    let say, bad = true;
    if (bare) say = 'Current is limited only by the pin and the LED. Do not build this.';
    else if (!c.conducts) say = 'LED does not conduct: supply is below the LED voltage, or equal to it. No current flows.';
    else if (over) say = `${ma.toFixed(1)} mA is above the pin limit: use a transistor. A transistor is a switch that a small pin current or voltage controls.`;
    else if (c.vr < 0.5) say = `Only ${volts} is left for the resistor. A small change in the LED voltage or the supply then makes a large change in the current.`;
    else {
      bad = false;
      say = `The LED takes ${vf.value.toFixed(1)} V. The resistor takes the other ${volts}. ${volts} across ${si(c.rStd, 'Ω')} gives ${ma.toFixed(1)} mA.`;
    }
    if (!bare && c.pResistor > 0.125) {
      bad = true;
      say += ` The resistor changes ${(c.pResistor * 1000).toFixed(0)} mW into heat. Check its power rating. Many small resistors are rated for 250 mW or less.`;
    }
    if (!bare && vs.value > 3.6) say += ' A 3.3 V MCU pin cannot supply this voltage. Use a separate supply.';
    msg.set(say, bad);
    svg.setAttribute('aria-label', bare ? 'Circuit with no resistor between the supply and the LED.'
      : `Circuit loop: ${vs.value.toFixed(1)} V supply, resistor with ${volts}, LED, ground. Current ${ma.toFixed(1)} mA.`);
  }

  let offset = 0, last = 0, frame = 0;
  const place = () => dots.forEach((d, i) => {
    const [x, y] = loopPoint(offset + i * LOOP / DOTS);
    d.setAttribute('cx', x);
    d.setAttribute('cy', y);
  });
  const tick = (now) => {
    if (!svg.isConnected) { frame = 0; return; }
    if (speed && !still.matches) {
      offset = (offset + speed * Math.min(0.1, (now - last) / 1000)) % LOOP;
      place();
    }
    last = now;
    frame = requestAnimationFrame(tick);
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  new IntersectionObserver((entries) => {
    cancelAnimationFrame(frame);
    frame = 0;
    if (entries.at(-1).isIntersecting) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }).observe(svg);
  place();
  update();
}
