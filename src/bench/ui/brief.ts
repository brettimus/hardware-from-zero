/**
 * Brief panel: what the player builds and why, the schematic, and the parts list.
 * The small DOM helpers at the top are shared by the other phase panels.
 */
import './panels.css';
import type { Action, JointReport, PadDef, PartType, SessionView, SlotDef } from '../contract';
import { LIQUIDUS } from '../contract';
import { formatYuan, getPart } from '../data/parts';
import { h, s } from '../../widgets/lib.js';
import { namePanel } from './shell';

export type Dispatch = (a: Action) => void;
export interface Panel { update(view: SessionView): void; destroy(): void }

// ------------------------------------------------------------ shared helpers

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Catalogue entry, or null when the id is unknown. */
export function partInfo(id: string | undefined): PartType | null {
  if (!id) return null;
  try { return getPart(id) ?? null; } catch { return null; }
}

export const slotOrder = (view: SessionView): SlotDef[] => view.project.board.slots;
export const padLabel = (pad: PadDef): string => `${pad.slot} pad ${pad.index}`;

type IconName = 'good' | 'usable' | 'rework' | 'look' | 'none' | 'dot' | 'flag' | 'radio';
const ICONS: Record<IconName, string[]> = {
  good: ['M3 8.5 6.5 12 13 4.5'],
  usable: ['M8 2.5 14 13.5H2Z', 'M8 6.5v3.4', 'M8 11.6v.2'],
  rework: ['M4 4l8 8', 'M12 4l-8 8'],
  look: ['M1.5 8C4.5 3.2 11.5 3.2 14.5 8 11.5 12.8 4.5 12.8 1.5 8Z', 'M8 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2'],
  none: ['M4 8h8'],
  dot: ['M8 5.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2'],
  flag: ['M8 2.2a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 1 0 0-11.6', 'M8 5v3.6', 'M8 10.8v.2'],
  radio: ['M8 13V8', 'M5.2 10.2a4 4 0 1 1 5.6 0', 'M3 12a7 7 0 1 1 10 0'],
};
/** A decorative 16 px icon. The meaning is always in the text beside it. */
export function icon(name: IconName): SVGSVGElement {
  return s('svg', { viewBox: '0 0 16 16', class: `sbp-ico sbp-ico-${name}`, 'aria-hidden': 'true' },
    ICONS[name].map((d) => s('path', { d }))) as SVGSVGElement;
}

export const GRADE_WORD: Record<JointReport['grade'], string> = { good: 'Good', usable: 'Usable', rework: 'Rework' };

/**
 * A part of a panel that is drawn again only when its key changes.
 * Panels receive update() on every frame, so an unchanged key must do no DOM work.
 * Keyboard focus moves to the element with the same data-f value, or to the
 * element marked data-next, or to the main button, or to the section itself.
 * It never moves to some other button: a second Enter would press that one.
 */
export function section(el: HTMLElement): (key: string, draw: () => (Node | null)[]) => boolean {
  let last: string | null = null;
  return (key, draw) => {
    if (key === last) return false;
    last = key;
    const had = el.contains(document.activeElement) && document.activeElement !== el;
    const f = had ? (document.activeElement as HTMLElement).dataset.f : undefined;
    el.replaceChildren(...draw().filter((n): n is Node => n !== null));
    if (had) {
      const same = f ? el.querySelector<HTMLElement>(`[data-f="${CSS.escape(f)}"]:not(:disabled)`) : null;
      const next = same ?? el.querySelector<HTMLElement>('[data-next]:not(:disabled)') ?? el.querySelector<HTMLElement>('.btn.main:not(:disabled)');
      if (!next) el.tabIndex = -1;
      (next ?? el).focus({ preventScroll: true });
      if (!same) reveal(next ?? el);
    }
    return true;
  };
}

/**
 * Hold the updates of a panel while the player presses one of its buttons. An update can move or replace the button, and
 * then the release does not make a click. The latest view is drawn after the click.
 */
