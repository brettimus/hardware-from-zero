/** Chart of one joint: temperatures over time, with the iron contact and the solder feed below. */
import './panels.css';
import type { TraceSample } from '../contract';
import { s } from '../../widgets/lib.js';

const W = 380;
const LEFT = 56;
const RIGHT = 62;
const TOP = 26;
const PLOT_H = 150;
const PLOT_W = W - LEFT - RIGHT;
const ROW = 20;
let uid = 0;

export interface TraceStats {
  peakPad: number; peakLead: number; peakTip: number;
  contactS: number; feedJointS: number; feedTipS: number;
  /** Time during which the pad and the lead were both above the melting temperature. */
  bothMoltenS: number;
}

export function traceStats(samples: TraceSample[], liquidusC: number): TraceStats {
  const st: TraceStats = { peakPad: 0, peakLead: 0, peakTip: 0, contactS: 0, feedJointS: 0, feedTipS: 0, bothMoltenS: 0 };
  samples.forEach((a, i) => {
    st.peakPad = Math.max(st.peakPad, a.padC);
    st.peakLead = Math.max(st.peakLead, a.leadC);
    st.peakTip = Math.max(st.peakTip, a.tipC);
    const dt = i + 1 < samples.length ? samples[i + 1].t - a.t : 0;
    if (a.contact) st.contactS += dt;
    if (a.feed === 1) st.feedJointS += dt;
    if (a.feed === 2) st.feedTipS += dt;
    if (a.padC >= liquidusC && a.leadC >= liquidusC) st.bothMoltenS += dt;
  });
  return st;
}

/** Keep the time from just before the first contact, or a feed shortly before it, until the joint has cooled. */
function crop(samples: TraceSample[], liquidusC: number): TraceSample[] {
  const first = samples.findIndex((a) => a.contact);
  if (first < 0) return samples;
  let last = samples.length - 1;
  while (last > first && !samples[last].contact) last--;
  const tEnd = samples[last].t;
  let end = last;
  while (end < samples.length - 1 && (Math.max(samples[end].padC, samples[end].leadC) > liquidusC - 50 || samples[end].t < tEnd + 2)) end++;
  const fed = samples.findIndex((a) => a.feed !== 0 && a.t > samples[first].t - 3);
  const t0 = samples[fed >= 0 && fed < first ? fed : first].t - 0.2;
  let start = first;
  while (start > 0 && samples[start - 1].t >= t0) start--;
  return samples.slice(start, end + 1);
}

/** Intervals [from, to] in which test is true. */
function spans(samples: TraceSample[], test: (a: TraceSample) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let from: number | null = null;
  for (const a of samples) {
    if (test(a)) from ??= a.t;
    else if (from !== null) { out.push([from, a.t]); from = null; }
  }
  if (from !== null) out.push([from, samples[samples.length - 1].t]);
  return out;
}

const sec = (v: number): string => `${v.toFixed(1)} s`;

/**
 * `peak`: the highest temperatures that the report names. The record has samples only, so its peak can be a little lower.
 * The chart then says the same number as the report.
 */
