import type { Action, SessionView, ToolId } from '../contract';
import { mainAction } from './next';
import { el, gameButton, setAttr, setHidden, svg } from './shell';

/** A tool keeps the same key in every project, also when a project does not have all the tools. */
export const TOOL_KEYS: Record<ToolId, string> = { solder: '1', flux: '2', braid: '3', cutters: '4', meter: '5' };

export const TOOL_NAMES: Record<ToolId, string> = {
  solder: 'Solder wire', flux: 'Flux pen', braid: 'Braid', cutters: 'Cutters', meter: 'Meter',
};

/** Names for the small space below an icon. */
const TOOL_SHORT: Record<ToolId, string> = { solder: 'Wire', flux: 'Flux', braid: 'Braid', cutters: 'Cut', meter: 'Meter' };

const TOOL_USE: Record<ToolId, string> = {
  solder: 'Solder wire. Feed it into the hot joint.',
  flux: 'Flux pen. Flux cleans the metal so that solder can spread.',
  braid: 'Copper braid. Heat it on a joint to remove solder.',
  cutters: 'Cutters. Hold each long lead while you cut it. Cut the leads after you solder.',
  meter: 'Meter. It beeps when two places are connected.',
};

export const TOOL_ICONS: Record<ToolId, string> = {
  // Spool with a loose wire end.
  solder: svg('<path d="M4 4.5h12M4 16.5h12"/><path d="M6 4.5v12M14 4.5v12"/><path d="M6 8l8-1.5M6 11l8-1.5M6 14l8-1.5"/><path d="M14 14.5c4 0 6-1 6 2s-3 4-7 4"/>'),
  // Felt-tip pen and a drop.
  flux: svg('<path d="M10 13.5L17.5 4.5l3 2.6-7.7 8.8z"/><path d="M10 13.5l-2.3 4.7 5.1-2.3"/><path d="M15.5 7l3 2.6"/><path d="M5 17.3c1 1.3 1.5 2 1.5 2.7a1.5 1.5 0 0 1-3 0c0-.7.5-1.4 1.5-2.7z"/>'),
  // Woven strip with a frayed end.
  braid: svg('<path d="M3 8.5h14v7H3z"/><path d="M3 12l3.5-3.5M3.5 15.5l7-7M7.5 15.5l7-7M11.5 15.5l5.5-5.5M3 11.5l4 4M4 8.5l7 7M8 8.5l7 7M12 8.5l5 5" stroke-width="1.1"/><path d="M17 9.5l4-1.5M17 12h4M17 14.5l4 1.5"/>'),
  // Side cutters: jaws at the top, handles below.
  cutters: svg('<path d="M12 9.5C9.5 8.5 8.5 6 9.5 3L12 6.5 14.5 3c1 3 0 5.5-2.5 6.5z"/><circle cx="12" cy="10.5" r="1.3"/><path d="M11 11.5c-3.5 2-4.5 5-4 9.5M13 11.5c3.5 2 4.5 5 4 9.5"/>'),
  meter: svg('<path d="M5 3h10v14H5z"/><path d="M7.5 5.5h5v3h-5z"/><circle cx="10" cy="12.7" r="2"/><path d="M10 12.7l1-1.2"/><path d="M8 17v2.5c0 1 1 1.5 2 1.5h7c2 0 2.5-1 2.5-3V9M19.5 9V5.5"/>'),
};

/** Buttons for what the second hand holds. In the test phase only the meter shows. */
export function createToolTray(root: HTMLElement, dispatch: (a: Action) => void) {
  const row = el('div', { class: 'sb-tools' });
  const card = el('div', { class: 'sb-card sb-tray', role: 'group', 'aria-label': 'Tool in your other hand', hidden: true },
    el('p', { class: 'sb-card-title', 'aria-hidden': 'true' }, 'Other hand'), row);
  root.append(card);
  let built = '';
  const buttons = new Map<ToolId, HTMLButtonElement>();

  return {
    update(view: SessionView) {
      const tools = view.phase === 'solder' ? view.project.tools
        : view.phase === 'test' ? view.project.tools.filter((t) => t === 'meter') : [];
      setHidden(card, tools.length === 0);
      const key = tools.join();
      if (key !== built) {
        built = key;
        buttons.clear();
        row.replaceChildren(...tools.map((t) => {
          const b = gameButton(
            { class: 'sb-tool', 'aria-keyshortcuts': TOOL_KEYS[t], title: TOOL_USE[t] },
            () => dispatch({ type: 'tool', tool: t }),
            el('span', { class: 'sb-tool-icon', html: TOOL_ICONS[t] }),
            el('span', { class: 'sb-tool-name' }, TOOL_NAMES[t]),
            el('span', { class: 'sb-tool-short', 'aria-hidden': 'true' }, TOOL_SHORT[t]),
            el('kbd', { 'aria-hidden': 'true' }, TOOL_KEYS[t]),
          );
          buttons.set(t, b);
          return b;
        }));
      }
      const act = mainAction(view)?.kind;
      // The prompt can also ask for the solder wire, which brings the iron back to the hand.
      const wire = (act === 'rest' || act === 'next-joint') && /\btake the solder wire\b/i.test(view.prompt);
      for (const [t, b] of buttons) {
        setAttr(b, 'aria-pressed', String(view.tool === t));
        // The prompt asks for this tool, and the player has another one.
        setAttr(b, 'data-next', (t === act || (wire && t === 'solder')) && view.tool !== t ? '' : null);
      }
    },
    destroy() { card.remove(); },
  };
}
