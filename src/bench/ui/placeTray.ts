/** Place panel: the parts that the player owns, and the places on the board that need a part. */
import type { PartType, SessionView, SlotDef } from '../contract';
import { fits } from '../game/market';
import { h } from '../../widgets/lib.js';
import { partIcon } from './partIcon';
import { type Dispatch, type Panel, icon, liveLine, partInfo, plural, reveal, roving, section, slotOrder } from './brief';

/** One line that tells the player how to find the direction of a part. Only one line shows at a time, so each one explains "lead". */
export function directionRule(part: PartType): string {
  switch (part.kind) {
    case 'led':
      return part.package === 'led-5mm'
        ? 'The long lead (metal leg) of an LED is the positive side. The flat edge of the body is at the negative side.'
        : 'The mark on this small LED is at the negative side, called the cathode.';
    case 'diode': return 'The stripe on a diode marks the negative side, called the cathode.';
    case 'capacitor':
      return part.polarized
        ? 'The long lead (metal leg) is the positive side. The stripe on the can marks the negative side.'
        : 'This capacitor works in both directions.';
    case 'resistor': return 'A resistor works in both directions.';
    case 'ic':
      if (part.package === 'sot-23-5') return 'One side has three leads (metal legs) and the other side has two. Match this to the pads.';
      return part.package === 'dip-8'
        ? 'The notch or dot on the chip marks pin 1. Match it to the notch drawn on the board.'
        : 'The dot on the chip marks pin 1. Match it to the dot on the board.';
    case 'socket': return 'The notch on the socket shows the direction of the chip. Match it to the notch drawn on the board.';
    case 'mosfet':
    case 'transistor':
    case 'regulator':
      if (part.package === 'sot-23') return 'One side has two leads (metal legs) and the other side has one. Match this to the pads.';
      return part.props?.pinNames?.length
        ? `With the printed face toward you, the leads (metal legs) from left to right are ${part.props.pinNames.join(', ')}.`
        : 'Match the metal tab to the thick line drawn on the board.';
    case 'holder': return 'The plus mark on the holder is the positive side.';
    case 'wire': return 'The red wire is positive. The black wire is negative.';
    case 'module': return 'The dot on the module marks pin 1. Match it to the dot on the board.';
    case 'sensor': return 'Match the pin names on the sensor board to the names on your board.';
    case 'connector': return 'Match the plus mark on the board to the red wire of the plug.';
    default: return part.polarized ? 'Match pin 1 of the part to pin 1 on the board.' : 'This part works in both directions.';
  }
}

function markingLine(part: PartType): string {
  const m = part.marking;
  if (m?.bands?.length) return `Colour bands: ${m.bands.join(', ')}.`;
  const text = m?.code ?? m?.text;
  return text ? `Marking: ${text}.` : '';
}

