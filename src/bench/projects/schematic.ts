/**
 * Small helpers that draw a schematic as inline SVG. All lines use currentColor.
 *
 * A two-pin symbol is 40 units long. (x, y) is its centre. In direction 'h', pin 1 is on the left.
 * In direction 'v', pin 1 is at the top. Text is never turned.
 */
export type Dir = 'h' | 'v';
export type Anchor = 'start' | 'middle' | 'end';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const symbol = (x: number, y: number, dir: Dir, d: string) =>
  `<path transform="translate(${x} ${y})${dir === 'v' ? ' rotate(90)' : ''}" d="${d}"/>`;

/** The complete drawing. The title is the text that a screen reader says. */
export function schematic(title: string, w: number, h: number, ...items: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" fill="none" stroke="currentColor" stroke-width="1.6"`
    + ` stroke-linecap="round" stroke-linejoin="round"><title>${esc(title)}</title>${items.join('')}</svg>`;
}

/** A wire through the points. */
export const wire = (...pts: [number, number][]) => `<path d="M${pts.map((p) => p.join(' ')).join('L')}"/>`;
/** A dot where wires join. */
export const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="2.6" fill="currentColor" stroke="none"/>`;

/** One line of text, or several lines when `text` is a list. */
export function label(text: string | string[], x: number, y: number, anchor: Anchor = 'start', size = 12): string {
  const [first, ...rest] = Array.isArray(text) ? text : [text];
  const more = rest.map((t) => `<tspan x="${x}" dy="${size * 1.2}">${esc(t)}</tspan>`).join('');
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="currentColor" stroke="none">${esc(first)}${more}</text>`;
}

export const resistor = (x: number, y: number, dir: Dir = 'h') =>
  symbol(x, y, dir, 'M-20 0H-12l2-5 4 10 4-10 4 10 4-10 4 10 2-5H20');
/** Pin 1 is the anode. The arrows show the light. */
export const led = (x: number, y: number, dir: Dir = 'h') =>
  symbol(x, y, dir, 'M-20 0H-7M-7-8V8L7 0ZM7-8V8M7 0H20M-2-11l5-7m-4 1.5 4-1.5v4M5-9l5-7m-4 1.5 4-1.5v4');
export const capacitor = (x: number, y: number, dir: Dir = 'h') =>
  symbol(x, y, dir, 'M-20 0H-3M-3-9V9M3-9V9M3 0H20');
/** An electrolytic capacitor. Pin 1 is the positive pin. */
export const electrolytic = (x: number, y: number, dir: Dir = 'h') =>
  symbol(x, y, dir, 'M-20 0H-3M-3-9V9M7-9Q0 0 7 9M3.5 0H20M-10-10v6M-13-7h6');
/** Pin 1 is the positive pin: the long line. */
export const battery = (x: number, y: number, dir: Dir = 'h') =>
  symbol(x, y, dir, 'M-20 0H-3M-3-10V10M3-5V5M3 0H20M-10-10v6M-13-7h6');
export const ground = (x: number, y: number) => symbol(x, y, 'h', 'M0 0V6M-9 6H9M-6 10H6M-2.5 14H2.5');

/** A box for an IC or a connector. */
export const box = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`;
