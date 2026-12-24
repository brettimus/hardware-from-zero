/**
 * Drawings of parts with a readable marking. All icons use a 96 x 96 view box.
 * The body colours are fixed, because they are the colours of the real part. Show the icon on a light surface.
 */
import type { PartType } from '../contract';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;

/** Paint and two-letter colour code (IEC 60757) of each band colour. */
export const BANDS: Record<string, { fill: string; code: string }> = {
  black: { fill: '#17171b', code: 'BK' }, brown: { fill: '#7a3f14', code: 'BN' }, red: { fill: '#d3202b', code: 'RD' },
  orange: { fill: '#f57c0a', code: 'OG' }, yellow: { fill: '#ffe01a', code: 'YE' }, green: { fill: '#1c8a43', code: 'GN' },
  blue: { fill: '#1f55c4', code: 'BU' }, violet: { fill: '#8a3fc0', code: 'VT' }, grey: { fill: '#878b94', code: 'GY' },
  white: { fill: '#ffffff', code: 'WH' }, gold: { fill: '#a87d12', code: 'GD' },
};

const LENS: Record<string, [fill: string, edge: string]> = {
  red: ['#ee4b4f', '#9c1520'], green: ['#4cc06a', '#17672f'], blue: ['#4b86ee', '#163f94'],
  yellow: ['#ffd93b', '#8f6b00'], white: ['#ffffff', '#6d7280'], orange: ['#ff9b3d', '#994c00'], black: ['#333', '#000'],
};
const METAL = '#9aa1ad', METAL_EDGE = '#5b6270', BLACK = '#24262c', PRINT = '#f3f4f7', COPPER = '#d8a63e';

function el(name: string, attrs: Attrs, text?: string): SVGElement {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text !== undefined) e.textContent = text;
  return e;
}
const rect = (x: number, y: number, width: number, height: number, fill: string, more: Attrs = {}) => el('rect', { x, y, width, height, fill, ...more });
const path = (d: string, fill: string, more: Attrs = {}) => el('path', { d, fill, ...more });
const lead = (d: string, w = 3) => el('path', { d, fill: 'none', stroke: METAL_EDGE, 'stroke-width': w, 'stroke-linecap': 'round' });
/** Printed text. It is squeezed when it would be wider than `max`. */
function print(x: number, y: number, size: number, text: string, fill = PRINT, max = 0): SVGElement {
  const a: Attrs = { x, y, fill, 'font-size': size, 'text-anchor': 'middle', 'font-weight': 700, 'font-family': 'Arial, Helvetica, sans-serif' };
  if (max && text.length * size * 0.64 > max) { a.textLength = max; a.lengthAdjust = 'spacingAndGlyphs'; }
  return el('text', a, text);
}
const pinsAlong = (n: number, x0: number, step: number, y: number, h: number, w = 7) =>
  Array.from({ length: n }, (_, i) => rect(x0 + i * step - w / 2, y, w, h, METAL, { stroke: METAL_EDGE, 'stroke-width': 1 }));

function axial(p: PartType, key: boolean): SVGElement[] {
  const out = [lead('M2 48H94')];
  if (p.kind === 'diode') {
    const glass = p.id.includes('1n4148');
    out.push(rect(15, 34, 66, 28, glass ? '#d9752f' : BLACK, { rx: 4, stroke: glass ? '#7c3a0d' : '#000' }));
    out.push(rect(68, 34, 7, 28, glass ? '#17171b' : '#d5d9e0'));
    out.push(print(41, 53, 14, p.marking?.text ?? '', glass ? '#17171b' : PRINT, 48));
    return out;
  }
  out.push(path('M12 38q0-8 8-8h6q4 0 6 3h32q2-3 6-3h6q8 0 8 8v20q0 8-8 8h-6q-4 0-6-3H32q-2 3-6 3h-6q-8 0-8-8z', '#e3cba0', { stroke: '#7d6640', 'stroke-width': 1.2 }));
  const at = [[18, 30, 36], [35, 33, 30], [48, 33, 30], [69, 30, 36]];
  (p.marking?.bands ?? []).forEach((b, i) => {
    const [x, y, h] = at[i];
    out.push(rect(x, y, 9, h, BANDS[b].fill, { stroke: '#3a2c14', 'stroke-width': 0.7 }));
    if (key) {
      // The two middle bands are close together, so their codes move apart a little.
      const tx = x + 4.5 + [0, -2, 2, 0][i];
      out.push(lead(`M${x + 4.5} ${y + h}L${tx} 72`, 0.6), print(tx, 80, 8, BANDS[b].code, '#1a1b3a'));
    }
  });
  return out;
}

