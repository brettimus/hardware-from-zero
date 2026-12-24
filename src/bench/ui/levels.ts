import type { BoardDef, ProjectDef, SaveData } from '../contract';
import { ICON, el } from './shell';

/** A project is open when the project before it is done. */
export function isUnlocked(projects: ProjectDef[], save: SaveData, index: number, unlockAll = false): boolean {
  return unlockAll || index === 0 || !!save.levels[projects[index].id]?.done || !!save.levels[projects[index - 1].id]?.done;
}

export function stars(n: number): HTMLElement {
  const star = '<path d="M12 3l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 17l-5.7 3.2 1.4-6.3L2.9 9.6l6.4-.7z"/>';
  return el('span', { class: 'sb-stars', role: 'img', 'aria-label': `${n} of 3 stars`, html:
    [0, 1, 2].map((i) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${i < n ? 'data-on' : ''} stroke-width="1.8" stroke-linejoin="round">${star}</svg>`).join('') });
}

const MASK: Record<BoardDef['color'], string> = { green: '#1d6b45', purple: '#54307a', black: '#25262e', blue: '#1f4f96', tan: '#b98f58' };
const f = (n: number) => +n.toFixed(2);

/** A small picture of the real board of the project, drawn from its definition. */
function boardPicture(b: BoardDef): string {
  const line = b.color === 'tan' ? '#7d5a2e' : '#ffffff';
  const traces = b.traces.map((t) => `<path d="M${t.pts.map((p) => `${f(p.x)} ${f(p.z)}`).join('L')}" stroke="${line}" stroke-opacity=".22" stroke-width="${f(Math.max(t.width, 0.5))}"/>`);
  const silk = b.silk.filter((s) => s.side === 'top').map((s) => {
    const a = `stroke="${line}" stroke-opacity=".85" stroke-width=".35"`;
    if (s.kind === 'line') return `<path d="M${s.pts.map((p) => `${f(p.x)} ${f(p.z)}`).join('L')}" ${a}/>`;
    if (s.kind === 'rect') return `<rect x="${f(s.x - s.w / 2)}" y="${f(s.z - s.h / 2)}" width="${f(s.w)}" height="${f(s.h)}" ${a}/>`;
    if (s.kind === 'circle') return `<circle cx="${f(s.x)}" cy="${f(s.z)}" r="${f(s.r)}" ${a}/>`;
    return '';
  });
  const pads = b.pads.map((p) => {
    const shape = p.shape === 'round' ? `<circle cx="${f(p.x)}" cy="${f(p.z)}" r="${f(p.w / 2)}" fill="#e8c46a"/>`
      : `<rect x="${f(p.x - p.w / 2)}" y="${f(p.z - p.h / 2)}" width="${f(p.w)}" height="${f(p.h)}" fill="#e8c46a"/>`;
    return shape + (p.hole ? `<circle cx="${f(p.x)}" cy="${f(p.z)}" r="${f(p.hole / 2)}" fill="#1a1b3a"/>` : '');
  });
  return `<svg viewBox="${f(-b.w / 2 - 1)} ${f(-b.h / 2 - 1)} ${f(b.w + 2)} ${f(b.h + 2)}" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <rect x="${f(-b.w / 2)}" y="${f(-b.h / 2)}" width="${f(b.w)}" height="${f(b.h)}" rx="1.5" fill="${MASK[b.color]}"/>${traces.join('')}${silk.join('')}${pads.join('')}</svg>`;
}

export interface LevelsOptions {
  projects: ProjectDef[];
  save: SaveData;
  onPick(id: string): void;
  unlockAll?: boolean;
  /** A locked project that the address asked for. The list marks it and says how to open it. */
  asked?: string | null;
}

/** The level list. Each project is a kit in a pink antistatic bag with its real board inside. */
export function createLevels(root: HTMLElement, opts: LevelsOptions) {
  const list = el('ol', { class: 'sb-kits' });
  const sum = el('p', { class: 'sb-lede' });
  /** Small windows: the first action stands above the cards. */
  const start = el('button', { type: 'button', class: 'btn main sb-start' });
  let startId = '';
  start.addEventListener('click', () => opts.onPick(startId));
  const why = el('p', { class: 'sb-asked', role: 'status', hidden: true });
  const wrap = el('div', { class: 'sb-levels' }, el('h2', {}, 'Levels'), sum, why, start, list);
  root.append(wrap);

  function render(save: SaveData, unlockAll: boolean, asked?: string | null) {
    const { projects } = opts;
    const total = projects.reduce((n, p) => n + (save.levels[p.id]?.stars ?? 0), 0);
    sum.replaceChildren(el('span', { class: 'sb-lede-more' }, `${projects.length} projects. Each one is a kit that adds new skills. `), `You have ${total} of ${projects.length * 3} stars.`);
    const next = projects.findIndex((p, i) => !save.levels[p.id]?.done && isUnlocked(projects, save, i, unlockAll));
    const at = next < 0 ? 0 : next, some = projects.some((p) => save.levels[p.id]);
    startId = projects[at].id;
    start.textContent = next < 0 ? `Build project ${projects[at].n} again` : some ? `Continue: project ${projects[at].n}` : `Start project ${projects[at].n}`;
    const want = projects.findIndex((p, i) => p.id === asked && !isUnlocked(projects, save, i, unlockAll));
    why.hidden = want < 0;
    why.textContent = want < 0 ? '' : `Project ${projects[want].n} opens after project ${projects[want - 1].n}. You can unlock all projects in Settings.`;
    list.replaceChildren(...projects.map((p, i) => {
      const lv = save.levels[p.id];
      const open = isUnlocked(projects, save, i, unlockAll);
      const id = `sb-kit-${p.id}`;
      return el('li', { class: 'sb-kit', 'data-locked': !open, 'data-next': i === next, 'data-asked': i === want,
        // The whole card opens the project. The button inside is for the keyboard and for screen readers.
        onclick: open && ((e: MouseEvent) => { if (!(e.target as Element).closest('button') && !getSelection()?.toString()) opts.onPick(p.id); }) },
        el('div', { class: 'sb-kit-bag', html: boardPicture(p.board) }),
        el('div', { class: 'sb-kit-label' },
          el('h3', { id }, el('span', { class: 'sb-num' }, String(p.n)), p.title),
          el('p', { class: 'sb-kit-tag' }, p.tagline),
          el('p', { class: 'sb-kit-learn' }, 'You learn:'),
          el('ul', {}, ...p.lessons.map((l) => el('li', {}, l))),
          el('div', { class: 'sb-kit-foot' },
            open ? stars(lv?.stars ?? 0) : el('span', { class: 'sb-locked' }, el('span', { html: ICON.lock }), `Finish project ${projects[i - 1].n} first`),
            open && el('button', { type: 'button', class: i === next ? 'btn main' : 'btn', 'aria-describedby': id, onclick: () => opts.onPick(p.id) },
              lv?.done ? 'Build again' : 'Open kit'),
          ),
        ));
    }));
  }
  render(opts.save, !!opts.unlockAll, opts.asked);
  return {
    /** `asked`: see LevelsOptions. The mark goes away at the next update without it. */
    update(save: SaveData, unlockAll = false, asked: string | null = null) { render(save, unlockAll, asked); },
    destroy() { wrap.remove(); },
  };
}
