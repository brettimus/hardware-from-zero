/** Inspect panel: the grade of each joint, the reason, and the temperature record. */
import type { IWorld, JointReport, PadDef, SessionView } from '../contract';
import { LIQUIDUS } from '../contract';
import { h } from '../../widgets/lib.js';
import { type Dispatch, GRADE_WORD, type Panel, icon, liveLine, padLabel, partInfo, plural, section, slotOrder } from './brief';
import { traceChart } from './traceChart';

type Guess = 'good' | 'rework';
interface Training { ids: string[]; answers: Map<string, Guess>; skipped: boolean }

/** How many joints the player judges before the panel shows the verdict. */
const TRAIN = 3;
/** Kept per world, so the player answers only once per play-through when the panel is created again. */
const training = new WeakMap<IWorld, Training>();

function trainingFor(world: IWorld, order: PadDef[]): Training {
  let tr = training.get(world);
  if (!tr) training.set(world, tr = { ids: [], answers: new Map(), skipped: false });
  for (const pad of order) {
    if (tr.ids.length >= TRAIN) break;
    if (!tr.ids.includes(pad.id) && world.joints[pad.id]?.solder > 0) tr.ids.push(pad.id);
  }
  return tr;
}

/** Changes when anything that a report can depend on changes. */
function worldKey(world: IWorld): string {
  const r = (v: number) => Math.round(v * 50);
  return JSON.stringify([
    Object.values(world.joints).map((j) => [j.phase, j.hasLead, r(j.solder), r(j.wetPad), r(j.wetLead), r(j.burnt), r(j.grain), r(j.damage), j.disturbed, j.lifted, j.trimmed]),
    world.bridges.map((b) => [b.a, b.b]),
    Object.entries(world.partHeat).filter(([, p]) => p.damaged).map(([ref]) => ref),
  ]);
}

