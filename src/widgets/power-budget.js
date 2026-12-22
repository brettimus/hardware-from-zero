import { h, s, slider, readouts, message, button, controls, si } from './lib.js';

// ---------- calculations (mA, mAh, seconds, hours) ----------
export function forward({ capacity, usable, active, tActive, period, sleep }) {
  const t = Math.min(tActive, period);
  const activeCharge = active * t;
  const sleepCharge = sleep * (period - t);
  const average = (activeCharge + sleepCharge) / period;
  const hours = average > 0 ? (capacity * usable) / average : Infinity;
  return { average, hours, days: hours / 24, weeks: hours / 168, activeShare: average > 0 ? activeCharge / (average * period) : 0 };
}
export const reverse = ({ capacity, usable, days }) => (capacity * usable) / (days * 24);
/** Sleep current at which sleep and active use the same charge. */
export const equalSleep = ({ active, tActive, period }) => (tActive < period ? (active * tActive) / (period - tActive) : Infinity);

export const PRESETS = {
  sensor: { label: 'Sensor example', mode: 'forward', capacity: 500, usable: 1, active: 100, tActive: 2, period: 600, sleep: 0.02 },
  board: { label: 'Dev board always on', mode: 'forward', capacity: 500, usable: 0.8, active: 80, tActive: 600, period: 600, sleep: 0 },
  ring: { label: 'Ring target', mode: 'reverse', capacity: 18, usable: 1, days: 6 },
  oura: { label: 'Oura Ring 5 cell', mode: 'reverse', capacity: 10.2, usable: 1, days: 6 },
};

// Shows mA from 0.05 mA, because the inputs use mA. Smaller currents use µA or nA.
export const amps = (mA) => (mA >= 0.05 && mA < 1000 ? `${Number(mA.toPrecision(3))} mA` : si(mA / 1000, 'A'));
const round = (v) => (v >= 100 ? Math.round(v).toLocaleString('en-US') : String(Number(v.toPrecision(3))));
const percent = (share) => (share > 0 && share < 0.001 ? '<0.1%' : share < 1 && share > 0.999 ? '>99.9%' : `${Number((share * 100).toFixed(1))}%`);
const duration = (sec) => (sec < 120 ? `${round(sec)} s` : sec < 7200 ? `${round(sec / 60)} min` : `${round(sec / 3600)} h`);

// ---------- drawing ----------
const text = (x, y, t, o = {}) => s('text', { x, y, 'text-anchor': o.anchor ?? 'start', 'font-size': o.size ?? 19, 'font-weight': o.bold ? 700 : 400, style: `fill:var(${o.fill ?? '--ink'})` }, t);
const line = (x1, y1, x2, y2, colour, o = {}) => s('line', { x1, y1, x2, y2, 'stroke-width': o.width ?? 1, 'stroke-dasharray': o.dash, style: `stroke:var(${colour})` });

const fieldStyle = 'width:100%;padding:0.35rem;background:var(--paper);border:1px solid var(--soft);border-radius:5px';
function number({ label, value, min, max, onchange }) {
  const input = h('input', { type: 'number', min, max, step: 'any', style: fieldStyle, inputmode: 'decimal' });
  const hint = h('small', { hidden: true, style: 'color:var(--bad)' }, `Not used. Enter ${min} to ${max}.`);
  const mark = (bad) => { hint.hidden = !bad; input.setAttribute('aria-invalid', String(bad)); };
  const api = {
    value,
    node: h('label', { class: 'w-control' }, h('span', {}, label), input, hint),
    set(v) { api.value = v; input.value = v; mark(false); },
  };
  input.addEventListener('input', () => {
    const v = input.valueAsNumber;
    const ok = v >= min && v <= max;
    mark(!ok);
    if (ok) { api.value = v; onchange(); }
  });
  api.set(value);
  return api;
}

