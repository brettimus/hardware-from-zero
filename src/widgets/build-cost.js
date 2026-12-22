import { h, s, slider, readouts, message, button, buttons, controls } from './lib.js';

// ---------- calculations ----------
// USD, from the JLCPCB price page for Economic assembly, snapshot of 2026-12-22.
export const JLC = { setup: 8.18, stencil: 1.53, loading: 3.07, joint: 0.0016 };
export function assembly({ boards, n, extended, joints, parts, shipping, duty }) {
  const loading = JLC.loading * extended;
  const placement = JLC.joint * joints * n;
  const partsTotal = parts * n;
  const subtotal = boards + JLC.setup + JLC.stencil + loading + placement + partsTotal;
  const dutyCost = ((subtotal + shipping) * duty) / 100;
  const total = subtotal + shipping + dutyCost;
  return { loading, placement, partsTotal, subtotal, dutyCost, total, perBoard: total / n };
}
/** Quantity at which both paths cost the same, or null when the mould never pays for itself. */
export const breakEven = ({ mould, printed, moulded }) => (printed > moulded ? mould / (printed - moulded) : null);
export function margin({ landed, retail, distributor, share, fee, hours, rate, sold }) {
  const direct = retail * (1 - fee / 100);
  const revenue = share * distributor + (1 - share) * direct;
  const gross = revenue - landed;
  return { direct, revenue, gross, multiple: retail / landed, result: gross * sold - hours * rate };
}
export const DEFAULTS = {
  assembly: { boards: 4, n: 5, extended: 8, joints: 150, parts: 5, shipping: 0, duty: 0 },
  mould: { mould: 4000, printed: 15, moulded: 2 },
  margin: { landed: 30, retail: 99, distributor: 56, share: 0.5, fee: 15, hours: 0, rate: 0, sold: 280 },
};

const cents = (v) => Math.round(Math.abs(v) * 100 + 1e-6) / 100; // removes binary rounding error at half a cent
const money = (v) => `${v <= -0.005 ? '−' : ''}${cents(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd = (v) => `$${money(v)}`;
const whole = (v) => `${v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

// ---------- drawing ----------
const text = (x, y, t, o = {}) => s('text', { x, y, 'text-anchor': o.anchor ?? 'start', 'font-size': o.size ?? 19, 'font-weight': o.bold ? 700 : 400, style: `fill:var(${o.fill ?? '--ink'})` }, t);
const line = (x1, y1, x2, y2, colour, o = {}) => s('line', { x1, y1, x2, y2, 'stroke-width': o.width ?? 1, 'stroke-dasharray': o.dash, style: `stroke:var(${colour})` });
const bar = (x, y, width, height, colour) => s('rect', { x, y, width: Math.max(width, 0), height, style: `fill:var(${colour})` });
const legend = (...items) => h('p', { class: 'small', style: 'margin-top:0.4rem;display:flex;flex-wrap:wrap;gap:0.2rem 1.2rem' },
  items.map(([colour, label]) => h('span', {}, h('span', { style: `display:inline-block;width:0.8em;height:0.8em;background:var(${colour});margin-right:0.4em` }), label)));

const fieldStyle = 'width:100%;padding:0.35rem;background:var(--paper);border:1px solid var(--soft);border-radius:5px';
function number({ label, value, min = 0, max = 1000000, whole: integer = false, onchange }) {
  const input = h('input', { type: 'number', min, max, step: integer ? 1 : 'any', style: fieldStyle, inputmode: integer ? 'numeric' : 'decimal' });
  const hint = h('small', { hidden: true, style: 'color:var(--bad)' }, `Not used. Enter ${integer ? 'a whole number, ' : ''}${min} to ${max}.`);
  const mark = (bad) => { hint.hidden = !bad; input.setAttribute('aria-invalid', String(bad)); };
  const api = {
    value,
    node: h('label', { class: 'w-control' }, h('span', {}, label), input, hint),
    set(v) { api.value = v; input.value = v; mark(false); },
  };
  input.addEventListener('input', () => {
    const v = input.valueAsNumber;
    const ok = v >= min && v <= max && (!integer || Number.isInteger(v));
    mark(!ok);
    if (ok) { api.value = v; onchange(); }
  });
  api.set(value);
  return api;
}
const values = (fields) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value]));
const more = (title, ...nodes) => h('details', { class: 'small', style: 'margin-top:1rem' }, h('summary', {}, title), controls(...nodes));
const snapshot = () => h('p', { class: 'small soft', style: 'margin-top:1rem' }, 'Snapshot of 2026-12-22 or example value: use your live quote.');

