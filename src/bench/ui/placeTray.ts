/** Place panel: the parts that the player owns, and the places on the board that need a part. */
import type { PartType, SessionView, SlotDef } from '../contract';
import { h } from '../../widgets/lib.js';
import { partIcon } from './partIcon';
import { type Dispatch, type Panel, icon, liveLine, partInfo, plural, section, slotOrder } from './brief';

/** One line that tells the player how to find the direction of a part. */
export function directionRule(part: PartType): string {
  switch (part.kind) {
    case 'led':
      return part.package === 'led-5mm'
        ? 'The long lead of an LED is the positive side. The flat edge of the body is at the negative side.'
        : 'The mark on this small LED is at the negative side, called the cathode.';
    case 'diode': return 'The stripe on a diode marks the negative side, called the cathode.';
    case 'capacitor':
      return part.polarized
        ? 'The long lead is the positive side. The stripe on the can marks the negative side.'
        : 'This capacitor works in both directions.';
    case 'resistor': return 'A resistor works in both directions.';
    case 'ic':
      if (part.package === 'sot-23-5') return 'One side has three leads and the other side has two. Match this to the pads.';
      return part.package === 'dip-8'
        ? 'The notch or dot on the chip marks pin 1. Match it to the notch drawn on the board.'
        : 'The dot on the chip marks pin 1. Match it to the dot on the board.';
    case 'socket': return 'The notch on the socket shows the direction of the chip. Match it to the notch drawn on the board.';
    case 'mosfet':
    case 'transistor':
    case 'regulator':
      if (part.package === 'sot-23') return 'One side has two leads and the other side has one. Match this to the pads.';
      return part.props?.pinNames?.length
        ? `With the printed face toward you, the leads from left to right are ${part.props.pinNames.join(', ')}.`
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
  const el: HTMLElement = h('div', { class: 'sbp' },
    h('h2', { class: 'sbp-title' }, 'Place the parts'), prompt.node, partsEl, slotsEl, foot);
  root.append(el);
  const drawParts = section(partsEl);
  const drawSlots = section(slotsEl);
  const drawFoot = section(foot);

  let picked: string | null = null;
  let current: SessionView | null = null;

  const pick = (id: string) => {
    picked = picked === id ? null : id;
    onPick?.(picked);
    if (current) update(current);
    // On a phone the places are below the edge of the sheet. Show the first empty one.
    if (picked) slotsEl.querySelector('.sbp-ready')?.scrollIntoView({ block: 'nearest' });
  };

  function slotRow(view: SessionView, slot: SlotDef): HTMLElement {
    const placed = view.placed[slot.ref];
    const part = placed ? partInfo(placed.partId) : null;
    const chosen = picked ? partInfo(picked) : null;
    const place = () => {
      if (picked) dispatch({ type: 'place', ref: slot.ref, partId: picked });
    };
    return h('li', { class: placed ? 'sbp-slot sbp-filled' : 'sbp-slot' },
      h('b', { class: 'sbp-ref' }, slot.ref),
      h('div', { class: 'sbp-slot-main' },
        h('span', { class: 'sbp-want' }, slot.want),
        placed
          ? h('span', { class: 'sbp-in' }, icon('good'), `${part?.short ?? placed.partId}${placed.flipped ? ', turned 180°' : ''}`)
          : h('span', { class: 'sbp-in sbp-soft' }, slot.mount === 'plug' && slot.into ? `Empty. Pushes into socket ${slot.into}.` : 'Empty')),
      placed
        ? h('div', { class: 'sbp-slot-btns' },
          h('button', { type: 'button', class: 'sbp-small', 'data-f': `slot:${slot.ref}`, 'aria-label': `Turn ${slot.ref} by 180 degrees`, onclick: () => dispatch({ type: 'turn', ref: slot.ref }) }, 'Turn'),
          h('button', { type: 'button', class: 'sbp-small', 'data-f': `remove:${slot.ref}`, 'aria-label': `Remove ${slot.ref}`, onclick: () => dispatch({ type: 'unplace', ref: slot.ref }) }, 'Remove'))
        : h('button', {
          type: 'button', class: chosen ? 'sbp-small sbp-ready' : 'sbp-small', 'data-f': `slot:${slot.ref}`, disabled: !chosen,
          'aria-label': chosen ? `Place ${chosen.short} at ${slot.ref}` : `Place a part at ${slot.ref}. Pick a part first.`, onclick: place,
        }, 'Place here'));
  }

  function update(view: SessionView): void {
    current = view;
    const owned = Object.entries(view.inventory).filter(([, n]) => n > 0);
    if (picked && !(view.inventory[picked] > 0)) { picked = null; onPick?.(null); }
    prompt.set(view.prompt);

    drawParts(JSON.stringify([owned, picked]), () => {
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
    });

    const slots = slotOrder(view);
    const empty = slots.filter((x) => !view.placed[x.ref]).length;
    drawSlots(JSON.stringify([view.project.id, view.placed, picked]), () => [
      h('h3', {}, '2. Pick a place on the board'),
      h('p', { class: 'sbp-soft' }, `${slots.length - empty} of ${slots.length} filled`),
      h('ul', { class: 'sbp-slots' }, slots.map((x) => slotRow(view, x))),
    ]);

    drawFoot(JSON.stringify([view.project.id, empty]), () => [
      empty ? h('p', { class: 'sbp-soft' }, `${plural(empty, 'place is', 'places are')} empty.`) : null,
      h('button', { type: 'button', 'data-f': 'go', class: empty ? 'btn' : 'btn main', onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Start soldering'),
      view.project.shop
        ? h('button', { type: 'button', 'data-f': 'shop', class: 'btn', onclick: () => dispatch({ type: 'phase', phase: 'shop' }) }, 'Back to the shop')
        : null,
    ]);
  }

  return { update, destroy() { el.remove(); } };
}