export function traceChart(all: TraceSample[], liquidusC: number, peak?: { padC: number; leadC: number }): SVGSVGElement {
  const id = `sbp-tc${++uid}`;
  const samples = crop(all, liquidusC);
  if (samples.length < 2) {
    return s('svg', { viewBox: `0 0 ${W} 48`, class: 'sbp-chart', role: 'img', 'aria-label': 'No heating was recorded for this joint.' },
      s('text', { x: 12, y: 29 }, 'No heating was recorded for this joint.')) as SVGSVGElement;
  }
  const st = traceStats(samples, liquidusC);
  const near = (seen: number, told = 0) => (told > seen && told < seen + 5 ? told : seen);
  st.peakPad = near(st.peakPad, peak?.padC);
  st.peakLead = near(st.peakLead, peak?.leadC);
  const t0 = samples[0].t;
  const span = samples[samples.length - 1].t - t0 || 1;
  const yMax = Math.ceil(Math.max(400, st.peakTip, st.peakPad, st.peakLead) / 100) * 100;
  const x = (t: number) => LEFT + ((t - t0) / span) * PLOT_W;
  const y = (c: number) => TOP + PLOT_H - (Math.max(0, c) / yMax) * PLOT_H;
  const bottom = TOP + PLOT_H;

  const rows: { label: string; cls: string; spans: [number, number][]; total: number }[] = [
    { label: 'Iron on', cls: 'sbp-bar-iron', spans: spans(samples, (a) => a.contact), total: st.contactS },
    { label: 'Fed joint', cls: 'sbp-bar-feed', spans: spans(samples, (a) => a.feed === 1), total: st.feedJointS },
  ];
  if (st.feedTipS > 0) rows.push({ label: 'Fed tip', cls: 'sbp-bar-tip', spans: spans(samples, (a) => a.feed === 2), total: st.feedTipS });
  const barsTop = bottom + 26;
  const H = barsTop + rows.length * ROW + 2;

  const series = [
    { key: 'tipC' as const, label: 'Tip', cls: 'sbp-line-tip' },
    { key: 'padC' as const, label: 'Pad', cls: 'sbp-line-pad' },
    { key: 'leadC' as const, label: 'Lead', cls: 'sbp-line-lead' },
  ];
  const path = (key: 'tipC' | 'padC' | 'leadC') =>
    samples.map((a, i) => `${i ? 'L' : 'M'}${x(a.t).toFixed(1)} ${y(a[key]).toFixed(1)}`).join('');

  // Direct labels at the right end, moved apart when the lines end close together.
  const end = samples[samples.length - 1];
  const labels = series.map((q) => ({ ...q, at: y(end[q.key]), y: y(end[q.key]) })).sort((a, b) => a.at - b.at);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 15);
  let floor = bottom - 3;
  for (let i = labels.length - 1; i >= 0; i--) { labels[i].y = Math.min(labels[i].y, floor); floor = labels[i].y - 15; }

  // The name of the melting line goes to the place along the line that is farthest from the other lines.
  const yl = y(liquidusC);
  const labelW = 112;
  let spot = { x: LEFT + 4, y: yl - 5, gap: -1 };
  for (let x0 = LEFT + 4; x0 + labelW <= W - RIGHT; x0 += 6) {
    for (const base of [yl - 5, yl + 13]) {
      const near = samples.filter((a) => x(a.t) >= x0 - 3 && x(a.t) <= x0 + labelW + 3);
      const gap = Math.min(...near.flatMap((a) => series.map((q) => Math.abs(y(a[q.key]) - (base - 4)))));
      if (gap > spot.gap + 1) spot = { x: x0, y: base, gap };
    }
  }

  const step = [0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300].find((q) => span / q <= 7) ?? 600;
  const xTicks: number[] = [];
  for (let t = 0; t <= span + 1e-6; t += step) xTicks.push(t);
  const yTicks: number[] = [];
  for (let c = 0; c <= yMax; c += 100) yTicks.push(c);

  const summary = `Peak: pad ${Math.round(st.peakPad)} °C, lead ${Math.round(st.peakLead)} °C`;
  const desc = `Peak temperatures: pad ${Math.round(st.peakPad)} °C, lead ${Math.round(st.peakLead)} °C, tip ${Math.round(st.peakTip)} °C. `
    + `The solder melts at ${liquidusC} °C. The pad and the lead were both above this temperature for ${sec(st.bothMoltenS)}. `
    + `The iron touched the joint for ${sec(st.contactS)}. Solder was fed to the joint for ${sec(st.feedJointS)}`
    + (st.feedTipS > 0 ? ` and to the tip for ${sec(st.feedTipS)}.` : '.');

  const readout = s('text', { x: LEFT, y: 13, class: 'sbp-readout' }, summary);
  const cross = s('line', { y1: TOP, y2: H - 4, class: 'sbp-cross', visibility: 'hidden' });

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sbp-chart', role: 'img', tabindex: '0', 'aria-labelledby': `${id}-t ${id}-d` },
    s('title', { id: `${id}-t` }, 'Temperature of the joint over time'),
    s('desc', { id: `${id}-d` }, desc),
    s('defs', {}, s('pattern', { id: `${id}-h`, width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      s('rect', { width: 2, height: 5, class: 'sbp-hatch' }))),
    readout,
    yTicks.map((c) => [
      s('line', { x1: LEFT, x2: W - RIGHT, y1: y(c), y2: y(c), class: c === 0 ? 'sbp-axis' : 'sbp-grid' }),
      s('text', { x: LEFT - 6, y: y(c) + 4, 'text-anchor': 'end', class: 'sbp-tick' }, c === yMax ? `${c} °C` : String(c)),
    ]).flat(),
    xTicks.map((t) => s('text', { x: x(t0 + t), y: bottom + 15, 'text-anchor': 'middle', class: 'sbp-tick' }, t === 0 ? '0 s' : String(t))),
    s('line', { x1: LEFT, x2: W - RIGHT, y1: yl, y2: yl, class: 'sbp-liq' }),
    series.map((q) => s('path', { d: path(q.key), class: `sbp-line ${q.cls}` })),
    s('text', { x: spot.x, y: spot.y, class: 'sbp-liq-label' }, `Solder melts, ${liquidusC} °C`),
    labels.map((q) => [
      s('path', { d: `M${W - RIGHT + 1} ${q.at.toFixed(1)}L${W - RIGHT + 6} ${q.y.toFixed(1)}`, class: 'sbp-leader' }),
      s('path', { d: `M${W - RIGHT + 7} ${q.y.toFixed(1)}h20`, class: `sbp-line ${q.cls}` }),
      s('text', { x: W - RIGHT + 31, y: q.y + 4 }, q.label),
    ]).flat(),
    rows.map((r, i) => {
      const top = barsTop + i * ROW;
      return [
        s('text', { x: LEFT - 6, y: top + 11, 'text-anchor': 'end' }, r.label),
        s('line', { x1: LEFT, x2: W - RIGHT, y1: top + 7, y2: top + 7, class: 'sbp-grid' }),
        ...r.spans.map(([a, b]) => s('rect', {
          x: x(a), y: top + 1, width: Math.max(2, x(b) - x(a)), height: 12, rx: 2, class: r.cls,
          style: r.cls === 'sbp-bar-tip' ? `fill:url(#${id}-h)` : null,
        })),
        s('text', { x: W - RIGHT + 7, y: top + 11 }, sec(r.total)),
      ];
    }).flat(),
    cross) as SVGSVGElement;

  // Read values with the pointer or with the arrow keys.
  let at = -1;
  const show = (i: number) => {
    at = i;
    if (i < 0) {
      cross.setAttribute('visibility', 'hidden');
      readout.textContent = summary;
      return;
    }
    const a = samples[i];
    cross.setAttribute('x1', String(x(a.t)));
    cross.setAttribute('x2', String(x(a.t)));
    cross.setAttribute('visibility', 'visible');
    readout.textContent = `At ${sec(a.t - t0)}: pad ${Math.round(a.padC)}, lead ${Math.round(a.leadC)}, tip ${Math.round(a.tipC)} °C`;
  };
  const nearest = (t: number) => {
    let best = 0;
    samples.forEach((a, i) => { if (Math.abs(a.t - t) < Math.abs(samples[best].t - t)) best = i; });
    return best;
  };
  const point = (e: PointerEvent) => {
    const box = svg.getBoundingClientRect();
    if (box.width) show(nearest(t0 + (((e.clientX - box.left) / box.width) * W - LEFT) / PLOT_W * span));
  };
  svg.addEventListener('pointermove', point);
  svg.addEventListener('pointerdown', point);
  svg.addEventListener('pointerleave', () => show(-1));
  svg.addEventListener('blur', () => show(-1));
  svg.addEventListener('keydown', (e) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    show(at < 0 ? (dir > 0 ? 0 : samples.length - 1) : nearest(Math.min(end.t, Math.max(t0, samples[at].t + dir * span / 40))));
  });
  return svg;
}