function assemblyPanel(root) {
  const d = DEFAULTS.assembly;
  const onchange = () => draw();
  const f = {
    n: number({ label: 'Boards assembled', value: d.n, min: 2, max: 50, whole: true, onchange }),
    extended: number({ label: 'Extended part types', value: d.extended, max: 200, whole: true, onchange }),
    parts: number({ label: 'Parts cost per board ($)', value: d.parts, max: 10000, onchange }),
    boards: number({ label: 'Bare boards, whole order ($)', value: d.boards, max: 10000, onchange }),
    joints: number({ label: 'Solder joints per board', value: d.joints, max: 10000, whole: true, onchange }),
    shipping: number({ label: 'Shipping ($), enter from checkout', value: d.shipping, max: 10000, onchange }),
    duty: number({ label: 'Duty and tax (%)', value: d.duty, max: 500, onchange }),
  };
  const svg = s('svg', { role: 'img', viewBox: '0 0 640 350' });
  const out = readouts(['Subtotal', 'Total', 'Per board']);
  const msg = message();
  function draw() {
    const v = values(f), r = assembly(v);
    const O = '--mat', B = '--pink-line', S = '--soft';
    const rows = [['Bare boards', v.boards, O], ['Setup', JLC.setup, O], ['Stencil', JLC.stencil, O], [`Loading, ${v.extended} types`, r.loading, O],
      ['Placement', r.placement, B], ['Parts', r.partsTotal, B], ['Shipping', v.shipping, S], ['Duty and tax', r.dutyCost, S]];
    const L = 190, R = 545, k = (R - L) / r.total, step = 37;
    const g = [];
    let sum = 0;
    rows.forEach(([name, cost, colour], i) => {
      const y = 6 + i * step;
      g.push(line(L, y + 30, 636, y + 30, '--line'), text(4, y + 20, name), text(636, y + 20, usd(cost), { anchor: 'end' }));
      if (cost > 0) g.push(bar(L + sum * k, y + 3, Math.max(cost * k, 2), 22, colour));
      sum += cost;
    });
    const ty = 6 + rows.length * step + 4;
    g.push(text(4, ty + 25, 'Total', { bold: true }), text(636, ty + 25, usd(r.total), { anchor: 'end', bold: true }));
    let x = L;
    for (const [, cost, colour] of rows) {
      g.push(s('rect', { x, y: ty + 2, width: cost * k, height: 34, 'stroke-width': cost > 0 ? 1.5 : 0, style: `fill:var(${colour});stroke:var(--paper)` }));
      x += cost * k;
    }
    svg.replaceChildren(...g);
    svg.setAttribute('aria-label', rows.map(([n, c]) => `${n} ${usd(c)}`).join(', ') + `. Total ${usd(r.total)}.`);
    out.set('Subtotal', usd(r.subtotal));
    out.set('Total', usd(r.total));
    out.set('Per board', usd(r.perBoard));
    const fees = JLC.setup + JLC.stencil + r.loading;
    msg.set(`Setup, stencil and loading fees are ${usd(fees)}, or ${Math.round((fees / r.total) * 100)}% of the total. They stay the same when you assemble more boards. ${v.extended > 0 ? `Each extended part type adds ${usd(JLC.loading)} to the order.` : 'You have no extended parts, so you pay no loading fee.'}`);
  }
  root.append(svg, legend(['--mat', 'price for the order'], ['--pink-line', 'price for each board'], ['--soft', 'shipping and duty']),
    out.node, msg.node, controls(f.n.node, f.extended.node, f.parts.node),
    buttons(button('No extended parts', () => { f.extended.set(0); draw(); }), button('Reset', () => { for (const k in f) f[k].set(d[k]); draw(); })),
    more('Boards, joints, shipping and duty', f.boards.node, f.joints.node, f.shipping.node, f.duty.node),
    snapshot(),
    h('p', { class: 'small soft' }, 'JLCPCB is a Chinese board factory. An extended part is one that the factory must load on its machine for your order. For duty and tax, enter the checkout figure: rates changed several times in 2026.'));
  draw();
}

