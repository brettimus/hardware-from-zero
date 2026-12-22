import { h, s, select, readouts, message, controls, si } from './lib.js';

// ---------- calculations ----------
export const hex = (v) => `0x${v.toString(16).toUpperCase().padStart(2, '0')}`;
export const bin = (v) => v.toString(2).padStart(8, '0');
export const msbFirst = (v, n = 8) => Array.from({ length: n }, (_, i) => (v >> (n - 1 - i)) & 1);
export const lsbFirst = (v) => msbFirst(v).reverse();
export const parseHex = (text, max) => {
  if (!/^\s*(0x)?[0-9a-f]{1,2}\s*$/i.test(text)) return null;
  const v = parseInt(text, 16);
  return v <= max ? v : null;
};
export const uartTiming = (baud) => ({ bitTime: 1 / baud, bytesPerSecond: baud / 10 });

/** Line level at time t, in sender bit times from the falling edge of the start bit. */
export function uartLevel(byte, t) {
  const cell = Math.floor(t + 1e-9);
  if (cell < 0 || cell > 8) return 1;
  return cell === 0 ? 0 : (byte >> (cell - 1)) & 1;
}
/** One received frame. A receiver samples the middle of each of its own bit periods. */
export function uartReceive(byte, senderBaud, receiverBaud) {
  const ratio = senderBaud / receiverBaud;
  const samples = Array.from({ length: 10 }, (_, i) => {
    const t = (i + 0.5) * ratio;
    return { t, level: uartLevel(byte, t) };
  });
  const t0 = samples[0].t;
  const edge = Math.abs(t0 - Math.round(t0)) < 1e-6 && uartLevel(byte, t0 - 0.25) !== uartLevel(byte, t0 + 0.25);
  const value = samples.slice(1, 9).reduce((v, x, i) => v | (x.level << i), 0);
  return { samples, value, edge, started: samples[0].level === 0, framingError: samples[9].level === 0 };
}

export const i2cAddressByte = (address, read) => (address << 1) | (read ? 1 : 0);

export const spiMode = (mode) => {
  const cpol = mode >> 1, cpha = mode & 1;
  return { cpol, cpha, sampleEdge: cpol === cpha ? 'rising' : 'falling' };
};
/** What a device reads on MOSI when its mode can differ from the controller's mode. */
export function spiDeviceRead(byte, controllerMode, deviceMode) {
  const c = spiMode(controllerMode), d = spiMode(deviceMode);
  if (c.sampleEdge === d.sampleEdge) return { reliable: true, value: byte };
  const b = bin(byte);
  // The device samples at the moment when MOSI changes. It gets each bit or the neighbour bit.
  return { reliable: false, shifted: c.cpha === 0 ? `${b.slice(1)}x` : `x${b.slice(0, 7)}` };
}

// ---------- drawing ----------
const X0 = 78;
const W = 640;
const text = (x, y, t, o = {}) => s('text', {
  x, y, 'text-anchor': o.anchor ?? 'middle', 'font-size': o.size ?? 19, 'font-weight': o.bold ? 700 : 400,
  style: `fill:var(${o.fill ?? '--ink'});pointer-events:none`,
}, t);
const path = (points, colour = '--ink', extra = {}) => s('path', {
  d: `M${points.map((p) => p.map((n) => Number(n.toFixed(2))).join(' ')).join('L')}`,
  fill: 'none', 'stroke-width': 3, 'stroke-linejoin': 'round', style: `stroke:var(${colour})`, ...extra,
});
const triangle = (x, y, colour) => s('path', { d: `M${x} ${y - 11}l8 13h-16z`, style: `fill:var(${colour})` });

const fieldStyle = 'width:100%;padding:0.35rem;background:var(--paper);border:1px solid var(--soft);border-radius:5px';
function hexField({ label, value, max, onchange }) {
  const input = h('input', { type: 'text', style: fieldStyle, autocomplete: 'off', spellcheck: 'false', maxlength: 4 });
  input.value = hex(value);
  const hint = h('small', { hidden: true, style: 'color:var(--bad)' }, `Not used. Enter 00 to ${max.toString(16).toUpperCase()}.`);
  const api = { value, node: h('label', { class: 'w-control' }, h('span', {}, label), input, hint) };
  input.addEventListener('input', () => {
    const v = parseHex(input.value, max);
    hint.hidden = v !== null;
    input.setAttribute('aria-invalid', String(v === null));
    if (v !== null) { api.value = v; onchange(); }
  });
  return api;
}

