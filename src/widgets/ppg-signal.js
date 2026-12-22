import { h, s, slider, select, readouts, message, controls, buttons, button } from './lib.js';

const TAU = 2 * Math.PI;
export const WINDOW = 10; // seconds shown
export const WARMUP = 120; // seconds simulated before the window, so that the filters settle
export const EST = 8; // seconds used by the heart-rate estimator
const PEAK = 0.7; // part of the largest match that counts as a peak
export const DEFAULTS = { hr: 66, led: 1, motion: 0, fm: 1.8, sigma: 0.1, fs: 50, band: true, sub: false, seed: 1 };
export const PRESETS = {
  'At rest': {},
  Typing: { motion: 3, fm: 2.5 },
  'Walking, motion near the pulse rate': { motion: 5, fm: 1.2 },
  'Weak LED': { led: 0.2, sigma: 0.5 },
};

/** Seeded Gaussian generator (mulberry32 and Box-Muller), so that the picture is stable. */
export function gaussian(seed) {
  const uniform = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(TAU * uniform());
}

/** Second-order high-pass or low-pass biquad, standard cookbook coefficients. */
export function biquad(x, type, f, fs, q = 0.707) {
  const w = (TAU * f) / fs;
  const c = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b1 = (type === 'high' ? -(1 + c) : 1 - c) / a0;
  const b0 = Math.abs(b1) / 2;
  const a1 = (-2 * c) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x.map((v) => {
    const y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    return y;
  });
}
export const bandPass = (x, fs) => biquad(biquad(x, 'high', 0.7, fs), 'low', 3.5, fs);

/**
 * Two-tap LMS canceller: e(n) = x(n) - w . [a(n), a(n - delay)]. The delay is 0.1 s.
 * With a one-sample delay the two taps are almost equal, and the weights converge too slowly.
 */
export function cancel(x, a, mu, delay) {
  let w0 = 0, w1 = 0;
  return x.map((v, i) => {
    const prev = a[i - delay] ?? 0;
    const e = v - w0 * a[i] - w1 * prev;
    w0 += mu * e * a[i];
    w1 += mu * e * prev;
    return e;
  });
}

/** Autocorrelation estimate in bpm, 40 to 180. Interpolates between samples around the best lag. */
export function estimateHr(y, fs) {
  const last = y.slice(-Math.round(EST * fs));
  const mean = last.reduce((sum, v) => sum + v, 0) / last.length;
  const d = last.map((v) => v - mean);
  const ac = (lag) => {
    let sum = 0;
    for (let i = lag; i < d.length; i++) sum += d[i] * d[i - lag];
    return sum;
  };
  // Two beats match as well as one beat. So take the shortest delay whose peak is near the largest.
  const from = Math.floor((60 / 180) * fs);
  const to = Math.floor((60 / 40) * fs);
  const values = Array.from({ length: to + 2 }, (_, l) => (l >= from - 1 ? ac(l) : -Infinity));
  const max = Math.max(...values.slice(from, to + 1));
  let lag = from;
  while (lag < to && !(values[lag] >= PEAK * max && values[lag] >= values[lag - 1] && values[lag] >= values[lag + 1])) lag++;
  if (values[lag] < PEAK * max) lag = values.indexOf(max, from);
  const best = values[lag];
  const before = values[lag - 1];
  const after = values[lag + 1];
  const curve = before - 2 * best + after;
  const shift = curve < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (before - after)) / curve)) : 0;
  return Math.max(40, Math.min(180, (60 * fs) / (lag + shift)));
}

export function simulate(options = {}) {
  const { hr, led, motion, fm, sigma, fs, band, sub, seed } = { ...DEFAULTS, ...options };
  const n = (WARMUP + WINDOW) * fs;
  const noise = gaussian(seed);
  const refNoise = gaussian(seed + 7919);
  const fh = hr / 60;
  const pulse = [], raw = [], ref = [];
  for (let i = 0; i < n; i++) {
    const t = i / fs - WARMUP;
    const p = led * (Math.sin(TAU * fh * t) + 0.4 * Math.sin(2 * TAU * fh * t + 0.6));
    const m = Math.sin(TAU * fm * t) + 0.3 * Math.sin(2 * TAU * fm * t);
    pulse.push(p);
    raw.push(p + motion * m + 2 * Math.sin(TAU * 0.1 * t) + sigma * noise());
    ref.push((motion > 0 ? m : 0) + 0.05 * refNoise());
  }
  const filter = (x) => (band ? bandPass(x, fs) : x);
  const filtered = filter(raw);
  // The reference goes through the same filter, so that its phase matches the signal.
  // Step size 0.01 at 50 Hz. It scales with the sample rate, so the learning time stays the same.
  const cleaned = sub ? cancel(filtered, filter(ref), 0.5 / fs, Math.round(fs / 10)) : null;
  const view = (x) => x.slice(-WINDOW * fs);
  const est = estimateHr(cleaned ?? filtered, fs);
  return { raw: view(raw), pulse: view(pulse), filtered: view(filtered), filteredPulse: view(filter(pulse)), cleaned: cleaned && view(cleaned), est, error: est - hr };
}