function led5(p: PartType): SVGElement[] {
  const [fill, edge] = LENS[p.props?.color ?? 'red'];
  // Left: anode, long leg. Right: cathode, short leg, flat side (the rim does not stick out there).
  return [
    lead('M39 56V94', 4), lead('M57 56V80', 4),
    path('M28 50V26a20 20 0 0 1 40 0V50z', fill, { stroke: edge, 'stroke-width': 1.8 }),
    path('M36 50V38l6-4v16zM60 50V32H46l10 8v10z', edge, { opacity: 0.4 }),
    path('M22 49H68V59H22z', fill, { stroke: edge, 'stroke-width': 1.8 }),
    path('M34 27q1-10 9-13', 'none', { stroke: p.props?.color === 'white' ? '#aab' : '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.8 }),
  ];
}

function can(p: PartType): SVGElement[] {
  const [value, volts] = (p.marking?.text ?? '').split(' ');
  return [
    lead('M35 70V94', 4), lead('M61 70V84', 4),
    rect(16, 6, 64, 67, '#26345f', { rx: 5, stroke: '#111a38', 'stroke-width': 1.5 }),
    path('M16 13q0-7 7-7H73q7 0 7 7z', '#aeb5c2'),
    // The light stripe with minus signs marks the negative lead.
    rect(63, 13, 16, 59, '#d4d9e6'),
    rect(67, 21, 8, 3, '#26345f'), rect(67, 40, 8, 3, '#26345f'), rect(67, 59, 8, 3, '#26345f'),
    print(39.5, 37, 16, value, PRINT, 44), print(39.5, 58, 16, volts ?? '', PRINT, 44),
  ];
}

function dip(p: PartType): SVGElement[] {
  const out = [...pinsAlong(4, 21, 18, 12, 14), ...pinsAlong(4, 21, 18, 70, 14)];
  out.push(rect(8, 24, 80, 48, BLACK, { rx: 2, stroke: '#000' }));
  if (p.kind === 'socket') {
    out.push(rect(26, 38, 54, 20, '#e6eaf1', { stroke: '#000' }), path('M8 41a7 7 0 0 1 0 14z', '#e6eaf1'));
    for (let i = 0; i < 4; i++) for (const y of [31, 65]) out.push(el('circle', { cx: 21 + i * 18, cy: y, r: 3.4, fill: '#0b0c0f', stroke: COPPER, 'stroke-width': 1.6 }));
    return out;
  }
  out.push(path('M8 41a7 7 0 0 1 0 14z', '#747a86'), el('circle', { cx: 17, cy: 64, r: 2.8, fill: '#a4aab5' }));
  out.push(print(52, 54, 17, p.marking?.text ?? '', PRINT, 62));
  return out;
}

function chip(p: PartType): SVGElement[] {
  const ends = (y: number, h: number) => [rect(8, y, 17, h, '#c3c8d1', { stroke: METAL_EDGE }), rect(71, y, 17, h, '#c3c8d1', { stroke: METAL_EDGE })];
  if (p.kind === 'resistor') return [...ends(26, 44), rect(22, 26, 52, 44, BLACK), print(48, 56.5, 24, p.marking?.code ?? '', PRINT, 46)];
  if (p.kind === 'capacitor') return [...ends(28, 40), rect(24, 28, 48, 40, '#b98d5e', { stroke: '#77552f' })];
  const [fill, edge] = LENS[p.props?.color ?? 'red'];
  return [
    ...ends(28, 40), rect(22, 28, 52, 40, '#f4f1e6', { stroke: METAL_EDGE }),
    rect(30, 32, 34, 32, fill, { rx: 6, stroke: edge, 'stroke-width': 1.5 }),
    // Green mark: cathode end.
    rect(67, 28, 5, 40, '#17672f'),
  ];
}

function sot(p: PartType): SVGElement[] {
  // Seen from above. Pins 1.. run along the lower edge from the left.
  const five = p.package === 'sot-23-5';
  const lower = five ? pinsAlong(3, 24, 24, 68, 16, 10) : pinsAlong(2, 28, 40, 68, 16, 11);
  const upper = five ? pinsAlong(2, 24, 48, 12, 16, 10) : pinsAlong(1, 48, 0, 12, 16, 11);
  return [...lower, ...upper, rect(11, 27, 74, 42, BLACK, { rx: 3, stroke: '#000' }), el('circle', { cx: 18, cy: 62, r: 2.6, fill: '#a4aab5' }),
    print(49, 55, 21, p.marking?.text ?? '', PRINT, 58)];
}

function header(n: number): SVGElement[] {
  const step = 84 / n, w = step - 1, out: SVGElement[] = [];
  for (let i = 0; i < n; i++) {
    const x = 6 + i * step;
    out.push(rect(x + w / 2 - 2.4, 10, 4.8, 76, COPPER, { stroke: '#8a6413', 'stroke-width': 0.8 }));
    out.push(path(`M${x + 2} 50h${w - 4}l2 3v12l-2 3h${-(w - 4)}l-2-3v-12z`, BLACK, { stroke: '#000' }));
  }
  return out;
}

function draw(p: PartType, key: boolean): SVGElement[] {
  const t = p.marking?.text ?? '';
  switch (p.package) {
    case 'axial': return axial(p, key);
    case 'led-5mm': return led5(p);
    case 'radial-cap': return can(p);
    case 'disc-cap': return [
      lead('M34 58V94', 3), lead('M62 58V94', 3),
      el('circle', { cx: 48, cy: 38, r: 32, fill: '#d9883c', stroke: '#8a4c12', 'stroke-width': 1.5 }), print(48, 47, 25, p.marking?.code ?? '', '#26160a', 50)];
    case 'dip-8': return dip(p);
    case 'header': return header(p.pins);
    case 'to-92': return [lead('M34 54V92'), lead('M48 54V92'), lead('M62 54V92'), path('M22 56V34a26 26 0 0 1 52 0V56z', BLACK), print(48, 44, 13, t, PRINT, 46)];
    case 'to-220': return [
      ...pinsAlong(3, 28, 20, 62, 32, 6),
      rect(16, 4, 64, 30, '#b9bfca', { rx: 2, stroke: METAL_EDGE }), el('circle', { cx: 48, cy: 15, r: 7, fill: '#eef1f6', stroke: METAL_EDGE }),
      rect(14, 27, 68, 38, BLACK, { rx: 2, stroke: '#000' }), print(48, 52, 15, t, PRINT, 60)];
    case 'coin-holder': return [
      rect(4, 38, 10, 20, METAL, { stroke: METAL_EDGE }), rect(82, 38, 10, 20, METAL, { stroke: METAL_EDGE }),
      el('circle', { cx: 48, cy: 48, r: 38, fill: BLACK, stroke: '#000' }), el('circle', { cx: 48, cy: 48, r: 30, fill: '#cfd4dc', stroke: METAL_EDGE }),
      path('M12 40H28V56H12z', METAL, { stroke: METAL_EDGE }), print(50, 44, 22, '+', '#1a1b3a'), print(52, 62, 12, 'CR2032', '#1a1b3a', 42)];
    case 'slide-switch': return [
      ...pinsAlong(3, 28, 20, 60, 30, 5), rect(10, 32, 76, 32, '#b9bfca', { rx: 2, stroke: METAL_EDGE }),
      rect(26, 38, 44, 12, '#5b6270'), rect(28, 14, 20, 34, BLACK, { rx: 2, stroke: '#000' })];
    case 'terminal-2': return [
      lead('M30 70V92', 4), lead('M66 70V92', 4), rect(8, 14, 80, 60, '#2f8a57', { rx: 2, stroke: '#14492b', 'stroke-width': 1.5 }),
      ...[30, 66].flatMap((x) => [
        el('circle', { cx: x, cy: 31, r: 11, fill: '#c3c8d1', stroke: METAL_EDGE }), rect(x - 9, 29.2, 18, 3.6, '#5b6270'),
        rect(x - 11, 50, 22, 17, '#10351f')])];
    case 'wire-pair': return [
      path('M36 44C34 66 22 64 20 90', 'none', { stroke: '#d3202b', 'stroke-width': 6, 'stroke-linecap': 'round' }),
      path('M60 44C62 66 74 64 76 90', 'none', { stroke: '#17171b', 'stroke-width': 6, 'stroke-linecap': 'round' }),
      rect(18, 12, 60, 34, BLACK, { rx: 6, stroke: '#000' }),
      el('circle', { cx: 34, cy: 29, r: 9, fill: '#c3c8d1', stroke: METAL_EDGE }), el('circle', { cx: 62, cy: 29, r: 9, fill: METAL, stroke: '#fff', 'stroke-dasharray': '4 3' }),
      print(14, 74, 15, '+', '#1a1b3a'), print(84, 74, 15, '\u2212', '#1a1b3a')];
    case '0805': return chip(p);
    case 'sot-23': case 'sot-23-5': return sot(p);
    case 'jst-ph-2': return [
      rect(4, 52, 12, 26, METAL, { stroke: METAL_EDGE }), rect(80, 52, 12, 26, METAL, { stroke: METAL_EDGE }), ...pinsAlong(2, 36, 24, 74, 18, 7),
      path('M12 14H84V78H12z', '#f1ede0', { stroke: '#6d6a5c', 'stroke-width': 1.5 }), rect(22, 22, 52, 34, '#cfc9b6', { stroke: '#6d6a5c' }),
      rect(33, 26, 6, 30, METAL_EDGE), rect(57, 26, 6, 30, METAL_EDGE)];
    case 'module-edge': {
      const out = [rect(14, 4, 68, 88, '#1c2a4d', { stroke: '#0b1328' })];
      for (let i = 0; i < p.pins / 2; i++) for (const x of [14, 74]) out.push(rect(x, 22 + i * 8.4, 8, 5, COPPER));
      out.push(path('M24 16V8h8v8h8V8h8v8h8V8h8v8h8', 'none', { stroke: COPPER, 'stroke-width': 2.4 }));
      out.push(rect(26, 26, 44, 58, '#c3c8d1', { stroke: METAL_EDGE }), print(48, 59, 12, t, '#1a1b3a', 38));
      return out;
    }
    case 'breakout-4': {
      const out = [rect(8, 10, 80, 76, '#5a2f86', { rx: 2, stroke: '#2f1449' })];
      for (let i = 0; i < 4; i++) out.push(path(`M${14 + i * 18} 86v-11h14v11h-4a3 3 0 0 0-6 0z`, COPPER), print(21 + i * 18, 71, 7.5, p.props?.pinNames?.[i] ?? '', PRINT, 16));
      out.push(rect(31, 32, 34, 26, BLACK, { rx: 2 }), print(48, 25, 12, t));
      if (p.props?.model === 'ppg') out.push(el('circle', { cx: 41, cy: 45, r: 5, fill: '#4cc06a' }), rect(50, 40, 10, 10, '#7d8390'));
      else out.push(el('circle', { cx: 48, cy: 45, r: 3.5, fill: '#7d8390' }));
      return out;
    }
  }
}

/** What a person sees printed or painted on the part. It never states the decoded value. */
export function markingText(p: PartType): string {
  const m = p.marking;
  if (m?.bands) return `Bands: ${m.bands.join(', ')}`;
  if (m?.code) return `Printed code: ${m.code}`;
  if (m?.text) return `Printed text: ${m.text}`;
  if (p.kind === 'led') return `Colour: ${p.props?.color}`;
  return 'No marking';
}

const KIND_WORD: Partial<Record<PartType['kind'], string>> = { ic: 'IC', led: 'LED', mosfet: 'MOSFET' };
/** 'Resistor', 'IC', 'Socket': the kind of part without its value. */
export function kindWord(p: PartType): string {
  return KIND_WORD[p.kind] ?? p.kind[0].toUpperCase() + p.kind.slice(1);
}

/**
 * A drawing of the part.
 * `key`: the two-letter colour code stands under each resistor band.
 * `crop`: cut the empty space above and below flat parts, so that they appear larger in a wide box.
 */
export function partIcon(part: PartType, size = 96, opts: { key?: boolean; crop?: boolean } = {}): SVGSVGElement {
  const flat = opts.crop && (part.package === 'axial' || part.package === '0805');
  const svg = el('svg', { viewBox: flat ? '0 20 96 56' : '0 0 96 96', width: size, height: size, role: 'img', class: 'part-icon' }) as SVGSVGElement;
  svg.append(el('title', {}, `${kindWord(part)}. ${markingText(part)}.`), ...draw(part, !!opts.key));
  return svg;
}