export default function mount(root) {
  let mode = 'forward';
  const change = () => draw();
  const d = PRESETS.sensor;
  const f = {
    capacity: number({ label: 'Capacity (mAh)', value: d.capacity, min: 0.1, max: 100000, onchange: change }),
    active: number({ label: 'Active current (mA)', value: d.active, min: 0.001, max: 1000, onchange: change }),
    tActive: number({ label: 'Active time per cycle (s)', value: d.tActive, min: 0.001, max: 86400, onchange: change }),
    period: number({ label: 'Cycle period (s)', value: d.period, min: 0.01, max: 86400, onchange: change }),
    days: number({ label: 'Target life (days)', value: 6, min: 0.1, max: 10000, onchange: change }),
  };
  // The slider is logarithmic and cannot show 0. `zeroSleep` holds the value 0 of a preset.
  let zeroSleep = false;
  const sleep = slider({
    label: 'Sleep current', min: 0.001, max: 100, value: d.sleep, scale: 'log', format: (v) => (zeroSleep ? '0 A' : amps(v)),
    onchange: () => { if (zeroSleep) { zeroSleep = false; sleep.set(sleep.value); } draw(); },
  });
  const usable = slider({ label: 'Usable part of the capacity', min: 0.5, max: 1, step: 0.01, value: d.usable, format: (v) => `${Math.round(v * 100)}%`, onchange: change });

  const forwardFields = [sleep, f.active, f.tActive, f.period];
  const usableText = h('summary', {});
  const svg = s('svg', { role: 'img' });
  const outF = readouts(['Average current', 'Hours', 'Days', 'Weeks']);
  const outR = readouts(['Average current that you can use', 'Target life in hours']);
  const msg = message();
  const modeBtns = [['forward', 'Find the battery life'], ['reverse', 'Find the current limit']].map(([id, label]) => {
    const b = button(label, () => { mode = id; draw(); });
    b.dataset.mode = id;
    return b;
  });

  function load(p) {
    mode = p.mode;
    for (const k of Object.keys(f)) if (k in p) f[k].set(p[k]);
    usable.set(p.usable);
    if ('sleep' in p) { zeroSleep = p.sleep === 0; sleep.set(p.sleep || 0.001); }
    draw();
  }

  function drawForward(v) {
    const r = forward(v);
    const L = 82, R = 520, T = 34, B = 250;
    const always = v.tActive >= v.period;
    const Y = (mA) => B - ((Math.log10(Math.min(Math.max(mA, 0.001), 1000)) + 3) / 6) * (B - T);
    const g = [text(L, 18, 'Current in one cycle (log scale)', { size: 18, fill: '--soft' })];
    for (let e = -3; e <= 3; e++) {
      const y = Y(10 ** e);
      g.push(line(L, y, R, y, '--line'), text(L - 8, y + 6, amps(10 ** e), { anchor: 'end', size: 17, fill: '--soft' }));
    }
    const pulse = always ? R - L : Math.min(Math.max(((R - L) * v.tActive) / v.period, 3), R - L - 3);
    const ya = Y(v.active), ys = Y(v.sleep), yv = Y(r.average);
    g.push(s('rect', { x: L, y: ya, width: pulse, height: Math.max(B - ya, 2), style: 'fill:var(--pink-line)' }));
    if (!always) {
      if (v.sleep > 0) g.push(s('rect', { x: L + pulse, y: ys, width: R - L - pulse, height: Math.max(B - ys, 2), style: 'fill:var(--good)', 'fill-opacity': 0.35 }));
      g.push(line(L + pulse, ys, R, ys, '--good', { width: 3 }));
    }
    g.push(line(L, yv, R, yv, '--mat', { width: 3, dash: '8 6' }));
    // Labels go in the right margin. Push them apart when their levels are near each other.
    const labels = [{ y: ya, t: 'active', v: amps(v.active), c: '--ink' }];
    if (!always) labels.push({ y: yv, t: 'average', v: amps(r.average), c: '--mat' }, { y: ys, t: 'sleep', v: amps(v.sleep), c: '--good' });
    labels.sort((a, b) => a.y - b.y);
    const gap = 46;
    labels.forEach((l, i) => { l.at = Math.max(l.y, i ? labels[i - 1].at + gap : T + 8); });
    for (let i = labels.length - 1, max = B - 14; i >= 0; i--, max -= gap) labels[i].at = Math.min(labels[i].at, max);
    for (const l of labels) {
      g.push(s('path', { d: `M${R + 2} ${l.y}L${R + 20} ${l.at}`, fill: 'none', 'stroke-width': 1.5, style: `stroke:var(${l.c})` }),
        text(R + 25, l.at - 2, l.t, { size: 18, fill: l.c }), text(R + 25, l.at + 19, l.v, { size: 19, bold: true, fill: l.c }));
    }
    g.push(line(L, B, R, B, '--ink', { width: 2 }), text(L, B + 23, '0 s', { size: 17, fill: '--soft' }),
      text(R, B + 23, duration(v.period), { anchor: 'end', size: 17, fill: '--soft' }));

    const by = 332, W = 632, split = W * r.activeShare;
    g.push(text(4, 304, 'Charge used by each part', { size: 18, fill: '--soft' }),
      s('rect', { x: 4, y: by, width: W, height: 34, style: 'fill:var(--good)', 'fill-opacity': 0.45 }),
      s('rect', { x: 4, y: by, width: split, height: 34, style: 'fill:var(--pink-line)' }),
      text(4, by - 6, `active ${percent(r.activeShare)}`, { bold: true }),
      text(4 + W, by - 6, `sleep ${percent(1 - r.activeShare)}`, { anchor: 'end', bold: true, fill: '--good' }));
    svg.setAttribute('viewBox', '0 0 640 370');
    svg.setAttribute('aria-label', `One cycle: ${amps(v.active)} for ${duration(Math.min(v.tActive, v.period))} of ${duration(v.period)}, average ${amps(r.average)}. Active uses ${percent(r.activeShare)} of the charge.`);
    svg.replaceChildren(...g);

    outF.set('Average current', amps(r.average));
    outF.set('Hours', round(r.hours));
    outF.set('Days', round(r.days));
    outF.set('Weeks', round(r.weeks));
    const isDefault = Object.keys(v).every((k) => Math.abs(v[k] - PRESETS.sensor[k]) < 1e-9);
    const lead = isDefault ? 'Invented example, before losses. ' : '';
    const eq = equalSleep(v);
    if (v.tActive > v.period) msg.set('The active time is longer than the cycle. The calculation uses the full cycle as active time.', true);
    else if (always) msg.set(`The device never sleeps, so the average is the active current. The battery lasts about ${round(r.hours)} hours.`);
    else if (v.sleep >= v.active) msg.set('The sleep current is not lower than the active current. Sleep does not save charge here.', true);
    else if (r.activeShare >= 0.5) msg.set(`${lead}The active part uses ${percent(r.activeShare)} of the charge. Make it shorter or less frequent first. Above ${amps(eq)}, the sleep current would use more than half.`);
    else msg.set(`${lead}Sleep uses ${percent(1 - r.activeShare)} of the charge. The sleep current controls the battery life here, so decrease it first.`);
  }

  function drawReverse(v) {
    const need = reverse(v), hours = v.days * 24, charge = v.capacity * v.usable;
    const L = 82, R = 620, T = 34, B = 270;
    // Two decades on each side of the result, on whole powers of ten.
    const cx = Math.round(Math.log10(need)), cy = Math.round(Math.log10(v.days));
    const X = (mA) => L + ((Math.log10(mA) - cx + 2) / 4) * (R - L);
    const Y = (days) => B - ((Math.log10(days) - cy + 2) / 4) * (B - T);
    const dayText = (n) => (n >= 10000 ? `${n / 1000}k d` : n >= 1 ? `${n.toLocaleString('en-US')} d` : `${Number((n * 24).toPrecision(2))} h`);
    const g = [text(L, 18, 'Battery life for each average current (log scales)', { size: 18, fill: '--soft' })];
    for (let i = -2; i <= 2; i++) {
      const x = X(10 ** (cx + i)), y = Y(10 ** (cy + i));
      g.push(line(L, y, R, y, '--line'), line(x, T, x, B, '--line'),
        text(L - 8, y + 6, dayText(10 ** (cy + i)), { anchor: 'end', size: 17, fill: '--soft' }),
        text(x, B + 23, amps(10 ** (cx + i)), { anchor: i === 2 ? 'end' : 'middle', size: 17, fill: '--soft' }));
    }
    const life = (mA) => charge / mA / 24;
    const lo = Math.max(10 ** (cx - 2), charge / 24 / 10 ** (cy + 2)), hi = Math.min(10 ** (cx + 2), charge / 24 / 10 ** (cy - 2));
    const px = X(need), py = Y(v.days);
    const label = `${amps(need)} for ${round(v.days)} days`;
    g.push(line(X(lo), Y(life(lo)), X(hi), Y(life(hi)), '--ink', { width: 3 }),
      line(L, py, px, py, '--mat', { width: 2, dash: '6 5' }), line(px, py, px, B, '--mat', { width: 2, dash: '6 5' }),
      s('circle', { cx: px, cy: py, r: 8, style: 'fill:var(--mat)' }),
      s('rect', { x: px + 12, y: py - 42, width: label.length * 10 + 12, height: 28, rx: 4, style: 'fill:var(--paper)' }),
      text(px + 18, py - 21, label, { bold: true, fill: '--mat' }));
    svg.setAttribute('viewBox', '0 0 640 300');
    svg.setAttribute('aria-label', `A ${v.capacity} mAh cell must supply no more than ${amps(need)} on average to last ${v.days} days.`);
    svg.replaceChildren(...g);
    outR.set('Average current that you can use', amps(need));
    outR.set('Target life in hours', round(hours));
    const perDay = (need / 10) * 86400;
    msg.set(need >= 10 ? `The average must stay at or below ${amps(need)}. This is the limit for all parts together, active and asleep.`
      : `The average must stay at or below ${amps(need)}. For example, a 10 mA load can run for only ${duration(perDay)} per day, and then nothing is left for sleep.`);
  }

  function draw() {
    const fwd = mode === 'forward';
    for (const b of modeBtns) { b.setAttribute('aria-pressed', String(b.dataset.mode === mode)); b.classList.toggle('main', b.dataset.mode === mode); }
    for (const x of forwardFields) x.node.hidden = !fwd;
    outF.node.hidden = !fwd;
    f.days.node.hidden = outR.node.hidden = fwd;
    usableText.textContent = `Usable part of the capacity: ${Math.round(usable.value * 100)}%`;
    const base = { capacity: f.capacity.value, usable: usable.value };
    if (fwd) drawForward({ ...base, active: f.active.value, tActive: f.tActive.value, period: f.period.value, sleep: zeroSleep ? 0 : sleep.value });
    else drawReverse({ ...base, days: f.days.value });
  }

  root.append(
    h('div', { class: 'w-btns', style: 'margin-top:0', role: 'group', 'aria-label': 'Mode' }, modeBtns),
    h('div', { style: 'margin-top:1rem' }, svg), outF.node, outR.node, msg.node,
    controls(...forwardFields.map((x) => x.node), f.days.node, f.capacity.node),
    h('details', { class: 'small', style: 'margin-top:1rem' }, usableText, h('div', { style: 'max-width:20rem;margin-top:0.5rem' }, usable.node)),
    h('p', { class: 'small soft', style: 'margin-top:1rem' }, 'Presets'),
    h('div', { class: 'w-btns', style: 'margin-top:0.3rem' }, Object.values(PRESETS).map((p) => button(p.label, () => load(p)))),
    h('p', { class: 'small soft', style: 'margin-top:1rem' }, 'Real cells lose capacity with temperature, load and age. Measure the current of your own device.'),
  );
  draw();
}