export default function mount(root) {
  const bauds = [['9600', '9600'], ['115200', '115200'], ['921600', '921600']];
  const modes = [0, 1, 2, 3].map((m) => [String(m), `Mode ${m} (CPOL ${m >> 1}, CPHA ${m & 1})`]);
  const change = () => draw();

  const bus = select({ label: 'Bus', options: [['uart', 'UART'], ['i2c', 'I2C'], ['spi', 'SPI']], value: 'uart', onchange: change });
  const data = hexField({ label: 'Data byte (hex)', value: 0x48, max: 0xff, onchange: change });
  const tx = select({ label: 'Sender baud', options: bauds, value: '115200', onchange: change });
  const rx = select({ label: 'Receiver baud', options: bauds, value: '115200', onchange: change });
  const address = hexField({ label: '7-bit address (hex)', value: 0x44, max: 0x7f, onchange: change });
  const rw = select({ label: 'Direction', options: [['w', 'Write (bit 0)'], ['r', 'Read (bit 1)']], value: 'w', onchange: change });
  const present = h('input', { type: 'checkbox', onchange: change });
  present.checked = true;
  const mode = select({ label: 'Controller mode', options: modes, value: '0', onchange: change });
  const devMode = select({ label: 'Device mode', options: modes, value: '0', onchange: change });
  const reply = hexField({ label: 'MISO reply byte (hex)', value: 0xa5, max: 0xff, onchange: change });

  const groups = {
    uart: controls(tx.node, rx.node),
    i2c: controls(address.node, rw.node, h('label', { class: 'w-control', style: 'align-self:center' }, present, ' Device present')),
    spi: controls(mode.node, devMode.node, reply.node),
  };
  const outs = {
    uart: readouts(['Data byte', 'Receiver decodes', 'Bit time', 'Bytes per second']),
    i2c: readouts(['Data byte', '7-bit address', 'Address byte on the wire (8-bit form)']),
    spi: readouts(['Data byte on MOSI', 'Device reads', 'Sample edge']),
  };
  const notes = {
    uart: '8N1 means 8 data bits, no parity bit (a bit for error checks) and 1 stop bit. The baud rate is the number of bits per second.',
    i2c: 'SDA changes only while SCL is low, except for start and stop. The x axis shows bit cells, not real time.',
    spi: 'CPOL is the idle level of SCK. CPHA selects the first (0) or second (1) clock edge for the sample. The x axis shows bit cells, not real time.',
  };
  const svg = s('svg', { role: 'group' });
  const cellLine = h('p', { class: 'small', style: 'min-height:3em;margin-top:0.5rem' });
  const legend = h('p', { class: 'small soft' });
  const note = h('p', { class: 'small soft', style: 'margin-top:0.8rem' });
  const msg = message();
  let cells = [];
  let selected = -1;

  function pick(i, focus = false) {
    selected = i;
    cells.forEach((c, n) => {
      c.hit.setAttribute('tabindex', n === Math.max(i, 0) ? 0 : -1);
      c.hit.setAttribute('aria-pressed', String(n === i));
      c.back.style.fill = n === i ? 'var(--pink)' : 'transparent';
    });
    cellLine.textContent = i < 0 ? 'Point to a cell, tap it, or use the arrow keys to see its meaning.' : `${cells[i].name}: ${cells[i].info}`;
    if (focus) cells[i].hit.focus();
  }
  /** Registers a cell. The background goes below the lines and the hit area goes above them. */
  function addCell(x, y, w, height, name, info) {
    const i = cells.length;
    const box = { x, y, width: w, height, rx: 4 };
    cells.push({
      name, info,
      back: s('rect', { ...box, style: 'fill:transparent' }),
      hit: s('rect', {
        ...box, fill: 'transparent', role: 'button', 'aria-label': `${name}: ${info}`,
        onclick: () => pick(i), onfocus: () => { if (selected !== i) pick(i); },
        onpointerenter: (e) => { if (e.pointerType === 'mouse') pick(i); },
        onkeydown: (e) => {
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          pick((i + step + cells.length) % cells.length, true);
        },
      }),
    });
  }
  const grid = (x, y1, y2) => s('line', { x1: x, x2: x, y1, y2, 'stroke-width': 1, style: 'stroke:var(--line)' });
  const swatch = (colour, label) => [h('span', { style: 'white-space:nowrap;margin-right:1.2em' }, h('span', { style: `display:inline-block;width:1.4em;height:0.25em;vertical-align:middle;background:var(${colour});margin-right:0.4em` }), label)];

  function drawUart() {
    const byte = data.value, sender = Number(tx.value), receiver = Number(rx.value);
    const r = uartReceive(byte, sender, receiver);
    const w = 46, hi = 74, lo = 126, start = X0 + w;
    const X = (t) => start + t * w;
    const g = [];
    const bits = lsbFirst(byte);
    const all = [['idle', 1, 'the line is high when nobody sends.'],
      ['start', 0, 'the line goes low for one bit time. This edge tells the receiver to start its bit timer.'],
      ...bits.map((b, i) => [`b${i}`, b, `data bit ${i}, value ${b}, weight ${1 << i}.${i === 0 ? ' UART sends the least significant bit first.' : ''}`]),
      ['stop', 1, 'the line is high for one bit time. The receiver uses it to check the frame.'],
      ['idle', 1, 'the line stays high until the next start bit.']];
    all.forEach(([name, level, info], i) => {
      const x = X0 + i * w;
      addCell(x, 4, w, 132, name, info);
      g.push(grid(x, 60, 136), text(x + w / 2, 24, name, { size: 18, fill: '--soft' }), text(x + w / 2, 50, level, { size: 22, bold: true }));
    });
    const pts = [];
    all.forEach(([, level], i) => { const y = level ? hi : lo; pts.push([X0 + i * w, y], [X0 + (i + 1) * w, y]); });
    g.push(path(pts), text(4, 107, 'TX', { anchor: 'start', bold: true }));

    const boxY = 186, end = X(11);
    const colour = r.started && !r.framingError && r.value === byte ? '--good' : '--bad';
    r.samples.forEach(({ t, level }, i) => {
      const bx = X(i) + 3, inView = X(t) <= end;
      if (inView) {
        const y = level ? hi : lo;
        g.push(s('line', { x1: X(t), y1: y, x2: bx + (w - 6) / 2, y2: boxY, 'stroke-width': 1.5, 'stroke-dasharray': '4 4', style: `stroke:var(${colour})` }),
          s('circle', { cx: X(t), cy: y, r: receiver > sender * 20 ? 3 : 5, style: `fill:var(${colour})` }));
      }
      g.push(s('rect', { x: bx, y: boxY, width: w - 6, height: 34, rx: 4, fill: 'none', 'stroke-width': 2, 'stroke-dasharray': inView ? null : '4 4', style: `stroke:var(${colour})` }),
        text(bx + (w - 6) / 2, boxY + 24, level, { size: 21, bold: true }),
        text(bx + (w - 6) / 2, boxY + 56, i === 0 ? 'start' : i === 9 ? 'stop' : `b${i - 1}`, { size: 17, fill: '--soft' }));
    });
    g.push(text(4, boxY + 14, 'receiver', { anchor: 'start', size: 17, bold: true }), text(4, boxY + 33, 'reads', { anchor: 'start', size: 17, bold: true }));

    const time = uartTiming(sender);
    const good = r.started && !r.framingError && r.value === byte && sender === receiver;
    const decoded = r.edge ? (r.started ? `${hex(r.value)} or no byte` : 'no byte or 0xFF') : r.started ? hex(r.value) : 'no byte';
    const out = outs.uart;
    out.set('Receiver decodes', decoded);
    out.node.children[1].firstChild.style.color = good ? '' : 'var(--bad)';
    out.set('Bit time', si(time.bitTime, 's'));
    out.set('Bytes per second', time.bytesPerSecond.toLocaleString('en-US'));
    legend.replaceChildren('Dots on the line are the receiver sample points. ', r.samples[9].t > 11 ? 'Dashed boxes are samples to the right of the drawing, when the line is idle.' : '');
    const ratio = Math.max(sender, receiver) / Math.min(sender, receiver);
    if (good) msg.set(`Both sides use ${sender} baud. Each sample falls in the middle of a bit, so the receiver gets ${hex(byte)}.`);
    else if (receiver > sender) msg.set(`The receiver is ${ratio} times too fast. All 10 samples fall in the start bit, so it reads 0x00. The stop bit is low, and this is a framing error.`, true);
    else if (r.edge) msg.set(`The receiver is ${ratio} times too slow. Its first sample falls exactly on an edge, so a real receiver can read either level. It ignores the start bit, or it reads the idle line as 0xFF.`, true);
    else if (!r.started) msg.set(`The receiver is ${ratio} times too slow. At its first sample the line is already high again. It ignores the start bit and gets no byte.`, true);
    else msg.set(`The receiver is ${ratio} times too slow. Its data samples fall after the byte, when the line is idle and high. It reads ${hex(r.value)}${r.value === byte ? ', which matches only because you sent 0xFF' : ''}.`, true);
    return { g, height: 250, label: `UART frame for ${hex(byte)}. The receiver decodes ${decoded}.` };
  }

  function drawI2c() {
    const byte = data.value, read = rw.value === 'r', ok = present.checked, w = 51;
    const wire = i2cAddressByte(address.value, read);
    const g = [];
    const C = '--ink', D = '--mat', N = '--bad';
    function row(top, items) {
      const clkHi = top + 66, clkLo = top + 104, sdaHi = top + 128, sdaLo = top + 172;
      const scl = [], sda = [];
      items.forEach((it, i) => {
        const x = X0 + i * w;
        addCell(x, top, w, 182, it.name, it.info);
        g.push(grid(x, top + 58, top + 182), text(x + w / 2, top + 20, it.name, { size: 17, fill: '--soft' }));
        const at = (f, y) => [x + f * w, y];
        if (it.kind === 'start') {
          scl.push(at(0, clkHi), at(0.8, clkHi), at(0.8, clkLo), at(1, clkLo));
          sda.push([C, [at(0, sdaHi), at(0.4, sdaHi), at(0.4, sdaLo), at(1, sdaLo)]]);
        } else if (it.kind === 'stop') {
          scl.push(at(0, clkLo), at(0.3, clkLo), at(0.3, clkHi), at(1, clkHi));
          sda.push([C, [at(0, sdaLo), at(0.65, sdaLo), at(0.65, sdaHi), at(1, sdaHi)]]);
        } else {
          scl.push(at(0, clkLo), at(0.25, clkLo), at(0.25, clkHi), at(0.75, clkHi), at(0.75, clkLo), at(1, clkLo));
          const y = it.bit ? sdaHi : sdaLo;
          sda.push([it.by, [at(0, y), at(1, y)]]);
          g.push(text(x + w / 2, top + 48, it.bit, { size: 23, bold: true, fill: it.by }));
        }
      });
      g.push(path(scl, '--soft'));
      sda.forEach(([colour, pts], i) => {
        const before = sda[i - 1]?.[1].at(-1);
        g.push(path(before ? [before, ...pts] : pts, colour, { 'stroke-width': 4 }));
      });
      g.push(text(4, top + 92, 'SCL', { anchor: 'start', bold: true, fill: '--soft' }), text(4, top + 157, 'SDA', { anchor: 'start', bold: true }));
    }
    const stop = { kind: 'stop', name: 'stop', info: 'SDA rises while SCL is high. This ends the transfer.' };
    const first = [{ kind: 'start', name: 'start', info: 'SDA falls while SCL is high. All devices on the bus now listen for an address.' },
      ...msbFirst(address.value, 7).map((bit, i) => ({ name: `A${6 - i}`, bit, by: C, info: `address bit ${6 - i}, value ${bit}.${i === 0 ? ' I2C sends the most significant bit first.' : ''}` })),
      { name: 'R/W', bit: read ? 1 : 0, by: C, info: read ? 'value 1. The controller wants to read from the device.' : 'value 0. The controller wants to write to the device.' },
      ok ? { name: 'ACK', bit: 0, by: D, info: 'the controller releases SDA. The device pulls it low to say "I am here".' }
        : { name: 'NACK', bit: 1, by: N, info: 'the controller releases SDA. No device pulls it low, so the pull-up resistor keeps it high.' }];
    if (!ok) first.push(stop);
    row(4, first);
    if (ok) {
      const from = read ? D : C, who = read ? 'device' : 'controller';
      row(212, [...msbFirst(byte).map((bit, i) => ({ name: `D${7 - i}`, bit, by: from, info: `data bit ${7 - i}, value ${bit}. The ${who} sends it.` })),
        read ? { name: 'NACK', bit: 1, by: C, info: 'the controller leaves SDA high after the last byte that it wants. This is normal and tells the device to stop.' }
          : { name: 'ACK', bit: 0, by: D, info: 'the device pulls SDA low to say that it received the byte.' }, stop]);
    } else g.push(text(X0, 224, 'No data byte. The controller stops after the NACK.', { anchor: 'start', size: 20, fill: '--bad' }));

    outs.i2c.set('7-bit address', hex(address.value));
    outs.i2c.set('Address byte on the wire (8-bit form)', hex(wire));
    legend.replaceChildren(...swatch(C, 'controller sets SDA'), ...(ok ? swatch(D, 'device sets SDA') : swatch(N, 'nobody pulls SDA low')));
    const shift = `The address ${hex(address.value)} moves one place left and the R/W bit fills the last place, so the first byte is ${hex(wire)}. Some datasheets print this 8-bit form.`;
    const reserved = address.value < 0x08 || address.value > 0x77;
    if (!ok) msg.set(`No device answers at ${hex(address.value)}. Check the address, the wires, the power and the pull-up resistors.`, true);
    else if (reserved) msg.set(`${hex(address.value)} is in a range that the I2C specification reserves. Normal devices use 0x08 to 0x77.`, true);
    else msg.set(read ? `${shift} The final NACK is correct: the controller wants no more bytes.` : shift);
    return { g, height: ok ? 398 : 240, label: `I2C ${read ? 'read' : 'write'}, address ${hex(address.value)}, ${ok ? `data ${hex(byte)}` : 'no device answers'}.` };
  }

  function drawSpi() {
    const byte = data.value, back = reply.value, m = Number(mode.value), dm = Number(devMode.value);
    const c = spiMode(m), d = spiMode(dm), got = spiDeviceRead(byte, m, dm);
    const w = 55, g = [];
    const lanes = { CS: 40, SCK: 98, MOSI: 176, MISO: 236 };
    const H = 38;
    const y = (lane, level) => lanes[lane] + (level ? 0 : H);
    const out = msbFirst(byte), inn = msbFirst(back);
    const X = (i) => X0 + (i + 1) * w; // left edge of bit cell i
    const end = X0 + 10 * w;
    addCell(X0, 4, w, 278, 'select', 'CS goes low. This selects one device. SCK is at its idle level.');
    out.forEach((b, i) => addCell(X(i), 4, w, 278, `bit ${7 - i}`, `MOSI carries ${b} to the device. MISO carries ${inn[i]} to the controller at the same time.${i === 0 ? ' The most significant bit is first.' : ''}`));
    addCell(X(8), 4, w, 278, 'release', 'CS goes high. The transfer ends and the device releases MISO.');
    for (let i = 0; i < 10; i++) {
      const x = X0 + i * w;
      g.push(grid(x, 32, 282), text(x + w / 2, 22, i === 0 || i === 9 ? 'CS' : `b${8 - i}`, { size: 18, fill: '--soft' }));
    }
    for (const lane of Object.keys(lanes)) g.push(text(4, lanes[lane] + H / 2 + 7, lane, { anchor: 'start', bold: true }));
    const csFall = X0 + w / 2, csRise = X(8) + w / 2;
    g.push(path([[X0, y('CS', 1)], [csFall, y('CS', 1)], [csFall, y('CS', 0)], [csRise, y('CS', 0)], [csRise, y('CS', 1)], [end, y('CS', 1)]]));
    const clk = [[X0, y('SCK', c.cpol)]];
    for (let i = 0; i < 8; i++) {
      const [a, b] = c.cpha === 0 ? [X(i) + w / 2, X(i + 1)] : [X(i), X(i) + w / 2];
      clk.push([a, y('SCK', c.cpol)], [a, y('SCK', !c.cpol)], [b, y('SCK', !c.cpol)], [b, y('SCK', c.cpol)]);
    }
    clk.push([end, y('SCK', c.cpol)]);
    g.push(path(clk));
    // With CPHA 0 the first bit must be ready before the first edge, so it starts when CS falls.
    const from = c.cpha === 0 ? csFall : X(0);
    for (const [lane, bits, colour] of [['MOSI', out, '--ink'], ['MISO', inn, '--mat']]) {
      const mid = lanes[lane] + H / 2;
      const dash = { 'stroke-dasharray': '3 6', 'stroke-width': 2 };
      const pts = [[from, y(lane, bits[0])]];
      bits.forEach((b, i) => { if (i) pts.push([X(i), y(lane, b)]); pts.push([X(i + 1), y(lane, b)]); });
      g.push(path([[X0, mid], [from, mid]], '--soft', dash), path([[X(8), mid], [end, mid]], '--soft', dash), path(pts, colour));
      bits.forEach((b, i) => g.push(text(X(i) + w / 2, mid + 7, b, { size: 20, bold: true, fill: colour })));
    }
    for (let i = 0; i < 8; i++) {
      g.push(triangle(X(i) + w / 2, 156, '--good'));
      if (!got.reliable) g.push(triangle(c.cpha === 0 ? X(i + 1) : X(i), 156, '--bad'));
    }
    const read = got.reliable ? hex(got.value) : 'not reliable';
    outs.spi.set('Device reads', read);
    outs.spi.node.children[1].firstChild.style.color = got.reliable ? '' : 'var(--bad)';
    outs.spi.set('Sample edge', c.sampleEdge);
    legend.replaceChildren('Green triangles: the controller samples here. ', got.reliable ? '' : 'Red triangles: the device samples here. ', 'Dashed line: the level is not important.');
    if (m === dm) msg.set(`Mode ${m}: SCK idles ${c.cpol ? 'high' : 'low'}, and both sides sample on the ${c.sampleEdge} edge. The data is stable at each sample.`);
    else if (got.reliable) msg.set(`Modes ${m} and ${dm} both sample on the ${c.sampleEdge} edge, so MOSI reads correctly here. The idle clock level is different, so the device can still lose a bit on MISO. Set the same mode on both sides.`, true);
    else msg.set(`The device samples on the ${d.sampleEdge} edge, at the moment when MOSI changes. It can read ${bin(byte)} or the shifted bits ${got.shifted} (x is unknown). Set the same mode on both sides.`, true);
    return { g, height: 286, label: `SPI mode ${m}, MOSI ${hex(byte)}, MISO ${hex(back)}. The device reads: ${read}.` };
  }

  let lastBus = '';
  function draw() {
    const id = bus.value;
    if (id !== lastBus) selected = -1;
    lastBus = id;
    cells = [];
    for (const k of Object.keys(groups)) { groups[k].hidden = k !== id; outs[k].node.hidden = k !== id; }
    note.textContent = notes[id];
    const { g, height, label } = { uart: drawUart, i2c: drawI2c, spi: drawSpi }[id]();
    svg.setAttribute('viewBox', `0 0 ${W} ${height}`);
    svg.setAttribute('aria-label', label);
    svg.replaceChildren(...cells.map((c) => c.back), ...g, ...cells.map((c) => c.hit));
    const b = data.value;
    const ascii = b >= 0x21 && b <= 0x7e ? ` "${String.fromCharCode(b)}"` : b === 0x20 ? ' space' : '';
    outs[id].set(id === 'spi' ? 'Data byte on MOSI' : 'Data byte', `${hex(b)} = ${bin(b)}${ascii}`);
    pick(Math.min(selected, cells.length - 1));
  }

  root.append(controls(bus.node, data.node), h('div', { style: 'margin-top:1rem' }, svg), legend, cellLine, msg.node,
    groups.uart, groups.i2c, groups.spi, outs.uart.node, outs.i2c.node, outs.spi.node, note);
  draw();
}