function mouldPanel(root) {
  const d = DEFAULTS.mould;
  const onchange = () => draw();
  const f = {
    mould: number({ label: 'Mould cost', value: d.mould, onchange }),
    printed: number({ label: 'Printed or machined case, per unit', value: d.printed, max: 10000, onchange }),
    moulded: number({ label: 'Moulded case, per unit', value: d.moulded, max: 10000, onchange }),
  };
  const svg = s('svg', { role: 'img', viewBox: '0 0 640 350' });
  const out = readouts(['Break-even quantity', 'Printed, 1000 units', 'Moulded, 1000 units']);
  const msg = message();
  function draw() {
    const v = values(f), q = breakEven(v);
    const P = (n) => v.printed * n, M = (n) => v.mould + v.moulded * n;
    const top = Math.max(P(1000), M(1000), 1);
    const L = 76, R = 540, T = 48, B = 290;
    const X = (n) => L + (n / 1000) * (R - L), Y = (c) => B - (c / top) * (B - T);
    const mag = 10 ** Math.floor(Math.log10(top / 3));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => top / x <= 5);
    const g = [text(4, 18, 'Total cost', { size: 18, fill: '--soft' })];
    for (let c = 0; c <= top * 1.0001; c += step) g.push(line(L, Y(c), R, Y(c), '--line'), text(L - 8, Y(c) + 6, c >= 10000 ? `${Number((c / 1000).toFixed(1)).toLocaleString('en-US')}k` : Number(c.toPrecision(3)).toLocaleString('en-US'), { anchor: 'end', size: 17, fill: '--soft' }));
    for (let n = 0; n <= 1000; n += 250) g.push(text(X(n), B + 24, n, { anchor: 'middle', size: 17, fill: '--soft' }));
    g.push(text((L + R) / 2, B + 50, 'Quantity (units)', { anchor: 'middle', size: 18, fill: '--soft' }), line(L, B, R, B, '--ink', { width: 2 }));
    const shown = q !== null && q <= 1000;
    if (shown) {
      const x = X(q), right = q < 500;
      g.push(line(x, 24, x, B, '--ink', { width: 1.5, dash: '6 5' }), text(x + (right ? 8 : -8), 36, `same cost at about ${whole(q)}`, { anchor: right ? 'start' : 'end', bold: true }));
    }
    g.push(line(X(0), Y(0), X(1000), Y(P(1000)), '--pink-line', { width: 4 }), line(X(0), Y(M(0)), X(1000), Y(M(1000)), '--mat', { width: 4 }));
    if (shown) g.push(s('circle', { cx: X(q), cy: Y(P(q)), r: 7, 'stroke-width': 3, style: 'fill:var(--paper);stroke:var(--ink)' }));
    let yp = Y(P(1000)) + 6, ym = Y(M(1000)) + 6;
    if (Math.abs(yp - ym) < 24) { const mid = Math.min((yp + ym) / 2, B - 12); [yp, ym] = yp <= ym ? [mid - 12, mid + 12] : [mid + 12, mid - 12]; }
    g.push(text(R + 10, yp, 'printed', { bold: true }), text(R + 10, ym, 'moulded', { bold: true, fill: '--mat' }));
    svg.replaceChildren(...g);
    svg.setAttribute('aria-label', q === null ? 'Total cost against quantity. The mould path does not become cheaper.' : `Total cost against quantity. Both paths cost the same at about ${whole(q)} units.`);
    out.set('Break-even quantity', q === null ? 'none' : `about ${whole(q)}`);
    out.set('Printed, 1000 units', whole(P(1000)));
    out.set('Moulded, 1000 units', whole(M(1000)));
    if (q === null) msg.set('The moulded case does not cost less per unit, so the mould never pays for itself.', true);
    else msg.set(`Each moulded case saves ${money(v.printed - v.moulded)}. The mould pays for itself after about ${whole(q)} units.${q > 1000 ? ' This is outside the chart.' : ''} Below that quantity, printed or machined cases cost less in total.`);
  }
  root.append(svg, out.node, msg.node, controls(f.mould.node, f.printed.node, f.moulded.node), snapshot(),
    h('p', { class: 'small soft' }, `The moulded cost of ${d.moulded} is an example value. Use one currency for all fields.`));
  draw();
}