export function steady(el: HTMLElement, update: (view: SessionView) => void): Panel {
  let press: number | null = null;
  let late: SessionView | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const off = new AbortController();
  const free = () => {
    press = null;
    if (late) { const v = late; late = null; update(v); }
  };
  const on = (type: string, fn: (e: PointerEvent) => void) => window.addEventListener(type, fn as (e: Event) => void, { capture: true, signal: off.signal });
  on('pointerdown', (e) => {
    const mine = el.contains((e.target as Element).closest?.('button') ?? null);
    if (!mine && e.pointerId !== press) return;
    clearTimeout(timer);
    if (mine) press = e.pointerId; else free();
  });
  // On a touch screen the click can come a little later than the release.
  const release = (e: PointerEvent) => { if (e.pointerId === press) { clearTimeout(timer); timer = setTimeout(free, 100); } };
  on('pointerup', release);
  on('pointercancel', release);
  // The handler of the button runs after this one, and its own update must not wait.
  on('click', () => { if (press === null) return; press = null; clearTimeout(timer); timer = setTimeout(free); });
  on('blur', () => { clearTimeout(timer); free(); });
  return {
    update(view) { if (press !== null) late = view; else { late = null; update(view); } },
    destroy() { off.abort(); clearTimeout(timer); el.remove(); },
  };
}

/** Scroll the panel so that this element shows. When it is taller than the panel, its top shows. */
export function reveal(n: HTMLElement): void {
  const box = n.closest<HTMLElement>('.sb-panel');
  let room = Infinity;
  if (box) {
    const foot = box.querySelector<HTMLElement>('.sbp-foot');
    if (foot) box.style.scrollPaddingBottom = `${foot.offsetHeight + 10}px`;
    const css = getComputedStyle(box);
    room = box.clientHeight - (parseFloat(css.scrollPaddingTop) || 0) - (parseFloat(css.scrollPaddingBottom) || 0);
  }
  n.scrollIntoView({ block: n.offsetHeight > room ? 'start' : 'nearest' });
}

/**
 * One Tab stop for a list of many buttons. The arrow keys, Home and End move between the buttons.
 * Call the returned function after each draw. `prefer` finds the first stop.
 */
export function roving(root: HTMLElement, item: string): (prefer?: string) => void {
  let at: string | undefined;
  const items = () => [...root.querySelectorAll<HTMLButtonElement>(item)].filter((b) => !b.disabled);
  const mark = (n: HTMLElement | undefined) => { for (const b of items()) b.tabIndex = b === n ? 0 : -1; at = n?.dataset.f; };
  root.addEventListener('focusin', (e) => {
    const n = (e.target as Element).closest<HTMLElement>(item);
    if (n) mark(n);
  });
  root.addEventListener('keydown', (e) => {
    const list = items(), i = list.indexOf(e.target as HTMLButtonElement);
    if (i < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    let to: HTMLElement | undefined;
    if (e.key === 'ArrowRight') to = list[i + 1];
    else if (e.key === 'ArrowLeft') to = list[i - 1];
    else if (e.key === 'Home') to = list[0];
    else if (e.key === 'End') to = list[list.length - 1];
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const down = e.key === 'ArrowDown', a = list[i].getBoundingClientRect();
      const far = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return { y: down ? r.top - a.top : a.top - r.top, x: Math.abs(r.left - a.left) }; };
      to = list.map((b) => ({ b, ...far(b) })).filter((q) => q.y > 4).sort((p, q) => p.y - q.y || p.x - q.x)[0]?.b;
    } else return;
    e.preventDefault();
    if (!to) return;
    to.focus({ preventScroll: true });
    reveal(to);
  });
  return (prefer) => {
    const list = items();
    mark(list.find((b) => b === document.activeElement) ?? list.find((b) => prefer && b.matches(prefer)) ?? list.find((b) => b.dataset.f === at) ?? list[0]);
  };
}

