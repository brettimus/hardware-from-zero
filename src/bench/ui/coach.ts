import type { SessionView } from '../contract';
import { ICON, announce, el, focusBoard, gameButton, setAttr, setHidden, setText } from './shell';

/**
 * The coach bubble: one short piece of advice above the prompt line. The player can hide it.
 * In the compact layout it is a strip of one line, with a button that shows all of the text.
 */
export function createCoach(root: HTMLElement, live?: HTMLElement) {
  const text = el('p');
  let shown: string | null = null;
  let hidden: string | null = null;
  let phase = '';
  const more = gameButton({ class: 'sb-coach-more', 'aria-label': 'Show all of this advice', 'aria-expanded': 'false', html: ICON.down }, () => setOpen(!bubble.hasAttribute('data-open')));
  const bubble = el('div', { class: 'sb-coach', hidden: true }, text, more,
    gameButton({ class: 'sb-coach-close', 'aria-label': 'Hide this advice', html: ICON.close }, (e) => {
      hidden = shown;
      // After a key press the focus goes to the board, or to the main button of the other steps. See setHidden().
      if (e.detail === 0 && phase === 'solder') focusBoard(bubble);
      if (e.detail === 0) setHidden(bubble, true); else bubble.hidden = true;
    }),
  );
  function setOpen(open: boolean): void {
    bubble.toggleAttribute('data-open', open);
    more.setAttribute('aria-expanded', String(open));
    more.setAttribute('aria-label', open ? 'Show one line of this advice' : 'Show all of this advice');
  }
  /** The button is there only when the line cuts the text. */
  const fit = () => { if (!bubble.hasAttribute('data-open') && !bubble.hidden) setAttr(bubble, 'data-cut', text.scrollWidth > text.clientWidth + 1 ? '' : null); };
  const sizes = new ResizeObserver(fit);
  sizes.observe(text);
  root.append(bubble);
  return {
    update(view: SessionView) {
      phase = view.phase;
      const c = view.coach;
      const key = c && `${c.id}\n${c.text}`;
      const fresh = key !== shown;
      if (fresh) {
        shown = key;
        hidden = null;
        if (c) {
          setOpen(false);
          setText(text, c.text);
          if (live) announce(live, c.text);
        }
      }
      setHidden(bubble, !c || hidden === key);
      if (fresh) fit();
    },
    destroy() { sizes.disconnect(); bubble.remove(); },
  };
}
