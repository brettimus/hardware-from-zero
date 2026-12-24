/**
 * Browser features that older browsers do not have. Each feature is checked once.
 * The game needs WebGL 2 only. Everything here has a fallback.
 */

/** Popovers that are open now. The `beforetoggle` event keeps the list, so that a browser without `:popover-open` also works. */
const openPopovers = new Set<HTMLElement>();
let prepared = false;

function supportsSelector(selector: string): boolean {
  try { document.querySelector(selector); return true; } catch { return false; }
}

/** Call it before the interface is made. It adds the Popover API when the browser does not have it. */
export function prepareBrowser(): void {
  if (prepared) return;
  prepared = true;
  const api = 'showPopover' in HTMLElement.prototype;
  if (api && supportsSelector(':popover-open')) return;
  document.addEventListener('beforetoggle', (e) => {
    const n = e.target as HTMLElement;
    if (!n.hasAttribute('popover')) return;
    if ((e as ToggleEvent).newState === 'open') openPopovers.add(n); else openPopovers.delete(n);
  }, true);
  if (!api) addPopoverApi();
}

export function popoverOpen(): boolean {
  for (const n of openPopovers) if (!n.isConnected) openPopovers.delete(n);
  return openPopovers.size > 0 || (supportsPopoverOpen() && !!document.querySelector('[popover]:popover-open'));
}
let selectorWorks: boolean | null = null;
const supportsPopoverOpen = () => (selectorWorks ??= supportsSelector(':popover-open'));

/** True when the player can see the element. It does the same as checkVisibility(), which older browsers do not have. */
export function isShown(n: HTMLElement): boolean {
  return n.isConnected && n.getClientRects().length > 0 && getComputedStyle(n).visibility === 'visible';
}

/** The part of the Popover API that the game uses: show, hide, the button of a popover, Escape, and a press outside. */
function addPopoverApi(): void {
  document.head.append(Object.assign(document.createElement('style'), {
    textContent: '[popover]:not([data-popover-shown]) { display: none !important; } [popover][data-popover-shown] { z-index: 20; }',
  }));
  const tell = (n: HTMLElement, type: string, open: boolean) =>
    n.dispatchEvent(Object.assign(new Event(type), { newState: open ? 'open' : 'closed', oldState: open ? 'closed' : 'open' }));
  function set(n: HTMLElement, open: boolean): void {
    if (open === n.hasAttribute('data-popover-shown')) return;
    if (open) [...openPopovers].forEach((other) => set(other, false));
    tell(n, 'beforetoggle', open);
    n.toggleAttribute('data-popover-shown', open);
    if (open) {
      // The place is in window coordinates. The game area can be the reference of the browser.
      const top = parseFloat(n.style.top), off = n.getBoundingClientRect().top - top;
      if (off) n.style.top = `${top - off}px`;
      n.focus({ preventScroll: true });
    }
    tell(n, 'toggle', open);
  }
  const proto = HTMLElement.prototype;
  proto.showPopover = function (this: HTMLElement) { set(this, true); };
  proto.hidePopover = function (this: HTMLElement) { set(this, false); };
  const targetOf = (e: Event) => (e.target as Element | null)?.closest?.('button')?.popoverTargetElement as HTMLElement | null | undefined;
  document.addEventListener('click', (e) => { const n = targetOf(e); if (n) set(n, !n.hasAttribute('data-popover-shown')); });
  document.addEventListener('pointerdown', (e) => {
    for (const n of [...openPopovers]) if (!n.contains(e.target as Node) && targetOf(e) !== n) set(n, false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !openPopovers.size) return;
    e.preventDefault();
    e.stopPropagation();
    [...openPopovers].forEach((n) => set(n, false));
  }, true);
}