export function explain(o, r) {
  const wrong = Math.abs(r.error) > 5;
  const beat = Math.abs(o.fm - o.hr / 60);
  if (!o.band && wrong) return `The band-pass is off. The slow drift${o.motion && !o.sub ? ' and the motion stay' : ' stays'} in the signal, and the estimate is wrong.`;
  if (wrong && o.fs === 10 && o.hr > 160 && !o.motion) return 'At 10 Hz there are fewer than 4 samples for each beat. This is too few for a good estimate. Increase the sample rate.';
  if (o.motion > 0 && o.sub && beat < 0.05) return 'The motion is almost at the pulse rate. The canceller cannot separate them, so it can remove part of the pulse too. Do not trust this estimate.';
  if (o.motion > 0 && wrong) {
    const inBand = o.fm >= 0.7 && o.fm <= 3.5;
    if (o.sub) return 'The estimate is still wrong. The remaining motion and noise are too large for the pulse.';
    return inBand
      ? `The motion is at ${o.fm.toFixed(1)} Hz. This is inside the 0.7 to 3.5 Hz pass band, so the filter keeps it. The estimate is wrong. Turn on the accelerometer reference.`
      : `The motion is at ${o.fm.toFixed(1)} Hz, outside the pass band. The filter makes it smaller, but it is still too large. The estimate is wrong.`;
  }
  if (wrong) return 'The noise is too large for the pulse. The estimate is wrong. More LED drive helps, but it costs battery power.';
  if (o.motion > 0 && o.sub) return 'The accelerometer measures the same motion. The canceller subtracts that motion, and the pulse remains. The estimate is within 5 bpm.';
  if (o.motion > 0) return 'There is motion, but the estimate is within 5 bpm in this case. Increase the motion amplitude to see it fail.';
  if (!o.band) return 'The band-pass is off. The slow drift stays in the signal and makes the estimate less accurate, but it is within 5 bpm in this case.';
  if (o.led < 0.5) return 'The pulse is weak. The estimate is within 5 bpm this time. Press "New noise" several times: the result changes with the noise.';
  return 'There is no motion. The filter removes the slow drift, and the time between beats is clear. The estimate is within 5 bpm.';
}