/** `onPick` gets the picked part, or null. The 3D view shows a preview of it on the board. */
export function createPlaceTray(root: HTMLElement, dispatch: Dispatch, onPick?: (partId: string | null) => void): Panel {
  const partsEl: HTMLElement = h('div', { class: 'sbp-block' });
  const slotsEl: HTMLElement = h('div', { class: 'sbp-block' });
  const foot: HTMLElement = h('div', { class: 'sbp-foot' });
  const prompt = liveLine('sbp-prompt');
  const turned = liveLine('sbp-sr');
  const el: HTMLElement = h('div', { class: 'sbp' },
    h('h2', { class: 'sbp-title' }, 'Place the parts'), prompt.node, partsEl, slotsEl, turned.node, foot);
  root.append(el);
  const drawParts = section(partsEl);
  const drawSlots = section(slotsEl);
  const drawFoot = section(foot);
  // Each list is one stop for the Tab key, so the main button is only a few presses away.
  const stopParts = roving(partsEl, '.sbp-part');
  const stopSlots = roving(slotsEl, '.sbp-small');

  let picked: string | null = null;
  let current: SessionView | null = null;
  /** Places with a part at the last update, and at the first one. */
  let before: SessionView['placed'] | null = null;
  let start: SessionView['placed'] = {};
  /** The player used a button of this panel to place a part, so the focus is ours to move. */
  let mine = false;

  const pick = (id: string) => {
    picked = picked === id ? null : id;
    onPick?.(picked);
    if (current) update(current);
    // On a phone the places are below the edge of the sheet. Show the first one that fits.
    const ready = slotsEl.querySelector<HTMLElement>('.sbp-ready');
    if (picked && ready) reveal(ready);
  };

  /** Empty places that need a part now. A chip goes into its socket after the soldering. */
  const openSlots = (view: SessionView) => slotOrder(view).filter((x) => !view.placed[x.ref] && (x.mount !== 'plug' || hasSolder(view)));
  const hasSolder = (view: SessionView) => Object.values(view.world?.joints ?? {}).some((j) => j.solder > 0);
  /** The next part that the player can place. */
  function nextPart(view: SessionView): string | null {
    const open = openSlots(view);
    return Object.keys(view.inventory).find((id) => { const t = partInfo(id); return view.inventory[id] > 0 && !!t && open.some((x) => fits(t, x)); }) ?? null;
  }

  /** After a placement the panel shows the parts again, for the next pick. */
  function afterPlacing(view: SessionView): void {
    const next = nextPart(view);
    const target = next
      ? partsEl.querySelector<HTMLElement>(`[data-f="${CSS.escape(`part:${next}`)}"]`)
      : foot.querySelector<HTMLElement>('.btn.main');
    if (mine) target?.focus({ preventScroll: true });
    if (next && target) {
      const box = root.closest('.sb-panel');
      if (box && partsEl.getBoundingClientRect().top < box.getBoundingClientRect().top) partsEl.scrollIntoView({ block: 'start' });
      reveal(target);
    }
  }

  function slotRow(view: SessionView, slot: SlotDef): HTMLElement {
    const placed = view.placed[slot.ref];
    const part = placed ? partInfo(placed.partId) : null;
    const chosen = picked ? partInfo(picked) : null;
    const right = !!chosen && fits(chosen, slot);
    const place = () => {
      if (!picked) return;
      mine = true;
      dispatch({ type: 'place', ref: slot.ref, partId: picked });
    };
    const turn = () => {
      dispatch({ type: 'turn', ref: slot.ref });
      const text = `${slot.ref} is turned by 180 degrees.`;
      turned.set(turned.node.textContent === text ? `${text}\u00a0` : text);
    };
    return h('li', { class: placed ? 'sbp-slot sbp-filled' : 'sbp-slot' },
      h('b', { class: 'sbp-ref' }, slot.ref),
      h('div', { class: 'sbp-slot-main' },
        h('span', { class: 'sbp-want' }, slot.want),
        placed
          // The panel does not check the direction. The player compares the part with the board.
          ? h('span', { class: 'sbp-in' }, icon(slot.polarized ? 'look' : 'good'), part?.short ?? placed.partId,
            slot.polarized ? h('span', { class: 'sbp-soft' }, 'Check its direction.') : null)
          : h('span', { class: 'sbp-in sbp-soft' }, slot.mount === 'plug' && slot.into ? `Empty. Push it into the socket ${slot.into}${hasSolder(view) ? '' : ' after you solder'}.` : 'Empty')),
      placed
        ? h('div', { class: 'sbp-slot-btns' },
          h('button', { type: 'button', class: 'sbp-small', 'data-f': `turn:${slot.ref}`, 'aria-label': `Turn ${slot.ref} by 180 degrees`, onclick: turn }, 'Turn'),
          h('button', { type: 'button', class: 'sbp-small', 'data-f': `remove:${slot.ref}`, 'aria-label': `Remove ${slot.ref}`, onclick: () => dispatch({ type: 'unplace', ref: slot.ref }) }, 'Remove'))
        : h('button', {
          type: 'button', class: right ? 'sbp-small sbp-ready' : 'sbp-small', 'data-f': `place:${slot.ref}`, disabled: !chosen,
          'aria-label': chosen ? `Place ${chosen.short} at ${slot.ref}` : `Place a part at ${slot.ref}. Pick a part first.`, onclick: place,
        }, 'Place here'));
  }

  function update(view: SessionView): void {
    current = view;
    if (!before) start = view.placed;
    const slots = slotOrder(view);
    const placedNow = !!before && slots.some((x) => view.placed[x.ref] && !before![x.ref]);
    const owned = Object.entries(view.inventory).filter(([, n]) => n > 0);
    if (picked) {
      const type = partInfo(picked);
      // Spares stay in the bag. A part that fits no empty place is not useful in the hand.
      const useless = placedNow && !!type && !slots.some((x) => !view.placed[x.ref] && fits(type, x));
      if (useless || !(view.inventory[picked] > 0)) { picked = null; onPick?.(null); }
    }
    prompt.set(view.prompt);

    if (drawParts(JSON.stringify([owned, picked]), () => {
      const part = partInfo(picked ?? undefined);
      return [
        h('h3', {}, '1. Pick a part'),
        owned.length
          ? h('ul', { class: 'sbp-parts' }, owned.map(([id, n], i) => {
            const t = partInfo(id);
            // Two parts can share a short label, for example 10 µF for 25 V and for 6.3 V.
            const twin = owned.some(([other]) => other !== id && partInfo(other)?.short === t?.short);
            return h('li', {}, h('button', {
              type: 'button', class: 'sbp-part', 'data-f': `part:${id}`, 'data-next': i === 0, 'aria-pressed': String(id === picked), title: t?.name, onclick: () => pick(id),
            },
              t ? partIcon(t, 40) : null,
              h('span', { class: 'sbp-part-name' }, (twin ? t?.name : t?.short) ?? id),
              h('span', { class: 'sbp-count' }, `× ${n}`)));
          }))
          : h('p', { class: 'sbp-soft' }, 'No loose parts are left.'),
        part
          ? h('div', { class: 'sbp-rule' },
            h('b', {}, part.name), h('p', {}, directionRule(part)),
            markingLine(part) ? h('p', { class: 'sbp-soft' }, markingLine(part)) : null)
          : null,
      ];
    })) stopParts('[aria-pressed="true"]');

    const filled = slots.filter((x) => view.placed[x.ref]).length;
    if (drawSlots(JSON.stringify([view.project.id, view.placed, picked]), () => [
      h('h3', {}, '2. Pick a place on the board'),
      h('p', { class: 'sbp-soft' }, `${filled} of ${slots.length} filled`),
      h('ul', { class: 'sbp-slots' }, slots.map((x) => slotRow(view, x))),
    ])) stopSlots('.sbp-ready');

    const empty = slots.filter((x) => !view.placed[x.ref] && x.mount !== 'plug').length;
    const chips = slots.filter((x) => !view.placed[x.ref] && x.mount === 'plug').map((x) => x.ref);
    const { solderSide } = view.project.board;
    const wrongSide = view.side !== solderSide;
    // Only the chip was missing: all joints exist, so the player can go directly to the test.
    const same = slots.every((x) => x.mount === 'plug' || (view.placed[x.ref]?.partId === start[x.ref]?.partId && view.placed[x.ref]?.flipped === start[x.ref]?.flipped));
    const joints = Object.values(view.world?.joints ?? {});
    const soldered = joints.length > 0 && same && !empty && !chips.length && joints.every((j) => !j.hasLead || j.solder > 0);
    const cls = empty ? 'btn' : 'btn main';
    drawFoot(JSON.stringify([view.project.id, empty, chips, wrongSide, soldered]), () => [
      empty ? h('p', { class: 'sbp-soft' }, `${plural(empty, 'place is', 'places are')} empty.`)
        : chips.length ? h('p', { class: 'sbp-soft' }, `Push ${chips.join(', ')} into its socket${hasSolder(view) ? '' : ' after you solder'}.`) : null,
      soldered ? h('button', { type: 'button', 'data-f': 'test', class: 'btn main', onclick: () => dispatch({ type: 'phase', phase: 'test' }) }, 'Go to the test') : null,
      wrongSide && !soldered
        ? h('button', { type: 'button', 'data-f': 'go', class: cls, onclick: () => dispatch({ type: 'flip' }) }, 'Flip board to solder')
        : h('button', { type: 'button', 'data-f': 'go', class: soldered ? 'btn' : cls, onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Start soldering'),
      !wrongSide && solderSide === 'bottom'
        ? h('button', { type: 'button', 'data-f': 'side', class: 'btn', onclick: () => dispatch({ type: 'flip' }) }, 'Show parts side')
        : view.project.shop
          ? h('button', { type: 'button', 'data-f': 'shop', class: 'btn', onclick: () => dispatch({ type: 'phase', phase: 'shop' }) }, 'Back to the shop')
          : null,
    ]);

    before = view.placed;
    if (placedNow) afterPlacing(view);
    mine = false;
  }

  return { update, destroy() { el.remove(); } };
}
