/** Inspect panel: the grade of each joint, the reason, and the temperature record. */
import type { IWorld, JointReport, PadDef, SessionView } from '../contract';
import { LIQUIDUS } from '../contract';
import { h } from '../../widgets/lib.js';
import { type Dispatch, GRADE_WORD, type Panel, icon, liveLine, padLabel, partInfo, plural, reveal, roving, section, slotOrder } from './brief';
import { openSheet } from './shell';
import { traceChart } from './traceChart';

type Guess = 'good' | 'rework';
interface Training {
  /** Joints that the player judges before the panel shows the verdict. */
  ids: string[];
  /** Answers, with the state of the solder at that time. */
  answers: Map<string, { guess: Guess; solder: string }>;
  /** Joints that the player looked at. Only a board that arrives with joints needs it. */
  seen: Set<string>;
  skipped: boolean;
}

/** How many joints the player judges before the panel shows the verdict. */
const TRAIN = 3;
/** Kept for each game (its panel element), so the player answers only once per play-through when the panel is created again. */
const training = new WeakMap<HTMLElement, Training>();

/** Changes when the solder of a joint changes. A cut lead does not count. */
function solderKey(world: IWorld, id: string): string {
  const j = world.joints[id];
  const r = (v: number) => Math.round(v * 20);
  return j ? [j.phase === 'none', r(j.solder), r(j.wetPad), r(j.wetLead), r(j.burnt), j.disturbed, j.lifted].join() : '';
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
  // The list of joints is one stop for the Tab key, so the report and the main button are only a few presses away.
  const stopJoints = roving(list, '.sbp-joint');
  let tr = training.get(root)!;
  if (!tr) training.set(root, tr = { ids: [], answers: new Map(), seen: new Set(), skipped: false });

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
      rep.fix?.trim() ? h('p', {}, rep.grade === 'good' ? null : h('b', {}, 'Fix: '), rep.fix) : null);
  }

  /** The other pads that solder joins to this one. */
  const joined = (world: IWorld, id: string): PadDef[] => world.bridges.filter((b) => b.a === id || b.b === id)
    .map((b) => world.board.pads.find((p) => p.id === (b.a === id ? b.b : b.a))).filter((p): p is PadDef => !!p);

  /** The player pressed "Next joint" with the keyboard. */
  let goOn = false;

  function showDetail(): void {
    const box = list.querySelector<HTMLElement>('.sbp-detail');
    if (box) reveal(box);
  }

  function detail(view: SessionView, world: IWorld, pad: PadDef, rep: JointReport, hidden: boolean): HTMLElement {
    const samples = world.trace(pad.id);
    const say = (guess: Guess) => () => { tr.answers.set(pad.id, { guess, solder: solderKey(world, pad.id) }); refresh(); };
    const solder = (world.joints[pad.id]?.solder ?? 0) > 0;
    const kids = hidden
      ? [
        h('p', {}, 'Look at this joint on the board. Good solder has smooth, sloped sides. It covers the pad and the lead (the metal leg of the part).'),
        h('p', {}, h('b', {}, 'Is this joint good, or does it need rework?')),
        h('div', { class: 'sbp-btns' },
          h('button', { type: 'button', class: 'btn', 'data-f': 'say-good', 'data-next': true, onclick: say('good') }, 'Good'),
          h('button', { type: 'button', class: 'btn', 'data-f': 'say-rework', onclick: say('rework') }, 'Needs rework')),
        h('button', { type: 'button', class: 'sbp-text', 'data-f': 'skip', onclick: () => { tr.skipped = true; refresh(); } },
          view.project.preset ? 'Skip these questions' : 'Skip these questions and show all grades'),
      ]
      : [
        verdict(rep, tr.answers.get(pad.id)?.guess),
        // Above the chart, so that the next step shows together with the report. "Next joint" is in the foot.
        h('div', { class: 'sbp-btns' },
          view.project.help.freeRetry && solder
            ? h('button', { type: 'button', class: 'btn', 'data-f': 'retry', 'data-next': true, onclick: () => { tr.answers.delete(pad.id); dispatch({ type: 'retry', joint: pad.id }); } }, 'Retry this joint') : null,
          h('button', { type: 'button', class: 'btn', 'data-f': 'solder', 'data-next': !(view.project.help.freeRetry && solder), onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Back to soldering'),
          joined(world, pad.id).map((p) => h('button', { type: 'button', class: 'btn', 'data-f': `bridge:${p.id}`, onclick: () => dispatch({ type: 'select', joint: p.id }) }, `See the bridge from ${padLabel(p)}`))),
        samples.length ? h('figure', { class: 'sbp-trace' }, traceChart(samples, LIQUIDUS[world.alloy])) : null,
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
    const sel = order.find((p) => p.id === view.selection.joint) ?? null;

    // A repair job arrives with joints. Its faults are for the player to find, so a joint shows its grade only after the player selects it.
    const arrived = !!view.project.preset;
    if (sel && !tr.seen.has(sel.id)) { tr.seen.add(sel.id); version++; }
    // The first joints with solder are questions: in the order of the list, or in the order in which the player selects them.
    for (const pad of arrived ? (sel ? [sel] : []) : order) {
      if (tr.ids.length < TRAIN && !tr.skipped && !tr.ids.includes(pad.id) && world.joints[pad.id]?.solder > 0) tr.ids.push(pad.id);
    }
    // An answer counts for the solder that the player saw. New solder is a new question.
    for (const [id, a] of tr.answers) if (a.solder !== solderKey(world, id)) tr.answers.delete(id);

    const unseen = (id: string) => arrived && !tr.seen.has(id);
    const judge = (id: string) => !tr.skipped && tr.ids.includes(id) && !tr.answers.has(id) && world.joints[id]?.solder > 0;
    const hidden = (id: string) => unseen(id) || judge(id);
    const state = [view.project.id, key, version, view.selection.joint, tr.ids];

    const open = order.filter((p) => !hidden(p.id)).map((p) => reports.get(p.id)).filter((r): r is JointReport => !!r);
    const n = { good: 0, usable: 0, rework: 0 };
    for (const r of open) n[r.grade]++;
    const toJudge = order.filter((p) => !unseen(p.id) && judge(p.id)).length;
    const notSeen = order.filter((p) => unseen(p.id)).length;
    const untrimmed = [...reports.values()].filter((r) => r.defects.includes('untrimmed') && !unseen(r.id)).length;

    drawSummary(JSON.stringify(state), () => [
      h('p', { class: 'sbp-tally' },
        h('span', {}, icon('good'), `${n.good} good`),
        h('span', {}, icon('usable'), `${n.usable} usable`),
        h('span', {}, icon('rework'), `${n.rework} to rework`),
        toJudge ? h('span', {}, icon('look'), `${toJudge} for you to judge`) : null,
        notSeen ? h('span', {}, icon('look'), `${notSeen} not inspected`) : null),
      untrimmed
        ? h('div', { class: 'sbp-row' },
          h('p', {}, `${plural(untrimmed, 'lead is', 'leads are')} still long. A long lead can touch another part.`),
          h('button', { type: 'button', class: 'btn', 'data-f': 'trim', onclick: () => dispatch({ type: 'trim-all' }) }, 'Trim the leads'))
        : null,
      n.rework ? h('p', { class: 'sbp-soft' }, 'You can test now. Joints that need rework can make the test fail.') : null,
    ]);

    // The next joint is the next one that needs attention, or else the next in the list.
    const from = sel ? order.indexOf(sel) : -1;
    const rest = [...order.slice(from + 1), ...order.slice(0, Math.max(0, from))];
    const next = (rest.find((p) => hidden(p.id)) ?? rest.find((p) => reports.get(p.id)?.grade !== 'good') ?? rest[0])?.id ?? null;
    const selTrace = sel ? world.trace(sel.id) : [];
    if (drawList(JSON.stringify([state, view.placed, selTrace.length, selTrace[selTrace.length - 1]?.t]), () => {
      return [
        sel ? null : h('p', { class: 'sbp-soft' }, 'Select a joint to see it on the board and to read its report.'),
        ...groups.map(({ slot, pads }) => h('section', { class: 'sbp-group' },
          h('h3', {}, slot.ref, h('span', {}, partInfo(view.placed[slot.ref]?.partId)?.short ?? 'No part')),
          h('ul', { class: 'sbp-joints' }, pads.map((pad) => {
            const rep = reports.get(pad.id);
            const hide = hidden(pad.id) || !rep;
            const word = unseen(pad.id) ? 'Not inspected' : hide ? 'Judge' : GRADE_WORD[rep.grade];
            return h('li', {}, h('button', {
              type: 'button', class: `sbp-joint sbp-${hide ? 'hidden' : rep.grade}`, 'data-f': `joint:${pad.id}`,
              'aria-pressed': String(pad === sel), 'aria-label': `${padLabel(pad)}: ${word}`,
              onclick: () => { dispatch({ type: 'select', joint: pad.id }); showDetail(); },
            }, h('span', {}, `Pad ${pad.index}`), h('span', { class: unseen(pad.id) ? 'sbp-word sbp-later' : 'sbp-word' }, unseen(pad.id) ? null : icon(hide ? 'look' : rep.grade), word)));
          })),
          sel && pads.includes(sel) && reports.has(sel.id) ? detail(view, world, sel, reports.get(sel.id)!, hidden(sel.id)) : null)),
      ];
    })) stopJoints('[aria-pressed="true"]');
    // Show the report of a new joint, and the verdict after an answer.
    const show = sel && `${sel.id} ${hidden(sel.id)}`;
    if (sel && show !== shown) { if (sel.id !== shown?.split(' ')[0]) openSheet(el); showDetail(); }
    shown = show;
    const rep = sel && reports.get(sel.id);
    live.set(!sel || !rep ? '' : hidden(sel.id) ? `${padLabel(sel)}. Is this joint good, or does it need rework?`
      : `${padLabel(sel)}: ${GRADE_WORD[rep.grade]}. ${rep.cause} ${rep.fix}`);

    // The report has its own "Back to soldering". A question has no "Next joint" before the answer.
    const after = sel && !hidden(sel.id) ? next : null;
    drawFoot(JSON.stringify([!!sel, after]), () => [
      h('button', { type: 'button', 'data-f': 'test', class: 'btn main', onclick: () => dispatch({ type: 'phase', phase: 'test' }) }, 'Go to the test'),
      after ? h('button', { type: 'button', 'data-f': 'next', class: 'btn', onclick: () => { goOn = foot.contains(document.activeElement); dispatch({ type: 'select', joint: after }); } }, 'Next joint') : null,
      sel ? null
        : h('button', { type: 'button', 'data-f': 'back', class: 'btn', onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Back to soldering'),
    ]);
    // With the keyboard, "Next joint" goes to the question. At a report it stays, so that Enter goes on to the next joint.
    if (goOn && sel && hidden(sel.id)) list.querySelector<HTMLElement>('.sbp-detail [data-next]')?.focus({ preventScroll: true });
    goOn = false;
  }

  return { update, destroy() { el.remove(); } };
}
