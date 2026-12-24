import type { SessionView } from '../contract';
import { ICON, announce, el, gameButton, setHidden, setText } from './shell';

/** The coach bubble: one short piece of advice above the prompt line. The player can hide it. */
export function createCoach(root: HTMLElement, live?: HTMLElement) {
  const text = el('p');
  let shown: string | null = null;
  let hidden: string | null = null;
  const bubble = el('div', { class: 'sb-coach', hidden: true }, text,
    gameButton({ class: 'sb-coach-close', 'aria-label': 'Hide this advice', html: ICON.close }, () => {
      hidden = shown;
      bubble.hidden = true;
    }),
  );
  root.append(bubble);
  return {
    update(view: SessionView) {
      const c = view.coach;
      const key = c && `${c.id}\n${c.text}`;
      if (key !== shown) {
        shown = key;
        hidden = null;
        if (c) {
          setText(text, c.text);
          if (live) announce(live, c.text);
        }
      }
      setHidden(bubble, !c || hidden === key);
    },
    destroy() { bubble.remove(); },
  };
}