function marginPanel(root) {
  const d = DEFAULTS.margin;
  const onchange = () => draw();
  const f = {
    share: slider({ label: 'Units sold through the distributor', min: 0, max: 1, step: 0.01, value: d.share, format: (v) => `${Math.round(v * 100)}%`, onchange }),
    landed: number({ label: 'Landed cost per unit', value: d.landed, min: 0.01, max: 100000, onchange }),
    retail: number({ label: 'Retail price', value: d.retail, min: 0.01, max: 100000, onchange }),
    distributor: number({ label: 'Distributor price', value: d.distributor, max: 100000, onchange }),
    fee: number({ label: 'Fees on direct sales (%)', value: d.fee, max: 100, onchange }),
    sold: number({ label: 'Units sold', value: d.sold, whole: true, onchange }),
    hours: number({ label: 'Hours of your own work', value: d.hours, onchange }),
    rate: number({ label: 'Your hourly rate', value: d.rate, max: 10000, onchange }),
  };
  const svg = s('svg', { role: 'img', viewBox: '0 0 640 256' });
  const out = readouts(['Average revenue per unit', 'Gross margin per unit', 'Price multiple (retail / landed)', 'Result after labour']);
  const multiple = out.node.children[2].firstChild;
  const msg = message();
  function draw() {
    const v = values(f), r = margin(v);
    const rows = [['Direct sale', v.retail, v.retail - r.direct], ['Distributor sale', v.distributor, 0], ['Average of your mix', r.revenue, 0]];
    const max = Math.max(v.retail, v.distributor, v.landed + (v.retail - r.direct));
    const k = 632 / max, g = [];
    rows.forEach(([name, price, fee], i) => {
      const y = i * 86, left = price - fee - v.landed;
      g.push(text(4, y + 22, `${name}: ${money(price)}`), text(636, y + 22, `margin ${money(left)}`, { anchor: 'end', bold: true, fill: left < 0 ? '--bad' : '--ink' }),
        bar(4, y + 32, fee * k, 36, '--pink-line'));
      if (left >= 0) g.push(bar(4 + fee * k, y + 32, v.landed * k, 36, '--soft'), bar(4 + (fee + v.landed) * k, y + 32, left * k, 36, '--good'));
      else g.push(bar(4 + fee * k, y + 32, (v.landed + left) * k, 36, '--soft'), bar(4 + price * k, y + 32, -left * k, 36, '--bad'));
    });
    svg.replaceChildren(...g);
    svg.setAttribute('aria-label', rows.map(([n, p, fee]) => `${n}: price ${money(p)}, margin ${money(p - fee - v.landed)}`).join('. '));
    out.set('Average revenue per unit', money(r.revenue));
    out.set('Gross margin per unit', money(r.gross));
    out.set('Price multiple (retail / landed)', `${r.multiple.toFixed(2)}×`);
    out.set('Result after labour', whole(r.result));
    const low = r.multiple < 2.5;
    multiple.setAttribute('style', low ? 'background:var(--yellow);color:#1a1b3a;padding:0 0.3em;width:fit-content' : '');
    if (r.gross < 0) msg.set(`You lose ${money(-r.gross)} on each unit on average. More sales increase the loss.`, true);
    else if (v.distributor < v.landed && v.share > 0) msg.set('The distributor price is below your landed cost. You lose money on each distributor unit.', true);
    else msg.set(`You keep ${money(r.gross)} per unit on average, before your own work. A direct sale leaves ${money(r.direct - v.landed)} and a distributor sale leaves ${money(v.distributor - v.landed)}.${low ? ' The price multiple is below 2.5, which is low.' : ''}`);
  }
  root.append(svg, legend(['--pink-line', 'fees'], ['--soft', 'landed cost'], ['--good', 'margin'], ['--bad', 'loss']), out.node, msg.node,
    controls(f.share.node, f.landed.node, f.retail.node, f.distributor.node),
    more('Fees, units sold and your own work', f.fee.node, f.sold.node, f.hours.node, f.rate.node), snapshot(),
    h('p', { class: 'small soft' }, 'Landed cost is the full cost of one unit in your stock, with parts, assembly, freight and duty. The multiple turns yellow below 2.5. This limit is a rule of thumb without a source. Defaults are round example values in one currency. The real case study in this chapter mixes GBP and USD.'));
  draw();
}

let count = 0;
export default function mount(root) {
  const id = `build-cost-${++count}`;
  const tabs = [['Assembled boards', assemblyPanel], ['Mould break-even', mouldPanel], ['Unit margin', marginPanel]].map(([label, build], i) => {
    const panel = h('div', { role: 'tabpanel', id: `${id}-p${i}`, 'aria-labelledby': `${id}-t${i}`, style: 'margin-top:1rem' });
    build(panel);
    const tab = button(label, () => show(i));
    for (const [k, v] of Object.entries({ role: 'tab', id: `${id}-t${i}`, 'aria-controls': panel.id })) tab.setAttribute(k, v);
    tab.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const n = (to + tabs.length) % tabs.length;
      show(n);
      tabs[n].tab.focus();
    });
    return { tab, panel };
  });
  function show(n) {
    tabs.forEach(({ tab, panel }, i) => {
      tab.setAttribute('aria-selected', String(i === n));
      tab.setAttribute('tabindex', i === n ? 0 : -1);
      tab.classList.toggle('main', i === n);
      panel.hidden = i !== n;
    });
  }
  root.append(h('div', { class: 'w-btns', style: 'margin-top:0', role: 'tablist', 'aria-label': 'Calculators' }, tabs.map((t) => t.tab)), ...tabs.map((t) => t.panel));
  show(0);
}
