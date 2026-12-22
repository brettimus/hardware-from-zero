import { h, s, slider, select, readouts, message, button, controls, buttons } from './lib.js';

const EPS = 1e-9;

/** All values in mm. w = part width, tp = part tolerance, c = clearance per side, th = pocket tolerance. */
export function fit({ w, tp, c, th, limit }) {
  const min = 2 * c - th - tp;
  const max = 2 * c + th + tp;
  return {
    pocket: w + 2 * c, nominal: 2 * c, min, max,
    cMin: (th + tp) / 2,
    interferes: min < -EPS,
    loose: max > limit + EPS,
    // The range is 2 (th + tp) wide. If that is more than the limit, no clearance satisfies both ends.
    impossible: 2 * (th + tp) > limit + EPS,
  };
}

/** Uniform random sizes inside both tolerance ranges. */
export function samplePrints({ w, tp, c, th, limit }, n = 20, random = Math.random) {
  const prints = Array.from({ length: n }, () => {
    const part = w + tp * (2 * random() - 1);
    const pocket = w + 2 * c + th * (2 * random() - 1);
    return { part, pocket, gap: pocket - part };
  });
  return {
    prints,
    interfere: prints.filter((p) => p.gap < -EPS).length,
    loose: prints.filter((p) => p.gap > limit + EPS).length,
  };
}

export const processes = [
  ['fdm', 'FDM service, ±0.30 mm', 0.3],
  ['sla', 'Resin SLA service, ±0.20 mm', 0.2],
  ['sls', 'SLS or MJF nylon, ±0.30 mm', 0.3],
  ['tuned', 'Tuned desktop FDM, ±0.10 mm (unverified)', 0.1],
  ['custom', 'Custom', null],
];

