/** Result panel: stars, bench habits, cost, and where to go next. */
import type { Habits, ProjectDef, SessionView } from '../contract';
import { formatYuan } from '../data/parts';
import { h, s } from '../../widgets/lib.js';
import { NOT_SAVED, progressSaved } from './settings';
import { type Dispatch, type Panel, chapterLinks, icon, section } from './brief';

export interface ResultOptions {
  onReplay: () => void;
  /** Leave out, or pass null, when there is no next project. */
  onNext?: (() => void) | null;
  onLevels: () => void;
}

const HABITS: { key: keyof Habits; name: string; why: string }[] = [
  { key: 'wipedTip', name: 'Clean the tip', why: 'Black oxide on the tip blocks heat.' },
  { key: 'tinnedTip', name: 'Tin the tip', why: 'A thin film of fresh solder passes heat to the joint and protects the tip.' },
  { key: 'heatedBoth', name: 'Heat the pad and the lead together', why: 'Solder bonds only to metal that is hot enough. The lead is the metal leg of a part.' },
  { key: 'fedJoint', name: 'Feed the joint, not the tip', why: 'Flux burns off quickly on the tip, and then the solder does not spread well.' },
  { key: 'solderOffFirst', name: 'Remove the solder wire first, then the iron', why: 'If the iron leaves first, the solder wire freezes into the joint.' },
  { key: 'trimmedLeads', name: 'Trim the leads', why: 'A long lead can bend and cause a short circuit.' },
  { key: 'checkedShorts', name: 'Check for shorts before power', why: 'A short circuit can destroy parts as soon as the power is on.' },
  { key: 'ironHome', name: 'Return the iron to its stand', why: 'A hot iron on the table can burn you or start a fire.' },
];

const GROUND = /^(gnd|vss|0v|bat-)$/i;

/** False when this board gives the player no chance to show the habit. */
function canApply(key: keyof Habits, project: ProjectDef): boolean {
  const { pads } = project.board;
  if (key === 'trimmedLeads') return project.tools.includes('cutters') && pads.some((p) => p.kind === 'tht');
  if (key === 'checkedShorts') return project.tools.includes('meter') && pads.some((p) => GROUND.test(p.net));
  return true;
}

function star(on: boolean): SVGSVGElement {
  return s('svg', { viewBox: '0 0 24 24', class: on ? 'sbp-star sbp-on' : 'sbp-star', 'aria-hidden': 'true' },
    s('path', { d: 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9Z' })) as SVGSVGElement;
}

export function createResult(root: HTMLElement, _dispatch: Dispatch, opts: ResultOptions): Panel {
  const el: HTMLElement = h('div', { class: 'sbp' });
  root.append(el);
  const draw = section(el);

  return {
    update(view: SessionView) {
      const { score, project, habits } = view;
      const saved = progressSaved();
      draw(JSON.stringify([saved, project.id, score, habits, view.power.result?.summary, view.power.result?.works]), () => {
        if (!score) return [h('p', { class: 'sbp-soft' }, 'There is no result yet.')];
        const summary = view.power.result?.works ? view.power.result.summary : '';
        const budget = project.shop?.budgetFen;
        const goals = [
          { on: score.works, yes: `The board works. ${summary}`.trim(), no: 'The board does not work yet.' },
          { on: score.allGood, yes: 'Every joint is good.', no: `Not every joint is good. The average joint score is ${Math.round(score.jointAvg)} of 100.` },
          {
            on: score.thrifty,
            yes: budget === undefined ? 'No part is damaged.' : 'You stayed within the budget and damaged no part.',
            no: budget === undefined ? 'A part is damaged.' : 'You went over the budget, used the emergency drawer, or damaged a part.',
          },
        ];
        const unseen = HABITS.filter(({ key }) => habits[key] === undefined && canApply(key, project));
        return [
          h('p', { class: 'sbp-kicker' }, `Project ${project.n}: ${project.title}`),
          h('h2', { class: 'sbp-title' }, score.works ? 'Project complete' : 'Project ended'),
          h('div', { class: 'sbp-stars' }, [1, 2, 3].map((n) => star(score.stars >= n)), h('strong', {}, `${score.stars} of 3 stars`)),
          saved ? null : h('p', { class: 'sbp-unsaved' }, `${NOT_SAVED} This result is lost when you close or reload the page.`),
          h('ul', { class: 'sbp-goals' }, goals.map((g) => h('li', {}, icon(g.on ? 'good' : 'rework'),
            h('span', {}, h('span', { class: 'sbp-sr' }, g.on ? 'Star earned: ' : 'Star not earned: '), g.on ? g.yes : g.no)))),
          h('dl', { class: 'sbp-facts' },
            h('div', {}, h('dt', {}, 'Average joint score'), h('dd', {}, `${Math.round(score.jointAvg)} of 100`)),
            h('div', {}, h('dt', {}, 'Cost of parts'), h('dd', {}, budget === undefined ? 'Parts were supplied' : `${formatYuan(score.spentFen)} of ${formatYuan(budget)}`))),
          h('h3', {}, 'Bench habits'),
          h('ul', { class: 'sbp-habits' }, HABITS.filter(({ key }) => habits[key] !== undefined).map(({ key, name, why }) => {
            const v = habits[key];
            return h('li', { class: v ? 'sbp-done' : 'sbp-miss' },
              h('span', { class: 'sbp-state' }, icon(v ? 'good' : 'rework'), v ? 'Done' : 'Missed'),
              h('div', {}, h('b', {}, name), h('p', {}, why)));
          })),
          unseen.length ? h('details', { class: 'sbp-unseen' }, h('summary', {}, `Not seen in this project (${unseen.length})`),
            h('ul', { class: 'sbp-habits' }, unseen.map(({ name, why }) => h('li', {}, h('div', {}, h('b', {}, name), h('p', {}, why)))))) : null,
          project.chapters.length ? h('h3', {}, 'Read more') : null,
          chapterLinks(project.chapters),
          h('div', { class: 'sbp-foot' },
            opts.onNext ? h('button', { type: 'button', class: 'btn main', 'data-f': 'next', onclick: () => opts.onNext?.() }, 'Next project') : null,
            h('button', { type: 'button', class: 'btn', 'data-f': 'replay', onclick: () => opts.onReplay() }, 'Replay'),
            h('button', { type: 'button', class: 'btn', 'data-f': 'levels', onclick: () => opts.onLevels() }, 'Level list')),
        ];
      });
    },
    destroy() { el.remove(); },
  };
}
