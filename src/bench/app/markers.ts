/**
 * DOM marks over the canvas: joints that still need solder, the keyboard selection, the place where the tip or the wire
 * will touch, the live temperatures beside the joint, and the places for a picked part.
 */
import type { ISession, PadDef, Pt, SessionView } from '../contract';
import { LIQUIDUS } from '../contract';
import type { Stage } from '../render/api';
import { jointFocusPoint } from '../render/focus';
import { padDistance } from '../sim/geometry';
import type { Shell } from '../ui/shell';
import { el, setAttr, setHidden, setText } from '../ui/shell';
import { slotBox, tipAt, wireAt } from './contact';
import type { Framing } from './framing';
import { jointName, type JointMark } from './words';

export interface MarkerInput {
  keys: boolean;
  /** Live temperatures are on. */
  heat: boolean;
  /** The last input was a finger. It covers the area below the joint. */
  touch: boolean;
  /** A finger aims with the point above it. */
  dragging: boolean;
  /** The prompt asks for solder now. */
  feed: boolean;
  /** Places for the picked part, and a place under the pointer where it does not fit. */
  slots: { fit: string[]; bad: string | null };
  /** Joints that are not good. The player knows it from their result cards. */
  marks: Map<string, JointMark>;
}
/** A place in canvas pixels. */
interface Pt2 { x: number; y: number }
export interface Markers { update(view: SessionView, o: MarkerInput): void; destroy(): void }

/** Two half rings: the left one is the pad, the right one is the lead. */
const RING = '<svg viewBox="-16 -16 32 32" aria-hidden="true"><path class="sba-arc-back" d="M-2.5 -11.7A12 12 0 0 0 -2.5 11.7M2.5 -11.7A12 12 0 0 1 2.5 11.7"/><path data-half="pad" d="M-2.5 -11.7A12 12 0 0 0 -2.5 11.7"/><path data-half="lead" d="M2.5 -11.7A12 12 0 0 1 2.5 11.7"/><circle r="2.2"/></svg>';
const WIRE = '<svg viewBox="-16 -16 32 32" aria-hidden="true"><path d="M0 -9L9 0L0 9L-9 0Z"/><circle r="2"/></svg>';