export default function mount(root) {
  const text = (x, y, str, attrs = {}) => s('text', { x, y, 'font-size': 21, fill: 'currentColor', ...attrs }, str);
  const mm = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
  const svg = s('svg', { viewBox: '0 0 640 560', role: 'img' });

  const field = (label, value, min, max, step) => {
    const input = h('input', { type: 'number', min, max, step, value, style: 'width:6rem;padding:0.35rem', oninput: change });
    return {
      node: h('label', { class: 'w-control' }, h('span', {}, label), input),
      get value() {
        const v = input.valueAsNumber;
        return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : value;
      },
    };
  };
  const c = slider({ label: 'Designed clearance per side', min: 0, max: 1, step: 0.05, value: 0.25, format: (v) => `${v.toFixed(2)} mm`, onchange: change });
  const process = select({ label: 'Process for the pocket', options: processes, value: 'fdm', onchange: change });
  const custom = field('Custom pocket tolerance, ± mm', 0.2, 0, 0.5, 0.01);
  const w = field('Part width, mm (example value: measure your part)', 25, 5, 100, 0.1);
  const tp = field('Part tolerance, ± mm (assumed)', 0.1, 0, 0.5, 0.01);
  const limit = field('Rattle limit: largest total gap, mm (your choice)', 0.6, 0.05, 2, 0.05);
  const out = readouts(['Smallest total gap', 'Largest total gap', 'Smallest clearance per side that always goes in']);
  const msg = message();
  let sample = null;

  root.append(svg,
    h('p', { class: 'small soft', style: 'margin-top:0.6rem' }, 'Top view of the part in the pocket. The shaded bands show where each edge can be. The outlined bar on the number line shows the possible total gap: the left gap plus the right gap, in mm.'),
    out.node, msg.node,
    controls(c.node, process.node, custom.node),
    buttons(button('Sample 20 prints', () => { sample = samplePrints(state()); update(); }, true)),
    h('details', { style: 'margin-top:0.9rem' }, h('summary', {}, 'Part size and rattle limit'), controls(w.node, tp.node, limit.node)),
    h('p', { class: 'small soft', style: 'margin-top:0.9rem' },
      'The FDM, SLA and nylon service tolerances come from the ',
      h('a', { href: 'https://jlc3dp.com/help/article/3D-Printing-Design-Guideline' }, 'JLC3DP design guideline'),
      ', for parts under 100 mm. Holes tend to print undersize. Recommended assembly clearance in the same guideline: 0.5 mm for FDM, 0.2 mm for SLA. Check in the guideline if this value is per side or in total. The desktop FDM value is unverified: print a test coupon and use your own result.'));

  function state() {
    const th = processes.find(([id]) => id === process.value)[2] ?? custom.value;
    return { w: w.value, tp: tp.value, c: c.value, th, limit: limit.value };
  }
  function change() { sample = null; update(); }

  function draw(p, f) {
    // Top view. The part has a fixed drawn size. Gaps and tolerances use 100 units per mm.
    const G = 100, HW = 125, HH = 50, CX = 320, CY = 222;
    const rect = (d, attrs) => s('rect', { x: CX - HW - d, y: CY - HH - d, width: 2 * (HW + d), height: 2 * (HH + d), ...attrs });
    const frame = (a, b, style) => { // area between two rectangles
      const box = (d) => `M${CX - HW - d} ${CY - HH - d}h${2 * (HW + d)}v${2 * (HH + d)}h${-2 * (HW + d)}z`;
      return s('path', { d: box(a) + box(b), 'fill-rule': 'evenodd', style });
    };
    const c0 = p.c * G, dh = p.th / 2 * G, dp = p.tp / 2 * G;

    // Number line of the total gap.
    const lo = Math.min(-0.5, Math.floor((f.min - 0.35) * 2) / 2);
    const hi = Math.max(1.5, Math.ceil(Math.max(f.max + 0.35, p.limit + 0.8) * 2) / 2);
    const x = (v) => 40 + (v - lo) / (hi - lo) * 560;
    const Y = 458, H = 40;
    const zone = (a, b, color, opacity) => s('rect', { x: x(a), y: Y, width: x(b) - x(a), height: H, opacity, style: `fill:var(${color})` });
    const mid = Math.min(490, Math.max(150, x(f.nominal)));
    const ticks = [];
    for (let t = Math.round(lo * 2); t <= Math.round(hi * 2); t++) {
      ticks.push(s('path', { d: `M${x(t / 2)} ${Y + H}v7`, 'stroke-width': 2, style: 'stroke:var(--ink)' }),
        text(x(t / 2), Y + H + 26, String(t / 2).replace('-', '−'), { 'text-anchor': 'middle', 'font-size': 18 }));
    }
    const status = f.interferes ? '--bad' : f.loose ? '--yellow' : '--good';

    svg.replaceChildren(
      text(30, 26, `Pocket ${f.pocket.toFixed(2)} ±${p.th.toFixed(2)} mm`, { 'font-weight': 700 }),
      text(610, 26, `gap drawn ${Number((G * p.w / (2 * HW)).toFixed(1))}× larger`, { 'text-anchor': 'end' }),
      s('rect', { x: 30, y: 38, width: 580, height: 368, rx: 8, 'stroke-width': 3, style: 'fill:var(--panel);stroke:var(--ink)' }),
      rect(c0, { 'stroke-width': 3, style: 'fill:var(--paper);stroke:var(--ink)' }),
      rect(0, { 'stroke-width': 3, style: 'fill:var(--pink);stroke:var(--ink)' }),
      ...(sample
        ? sample.prints.flatMap((q) => [
          rect((q.pocket - p.w) / 2 * G, { 'stroke-width': 1, style: 'fill:none;stroke:var(--ink)' }),
          rect((q.part - p.w) / 2 * G, { 'stroke-width': 1, style: 'fill:none;stroke:var(--mat)' }),
        ])
        : [
          frame(c0 + dh, c0 - dh, 'fill:var(--soft);opacity:0.35'),
          frame(dp, -dp, 'fill:var(--mat);opacity:0.35'),
          f.interferes ? frame(dp, Math.max(-dp, c0 - dh), 'fill:var(--bad)') : '',
        ]),
      text(CX, CY - 6, 'Part', { 'text-anchor': 'middle', 'font-weight': 700 }),
      text(CX, CY + 22, `${p.w.toFixed(2)} ±${p.tp.toFixed(2)} mm`, { 'text-anchor': 'middle' }),

      text(x(0) - 6, 448, 'jams', { 'text-anchor': 'end' }),
      text(x(p.limit) + 6, 448, 'loose'),
      zone(lo, 0, '--bad', 0.3), zone(0, p.limit, '--good', 0.2), zone(p.limit, hi, '--yellow', 0.45),
      s('path', { d: `M40 ${Y + H}H600`, 'stroke-width': 3, style: 'stroke:var(--ink)' }),
      s('path', { d: `M${x(0)} ${Y - 8}V${Y + H}`, 'stroke-width': 4, style: 'stroke:var(--ink)' }),
      s('path', { d: `M${x(p.limit)} ${Y - 8}V${Y + H}`, 'stroke-width': 2, 'stroke-dasharray': '5 4', style: 'stroke:var(--ink)' }),
      s('rect', { x: x(f.min), y: Y + 11, width: Math.max(3, x(f.max) - x(f.min)), height: 18, 'stroke-width': 2.5, style: `fill:var(${status});stroke:var(--ink)` }),
      ...(sample ? sample.prints.map((q) => s('circle', { cx: x(q.gap), cy: Y + 20, r: 5, 'stroke-width': 1.5, style: 'fill:var(--paper);stroke:var(--ink)' })) : []),
      ...ticks,
      text(mid - 10, 548, `smallest ${mm(f.min).replace('-', '−')}`, { 'text-anchor': 'end', 'font-weight': 700 }),
      text(mid + 10, 548, `largest ${mm(f.max)} mm`, { 'font-weight': 700 }),
    );
    svg.setAttribute('aria-label', `Part in a pocket, top view. The total gap can be from ${mm(f.min)} to ${mm(f.max)} mm. The rattle limit is ${mm(p.limit)} mm.`);
  }

  function update() {
    custom.node.hidden = process.value !== 'custom';
    const p = state();
    const f = fit(p);
    draw(p, f);
    out.set('Smallest total gap', `${mm(f.min)} mm`);
    out.set('Largest total gap', `${mm(f.max)} mm`);
    out.set('Smallest clearance per side that always goes in', `${f.cMin.toFixed(3).replace(/0$/, '')} mm`);

    const say = [];
    if (f.interferes) say.push('The part and the pocket can interfere: the part may not go in.');
    if (f.loose) say.push(`The part can be loose: the gap can be more than ${mm(p.limit)} mm.`);
    if (!f.interferes && !f.loose) say.push('The part always goes in, and the gap stays below or at the rattle limit.');
    if (f.impossible) say.push('No clearance prevents both problems: this process cannot give this fit. Change the design. For example, add a compliant rib (a thin rib that bends) or a screw.');
    if (sample) say.push(`Sample of 20: ${sample.interfere} interfere, ${sample.loose} are above the rattle limit. A small sample can miss the worst cases.`);
    msg.set(say.join(' '), f.interferes || f.loose);
  }
  update();
}
