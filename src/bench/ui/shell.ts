/**
 * The game shell: the canvas, the overlay regions and the modal window.
 * Also holds the small DOM helpers that the other files in ui/ use.
 */
import './bench.css';

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | ((e: any) => void)>;

/**
 * Create an element. Keys that start with "on" add listeners. `html` sets trusted inner markup.
 * A false, null or undefined value leaves the attribute out; true writes an empty attribute.
 */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = String(v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) n.append(c);
  return n;
}

/** The interface updates on every frame, so these write to the DOM only when the value changes. */
export function setText(n: Node, text: string): void {
  if (n.textContent !== text) n.textContent = text;
}
export function setAttr(n: Element, name: string, value: string | null): void {
  if (value === null) { if (n.hasAttribute(name)) n.removeAttribute(name); }
  else if (n.getAttribute(name) !== value) n.setAttribute(name, value);
}
export function setHidden(n: HTMLElement, hidden: boolean): void {
  if (n.hidden !== hidden) n.hidden = hidden;
}

/**
 * A button for use beside the canvas. After a pointer click it gives up the focus, so that the next
 * Space or Enter goes to the game and does not press the same button again. Keyboard users keep the focus.
 * A button with aria-disabled="true" stays focusable and does nothing.
 */
export function gameButton(attrs: Attrs, onPress: () => void, ...kids: Child[]): HTMLButtonElement {
  const b = el('button', { type: 'button', ...attrs }, ...kids);
  b.addEventListener('click', (e) => {
    if (b.getAttribute('aria-disabled') !== 'true') onPress();
    if (e.detail > 0) b.blur();
  });
  return b;
}

/** Write a message to a live region. A repeated message is announced again. */
export function announce(live: HTMLElement, text: string): void {
  if (live.textContent === text) live.textContent = text + '\u00a0';
  else live.textContent = text;
}

export interface Shell {
  canvas: HTMLCanvasElement;
  top: HTMLElement;
  left: HTMLElement;
  right: HTMLElement;
  bottom: HTMLElement;
  /** Side sheet (desktop) or bottom sheet (phone). Scrolls. */
  panel: HTMLElement;
  /** aria-live="polite". */
  live: HTMLElement;
  setPanelOpen(open: boolean): void;
  /** Width in px of the overlays along each edge of the canvas. Use it to centre the joint in the free part. Side cards on desktop are not counted. */
  insets(): { top: number; right: number; bottom: number; left: number };
  destroy(): void;
}

export function createShell(root: HTMLElement): Shell {
  const canvas = el('canvas', { class: 'sb-canvas', tabindex: 0, 'aria-label': 'Workbench with the circuit board' });
  const top = el('header', { class: 'sb-top' });
  const left = el('div', { class: 'sb-left' });
  const right = el('div', { class: 'sb-right' });
  const bottom = el('div', { class: 'sb-bottom' });
  const panel = el('section', { class: 'sb-panel', 'aria-label': 'Project panel', tabindex: -1, hidden: true });
  const live = el('div', { class: 'sb-hush', 'aria-live': 'polite', role: 'status' });
  const shell = el('div', { class: 'sb-shell' },
    canvas,
    el('div', { class: 'sb-grid' }, top, left, right, bottom, panel),
    live,
  );
  root.append(shell);

  return {
    canvas, top, left, right, bottom, panel, live,
    setPanelOpen(open) {
      if (open === !panel.hidden) return;
      const hadFocus = panel.contains(document.activeElement);
      panel.hidden = !open;
      shell.toggleAttribute('data-panel-open', open);
      if (open) panel.scrollTop = 0;
      else if (hadFocus) canvas.focus({ preventScroll: true });
    },
    insets() {
      const box = shell.getBoundingClientRect();
      const phone = box.width <= 720;
      const rect = (n: Element | null) => { const r = n?.getBoundingClientRect(); return r?.height ? r : null; };
      const above = [top, phone && shell.querySelector('.sb-heat')].map((n) => (n && rect(n)?.bottom) || box.top);
      const below = [shell.querySelector('.sb-action'), ...(phone ? [panel, shell.querySelector('.sb-iron'), shell.querySelector('.sb-tray')] : [])]
        .map((n) => rect(n)?.top ?? box.bottom);
      return {
        top: Math.max(...above) - box.top,
        right: phone ? 0 : box.right - (rect(panel)?.left ?? box.right),
        bottom: box.bottom - Math.min(...below),
        left: 0,
      };
    },
    destroy() { shell.remove(); },
  };
}

export interface Modal {
  /** Mount the content here. */
  body: HTMLElement;
  open(): void;
  close(): void;
  readonly isOpen: boolean;
  destroy(): void;
}

/** A window over the game, for the level list, the settings and the cards. The browser keeps the focus inside and closes it on Escape. */
export function createModal(root: HTMLElement, opts: { label: string; wide?: boolean; onClose?: () => void }): Modal {
  const body = el('div', { class: 'sb-modal-body', tabindex: -1, autofocus: true });
  const dialog = el('dialog', { class: opts.wide ? 'sb-modal sb-modal-wide' : 'sb-modal', 'aria-label': opts.label },
    el('button', { type: 'button', class: 'sb-close', 'aria-label': 'Close', html: ICON.close, onclick: () => dialog.close() }),
    body,
  );
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => opts.onClose?.());
  root.append(dialog);
  return {
    body,
    open() { if (!dialog.open) { dialog.showModal(); body.scrollTop = 0; } },
    close() { dialog.close(); },
    get isOpen() { return dialog.open; },
    destroy() { dialog.remove(); },
  };
}

export const svg = (inner: string, box = '0 0 24 24'): string =>
  `<svg viewBox="${box}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const ICON = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  // Three kit bags on a rail.
  levels: svg('<path d="M4 5h16"/><path d="M5 9h5v10H5zM14 9h5v10h-5z"/><path d="M7.5 5v4M16.5 5v4"/>'),
  settings: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  soundOn: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
  soundOff: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  help: svg('<path d="M8.8 9.2a3.3 3.3 0 1 1 4.9 2.9c-1.1.6-1.7 1.2-1.7 2.4"/><path d="M12 18v.1"/>'),
  iron: svg('<path d="M4 20l3.2-4.6 1.4 1.4z"/><path d="M7.6 15.2l5-5 1.3 1.3-5 5"/><path d="M12 9.4l2.6 2.6L20.5 6.2 17.8 3.5z"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  lock: svg('<path d="M6 11h12v9H6z"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
};

/** Money in fen as text, for example 1250 to "¥12.50". */
export const yuan = (fen: number): string => `${fen < 0 ? '-' : ''}¥${(Math.abs(fen) / 100).toFixed(2)}`;
