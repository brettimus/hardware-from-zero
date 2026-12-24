/** DOM marks over the canvas: joints that still need solder, the keyboard selection, and the live temperatures beside the joint. */
import type { ISession, SessionView } from '../contract';
import { LIQUIDUS } from '../contract';
import type { Stage } from '../render/api';
import { el, setAttr, setHidden, setText } from '../ui/shell';
import type { Framing } from './framing';

export interface Markers { update(view: SessionView, o: { keys: boolean; heat: boolean }): void; destroy(): void }

export function createMarkers(stage: Stage, framing: Framing, session: ISession): Markers {
  const { board } = session.view().project;
  const canvas = stage.renderer.domElement;
  const layer = el('div', { class: 'sba-marks', 'aria-hidden': 'true' });
  canvas.after(layer);
  const rings = new Map(board.pads.map((p) => {
    const n = el('span', { class: 'sba-ring', hidden: true });
    layer.append(n);
    return [p.id, n] as const;
  }));
  const pick = el('span', { class: 'sba-pick', hidden: true });
  const row = (name: string) => { const v = el('b'); return { v, n: el('span', { class: 'sba-temp-row' }, name, v) }; };
  const pad = row('Pad '), lead = row('Lead ');
  const temp = el('div', { class: 'sba-temp', hidden: true }, pad.n, lead.n);
  layer.append(pick, temp);

  const put = (n: HTMLElement, x: number, y: number) => {
    const t = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (n.style.transform !== t) n.style.transform = t;
  };
  const size = (n: HTMLElement, w: number, h: number) => {
    const a = `${Math.round(w)}px`, b = `${Math.round(h)}px`;
    if (n.style.width !== a) n.style.width = a;
    if (n.style.height !== b) n.style.height = b;
  };

  return {
    update(view, { keys, heat }) {
      const c = canvas.getBoundingClientRect();
      const w = view.world;
      const right = view.side === board.solderSide;
      const work = view.phase === 'solder' && right && !!w;
      const near = framing.view !== 'board';
      const k = framing.scale;
      for (const p of board.pads) {
        const n = rings.get(p.id)!;
        const j = w?.joints[p.id];
        const show = work && !!j?.hasLead && j.solder <= 0 && w!.iron.joint !== p.id;
        setHidden(n, !show);
        if (!show) continue;
        const at = stage.project(p);
        // The ring stands outside the pad, so that it does not cover the place to heat.
        const extra = near ? (p.kind === 'tht' ? 0.34 : 0.14) * k : p.kind === 'tht' ? 5 : 2;
        setAttr(n, 'data-flat', p.kind === 'tht' ? null : '');
        size(n, Math.max(near ? 15 : 9, p.w * k + extra * 2), Math.max(near ? 13 : 8, p.h * k * 0.78 + extra * 2));
        put(n, at.x - c.left, at.y - c.top);
      }
      const chosen = keys || view.phase === 'inspect' ? board.pads.find((p) => p.id === view.selection.joint) : undefined;
      const showPick = !!chosen && right && (work || view.phase === 'inspect' || view.phase === 'test') && w?.iron.where !== 'down';
      setHidden(pick, !showPick);
      if (showPick && chosen) {
        const at = stage.project(chosen);
        const extra = near ? (chosen.kind === 'tht' ? 0.6 : 0.3) * k : chosen.kind === 'tht' ? 11 : 6;
        // Near the board the lead stands above its pad, so the mark is taller at the top.
        const tall = near && chosen.kind === 'tht' ? (view.phase === 'inspect' ? 1.3 : 0.7) * k : 0;
        size(pick, chosen.w * k + extra * 2, chosen.h * k * 0.78 + extra * 2 + tall);
        put(pick, at.x - c.left, at.y - c.top - tall / 2);
      }
      const hot = work && heat && w!.iron.where === 'down' && w!.iron.joint ? w!.iron.joint : null;
      setHidden(temp, !hot);
      if (hot && w) {
        const j = w.joints[hot], p = board.pads.find((q) => q.id === hot)!, melt = LIQUIDUS[w.alloy];
        const at = stage.project(p);
        setText(pad.v, `${Math.round(j.padC)} °C`);
        setText(lead.v, `${Math.round(j.leadC)} °C`);
        setAttr(pad.n, 'data-hot', j.padC >= melt ? '' : null);
        setAttr(lead.n, 'data-hot', j.leadC >= melt ? '' : null);
        put(temp, at.x - c.left, at.y - c.top + p.h * k * 0.5 + (near ? 0.55 * k : 14));
      }
    },
    destroy() { layer.remove(); },
  };
}
