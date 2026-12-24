/** Inspect panel: the grade of each joint, the reason, and the temperature record. */
import type { IWorld, JointReport, PadDef, SessionView } from '../contract';
import { LIQUIDUS } from '../contract';
import { h } from '../../widgets/lib.js';
import { GRADE } from '../sim/grade';
import { type Dispatch, GRADE_WORD, type Panel, icon, liveLine, padLabel, partInfo, plural, reveal, roving, section, slotOrder, steady } from './brief';
import { inspection, longLeads, nextStep, openJoints, TO_TEST } from './next';
import { namePanel, openSheet } from './shell';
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
  namePanel(root, 'Inspect the joints');
  // Values change up to 20 times each second while a joint cools. So the text, the report and the chart are drawn apart
  // from the buttons, and a button stays the same element until the player does something.
  const part = (): HTMLElement => h('div', { class: 'sbp-live' });
  const tally = part(), trim = part(), note = part();
  const summary: HTMLElement = h('div', { class: 'sbp-summary' }, tally, trim, note);
  const list: HTMLElement = h('div', { class: 'sbp-block' });
  const foot: HTMLElement = h('div', { class: 'sbp-foot' });
  const live = liveLine('sbp-sr');
  const el: HTMLElement = h('div', { class: 'sbp' }, h('h2', { class: 'sbp-title' }, 'Inspect the joints'), summary, list, foot, live.node);
  root.append(el);
  const drawTally = section(tally);
  const drawTrim = section(trim);
  const drawNote = section(note);
  const drawList = section(list);
  const drawFoot = section(foot);
  // The list of joints is one stop for the Tab key, so the report and the main button are only a few presses away.
  const stopJoints = roving(list, '.sbp-joint');
  let tr = training.get(root)!;
  if (!tr) training.set(root, tr = { ids: [], answers: new Map(), seen: new Set(), skipped: false });

  let current: SessionView | null = null;
  let cache: { world: IWorld; key: string; reports: Map<string, JointReport> } | null = null;
  let shown: string | null = null;
  /** Shows the grade of each joint on its button, and draws the report again. The list makes both when it is drawn. */
  let marks = new Map<string, (word: string, look: JointReport['grade'] | 'hidden' | 'none', later: boolean) => void>();
  let drawReport: ((world: IWorld, rep: JointReport) => void) | null = null;
  const refresh = () => { if (current) update(current); };

  function verdict(rep: JointReport, guess: Guess | undefined, empty: boolean): HTMLElement {
    if (empty) {
      return h('div', { class: 'sbp-verdict' }, h('p', { class: 'sbp-grade' }, icon('none'), 'No solder yet'),
        h('p', {}, 'This joint waits for its solder. Go back to the solder step to make it.'));
    }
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

  /** The player answered with the keyboard. The focus then goes to "Next joint", never to a button that removes solder. */
  let answered = false;
  /** The player removed the solder of a joint with the keyboard. The focus then goes to the button that leads back to the iron. */
  let retried = false;
  /** The player pressed "Next joint" with the keyboard. */
  let goOn = false;

  function showDetail(): void {
    const box = list.querySelector<HTMLElement>('.sbp-detail');
    if (box) reveal(box);
  }

  /** The mark of one joint. Later grades change the contents of the button and not the button. */
  function jointButton(pad: PadDef, on: boolean): HTMLElement {
    const mark: HTMLElement = h('span');
    const btn: HTMLElement = h('button', {
      type: 'button', 'data-f': `joint:${pad.id}`, 'aria-pressed': String(on),
      onclick: () => { dispatch({ type: 'select', joint: pad.id }); showDetail(); },
    }, h('span', {}, `Pad ${pad.index}`), mark);
    let last = '';
    marks.set(pad.id, (word, look, later) => {
      if (word === last) return;
      last = word;
      btn.className = `sbp-joint sbp-${look}`;
      btn.setAttribute('aria-label', `${padLabel(pad)}: ${later ? 'not seen yet' : word}`);
      mark.className = later ? 'sbp-word sbp-later' : 'sbp-word';
      mark.replaceChildren(...(later ? [] : [icon(look === 'hidden' ? 'look' : look)]), word);
    });
    return btn;
  }

  function detail(view: SessionView, world: IWorld, pad: PadDef, hidden: boolean, canRetry: boolean): HTMLElement {
    const say = (guess: Guess) => () => { tr.answers.set(pad.id, { guess, solder: solderKey(world, pad.id) }); answered = list.contains(document.activeElement); refresh(); };
    const box = (...kids: (Node | null)[]) => h('div', { class: 'sbp-detail', id: 'sbp-detail', role: 'group', 'aria-label': `Joint ${padLabel(pad)}` },
      h('h4', {}, padLabel(pad)), ...kids);
    if (hidden) {
      return box(
        h('p', {}, 'Look at this joint on the board. Good solder has smooth, sloped sides. It covers the pad and the lead (the metal leg of the part).'),
        h('p', {}, h('b', {}, 'Is this joint good, or does it need rework?')),
        h('div', { class: 'sbp-btns' },
          h('button', { type: 'button', class: 'btn', 'data-f': 'say-good', 'data-next': true, onclick: say('good') }, 'Good'),
          h('button', { type: 'button', class: 'btn', 'data-f': 'say-rework', onclick: say('rework') }, 'Needs rework')),
        h('button', { type: 'button', class: 'sbp-text', 'data-f': 'skip', onclick: () => { tr.skipped = true; refresh(); } },
          view.project.preset ? 'Skip these questions' : 'Skip these questions and show all grades'));
    }
    const verdictEl = part(), bridgesEl = part(), chartEl = part();
    const drawVerdict = section(verdictEl), drawBridges = section(bridgesEl), drawChart = section(chartEl);
    drawReport = (w, rep) => {
      const guess = tr.answers.get(pad.id)?.guess;
      const empty = !(w.joints[pad.id].phase === 'liquid') && !w.joints[pad.id].lifted && w.joints[pad.id].solder < GRADE.noSolder * w.joints[pad.id].target;
      drawVerdict(JSON.stringify([rep, guess, empty]), () => [verdict(rep, guess, empty)]);
      const others = joined(w, pad.id);
      drawBridges(others.map((p) => p.id).join(), () => others.map((p) =>
        h('button', { type: 'button', class: 'btn', 'data-f': `bridge:${p.id}`, onclick: () => dispatch({ type: 'select', joint: p.id }) }, `See the bridge from ${padLabel(p)}`)));
      const samples = w.trace(pad.id);
      drawChart(JSON.stringify([samples.length, samples[samples.length - 1]?.t]), () => {
        if (!samples.length) return [];
        const chart = traceChart(samples, LIQUIDUS[w.alloy], { padC: w.joints[pad.id].peakPadC, leadC: w.joints[pad.id].peakLeadC });
        chart.dataset.f = 'chart'; // The new chart takes the focus from the old one.
        return [h('figure', { class: 'sbp-trace' }, chart)];
      });
    };
    // The buttons stand above the chart, so that the next step shows together with the report. "Next joint" is in the foot.
    return box(verdictEl,
      h('div', { class: 'sbp-btns' },
        canRetry
          ? h('button', { type: 'button', class: 'btn', 'data-f': 'retry', onclick: () => { tr.answers.delete(pad.id); retried = list.contains(document.activeElement); dispatch({ type: 'retry', joint: pad.id }); } }, 'Try again') : null,
        bridgesEl),
      chartEl);
  }

  const nextButton = (id: string, label: string, main: boolean) => h('button', {
    type: 'button', 'data-f': 'next', class: main ? 'btn main' : 'btn',
    onclick: () => { goOn = foot.contains(document.activeElement); dispatch({ type: 'select', joint: id }); },
  }, label);

  function update(view: SessionView): void {
    current = view;
    const world = view.world;
    if (!world) {
      drawNote('none', () => [h('p', { class: 'sbp-soft' }, 'There are no joints yet.')]);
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
    if (sel) tr.seen.add(sel.id);
    // A joint whose result card the player has read is no question: its report shows at once.
    const known = new Set(view.seen ?? []);
    // The first joints with solder are questions: in the order of the list, or in the order in which the player selects them.
    for (const pad of arrived ? (sel ? [sel] : []) : order) {
      if (tr.ids.length < TRAIN && !tr.skipped && !tr.ids.includes(pad.id) && !known.has(pad.id) && world.joints[pad.id]?.solder > 0) tr.ids.push(pad.id);
    }
    // An answer counts for the solder that the player saw. New solder is a new question.
    for (const [id, a] of tr.answers) if (a.solder !== solderKey(world, id)) tr.answers.delete(id);

    const unseen = (id: string) => arrived && !tr.seen.has(id) && !known.has(id);
    const judge = (id: string) => !tr.skipped && !known.has(id) && tr.ids.includes(id) && !tr.answers.has(id) && world.joints[id]?.solder > 0;
    const hidden = (id: string) => unseen(id) || judge(id);

    const open = order.filter((p) => !hidden(p.id)).map((p) => reports.get(p.id)).filter((r): r is JointReport => !!r);
    // A joint with no solder is not a bad joint. It waits for its first solder.
    const empty = new Set(openJoints(view));
    const n = { good: 0, usable: 0, rework: 0 };
    for (const r of open) if (!empty.has(r.id)) n[r.grade]++;
    const toJudge = order.filter((p) => !unseen(p.id) && judge(p.id)).length;
    const notSeen = order.filter((p) => unseen(p.id)).length;
    const untrimmed = longLeads(view).length;
    inspection.set(view.project, { open: toJudge + notSeen });

    drawTally(JSON.stringify([n, empty.size, toJudge, notSeen]), () => [
      h('p', { class: 'sbp-tally' },
        h('span', {}, icon('good'), `${n.good} good`),
        h('span', {}, icon('usable'), `${n.usable} usable`),
        h('span', {}, icon('rework'), `${n.rework} to rework`),
        empty.size ? h('span', {}, icon('none'), `${empty.size} with no solder yet`) : null,
        toJudge ? h('span', {}, icon('look'), `${toJudge} for you to judge`) : null,
        notSeen ? h('span', {}, icon('look'), `${notSeen} not seen yet`) : null),
    ]);
    const held = trim.contains(document.activeElement);
    const cutNow = !openJoints(view).length;
    drawTrim(JSON.stringify([untrimmed, cutNow]), () => [
      untrimmed
        ? h('div', { class: 'sbp-row' },
          h('p', {}, `${plural(untrimmed, 'lead is', 'leads are')} still long.`),
          h('button', { type: 'button', class: cutNow ? 'btn main' : 'btn', 'data-f': 'trim', onclick: () => dispatch({ type: 'trim-all' }) }, 'Cut all leads'))
        : null,
    ]);
    // The button goes away after the last cut.
    if (held && !trim.contains(document.activeElement)) foot.querySelector('button')?.focus({ preventScroll: true });
    drawNote(String(n.rework > 0 && !empty.size), () => [
      n.rework && !empty.size ? h('p', { class: 'sbp-soft' }, 'You can test now. Joints that need rework can make the test fail.') : null,
    ]);

    // The next joint is the next one that needs attention, or else the next in the list.
    const from = sel ? order.indexOf(sel) : -1;
    const rest = [...order.slice(from + 1), ...order.slice(0, Math.max(0, from))];
    const next = (rest.find((p) => hidden(p.id)) ?? rest.find((p) => reports.get(p.id)?.grade !== 'good') ?? rest[0])?.id ?? null;
    const canRetry = !!sel && view.project.help.freeRetry && (world.joints[sel.id]?.solder > 0 || world.joints[sel.id]?.lifted);
    const selRep = sel ? reports.get(sel.id) : undefined;
    // The key has only what the player changes. The grades and the report follow below, in the same elements.
    if (drawList(JSON.stringify([view.project.id, view.placed, sel?.id, !!sel && hidden(sel.id), canRetry, !!selRep]), () => {
      marks = new Map();
      drawReport = null;
      return [
        sel ? null : h('p', { class: 'sbp-soft' }, 'Select a joint to see it on the board and to read its report.'),
        ...groups.map(({ slot, pads }) => h('section', { class: 'sbp-group' },
          h('h3', {}, slot.ref, h('span', {}, partInfo(view.placed[slot.ref]?.partId)?.short ?? 'No part')),
          h('ul', { class: 'sbp-joints' }, pads.map((pad) => h('li', {}, jointButton(pad, pad === sel)))),
          sel && pads.includes(sel) && selRep ? detail(view, world, sel, hidden(sel.id), canRetry) : null)),
      ];
    })) stopJoints('[aria-pressed="true"]');
    for (const pad of order) {
      const grade = reports.get(pad.id)?.grade;
      const later = unseen(pad.id);
      if (empty.has(pad.id)) marks.get(pad.id)?.('No solder', 'none', false);
      else if (later || hidden(pad.id) || !grade) marks.get(pad.id)?.(later ? 'Not seen' : 'Judge', 'hidden', later);
      else marks.get(pad.id)?.(GRADE_WORD[grade], grade, false);
    }
    if (selRep) drawReport?.(world, selRep);
    // Show the report of a new joint, and the verdict after an answer.
    const show = sel && `${sel.id} ${hidden(sel.id)}`;
    if (sel && show !== shown) { if (sel.id !== shown?.split(' ')[0]) openSheet(el); showDetail(); }
    shown = show;
    live.set(!sel || !selRep ? '' : hidden(sel.id) ? `${padLabel(sel)}. Is this joint good, or does it need rework?`
      : empty.has(sel.id) ? `${padLabel(sel)}: no solder yet.` : `${padLabel(sel)}: ${GRADE_WORD[selRep.grade]}. ${selRep.cause} ${selRep.fix}`);

    // Only the action that the prompt asks for has the blue button.
    const after = sel && !hidden(sel.id) ? next : null;
    const waits = toJudge + notSeen > 0 && !openJoints(view).length && !untrimmed;
    const first = waits ? order.find((p) => hidden(p.id))?.id ?? null : null;
    const goTo = after ?? (sel ? null : first);
    const { main } = nextStep(view, 'inspect');
    const { action } = main!;
    const is = (type: string, phase?: string) => action.type === type && (!phase || (action.type === 'phase' && action.phase === phase));
    const blue = main!.ready ? 'btn main' : 'btn';
    drawFoot(JSON.stringify([!!sel, goTo, waits, main]), () => [
      waits && goTo ? nextButton(goTo, sel ? 'Next joint' : 'Start with the first joint', !main!.ready) : null,
      // The cut button stands in the line about the leads.
      is('trim-all') || is('phase', 'test') ? null
        : h('button', { type: 'button', 'data-f': is('phase', 'solder') ? 'back' : 'main', class: blue, onclick: () => dispatch(action) }, main!.label),
      h('button', { type: 'button', 'data-f': 'test', class: is('phase', 'test') && main!.ready ? 'btn main' : 'btn', onclick: () => dispatch({ type: 'phase', phase: 'test' }) }, TO_TEST),
      !waits && goTo ? nextButton(goTo, 'Next joint', false) : null,
      is('phase', 'solder') ? null
        : h('button', { type: 'button', 'data-f': 'back', class: 'btn', onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Back to soldering'),
    ]);
    if (answered) foot.querySelector<HTMLElement>('[data-f="next"]')?.focus({ preventScroll: true });
    answered = false;
    if (retried) foot.querySelector<HTMLElement>('[data-f="back"]')?.focus({ preventScroll: true });
    retried = false;
    // With the keyboard, "Next joint" goes to the question. At a report it stays, so that Enter goes on to the next joint.
    if (goOn && sel && hidden(sel.id)) list.querySelector<HTMLElement>('.sbp-detail [data-next]')?.focus({ preventScroll: true });
    goOn = false;
  }

  return steady(el, update);
}