/** A line that a screen reader announces when its text changes. */
export function liveLine(cls: string): { node: HTMLElement; set(text: string): void } {
  const node: HTMLElement = h('p', { class: cls, 'aria-live': 'polite' });
  return {
    node,
    set(text) {
      if (node.textContent !== text) node.textContent = text;
      node.classList.toggle('sbp-empty', text === '');
    },
  };
}

export function chapterLinks(chapters: { slug: string; label: string }[]): HTMLElement | null {
  if (!chapters.length) return null;
  return h('ul', { class: 'sbp-links' }, chapters.map((c) => h('li', {},
    h('a', { href: `/learn/${c.slug}`, target: '_blank', rel: 'noopener' }, c.label,
      h('span', { class: 'sbp-sr' }, ' (opens in a new tab)')))));
}

// --------------------------------------------------------------------- brief

export function createBrief(root: HTMLElement, dispatch: Dispatch): Panel {
  namePanel(root, 'Read the order');
  const el: HTMLElement = h('div', { class: 'sbp' });
  root.append(el);
  const draw = section(el);

  return {
    update(view) {
      const p = view.project;
      draw(p.id, () => {
        const onBoard = new Set((p.preset?.placed ?? []).map((x) => x.ref));
        const schematic: HTMLElement = h('div', { class: 'sbp-schematic' });
        schematic.innerHTML = p.schematic; // Markup from our own project files.
        const svg = schematic.querySelector('svg');
        if (svg) {
          if (!svg.querySelector('title')) svg.setAttribute('aria-label', `Schematic of ${p.title}`);
          svg.setAttribute('role', 'img');
        }
        const status = (slot: SlotDef) => (onBoard.has(slot.ref) ? 'On the board'
          : slot.given || !p.shop ? 'Supplied' : 'To buy');
        const toBuy = p.board.slots.filter((x) => status(x) === 'To buy').length;
        const fact = (k: string, v: string) => h('div', {}, h('dt', {}, k), h('dd', {}, v));

        return [
          h('p', { class: 'sbp-kicker' }, `Project ${p.n}`),
          h('h2', { class: 'sbp-title' }, p.title),
          h('p', { class: 'sbp-tagline' }, p.tagline),
          h('p', { class: 'sbp-story' }, p.story),
          h('div', { class: 'sbp-lessons' },
            h('h3', {}, 'What you learn'),
            h('ul', {}, p.lessons.map((t) => h('li', {}, t)))),
          h('figure', { class: 'sbp-figure' }, schematic,
            h('figcaption', {}, 'The schematic: a drawing of the electrical connections. Each part has a reference, such as ',
              h('b', {}, p.board.slots[0]?.ref ?? 'R1'), '.')),
          h('h3', {}, 'Parts'),
          h('table', { class: 'sbp-table' },
            h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Ref'), h('th', { scope: 'col' }, 'What the board needs'), h('th', { scope: 'col' }, 'Source'))),
            h('tbody', {}, p.board.slots.map((slot) => h('tr', {},
              h('th', { scope: 'row' }, slot.ref),
              h('td', {}, slot.want),
              h('td', { class: status(slot) === 'To buy' ? 'sbp-tobuy' : 'sbp-soft' }, status(slot)))))),
          h('dl', { class: 'sbp-facts' },
            fact('Supply', p.supply.label),
            fact('Solder', `${p.alloy === 'sac305' ? 'Lead-free' : 'Tin and lead'}, melts at ${LIQUIDUS[p.alloy]} °C`),
            p.shop ? fact('Budget', formatYuan(p.shop.budgetFen)) : null),
          p.chapters.length ? h('h3', {}, 'Related chapters') : null,
          chapterLinks(p.chapters),
          h('div', { class: 'sbp-foot' },
            h('button', { type: 'button', class: 'btn main', onclick: () => dispatch({ type: 'phase', phase: p.shop ? 'shop' : 'place' }) },
              p.shop ? `Go to the shop (${plural(toBuy, 'part')} to buy)` : onBoard.size ? 'Start the repair' : 'Go to the board')),
        ];
      });
    },
    destroy() { el.remove(); },
  };
}
