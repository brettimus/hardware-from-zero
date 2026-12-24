/** The shop screen: the parts list of the order beside the stalls. */
import type { Action, PartType, ProjectDef, SessionView, SlotDef, StallItem } from '../contract';
import { formatValue, formatYuan, getPart, BAND_COLORS } from '../data/parts';
import { canAfford, fits, emergencyAction, matchBag, needList, priceFen, stallsFor } from '../game/market';
import { BANDS, kindWord, markingText, partIcon } from './partIcon';
import { namePanel } from './shell';
import './market.css';

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.filter((c): c is Node | string => !!c));
  return e;
}

const PACKAGE_TEXT: Record<PartType['package'], string> = {
  'axial': 'Axial: one wire at each end', 'led-5mm': '5 mm, two leads', 'radial-cap': 'Radial can: two leads',
  'disc-cap': 'Disc, two leads', 'dip-8': 'DIP-8: two rows of 4 leads', 'header': 'Pin header, 2.54 mm pitch',
  'to-92': 'TO-92, 3 leads', 'to-220': 'TO-220: 3 leads, metal tab', 'coin-holder': 'Through-hole, 2 leads',
  'slide-switch': 'Through-hole, 3 leads', 'terminal-2': 'Through-hole, 5.08 mm pitch', 'wire-pair': 'Two loose wires',
  '0805': '0805 chip, 2.0 × 1.25 mm', 'sot-23': 'SOT-23: 3 small leads', 'sot-23-5': 'SOT-23-5: 5 small leads',
  'jst-ph-2': 'Surface mount, 2.0 mm pitch', 'module-edge': 'Edge pads, 1.27 mm pitch', 'breakout-4': '4 edge pads, 2.54 mm pitch',
};
const packageText = (p: { package: PartType['package']; pins: number }) =>
  p.package === 'header' ? `1 × ${p.pins} pin header, 2.54 mm pitch` : PACKAGE_TEXT[p.package];

/** A part with nothing printed on it cannot be read, so its drawer always says what it is. */
const unreadable = (p: PartType) => !p.marking && p.kind !== 'led';

function drawerLabel(item: StallItem): string {
  const p = getPart(item.partId);
  return item.label?.trim() || (unreadable(p) ? p.short : '');
}
/** True when the label already tells the player what the part is, so that the shop can state it too. */
function isNamed(p: PartType, label: string): boolean {
  const flat = (s: string) => s.toLowerCase().replace(/\s/g, '');
  return unreadable(p) || p.kind === 'led' || flat(label).includes(flat(p.short));
}
function rating(p: PartType): string {
  const v = p.props ?? {};
  if (p.kind === 'resistor') return p.package === '0805' ? '1/8 W' : '1/4 W';
  if (p.kind === 'capacitor') return p.marking?.text ? '' : `Up to ${v.voltsMax} V`;
  if (p.kind === 'led') return `${v.vf} V, up to ${v.maxMa} mA`;
  if (p.kind === 'diode') return `Up to ${v.voltsMax} V, ${v.maxMa! >= 1000 ? `${v.maxMa! / 1000} A` : `${v.maxMa} mA`}`;
  if (p.kind === 'mosfet') return `On-resistance is specified at a gate voltage of ${v.vgsOn} V`;
  if (v.voltsMax) return `Supply up to ${v.voltsMax} V`;
  return '';
}

function howToRead(p: PartType): (Node | string)[] {
  if (p.marking?.bands) return [
    'Start at the end that is away from the gold band. Bands 1 and 2 are the first two digits. Band 3 is the number of zeros after them. The result is in ohms (Ω). Gold is the tolerance: the real value is within 5% of the printed value.',
  ];
  if (p.kind === 'resistor') return ['The first two digits are the start of the value. The third digit is the number of zeros after them. The result is in ohms (Ω). For example, 681 means 68 and one zero: 680 Ω.'];
  if (p.kind === 'capacitor' && p.marking?.code) return ['The first two digits are the start of the value. The third digit is the number of zeros after them. The result is in picofarads (pF). 1000 pF is 1 nF, and 1000 nF is 1 µF.'];
  if (p.kind === 'capacitor' && p.marking) return ['The can shows the value and the highest safe voltage. Choose a voltage rating well above the supply voltage. The light stripe marks the negative lead (metal leg). The long lead is positive.'];
  if (p.kind === 'capacitor') return ['Ceramic chip capacitors have no print. The drawer label is the only record of the value, so keep these parts in a labelled bag.'];
  if (p.kind === 'led') return [p.package === '0805'
    ? 'The green mark is at the cathode, the negative end. The mark differs between makers, so check it with a meter.'
    : 'The long lead (metal leg) is the anode, the positive side. The flat side of the rim marks the cathode, the negative side.'];
  if (p.kind === 'diode') return ['The band marks the cathode. Current flows toward the band.'];
  if (p.package === 'dip-8') return ['The notch marks the end with pin 1. With the notch on the left, pin 1 is at the lower left. The numbers run counter-clockwise.'];
  if (p.kind === 'mosfet') return ['The printed type number leads to the data sheet. Look there for the on-resistance, and read the row for the gate voltage that your controller gives. Some logic-level types are specified only at 4.5 V or 5 V, and not at 3.3 V.'];
  if (p.package === 'sot-23' || p.package === 'sot-23-5') return ['This package is too small for a full type number. The short code stands for the type. The dot marks pin 1.'];
  return [];
}

