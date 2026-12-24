/**
 * Visual check of the shop. Open /bench-harness?h=market
 *   &money=<fen>   starting wallet        &icons=1   sheet of all part icons at 96 px and 48 px
 */
import type { Action, PackageId, ProjectDef, SessionView, SlotDef } from '../contract';
import { PART_LIST, getPart } from '../data/parts';
import { priceFen } from '../game/market';
import { createMarket } from '../ui/market';
import { partIcon } from '../ui/partIcon';

const slot = (ref: string, pkg: PackageId, want: string, answer: string, more: Partial<SlotDef> = {}): SlotDef => ({
  ref, package: pkg, pins: getPart(answer).pins, x: 0, z: 0, rot: 0, mount: 'solder', pads: [], polarized: !!getPart(answer).polarized, want, answer, ...more,
});

const project: ProjectDef = {
  id: 'mock-blinker', n: 3, title: 'Blinker: one flash per second', tagline: '', lessons: [], story: '', chapters: [], alloy: 'sac305',
  board: {
    w: 60, h: 40, thickness: 1.6, color: 'green', solderSide: 'bottom', pads: [], traces: [], silk: [], probes: [],
    slots: [
      slot('U1', 'dip-8', '555 timer IC', 'ic-ne555-dip8', { mount: 'plug', into: 'XU1' }),
      slot('XU1', 'dip-8', 'Socket for the timer', 'soc-dip8', { given: 'soc-dip8' }),
      slot('R1', 'axial', '10 kΩ resistor', 'res-10k-axial'),
      slot('R2', 'axial', 'Resistor that sets about 1 flash per second', 'res-68k-axial'),
      slot('R3', 'axial', '330 Ω resistor', 'res-330r-axial'),
      slot('C1', 'radial-cap', '10 µF capacitor for a 9 V supply', 'cap-10u-radial'),
      slot('C2', 'disc-cap', '10 nF capacitor', 'cap-10n-disc'),
      slot('D1', 'led-5mm', 'Red LED', 'led-red-5mm'),
      slot('BT1', 'wire-pair', '9 V battery wires', 'wire-9v'),
    ],
  },
  supply: { volts: 9, limitMa: 100, label: '9 V battery' },
  schematic: '<svg viewBox="0 0 200 60" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="Mock schematic"><path d="M5 30h40l4-8 8 16 8-16 8 16 8-16 4 8h40"/><path d="M125 18v24l20-12zM145 18v24M145 30h45"/></svg>',
  shop: {
    budgetFen: 1200,
    stalls: [
      { id: 'a', name: 'Resistor counter', blurb: 'Loose resistors in strips of 10. Read the colour bands on the drawers with no label.', items: [
        { partId: 'res-100r-axial', label: '100 Ω' }, { partId: 'res-330r-axial' }, { partId: 'res-1k-axial', label: '1 kΩ' },
        { partId: 'res-10k-axial', label: 'Mixed, 5%' }, { partId: 'res-22k-axial' }, { partId: 'res-68k-axial' }, { partId: 'res-100k-axial' }, { partId: 'res-10k-0805', label: 'Chip resistor' }] },
      { id: 'b', name: 'Capacitors and lights', blurb: 'Check the voltage on the can before you buy.', items: [
        { partId: 'cap-1u-radial' }, { partId: 'cap-10u-radial-6v3', label: '10 µF' }, { partId: 'cap-10u-radial', label: '10 µF' }, { partId: 'cap-100u-radial' },
        { partId: 'cap-10n-disc' }, { partId: 'cap-100n-disc' }, { partId: 'cap-100n-0805' }, { partId: 'led-red-5mm', label: 'Red LED' }, { partId: 'led-green-5mm', label: 'Green LED' }] },
      { id: 'c', name: 'Chips and connectors', blurb: 'ICs, sockets and battery parts, sold one at a time.', items: [
        { partId: 'ic-lm358-dip8', label: '8-pin IC' }, { partId: 'ic-ne555-dip8', label: '8-pin IC' }, { partId: 'soc-dip8' }, { partId: 'mos-irf540n-to220' }, { partId: 'reg-3v3-sot23' }, { partId: 'wire-9v' }] },
    ],
  },
  tools: ['solder'], tips: ['conical'], help: { heatView: 'live', freeRetry: true }, coach: [],
  evaluate: () => ({ works: true, supply: { volts: 9, ma: 0, limited: false }, outputs: [], symptoms: [], summary: '' }),
};

export function mount(root: HTMLElement, params: URLSearchParams): void {
  if (params.has('icons')) {
    const sheet = document.createElement('div');
    sheet.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;padding:8px;font-size:10px;background:#e4e8f1;color:#111';
    for (const p of PART_LIST) {
      const c = document.createElement('div');
      c.style.cssText = 'width:150px';
      c.append(partIcon(p, 96), partIcon(p, 48), document.createElement('br'), p.id);
      sheet.append(c);
    }
    root.append(sheet);
    return;
  }
  const money = Number(params.get('money') ?? project.shop!.budgetFen);
  const view: SessionView = {
    project, phase: 'shop', world: null, side: 'top', tool: 'solder', hand: 'tool', aim: null,
    selection: { joint: null, spot: 'both', feedTarget: 'joint' }, walletFen: money, spentFen: 0, inventory: {}, placed: {},
    meter: { a: null, b: null, reading: null }, power: { on: false, result: null, hintLevel: 0 }, prompt: '', coach: null, habits: {}, score: null,
  };
  const actions: Action[] = [];
  (window as unknown as { __actions: Action[] }).__actions = actions;
  const market = createMarket(root, (a) => {
    actions.push(a);
    if (a.type === 'buy') {
      const cost = priceFen(a.partId, a.qty);
      if (cost > view.walletFen) return;
      view.walletFen -= cost; view.spentFen += cost;
      view.inventory[a.partId] = (view.inventory[a.partId] ?? 0) + (a.qty || 1);
    } else if (a.type === 'unbuy') {
      const back = priceFen(a.partId, a.qty);
      view.walletFen += back; view.spentFen -= back;
      view.inventory[a.partId] -= a.qty;
      if (view.inventory[a.partId] <= 0) delete view.inventory[a.partId];
    }
    market.update(view);
  });
  market.update(view);
}