export default function mount(root) {
  const o = { ...DEFAULTS };
  const bind = (key, spec) => slider({ ...spec, value: o[key], onchange: (v) => { o[key] = v; draw(); } });
  const inputs = {
    hr: bind('hr', { label: 'True heart rate', min: 40, max: 180, format: (v) => `${v} bpm` }),
    led: bind('led', { label: 'LED drive', min: 0.2, max: 3, step: 0.1, format: (v) => v.toFixed(1) }),
    motion: bind('motion', { label: 'Motion amplitude', min: 0, max: 10, step: 0.5, format: (v) => v.toFixed(1) }),
    fm: bind('fm', { label: 'Motion frequency', min: 0.3, max: 4, step: 0.1, format: (v) => `${v.toFixed(1)} Hz` }),
    sigma: bind('sigma', { label: 'Random noise', min: 0, max: 1, step: 0.05, format: (v) => v.toFixed(2) }),
  };
  const rate = select({ label: 'Sample rate', value: '50', options: [10, 25, 50, 100].map((v) => [String(v), `${v} Hz`]), onchange: (v) => { o.fs = Number(v); draw(); } });
  const check = (key, label) => {
    const input = h('input', { type: 'checkbox', checked: o[key], onchange: () => { o[key] = input.checked; draw(); } });
    return h('label', { style: 'display:flex;gap:0.5rem;align-items:baseline;font-size:0.95rem' }, input, label);
  };
  const svg = s('svg', { viewBox: '0 0 640 548', role: 'img' });
  const out = readouts(['true heart rate', 'estimated heart rate', 'error', 'signal-to-motion ratio', 'relative LED power']);
  const errorCell = out.node.children[2].querySelector('strong');
  const msg = message();

  const text = (x, y, label, attrs = {}) => s('text', { x, y, 'font-size': 20, fill: 'currentColor', ...attrs }, label);
  function trace(top, title, y, pulse) {
    if (!y) return [
      text(4, top + 18, title, { 'font-weight': 700 }),
      s('rect', { x: 4, y: top + 28, width: 632, height: 128, style: 'fill:var(--panel)' }),
      text(320, top + 98, 'Switched off', { 'text-anchor': 'middle', style: 'fill:var(--soft)' }),
    ];
    const max = Math.max(0.5, ...y.map(Math.abs), ...pulse.map(Math.abs));
    const path = (d) => d.map((v, i) => `${i ? 'L' : 'M'}${(4 + (i / d.length) * 632).toFixed(1)} ${(top + 92 - (v / max) * 60).toFixed(1)}`).join('');
    return [
      text(4, top + 18, title, { 'font-weight': 700 }),
      text(636, top + 18, `scale ±${max.toPrecision(2)}`, { 'text-anchor': 'end', style: 'fill:var(--soft)' }),
      s('rect', { x: 4, y: top + 28, width: 632, height: 128, style: 'fill:var(--panel)' }),
      s('path', { d: path(pulse), style: 'fill:none;stroke:var(--pink-line);stroke-width:5;stroke-linejoin:round' }),
      s('path', { d: path(y), style: 'fill:none;stroke:var(--mat);stroke-width:2;stroke-linejoin:round' }),
    ];
  }

  function draw() {
    const r = simulate(o);
    const bad = Math.abs(r.error) > 5;
    svg.replaceChildren(
      ...trace(0, 'Raw sensor signal', r.raw, r.pulse),
      ...trace(172, 'After the band-pass', o.band ? r.filtered : null, r.filteredPulse),
      ...trace(344, 'After reference subtraction', r.cleaned, r.filteredPulse),
      ...[0, 2, 4, 6, 8, 10].map((t) => text(4 + t * 63.2, 526, t === 10 ? '10 s' : t, { 'text-anchor': t === 0 ? 'start' : t === 10 ? 'end' : 'middle', style: 'fill:var(--soft)' })),
    );
    svg.setAttribute('aria-label', `Signal traces over 10 seconds. True heart rate ${o.hr} bpm, estimate ${r.est.toFixed(0)} bpm.`);
    out.set('true heart rate', `${o.hr} bpm`);
    out.set('estimated heart rate', `${r.est.toFixed(0)} bpm`);
    out.set('error', `${r.error.toFixed(1).replace('-', '−')} bpm`);
    out.set('signal-to-motion ratio', o.motion ? (o.led / o.motion).toFixed(2) : 'no motion');
    out.set('relative LED power', o.led.toFixed(1));
    errorCell.style.color = bad ? 'var(--bad)' : '';
    msg.set(explain(o, r), bad);
  }

  const presets = Object.entries(PRESETS).map(([name, p]) => button(name, () => {
    for (const key of Object.keys(inputs)) { o[key] = p[key] ?? DEFAULTS[key]; inputs[key].set(o[key]); }
    draw();
  }));
  const key = (color, label) => h('span', { style: 'display:inline-flex;align-items:center;gap:0.4rem;margin-right:1.2rem' }, h('span', { style: `width:1.4rem;height:4px;background:var(${color})` }), label);

  root.append(
    h('p', { style: 'font-weight:650;margin-bottom:0.8rem' }, 'Synthetic signal for teaching. Not a physiological model and not a medical tool.'),
    svg,
    h('p', { class: 'small', style: 'margin-top:0.4rem' }, key('--mat', 'signal'), key('--pink-line', 'true pulse alone, same scale')),
    out.node,
    msg.node,
    buttons(...presets, button('New noise', () => { o.seed += 1; draw(); })),
    h('div', { style: 'display:grid;gap:0.4rem;margin-top:1rem' }, check('band', 'Band-pass 0.7 to 3.5 Hz: keep only the usual heart-rate range'), check('sub', 'Subtract accelerometer reference: remove what the motion sensor measures')),
    controls(inputs.motion.node, inputs.fm.node, inputs.led.node, inputs.hr.node),
    h('details', { style: 'margin-top:1rem' },
      h('summary', {}, 'Noise, sample rate and method'),
      controls(inputs.sigma.node, rate.node),
      h('p', { class: 'small', style: 'margin-top:0.8rem' }, 'The estimator compares the last 8 seconds with a delayed copy of itself. This is called autocorrelation. The delay with the best match is the time for one beat.'),
      h('p', { class: 'small', style: 'margin-top:0.5rem' }, 'The canceller is an adaptive filter (LMS, least mean squares). It learns how much of the motion reference to subtract. The model runs for 2 minutes before this window, so that the canceller has time to learn. Here the motion noise is an exact scaled copy of the measured motion. Real motion noise is less regular, so real cancellation is less complete.')),
  );
  draw();
}