const colourKey = (used: string[]) => h('table', { class: 'mk-key' },
  h('caption', {}, 'Colour code'),
  h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Colour'), h('th', { scope: 'col' }, 'Digit'), h('th', { scope: 'col' }, 'As band 3'))),
  h('tbody', {}, ...BAND_COLORS.map((c, i) => {
    const sw = h('span', { class: 'mk-swatch' }); sw.style.background = BANDS[c].fill;
    return h('tr', used.includes(c) ? { class: 'used' } : {}, h('th', { scope: 'row' }, sw, `${c[0].toUpperCase()}${c.slice(1)} (${BANDS[c].code})`),
      h('td', {}, String(i)), h('td', {}, i === 0 ? 'No zeros' : i === 1 ? '1 zero' : `${i} zeros`));
  })));

interface Drawer { partId: string; label: string; el: HTMLElement; buy: HTMLButtonElement; back: HTMLButtonElement; bag: HTMLElement; why: HTMLElement }
interface Line { slot: SlotDef; el: HTMLElement; state: HTMLElement; key: string }

export function createMarket(root: HTMLElement, dispatch: (a: Action) => void): { update(view: SessionView): void; destroy(): void } {
  namePanel(root, 'Buy the parts');
  const el = h('section', { class: 'mk', 'aria-label': 'Parts market' });
  const live = h('p', { class: 'mk-live', 'aria-live': 'polite' });
  const dialog = h('dialog', { class: 'mk-look', 'aria-labelledby': 'mk-look-title' });
  root.append(el);

  let project: ProjectDef | null = null;
  let view: SessionView | null = null;
  let drawers: Drawer[] = [];
  let lines: Line[] = [];
  let labels = new Map<string, string>();
  let money!: { wallet: HTMLElement; spent: HTMLElement; count: HTMLElement; need: HTMLElement; go: HTMLButtonElement; extra: HTMLElement };
  let seen = '';
  let before: Record<string, number> = {};

  /** Name of a bought part. It repeats the drawer label and does not decode a marking for the player. */
  const bagName = (id: string) => {
    const p = getPart(id), label = labels.get(id);
    // From the emergency drawer: the part is known to be correct, so name it.
    if (label === undefined) return p.short;
    return isNamed(p, label) ? p.short : `${kindWord(p)}, ${markingText(p).replace(/^[A-Z]/, (c) => c.toLowerCase())}`;
  };

  /** Bought parts, whether in the bag or already on the board. Supplied parts do not count. */
  const ownedParts = (v: SessionView) => {
    const all = { ...v.inventory };
    const need = new Set(lines.map((l) => l.slot.ref));
    for (const pl of Object.values(v.placed)) if (need.has(pl.ref)) all[pl.partId] = (all[pl.partId] ?? 0) + 1;
    return all;
  };

  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  /** The buy button of the open window. */
  let lookBuy: { btn: HTMLButtonElement; note: HTMLElement; partId: string } | null = null;
  function showLookBuy(): void {
    if (!lookBuy || !view) return;
    const { btn, note, partId } = lookBuy, have = view.inventory[partId] ?? 0;
    const ok = canAfford(view.walletFen, partId, getPart(partId).minQty);
    btn.setAttribute('aria-disabled', String(!ok));
    note.textContent = [have ? `${have} in your bag.` : '', ok ? '' : 'Not enough money.'].filter(Boolean).join(' ');
  }

  function look(partId: string, label: string) {
    const p = getPart(partId), named = isNamed(p, label), qty = p.minQty;
    const buy = h('button', { type: 'button', class: 'mk-buy' }, `Buy ${qty} for ${formatYuan(priceFen(p.id, qty))}`);
    buy.onclick = () => { if (buy.getAttribute('aria-disabled') !== 'true') dispatch({ type: 'buy', partId: p.id, qty }); };
    const note = h('p', { role: 'status' });
    lookBuy = { btn: buy, note, partId };
    const close = h('button', { type: 'button', class: 'btn mk-close' }, 'Close');
    close.onclick = () => dialog.close();
    const facts: [string, string][] = [
      ['Marking', p.marking || p.kind === 'led' ? markingText(p).replace(/^[^:]+: /, '') : 'None'],
      ...(named && p.value !== undefined ? [['Value', formatValue(p)] as [string, string]] : []),
      // A short SMD code cannot be decoded by a rule, so the close view gives the data sheet entry.
      ...(!named && p.package.startsWith('sot-23') ? [['Data sheet', p.name] as [string, string]] : []),
      ['Package', packageText(p)],
      ...(rating(p) ? [['Rating', rating(p)] as [string, string]] : []),
      ['Price', `${formatYuan(p.priceFen)} each, at least ${p.minQty}`],
    ];
    const icon = partIcon(p, 260, { key: true });
    dialog.replaceChildren(h('div', { class: 'mk-look-in' },
      h('header', {}, h('h2', { id: 'mk-look-title' }, named ? p.name : label || `${kindWord(p)} from a drawer with no label`), close),
      h('div', { class: 'mk-look-body' },
        h('div', {}, h('div', { class: 'mk-tray big' }, icon),
          h('dl', {}, ...facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))),
        h('div', {},
          h('p', {}, p.blurb),
          howToRead(p).length > 0 && h('h3', {}, 'How to read this part'),
          ...howToRead(p).map((t) => h('p', {}, t)),
          p.marking?.bands && colourKey(p.marking.bands))),
      h('footer', {}, note, buy)));
    showLookBuy();
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function makeDrawer(item: StallItem): Drawer {
    const p = getPart(item.partId), label = drawerLabel(item), qty = p.minQty;
    const spoken = `${label || 'No label'}. ${kindWord(p)}. ${markingText(p)}`;
    const open = h('button', { type: 'button', class: 'mk-tray', 'aria-label': `Look closer. ${spoken}.` }, partIcon(p, 96, { crop: true }), h('span', { 'aria-hidden': 'true' }, 'Look closer'));
    open.onclick = () => look(p.id, label);
    const buy = h('button', { type: 'button', class: 'mk-buy', 'aria-label': `Buy ${qty}. ${spoken}. ${formatYuan(priceFen(p.id, qty))}.` }, `Buy ${qty}`);
    const back = h('button', { type: 'button', class: 'mk-back', hidden: true }, 'Put back');
    const why = h('p', { class: 'mk-why', hidden: true }, 'Not enough money');
    buy.onclick = () => { if (buy.getAttribute('aria-disabled') !== 'true') dispatch({ type: 'buy', partId: p.id, qty }); };
    back.onclick = () => {
      const have = view?.inventory[p.id] ?? 0;
      if (have > 0) dispatch({ type: 'unbuy', partId: p.id, qty: Math.min(qty, have) });
    };
    const bag = h('span', { class: 'mk-have', hidden: true });
    const mark = p.marking?.bands ? markingText(p) : '';
    const node = h('li', { class: 'mk-drawer' },
      h('p', { class: label ? 'mk-label' : 'mk-label none' }, label || 'No label'),
      open, bag,
      h('div', { class: 'mk-facts' },
        mark && h('p', {}, mark), h('p', {}, packageText(p)),
        rating(p) && h('p', {}, rating(p))),
      h('p', { class: 'mk-price' }, h('strong', {}, formatYuan(priceFen(p.id, qty))), qty > 1 ? ` for ${qty}` : ' each'),
      h('div', { class: 'mk-btns' }, buy, back), why);
    return { partId: p.id, label, el: node, buy, back, bag, why };
  }

  function makeLine(slot: SlotDef): Line {
    const state = h('div', { class: 'mk-state' });
    const node = h('li', { class: 'mk-line' }, h('span', { class: 'mk-dot', 'aria-hidden': 'true' }),
      h('div', { class: 'mk-need' }, h('p', { class: 'mk-want' }, h('strong', {}, slot.ref), ' ', slot.want), h('p', { class: 'mk-pkg' }, packageText(slot)), state));
    return { slot, el: node, state, key: '?' };
  }

  function emergency(line: Line) {
    const { slot } = line;
    const ask = h('button', { type: 'button', class: 'mk-link', 'aria-expanded': 'false' }, 'Emergency drawer');
    ask.setAttribute('aria-label', `Emergency drawer for ${slot.ref}`);
    const take = h('button', { type: 'button', class: 'btn' }, 'Take the part');
    const cancel = h('button', { type: 'button', class: 'mk-link' }, 'Cancel');
    const box = h('div', { class: 'mk-emergency', hidden: true },
      h('p', {}, 'This drawer gives you one correct part for this line. You then cannot earn the third star.'), h('div', { class: 'mk-btns' }, take, cancel));
    const show = (on: boolean) => { box.hidden = !on; ask.hidden = on; ask.setAttribute('aria-expanded', String(on)); (on ? take : ask).focus(); };
    ask.onclick = () => show(true);
    cancel.onclick = () => show(false);
    box.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); show(false); } };
    take.onclick = () => { if (project) dispatch(emergencyAction(project, slot.ref)); };
    return [h('p', { class: 'mk-live' }, 'Not bought yet.'), ask, box];
  }

  function build(v: SessionView) {
    project = v.project;
    seen = '';
    if (dialog.open) dialog.close();
    const stalls = stallsFor(project);
    labels = new Map(stalls.flatMap((s) => s.items.map((i) => [i.partId, drawerLabel(i)] as const)));
    drawers = [];
    lines = needList(project).map(makeLine);
    before = ownedParts(v);
    const given = project.board.slots.filter((s) => s.given);
    const schematic = h('div', { class: 'mk-schematic' });
    schematic.innerHTML = project.schematic; // Trusted markup from src/bench/projects.
    const go = h('button', { type: 'button', class: 'btn main' }, 'Go to the board');
    go.onclick = () => dispatch({ type: 'phase', phase: 'place' });
    money = { wallet: h('strong'), spent: h('strong'), count: h('strong'), need: h('p'), go, extra: h('div', { class: 'mk-extra', hidden: true }) };

    const listTitle = h('h2', { id: 'mk-list-title', tabindex: '-1' }, 'Parts list');
    const toList = h('button', { type: 'button', class: 'mk-link' }, 'See the list');
    toList.onclick = () => { listTitle.focus({ preventScroll: true }); listTitle.scrollIntoView({ block: 'start' }); };

    el.replaceChildren(
      h('div', { class: 'mk-cols' },
        h('aside', { class: 'mk-list', 'aria-labelledby': 'mk-list-title' },
          listTitle,
          h('p', { class: 'mk-order' }, `${project.title}. A lead is the metal leg of a part.`),
          h('ul', { class: 'mk-lines' }, ...lines.map((l) => l.el)),
          given.length > 0 && h('p', { class: 'mk-given' }, `Supplied with the kit: ${given.map((s) => `${s.ref} ${getPart(s.given!).short}`).join(', ')}.`),
          money.extra,
          project.schematic && h('details', {}, h('summary', {}, 'Schematic'), schematic)),
        h('div', { class: 'mk-stalls' }, h('div', { class: 'mk-need-bar' }, money.need, toList), ...stalls.map((s) => {
          const made = s.items.map(makeDrawer);
          drawers.push(...made);
          return h('section', { class: 'mk-stall', 'aria-label': s.name },
            h('header', {}, h('h2', {}, s.name), h('p', {}, s.blurb)),
            h('ul', { class: 'mk-cabinet' }, ...made.map((d) => d.el)));
        }))),
      h('footer', { class: 'mk-bar' },
        h('dl', {},
          h('div', {}, h('dt', {}, 'Wallet'), h('dd', {}, money.wallet)),
          h('div', {}, h('dt', {}, 'Spent'), h('dd', {}, money.spent, h('span', {}, ` of ${formatYuan(project.shop?.budgetFen ?? 0)}`))),
          h('div', {}, h('dt', {}, 'Lines filled'), h('dd', {}, money.count, h('span', {}, ` of ${lines.length}`)))),
        go),
      live, dialog);
  }

  /**
   * matchBag() leaves out a part with a value that is far from the correct one. That tells the player that the choice is wrong.
   * So a part of the right kind that no line uses also fills an open line.
   */
  function looseMatch(p: ProjectDef, owned: Record<string, number>) {
    const { lines: used, extra } = matchBag(p, owned);
    const left = extra.filter((id) => {
      const part = getPart(id);
      const open = needList(p).filter((s) => !used[s.ref] && fits(part, s) && getPart(s.answer).kind === part.kind);
      for (const s of open.slice(0, owned[id])) used[s.ref] = id;
      return open.length === 0;
    });
    return { lines: used, extra: left };
  }
  /** Parts with a value that the player works out from the order. The question is the same for a correct and a wrong value. */
  const askValue = (id: string) => { const p = getPart(id); return (p.kind === 'resistor' || p.kind === 'capacitor') && !!p.marking && labels.has(id) && !isNamed(p, labels.get(id)!); };

  function announce(owned: Record<string, number>, v: SessionView) {
    const said: string[] = [];
    for (const id of new Set([...Object.keys(before), ...Object.keys(owned)])) {
      const d = (owned[id] ?? 0) - (before[id] ?? 0);
      if (d > 0) said.push(`Added ${d}: ${bagName(id)}.`);
      if (d < 0) said.push(`Put back ${-d}: ${bagName(id)}.`);
    }
    if (said.length) live.textContent = `${said.join(' ')} Wallet ${formatYuan(v.walletFen)}.`;
    before = owned;
  }

  function update(v: SessionView) {
    view = v;
    if (v.project !== project) build(v);
    const owned = ownedParts(v);
    // Called up to once per frame, so do nothing when the shop data is the same.
    const now = JSON.stringify([v.walletFen, v.spentFen, v.inventory, owned]);
    if (now === seen) return;
    seen = now;

    showLookBuy();
    const match = looseMatch(v.project, owned);
    for (const line of lines) {
      const id = match.lines[line.slot.ref];
      const key = id ? `${id}*${owned[id]}` : '';
      if (key === line.key) continue;
      const lostFocus = line.state.contains(document.activeElement);
      line.key = key;
      line.el.classList.toggle('got', !!id);
      line.state.replaceChildren(...(id
        ? [h('div', { class: 'mk-got' }, h('span', { class: 'mk-tray small' }, partIcon(getPart(id), 48)), h('p', {}, h('strong', {}, `Bought ${owned[id]}:`), ' ', bagName(id), askValue(id) && '. Does its value match this line?'))]
        : emergency(line)));
      if (lostFocus) {
        const next = el.querySelector<HTMLElement>('.mk-line:not(.got) .mk-link');
        (next ?? money.go).focus();
      }
    }
    money.extra.hidden = match.extra.length === 0;
    money.extra.replaceChildren(h('h3', {}, 'Other parts in your bag'), h('ul', {}, ...match.extra.map((id) => h('li', {}, `${owned[id]} × ${bagName(id)}`))));

    for (const d of drawers) {
      const have = v.inventory[d.partId] ?? 0, qty = getPart(d.partId).minQty;
      const ok = canAfford(v.walletFen, d.partId, qty);
      d.buy.setAttribute('aria-disabled', String(!ok));
      d.why.hidden = ok;
      d.bag.hidden = have === 0;
      d.bag.textContent = `${have} in bag`;
      d.el.classList.toggle('mine', have > 0);
      if (have === 0 && document.activeElement === d.back) d.buy.focus();
      d.back.hidden = have === 0;
      d.back.setAttribute('aria-label', `Put back ${Math.min(qty, have)}. ${d.label || 'No label'}. ${markingText(getPart(d.partId))}.`);
    }

    const filled = Object.keys(match.lines).length;
    money.wallet.textContent = formatYuan(v.walletFen);
    money.spent.textContent = formatYuan(v.spentFen);
    money.spent.classList.toggle('over', v.spentFen > (v.project.shop?.budgetFen ?? Infinity));
    money.count.textContent = String(filled);
    const open = lines.filter((l) => !match.lines[l.slot.ref]).map((l) => l.slot);
    money.need.replaceChildren(...(open.length === 0 ? ['You have a part for each line.']
      : ['Still needed: ', h('strong', {}, open.map((s) => s.ref).join(', ')), ...(open.length === 1 ? [` ${open[0].want}`] : [])]));
    money.go.classList.toggle('main', open.length === 0);
    announce(owned, v);
  }

  return {
    update,
    destroy() { if (dialog.open) dialog.close(); el.remove(); project = null; view = null; },
  };
}