export function createMarkers(stage: Stage, framing: Framing, session: ISession, shell: Shell): Markers {
  const { board } = session.view().project;
  const canvas = stage.renderer.domElement;
  const layer = el('div', { class: 'sba-marks', 'aria-hidden': 'true' });
  canvas.after(layer);
  /** The visible joint of each pad. On a surface pad it is not at the pad centre. */
  const joints = new Map(board.pads.map((p) => [p.id, jointFocusPoint(board, p.id)]));
  const rings = new Map(board.pads.map((p) => {
    const n = el('span', { class: 'sba-ring', hidden: true });
    layer.append(n);
    return [p.id, n] as const;
  }));
  // The view of the whole board shows the joints to repair. The cross makes the difference without the colour.
  const flags = new Map(board.pads.map((p) => {
    const n = el('span', { class: 'sba-flag', hidden: true });
    layer.append(n);
    return [p.id, n] as const;
  }));
  const places = new Map(board.slots.map((s) => {
    const label = el('span', { class: 'sba-slot-name' });
    const n = el('span', { class: 'sba-slot', hidden: true }, label);
    layer.append(n);
    return [s.ref, { n, label, box: slotBox(board, s) }] as const;
  }));
  const pick = el('span', { class: 'sba-pick', hidden: true });
  // The state is also in words, because a screen reader does not say the colour.
  const row = (name: string) => {
    const v = el('b'), state = el('span', { class: 'sb-hush' });
    return { v, state, n: el('span', { class: 'sba-temp-row' }, name, v, ' ', state) };
  };
  const pad = row('Pad '), lead = row('Lead ');
  // The full length of the bar is twice the correct amount, and the line in the middle is the correct amount.
  const fill = el('i'), much = el('span', { class: 'sb-hush' });
  const amount = { n: el('span', { class: 'sba-amount' }, 'Solder ', el('span', { class: 'sba-amount-bar', 'aria-hidden': 'true' }, fill), much) };
  // The other marks repeat what the game says. The temperatures stand only here when there is no room for the bars, so a screen reader must reach them.
  const temp = el('div', { class: 'sba-temp', role: 'group', 'aria-label': 'Joint temperature and solder', hidden: true }, pad.n, lead.n, amount.n);
  const readable = el('div', { class: 'sba-marks' }, temp);
  layer.after(readable);

  const land = el('span', { class: 'sba-land', hidden: true, html: RING });
  const half = { pad: land.querySelector('[data-half="pad"]')!, lead: land.querySelector('[data-half="lead"]')! };
  const wire = el('span', { class: 'sba-wire', hidden: true, html: WIRE });
  const chip = () => el('span', { class: 'sba-chip' });
  const chips = [chip(), chip()];
  const tag = el('div', { class: 'sba-tag', hidden: true }, ...chips);
  // The aim point of a finger that drags, and the place where a finger holds to feed. A finger hides what is below it.
  const cross = el('span', { class: 'sba-aim', hidden: true });
  const hold = el('span', { class: 'sba-hold', hidden: true });
  layer.append(pick, wire, land, cross, hold, tag);

  const put = (n: HTMLElement, x: number, y: number) => {
    const t = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (n.style.transform !== t) n.style.transform = t;
  };
  /** The same for a label that is centred at x. It stays inside the canvas. */
  const putLabel = (n: HTMLElement, x: number, y: number, width: number) => {
    const half = n.offsetWidth / 2 + 6;
    put(n, Math.max(half, Math.min(width - half, x)), y);
  };
  const size = (n: HTMLElement, w: number, h: number) => {
    const a = `${Math.round(w)}px`, b = `${Math.round(h)}px`;
    if (n.style.width !== a) n.style.width = a;
    if (n.style.height !== b) n.style.height = b;
  };
  /** Canvas place of the visible joint of a pad, at its real height. All marks that belong to a joint use it. */
  const jointAt = (id: string): Pt2 => {
    const f = joints.get(id)!, q = stage.project(f, f.lift), c = canvas.getBoundingClientRect();
    return { x: q.x - c.left, y: q.y - c.top };
  };
  const near2 = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z) < 0.02;
  const setChip = (n: HTMLElement, text: string, on: boolean | null) => {
    setHidden(n, !text);
    setText(n, on === null ? text : `${on ? '\u2713' : '\u2715'} ${text}`);
    setAttr(n, 'data-on', on === null ? null : String(on));
  };

  /** Mark where the tip or the wire end will touch, and say what it touches in the tag below the joint. */
  function updateTouch(view: SessionView, c: DOMRect, below: (p: PadDef) => Pt2, keys: boolean): void {
    const w = view.world!, { iron, feed, tip } = w;
    let at: Pt | null = null, near: PadDef | undefined;
    /** The point is the usual place on this joint, which a key or a finger chose. The mark then stands on the joint. */
    let snapped: string | null = null;
    const up = iron.where !== 'down' && view.hand === 'iron';
    const id = view.selection.joint;
    if (up) {
      at = view.aim ?? (keys && id ? session.spotPoint(id, view.selection.spot) : null);
      if (at && (Math.abs(at.x) > board.w / 2 || Math.abs(at.z) > board.h / 2)) at = null;
      if (at) {
        const l = tipAt(board, at, tip.kind);
        near = board.pads.find((p) => p.id === l.joint);
        if (near && near2(at, session.spotPoint(near.id, 'both'))) snapped = near.id;
        setAttr(half.pad, 'data-on', l.pad ? '' : null);
        setAttr(half.lead, 'data-on', l.lead ? '' : null);
        if (near) { setChip(chips[0], 'pad', l.pad); setChip(chips[1], 'lead', l.lead); }
        else { setChip(chips[0], 'Bare board', null); setChip(chips[1], '', null); }
      }
    } else if (iron.where === 'down' && view.tool === 'solder' && !(feed.active && feed.melting && feed.target === 'joint')) {
      at = view.aim ?? (keys ? (view.selection.feedTarget === 'tip' ? iron : id ?? iron.joint ? session.feedPoint((id ?? iron.joint)!) : null) : null);
      // Far from the work the pointer is on its way to something else.
      if (at && Math.hypot(at.x - iron.x, at.z - iron.z) > 6) at = null;
      if (at) {
        const t = wireAt(board, at, iron, tip.kind);
        near = board.pads.find((p) => p.id === iron.joint);
        if (near && t === 'joint' && near2(at, session.feedPoint(near.id))) snapped = near.id;
        setAttr(wire, 'data-on', t);
        const other = t === 'other' ? board.pads.reduce((a, b) => (padDistance(b, at!) < padDistance(a, at!) ? b : a)) : null;
        setChip(chips[0], { joint: 'Wire: joint', tip: 'Wire: iron tip', board: 'Wire: bare board', other: other ? `Wire: ${jointName(other)}, not heated` : '' }[t], t === 'joint');
        setChip(chips[1], '', null);
      }
    }
    setHidden(land, !(at && up));
    setHidden(wire, !(at && !up));
    setHidden(tag, !at);
    if (!at) return;
    const q = stage.project(at), { x, y } = snapped ? jointAt(snapped) : { x: q.x - c.left, y: q.y - c.top };
    put(up ? land : wire, x, y);
    const b = near ? below(near) : { x, y: y + 24 };
    // The frame of the keyboard selection stands above the label.
    putLabel(tag, b.x, Math.max(b.y, y + 22) + (keys && up ? 14 : 0), c.width);
  }

  return {
    update(view, { keys, heat, touch, slots, dragging, feed, marks }) {
      const c = canvas.getBoundingClientRect();
      const w = view.world;
      const right = view.side === board.solderSide;
      const work = view.phase === 'solder' && right && !!w;
      const { near } = framing;
      const k = framing.scale;
      for (const p of board.pads) {
        const n = rings.get(p.id)!;
        const j = w?.joints[p.id];
        const show = work && !!j?.hasLead && j.solder <= 0 && w!.iron.joint !== p.id;
        setHidden(n, !show);
        if (!show) continue;
        const f = joints.get(p.id)!, at = jointAt(p.id), box = framing.box(f.w, f.h);
        // The ring stands outside the joint, so that it does not cover the place to heat.
        const extra = near ? (p.kind === 'tht' ? 0.34 : 0.14) * k : p.kind === 'tht' ? 5 : 2;
        setAttr(n, 'data-flat', p.kind === 'tht' ? null : '');
        size(n, Math.max(near ? 15 : 9, box.w + extra * 2), Math.max(near ? 13 : 8, box.h + extra * 2));
        put(n, at.x, at.y);
      }
      for (const p of board.pads) {
        const n = flags.get(p.id)!, mark = work && !near ? marks.get(p.id) ?? null : null;
        setHidden(n, !mark);
        if (!mark) continue;
        const f = joints.get(p.id)!, at = jointAt(p.id), box = framing.box(f.w, f.h), d = Math.max(mark === 'rework' ? 18 : 14, box.w + 8, box.h + 8);
        setAttr(n, 'data-grade', mark);
        size(n, d, d);
        put(n, at.x, at.y);
      }
      const chosen = keys || view.phase === 'inspect' ? board.pads.find((p) => p.id === view.selection.joint) : undefined;
      const showPick = !!chosen && right && (work || view.phase === 'inspect' || view.phase === 'test') && w?.iron.where !== 'down';
      setHidden(pick, !showPick);
      if (showPick && chosen) {
        const f = joints.get(chosen.id)!, at = jointAt(chosen.id), box = framing.box(f.w, f.h);
        const extra = near ? (chosen.kind === 'tht' ? 0.6 : 0.3) * k : chosen.kind === 'tht' ? 11 : 6;
        // Near the board the lead stands above its pad, so the mark is taller at the top.
        const tall = near && chosen.kind === 'tht' ? (view.phase === 'inspect' ? 1.3 : 0.7) * k : 0;
        size(pick, box.w + extra * 2, box.h + extra * 2 + tall);
        put(pick, at.x, at.y - tall / 2);
      }
      const spot = (p: PadDef) => { const f = joints.get(p.id)!; return { ...jointAt(p.id), half: framing.box(f.w, f.h).h / 2 }; };
      const below = (p: PadDef): Pt2 => { const q = spot(p); return { x: q.x, y: q.y + q.half + (near ? 0.55 * k : 14) }; };
      if (work) updateTouch(view, c, below, keys);
      else { setHidden(land, true); setHidden(wire, true); setHidden(tag, true); }

      const aimed = work && dragging && view.aim ? stage.project(view.aim) : null;
      setHidden(cross, !aimed);
      if (aimed) put(cross, aimed.x - c.left, aimed.y - c.top);
      // The hold target stands below the joint, so that the finger does not hide the solder.
      const fed = work && touch && w!.iron.where === 'down' && !w!.iron.onBraid && view.tool === 'solder' ? w!.iron.joint : null;
      const holdHere = fed && (feed || w!.feed.active) ? spot(board.pads.find((p) => p.id === fed)!) : null;
      setHidden(hold, !holdHere);
      if (holdHere) put(hold, holdHere.x, Math.min(c.height - 26, holdHere.y + holdHere.half + 30));

      // One temperature display: the bars beside the board when there is room, and else this label.
      const bars = shell.right.querySelector('.sb-heat')?.getBoundingClientRect();
      const barsShow = !!bars?.height && bars.bottom <= c.bottom;
      const hot = work && heat && !barsShow && w!.iron.where === 'down' && w!.iron.joint ? w!.iron.joint : null;
      setHidden(temp, !hot);
      if (hot && w) {
        const j = w.joints[hot], p = board.pads.find((q) => q.id === hot)!, melt = LIQUIDUS[w.alloy];
        setText(pad.v, `${Math.round(j.padC)} °C`);
        setText(lead.v, `${Math.round(j.leadC)} °C`);
        setAttr(pad.n, 'data-hot', j.padC >= melt ? '' : null);
        setAttr(lead.n, 'data-hot', j.leadC >= melt ? '' : null);
        setText(pad.state, j.padC >= melt ? 'hot enough' : 'too cold');
        setText(lead.state, j.leadC >= melt ? 'hot enough' : 'too cold');
        const share = j.target > 0 ? j.solder / j.target : 0;
        const full = `${Math.round(Math.min(1, share / 2) * 100)}%`;
        if (fill.style.width !== full) fill.style.width = full;
        setAttr(amount.n, 'data-state', share > 1.4 ? 'much' : share >= 0.8 ? 'enough' : null);
        setText(much, share > 1.4 ? 'too much' : share >= 0.8 ? 'enough' : 'not enough');
        // A finger that feeds covers the joint and the area below it, so the label stands above.
        const q = spot(p);
        const y = touch ? Math.max(framing.free.y + 4, q.y - q.half - 1.7 * k - 30) : q.y + q.half + (near ? 0.55 * k : 14) + (tag.hidden ? 0 : 32);
        putLabel(temp, q.x, y, c.width);
      }

      for (const [ref, s] of places) {
        const state = slots.bad === ref ? 'bad' : slots.fit.includes(ref) ? 'fit' : null;
        const show = view.phase === 'place' && view.side === 'top' && !!state;
        setHidden(s.n, !show);
        if (!show) continue;
        const { x0, x1, z0, z1 } = s.box, a = stage.project({ x: x0 - 1.4, z: z0 - 1.4 }), b = stage.project({ x: x1 + 1.4, z: z1 + 1.4 });
        const d = stage.project({ x: x0 - 1.4, z: z1 + 1.4 }), e = stage.project({ x: x1 + 1.4, z: z0 - 1.4 });
        const xs = [a.x, b.x, d.x, e.x], ys = [a.y, b.y, d.y, e.y];
        const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), u = Math.max(...ys);
        setAttr(s.n, 'data-state', state);
        setText(s.label, state === 'bad' ? `Does not fit at ${ref}` : ref);
        size(s.n, r - l, u - t);
        put(s.n, (l + r) / 2 - c.left, (t + u) / 2 - c.top);
      }
    },
    destroy() { layer.remove(); readable.remove(); },
  };
}