export function createInspect(root: HTMLElement, dispatch: Dispatch): Panel {
  const summary: HTMLElement = h('div', { class: 'sbp-summary' });
  const list: HTMLElement = h('div', { class: 'sbp-block' });
  const foot: HTMLElement = h('div', { class: 'sbp-foot' });
  const live = liveLine('sbp-sr');
  const el: HTMLElement = h('div', { class: 'sbp' }, h('h2', { class: 'sbp-title' }, 'Inspect the joints'), summary, list, foot, live.node);
  root.append(el);
  const drawSummary = section(summary);
  const drawList = section(list);
  const drawFoot = section(foot);

  let current: SessionView | null = null;
  let version = 0; // Changes when the training state changes.
  let cache: { world: IWorld; key: string; reports: Map<string, JointReport> } | null = null;
  let shown: string | null = null;
  const refresh = () => { version++; if (current) update(current); };

  function verdict(rep: JointReport, guess: Guess | undefined): HTMLElement {
    let answer = '';
    if (guess) {
      const said = guess === 'good' ? 'good' : 'needs rework';
      answer = rep.grade === 'usable' ? `You said: ${said}. This joint is between the two: it works, but it can be better.`
        : guess === rep.grade ? `You said: ${said}. That is correct.`
          : `You said: ${said}. That is not correct.`;
    }
    return h('div', { class: `sbp-verdict sbp-${rep.grade}` },
      h('p', { class: 'sbp-grade' }, icon(rep.grade), GRADE_WORD[rep.grade]),
      answer ? h('p', { class: 'sbp-answer' }, answer) : null,
      h('p', {}, rep.cause),
      rep.fix ? h('p', {}, h('b', {}, rep.grade === 'good' ? 'Next time: ' : 'Fix: '), rep.fix) : null);
  }

  function detail(view: SessionView, world: IWorld, pad: PadDef, rep: JointReport, tr: Training, hidden: boolean, next: string | null): HTMLElement {
    const alloy = world.alloy;
    const samples = world.trace(pad.id);
    const say = (g: Guess) => () => { tr.answers.set(pad.id, g); refresh(); };
    const nextBtn = next
      ? h('button', { type: 'button', class: 'btn', 'data-f': 'next', onclick: () => dispatch({ type: 'select', joint: next }) }, 'Next joint') : null;
    const kids = hidden
      ? [
        h('p', {}, 'Look at this joint on the board. Good solder has smooth, sloped sides. It covers the pad and the lead.'),
        h('p', {}, h('b', {}, 'Is this joint good, or does it need rework?')),
        h('div', { class: 'sbp-btns' },
          h('button', { type: 'button', class: 'btn', 'data-f': 'say-good', 'data-next': true, onclick: say('good') }, 'Good'),
          h('button', { type: 'button', class: 'btn', 'data-f': 'say-rework', onclick: say('rework') }, 'Needs rework')),
        h('button', { type: 'button', class: 'sbp-text', 'data-f': 'skip', onclick: () => { tr.skipped = true; refresh(); } }, 'Skip these questions and show all grades'),
      ]
      : [
        verdict(rep, tr.answers.get(pad.id)),
        samples.length ? h('figure', { class: 'sbp-trace' }, traceChart(samples, LIQUIDUS[alloy])) : null,
        h('div', { class: 'sbp-btns' },
          view.project.help.freeRetry && world.joints[pad.id]?.solder > 0
            ? h('button', { type: 'button', class: 'btn', 'data-f': 'retry', onclick: () => dispatch({ type: 'retry', joint: pad.id }) }, 'Retry this joint')
            : h('button', { type: 'button', class: 'btn', 'data-f': 'retry', onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Back to soldering'),
          nextBtn && h('button', { type: 'button', class: 'btn', 'data-f': 'next', 'data-next': true, onclick: () => dispatch({ type: 'select', joint: next! }) }, 'Next joint')),
      ];
    return h('div', { class: 'sbp-detail', id: 'sbp-detail', role: 'group', 'aria-label': `Joint ${padLabel(pad)}` },
      h('h4', {}, padLabel(pad)), ...kids);
  }

  function update(view: SessionView): void {
    current = view;
    const world = view.world;
    if (!world) {
      drawSummary('none', () => [h('p', { class: 'sbp-soft' }, 'There are no joints yet.')]);
      return;
    }
    const groups = slotOrder(view)
      .map((slot) => ({ slot, pads: slot.pads.map((id) => world.board.pads.find((p) => p.id === id)).filter((p): p is PadDef => !!p) }))
      .filter((g) => g.pads.length);
    const order = groups.flatMap((g) => g.pads);
    const key = worldKey(world);
    if (!cache || cache.world !== world || cache.key !== key) {
      cache = { world, key, reports: new Map(world.reports().map((r) => [r.id, r])) };
    }
    const { reports } = cache;
    const tr = trainingFor(world, order);
    const hidden = (id: string) => !tr.skipped && tr.ids.includes(id) && !tr.answers.has(id);
    const state = [view.project.id, key, version, view.selection.joint, tr.ids];

    const open = order.filter((p) => !hidden(p.id)).map((p) => reports.get(p.id)).filter((r): r is JointReport => !!r);
    const n = { good: 0, usable: 0, rework: 0 };
    for (const r of open) n[r.grade]++;
    const toJudge = order.length - open.length;
    const untrimmed = [...reports.values()].filter((r) => r.defects.includes('untrimmed')).length;

    drawSummary(JSON.stringify(state), () => [
      h('p', { class: 'sbp-tally' },
        h('span', {}, icon('good'), `${n.good} good`),
        h('span', {}, icon('usable'), `${n.usable} usable`),
        h('span', {}, icon('rework'), `${n.rework} to rework`),
        toJudge ? h('span', {}, icon('look'), `${toJudge} for you to judge`) : null),
      untrimmed
        ? h('div', { class: 'sbp-row' },
          h('p', {}, `${plural(untrimmed, 'lead is', 'leads are')} still long. A long lead can touch another part.`),
          h('button', { type: 'button', class: 'btn', 'data-f': 'trim', onclick: () => dispatch({ type: 'trim-all' }) }, 'Trim the leads'))
        : null,
    ]);

    const sel = order.find((p) => p.id === view.selection.joint) ?? null;
    const selTrace = sel ? world.trace(sel.id) : [];
    drawList(JSON.stringify([state, view.placed, selTrace.length, selTrace[selTrace.length - 1]?.t]), () => {
      // The next joint is the next one that needs attention, or else the next in the list.
      const from = sel ? order.indexOf(sel) : -1;
      const rest = [...order.slice(from + 1), ...order.slice(0, Math.max(0, from))];
      const next = (rest.find((p) => hidden(p.id)) ?? rest.find((p) => reports.get(p.id)?.grade !== 'good') ?? rest[0])?.id ?? null;
      return [
        sel ? null : h('p', { class: 'sbp-soft' }, 'Select a joint to see it on the board and to read its report.'),
        ...groups.map(({ slot, pads }) => h('section', { class: 'sbp-group' },
          h('h3', {}, slot.ref, h('span', {}, partInfo(view.placed[slot.ref]?.partId)?.short ?? 'No part')),
          h('ul', { class: 'sbp-joints' }, pads.map((pad) => {
            const rep = reports.get(pad.id);
            const hide = hidden(pad.id) || !rep;
            const word = hide ? 'Judge' : GRADE_WORD[rep.grade];
            return h('li', {}, h('button', {
              type: 'button', class: `sbp-joint sbp-${hide ? 'hidden' : rep.grade}`, 'data-f': `joint:${pad.id}`,
              'aria-pressed': String(pad === sel), 'aria-label': `${padLabel(pad)}: ${word}`,
              onclick: () => dispatch({ type: 'select', joint: pad.id }),
            }, h('span', {}, `Pad ${pad.index}`), h('span', { class: 'sbp-word' }, icon(hide ? 'look' : rep.grade), word)));
          })),
          sel && pads.includes(sel) && reports.has(sel.id) ? detail(view, world, sel, reports.get(sel.id)!, tr, hidden(sel.id), next) : null)),
      ];
    });
    if (sel && sel.id !== shown) list.querySelector('.sbp-detail')?.scrollIntoView({ block: 'nearest' });
    shown = sel?.id ?? null;
    const rep = sel && reports.get(sel.id);
    live.set(!sel || !rep ? '' : hidden(sel.id) ? `${padLabel(sel)}. Is this joint good, or does it need rework?`
      : `${padLabel(sel)}: ${GRADE_WORD[rep.grade]}. ${rep.cause} ${rep.fix}`);

    drawFoot(JSON.stringify([!!sel && !view.project.help.freeRetry, n.rework > 0]), () => [
      h('button', { type: 'button', 'data-f': 'test', class: 'btn main', onclick: () => dispatch({ type: 'phase', phase: 'test' }) }, 'Go to the test'),
      sel && !view.project.help.freeRetry ? null
        : h('button', { type: 'button', 'data-f': 'back', class: 'btn', onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Back to soldering'),
      n.rework ? h('p', { class: 'sbp-soft' }, 'You can test now. Joints that need rework can make the test fail.') : null,
    ]);
  }

  return { update, destroy() { el.remove(); } };
}
