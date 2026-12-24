/** Place panel: the parts that the player owns, and the places on the board that need a part. */
import type { Action, PartType, SessionView, SlotDef } from '../contract';
import { fits } from '../game/market';
import { h } from '../../widgets/lib.js';
import { partIcon } from './partIcon';
import { damaged, isSoldered, mainAction, nextStep, remember } from './next';
import { namePanel, openSheet } from './shell';
import { type Dispatch, type Panel, icon, liveLine, partInfo, plural, reveal, roving, section, slotOrder, steady } from './brief';

/** One line that tells the player how to find the direction of a part. It names only marks that stay visible with the part in place. Only one line shows at a time, so each one explains "lead". */
export function directionRule(part: PartType): string {
  switch (part.kind) {
    case 'led':
      return part.package === 'led-5mm'
        ? 'The long lead (metal leg) goes to the + print. The flat side of the LED is at the other side.'
        : 'The mark on this small LED is at the negative side, called the cathode.';
    case 'diode': return 'The stripe on a diode marks the negative side, called the cathode. Match it to the line on the board.';
    case 'capacitor':
      return part.polarized
        ? 'The long lead (metal leg) goes to the + print. The stripe on the can is at the other side.'
        : 'This capacitor works in both directions.';
    case 'resistor': return 'A resistor works in both directions.';
    case 'ic':
      if (part.package === 'sot-23-5') return 'One side has three leads (metal legs) and the other side has two. Match this to the pads.';
      return part.package === 'dip-8'
        ? 'The notch of the chip shows its direction. Match it to the notch of the socket.'
        : 'The dot on the chip marks pin 1. Match it to the dot on the board.';
    case 'socket': return 'The notch of the socket shows the direction of the chip. Match it to the mark for pin 1 on the board.';
    case 'mosfet':
    case 'transistor':
    case 'regulator':
      if (part.package === 'sot-23') return 'One side has two leads (metal legs) and the other side has one. Match this to the pads.';
      return part.props?.pinNames?.length
        ? `With the printed face toward you, the leads (metal legs) from left to right are ${part.props.pinNames.join(', ')}.`
        : 'Match the metal tab to the thick line drawn on the board.';
    case 'holder': return 'The plus side of the holder goes to the + print.';
    case 'wire': return 'The red wire is positive and goes to the + print. The black wire is negative.';
    case 'module': return 'The dot on the module marks pin 1. Match it to the dot on the board.';
    case 'sensor': return 'Match the pin names on the sensor board to the names on your board.';
    case 'connector': return 'The plus side of the connector goes to the + print. The red wire of the plug is at that side.';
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
  namePanel(root, 'Place the parts');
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
  /** Places with a part at the last update. */
  let before: SessionView['placed'] | null = null;
  /** The player used a button of this panel to place a part, so the focus is ours to move. */
  let mine = false;
  /** The marked place that the panel already scrolled to. */
  let shownRef: string | null = null;

  /** `keys`: a key pressed the part. The prompt then asks for a place, so the focus goes to the first place that fits. */
  const pick = (id: string, keys: boolean) => {
    picked = picked === id ? null : id;
    onPick?.(picked);
    if (current) update(current);
    // On a phone the places are below the edge of the sheet. Show the first one that fits.
    const ready = slotsEl.querySelector<HTMLElement>('.sbp-ready');
    if (picked && ready) { reveal(ready); if (keys) ready.focus({ preventScroll: true }); }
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

  /** Places that the latest failed test names. The entries of `repair` are places or pads. */
  const toCheck = (view: SessionView): string[] => {
    const refs = view.repair?.refs ?? [];
    return slotOrder(view).filter((x) => refs.includes(x.ref) || x.pads.some((id) => refs.includes(id))).map((x) => x.ref);
  };

  /** The part that the prompt names, and what to do with it. */
  const wanted = (view: SessionView): { ref: string; text: string } | null => {
    const act = mainAction(view);
    const text = act?.ref && { turn: `Turn ${act.ref} now.`, remove: `Remove ${act.ref} now.`, replace: 'Remove it and fit a new part.' }[act.kind];
    if (text) return { ref: act!.ref!, text };
    return view.removing && !view.removing.left.length ? { ref: view.removing.ref, text: 'It is free of solder. Turn it, or remove it.' } : null;
  };

  function slotRow(view: SessionView, slot: SlotDef, check: boolean, broken: boolean): HTMLElement {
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
    // The panel does not say that a part is correct before a test has passed.
    const works = !!(view.power.result ?? view.power.last)?.works;
    const now = wanted(view);
    const say = broken ? 'Destroyed. Remove it and fit a new part.' : now?.ref === slot.ref ? now.text : check ? 'Check this part.' : slot.polarized && !works ? 'Check its direction.' : '';
    return h('li', { class: `sbp-slot${placed ? ' sbp-filled' : ''}${check || broken ? ' sbp-mark' : ''}`, 'data-ref': slot.ref },
      h('b', { class: 'sbp-ref' }, slot.ref),
      h('div', { class: 'sbp-slot-main' },
        h('span', { class: 'sbp-want' }, slot.want),
        placed
          ? h('span', { class: 'sbp-in' }, icon(broken ? 'rework' : check ? 'flag' : works ? 'good' : slot.polarized ? 'look' : 'dot'), part?.short ?? placed.partId,
            say ? h('span', { class: 'sbp-soft' }, say) : null)
          : h('span', { class: 'sbp-in sbp-soft' }, slot.mount === 'plug' && slot.into ? `Empty. Push it into the socket ${slot.into}${hasSolder(view) ? '' : ' after you solder'}.` : 'Empty')),
      placed
        ? h('div', { class: 'sbp-slot-btns' },
          h('button', { type: 'button', class: 'sbp-small', 'data-f': `turn:${slot.ref}`, 'aria-label': `Turn ${slot.ref} by 180 degrees`, disabled: broken, onclick: turn }, 'Turn'),
          h('button', { type: 'button', class: 'sbp-small', 'data-f': `remove:${slot.ref}`, 'aria-label': `Remove ${slot.ref}`, onclick: () => dispatch({ type: 'unplace', ref: slot.ref }) }, 'Remove'))
        : h('button', {
          type: 'button', class: right ? 'sbp-small sbp-ready' : 'sbp-small', 'data-f': `place:${slot.ref}`, disabled: !chosen,
          'aria-label': chosen ? `Place ${chosen.short} at ${slot.ref}` : `Place a part at ${slot.ref}. Pick a part first.`, onclick: place,
        }, 'Place here'));
  }

  function update(view: SessionView): void {
    current = view;
    remember(view);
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

    if (drawParts(JSON.stringify([owned, picked, Object.keys(view.placed).length > 0]), () => {
      const part = partInfo(picked ?? undefined);
      return [
        h('h3', {}, '1. Pick a part'),
        owned.length
          ? h('ul', { class: 'sbp-parts' }, owned.map(([id, n], i) => {
            const t = partInfo(id);
            // Two parts can share a short label, for example 10 µF for 25 V and for 6.3 V.
            const twin = owned.some(([other]) => other !== id && partInfo(other)?.short === t?.short);
            return h('li', {}, h('button', {
              type: 'button', class: 'sbp-part', 'data-f': `part:${id}`, 'data-next': i === 0, 'aria-pressed': String(id === picked), title: t?.name, onclick: (e: MouseEvent) => pick(id, e.detail === 0),
            },
              t ? partIcon(t, 40) : null,
              h('span', { class: 'sbp-part-name' }, (twin ? t?.name : t?.short) ?? id),
              h('span', { class: 'sbp-count' }, `× ${n}`)));
          }))
          : h('p', { class: 'sbp-soft' }, view.project.shop && !Object.keys(view.placed).length ? 'You have no parts yet. Go to the shop.' : 'No loose parts are left.'),
        part
          ? h('div', { class: 'sbp-rule' },
            h('b', {}, part.name), h('p', {}, directionRule(part)),
            markingLine(part) ? h('p', { class: 'sbp-soft' }, markingLine(part)) : null)
          : null,
      ];
    })) stopParts('[aria-pressed="true"]');

    const filled = slots.filter((x) => view.placed[x.ref]).length;
    const check = toCheck(view), broken = damaged(view);
    const now = wanted(view);
    if (now && !check.includes(now.ref)) check.push(now.ref);
    if (drawSlots(JSON.stringify([view.project.id, view.placed, picked, check, now, broken, !!(view.power.result ?? view.power.last)?.works]), () => [
      h('h3', {}, '2. Pick a place on the board'),
      h('p', { class: 'sbp-soft' }, `${filled} of ${slots.length} filled`),
      h('ul', { class: 'sbp-slots' }, slots.map((x) => slotRow(view, x, check.includes(x.ref), broken.includes(x.ref)))),
    ])) stopSlots('.sbp-ready');
    // The place of a part that went away gets the focus, and not a button of another part.
    const gone = before && slots.find((x) => before![x.ref] && !view.placed[x.ref] && !broken.includes(x.ref));
    const on = document.activeElement;
    // The button of the removal can be gone already, and then the page itself has the focus.
    if (gone && (!on || on === document.body || el.contains(on) || on.matches('.sb-main, .sb-extra'))) {
      const row = slotsEl.querySelector<HTMLElement>(`[data-ref="${CSS.escape(gone.ref)}"]`);
      if (row) { row.tabIndex = -1; row.setAttribute('aria-label', `${gone.ref} is empty.`); row.focus({ preventScroll: true }); reveal(row); }
    }

    const empty = slots.filter((x) => !view.placed[x.ref] && x.mount !== 'plug').length;
    const chips = slots.filter((x) => !view.placed[x.ref] && x.mount === 'plug').map((x) => x.ref);
    const { solderSide } = view.project.board;
    const wrongSide = view.side !== solderSide;
    const { main } = nextStep(view, 'place');
    const soldered = isSoldered(view);
    const button = (f: string, cls: string, label: string, action: Action) =>
      h('button', { type: 'button', 'data-f': f, class: cls, onclick: () => { mine = action.type === 'place'; dispatch(action); } }, label);
    drawFoot(JSON.stringify([view.project.id, empty, chips, wrongSide, soldered, !!view.plug, main]), () => [
      empty ? h('p', { class: 'sbp-soft' }, `${plural(empty, 'place is', 'places are')} empty.`)
        : chips.length && !view.plug ? h('p', { class: 'sbp-soft' }, `Push ${chips.join(', ')} into its socket after you solder the socket.`) : null,
      main ? button('main', main.ready ? 'btn main' : 'btn', main.label, main.action) : null,
      // The way back to the joints, when the main button does something else.
      main && main.action.type !== 'flip' && !(main.action.type === 'phase' && main.action.phase === 'solder') && (soldered || !!view.plug)
        ? button('solder', 'btn', 'Back to soldering', { type: 'phase', phase: 'solder' }) : null,
      !wrongSide && solderSide === 'bottom' ? button('side', 'btn', 'Show parts side', { type: 'flip' })
        : view.project.shop && !(main?.action.type === 'phase' && main.action.phase === 'shop') ? button('shop', 'btn', 'Back to the shop', { type: 'phase', phase: 'shop' }) : null,
    ]);

    // After a failed test, show the part that the symptom names. The app scrolls a new panel to its top first.
    const target = now?.ref ?? [...broken, ...check][0] ?? null;
    if (target && target !== shownRef) {
      queueMicrotask(() => { const row = slotsEl.querySelector<HTMLElement>(`[data-ref="${CSS.escape(target)}"]`); if (row) { openSheet(el); reveal(row); } });
    }
    shownRef = target;

    before = view.placed;
    if (placedNow) afterPlacing(view);
    mine = false;
  }

  return steady(el, update);
}
