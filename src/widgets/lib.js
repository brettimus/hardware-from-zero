// Small helpers shared by all widgets. A widget module default-exports mount(root).
const NS = 'http://www.w3.org/2000/svg';

export function h(tag, attrs = {}, ...children) {
  return fill(document.createElement(tag), attrs, children);
}
export function s(tag, attrs = {}, ...children) {
  return fill(document.createElementNS(NS, tag), attrs, children);
}
function fill(node, attrs, children) {
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  node.append(...children.flat().filter((c) => c != null));
  return node;
}

/** Range input with label and live value. `scale: 'log'` maps the slider to a log range. */
export function slider({ label, min, max, step = 1, value, format = String, scale, onchange }) {
  const log = scale === 'log';
  const toPos = (v) => (log ? Math.log(v / min) / Math.log(max / min) : v);
  const toVal = (p) => (log ? min * (max / min) ** p : p);
  const out = h('output', {}, format(value));
  const input = h('input', log ? { type: 'range', min: 0, max: 1, step: 0.002 } : { type: 'range', min, max, step });
  input.value = toPos(value);
  const api = {
    value,
    node: h('label', { class: 'w-control' }, h('span', {}, label, out), input),
    set(v) { api.value = v; input.value = toPos(v); show(); },
  };
  const show = () => { out.textContent = format(api.value); input.setAttribute('aria-valuetext', out.textContent); };
  input.addEventListener('input', () => { api.value = toVal(Number(input.value)); show(); onchange?.(api.value); });
  show();
  return api;
}

/** options: [[value, label], ...] */
export function select({ label, options, value, onchange }) {
  const input = h('select', {}, options.map(([v, l]) => h('option', { value: v }, l)));
  input.value = value ?? options[0][0];
  const api = { value: input.value, node: h('label', { class: 'w-control' }, h('span', {}, label), input) };
  input.addEventListener('change', () => { api.value = input.value; onchange?.(api.value); });
  return api;
}

/** Row of big numbers. Returns { node, set(label, text) }. */
export function readouts(labels) {
  const cells = new Map(labels.map((l) => [l, h('strong', {}, '–')]));
  return {
    node: h('div', { class: 'w-readouts' }, [...cells].map(([l, c]) => h('div', {}, c, l))),
    set: (l, text) => { cells.get(l).textContent = text; },
  };
}

/** Message line for the explanation of the current state. */
export function message() {
  const node = h('p', { class: 'w-msg', 'aria-live': 'polite' });
  return { node, set(text, bad = false) { node.textContent = text; node.classList.toggle('bad', bad); } };
}
export const button = (label, onclick, main = false) => h('button', { type: 'button', class: main ? 'btn main' : 'btn', onclick }, label);
export const controls = (...nodes) => h('div', { class: 'w-controls' }, nodes);
export const buttons = (...nodes) => h('div', { class: 'w-btns' }, nodes);

/** 4700 -> "4.7 k" + unit */
export function si(value, unit = '', digits = 3) {
  if (value === 0) return `0 ${unit}`;
  const steps = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  const [k, p] = steps.find(([k]) => Math.abs(value) >= k * 0.9995) ?? steps.at(-1);
  return `${Number((value / k).toPrecision(digits))} ${p}${unit}`;
}
