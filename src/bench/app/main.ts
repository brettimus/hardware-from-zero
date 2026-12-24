/**
 * Start of the game at /bench: the level list, the windows over the game, the save data and the browser history.
 * The 3D code loads when the player opens the first project.
 */
import './app.css';
import type { ProjectDef, SaveData } from '../contract';
import { createSfx } from '../audio/sfx';
import { defaultSave, loadSave, saveResult, writeSave } from '../game/save';
import { makeRepairProject, PROJECTS } from '../projects';
import { createLimitsCard, createSafetyCard } from '../ui/cards';
import { createLevels, isUnlocked } from '../ui/levels';
import { createSettings, getUiFlag, setUiFlag } from '../ui/settings';
import { createModal, el } from '../ui/shell';
import { createDebug, debugActive } from './debug';
import type { Game } from './game';

const w = window as unknown as { __ready?: boolean | 'error'; __bench?: unknown };
const root = document.getElementById('bench')!;
const intro = root.querySelector<HTMLElement>('[data-intro]')!;
const status = root.querySelector<HTMLElement>('[data-status]')!;
const listEl = root.querySelector<HTMLElement>('[data-levels]')!;
const gameEl = root.querySelector<HTMLElement>('[data-game]')!;

const params = new URLSearchParams(location.search);
const test = params.get('test') === '1';

function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}
function hasWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}
const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

function start(): void {
  let save: SaveData = loadSave(storage());
  let game: Game | null = null;
  /** What the renderer of the last project still held after it closed. For the tests. */
  let left: { geometries: number; textures: number } | null = null;
  /** The project on the screen, also while it loads or after a failed start. Null for the level list. */
  let shown: string | null = null;
  /** What the player asked for before the leave window opened. */
  let leave: () => void = () => {};
  /** The player agreed to leave, so the next history step needs no question. */
  let leaving = false;
  /** Changes with each screen change, so that a slow load that is out of date can stop. */
  let turn = 0;
  const sfx = createSfx();
  sfx.setMuted(!save.settings.sound);

  // -------------------------------------------------------------- windows

  function applySettings(settings: SaveData['settings']): void {
    save = { ...save, settings };
    writeSave(storage(), save);
    sfx.setMuted(!settings.sound);
    game?.applySettings(settings);
    root.toggleAttribute('data-still', settings.reducedMotion === true);
  }
  const settingsModal = createModal(root, { label: 'Settings' });
  const settingsUi = createSettings(settingsModal.body, {
    settings: save.settings, unlockAll: getUiFlag('unlockAll'),
    onChange: applySettings,
    onUnlockAll(on) { setUiFlag('unlockAll', on); levels.update(save, on); },
    onReset() {
      save = { ...defaultSave(), settings: save.settings };
      writeSave(storage(), save);
      setUiFlag('safetySeen', false);
      levels.update(save, getUiFlag('unlockAll'));
    },
  });
  const openSettings = () => { settingsUi.update(save.settings, getUiFlag('unlockAll')); settingsModal.open(); };

  const limitsModal = createModal(root, { label: 'What this game cannot teach' });
  createLimitsCard(limitsModal.body, () => limitsModal.close());

  let afterSafety: (() => void) | null = null;
  const safetyModal = createModal(root, {
    label: 'Safety rules', onClose() { setUiFlag('safetySeen', true); const f = afterSafety; afterSafety = null; f?.(); },
  });
  createSafetyCard(safetyModal.body, () => safetyModal.close());

  const leaveModal = createModal(root, { label: 'Leave this project' });
  const leaveYes = el('button', { type: 'button', class: 'btn main', onclick: () => { leaveModal.close(); leaving = true; leave(); } }, 'Leave the project');
  leaveModal.body.append(
    el('h2', {}, 'Leave this project?'),
    el('p', { class: 'sb-lede' }, 'The board on the bench is not saved. You start this project again from the brief.'),
    el('div', { class: 'sba-leave' }, leaveYes, el('button', { type: 'button', class: 'btn', onclick: () => leaveModal.close() }, 'Stay here')));

  function closeWindows(): void {
    afterSafety = null;
    for (const m of [settingsModal, limitsModal, safetyModal, leaveModal]) if (m.isOpen) m.close();
  }

  // ------------------------------------------------------------ level list

  const levels = createLevels(listEl, { projects: PROJECTS, save, unlockAll: getUiFlag('unlockAll'), onPick: (id) => pick(id) });
  listEl.append(el('div', { class: 'sba-more' },
    el('button', { type: 'button', class: 'btn', onclick: openSettings }, 'Settings'),
    el('button', { type: 'button', class: 'btn', onclick: () => safetyModal.open() }, 'Safety rules'),
    el('button', { type: 'button', class: 'btn', onclick: () => limitsModal.open() }, 'What this game cannot teach')));

  const levelUrl = (id: string | null) => {
    const u = new URL(location.href);
    if (id) u.searchParams.set('level', id); else u.searchParams.delete('level');
    return u.pathname + u.search;
  };
  function pick(id: string): void {
    sfx.unlock();
    void go(id);
  }
  /** Number of the present history entry. With it, a Back step can be undone exactly. */
  let entry = 0;
  function push(id: string | null): void {
    entry++;
    history.pushState({ n: entry, level: id, inside: !!id }, '', levelUrl(id));
  }
  /** Open a project and add it to the browser history. */
  async function go(id: string): Promise<void> {
    push(id);
    await openLevel(id);
  }
  /** The board has work that the player would lose. A repair board has parts and solder from the start. */
  function unfinished(): boolean {
    const v = game?.view();
    if (!v || v.phase === 'done' || (v.project.preset && !v.world)) return false;
    return Object.keys(v.placed).length > 0 || Object.values(v.world?.joints ?? {}).some((j) => j.solder > 0);
  }
  function askToLeave(then: () => void): void {
    leave = then;
    leaveModal.open();
  }
  // The other pages of the site and a reload also discard the board. A link gets the window of the game.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const samePage = a.origin === location.origin && a.pathname === location.pathname && a.search === location.search && a.hash !== '';
    if (samePage || !/^https?:$/.test(a.protocol) || !unfinished()) return;
    e.preventDefault();
    askToLeave(() => location.assign(a.href));
  });
  addEventListener('beforeunload', (e) => {
    // The player said yes in the window of the game, or the 3D view stopped and its message asks for the reload.
    if (!leaving && unfinished() && !document.querySelector('.sba-lost[open]')) e.preventDefault();
  });
  // The Back button can bring this page back with its board. A new question is then necessary.
  addEventListener('pageshow', (e) => { if (e.persisted) leaving = false; });
  /** Back to the list. The Back button of the browser does the same. */
  function toLevels(): void {
    if (history.state?.inside) history.back();
    else { push(null); void showLevels(); }
  }

  function closeGame(): void {
    if (game) left = game.destroy();
    game = null;
    gameEl.replaceChildren();
  }

  /** `asked`: a locked project that the address names. The list marks it. */
  async function showLevels(asked: string | null = null): Promise<void> {
    turn++;
    shown = null;
    leaving = false;
    w.__ready = false;
    const from = game?.project.id;
    closeWindows();
    closeGame();
    document.body.classList.remove('bench-playing');
    gameEl.hidden = true;
    status.hidden = true;
    intro.hidden = false;
    listEl.hidden = false;
    levels.update(save, getUiFlag('unlockAll'), asked);
    scrollTo(0, 0);
    if (from) document.getElementById(`sb-kit-${from}`)?.closest('.sb-kit')?.querySelector('button')?.focus({ preventScroll: false });
    // On a phone the marked card can be far below the edge of the window. The sentence above the list then goes out of view, and the card says the same.
    const marked = listEl.querySelector('[data-asked]');
    if (marked && marked.getBoundingClientRect().bottom > innerHeight) marked.scrollIntoView({ block: 'center' });
    await nextFrame();
    w.__ready = true;
  }

  // --------------------------------------------------------------- project

  /** The first repair board is always the same one. Later boards have other faults. */
  function projectFor(def: ProjectDef, seed: number): ProjectDef {
    return def.id === 'repair' && save.levels.repair?.done && !params.has('seed') && !test ? makeRepairProject(seed) : def;
  }

  async function openLevel(id: string): Promise<void> {
    const index = PROJECTS.findIndex((p) => p.id === id);
    if (index < 0) return showLevels();
    const mine = ++turn;
    shown = id;
    leaving = false;
    w.__ready = false;
    closeWindows();
    closeGame();
    intro.hidden = true;
    listEl.hidden = true;
    gameEl.hidden = false;
    document.body.classList.add('bench-playing');
    scrollTo(0, 0);
    gameEl.replaceChildren(el('p', { class: 'sba-loading', role: 'status' }, 'Loading the 3D bench.'));
    try {
      const { createGame } = await import('./game');
      if (mine !== turn) return;
      gameEl.replaceChildren();
      const seed = params.has('seed') ? Number(params.get('seed')) || 1 : test ? 1 : 1 + (Date.now() % 100000);
      const next = PROJECTS[index + 1];
      const made = await createGame({
        root: gameEl, project: projectFor(PROJECTS[index], seed), seed, settings: save.settings, sfx, test,
        onLevels() {
          const v = game?.view();
          if (unfinished() || (v && v.phase !== 'brief' && v.phase !== 'done')) askToLeave(toLevels); else toLevels();
        },
        onSettings: openSettings,
        onLimits: () => limitsModal.open(),
        onSound: (sound) => applySettings({ ...save.settings, sound }),
        onFinish(score, habits) { save = saveResult(storage(), id, score, habits); },
        onReplay: () => void openLevel(id),
        // Read after the result is saved. A project that stays locked has no button.
        next: () => (next && (params.get('debug') === '1' || isUnlocked(PROJECTS, save, index + 1, getUiFlag('unlockAll'))) ? () => { history.replaceState(history.state, '', levelUrl(next.id)); void openLevel(next.id); } : null),
      });
      if (mine !== turn) { made.destroy(); return; }
      game = made;
      await nextFrame();
      if (mine === turn) w.__ready = true;
    } catch (e) {
      if (mine !== turn) return;
      console.error(e);
      gameEl.replaceChildren(el('div', { class: 'sba-loading', role: 'alert' },
        el('h2', {}, 'The 3D bench did not start'),
        el('p', {}, 'Reload the page to try again. If this does not help, try another browser.'),
        el('button', { type: 'button', class: 'btn main', onclick: () => location.reload() }, 'Reload the page')));
      w.__ready = 'error';
    }
    if (!test && !getUiFlag('safetySeen') && mine === turn && game) safetyModal.open();
  }

  // ----------------------------------------------------------------- start

  const levelInUrl = () => new URLSearchParams(location.search).get('level');
  /** Show the screen that the address names. */
  const route = () => {
    const id = levelInUrl(), index = PROJECTS.findIndex((p) => p.id === id);
    if (!id || index < 0) return showLevels();
    const open = params.get('debug') === '1' || isUnlocked(PROJECTS, save, index, getUiFlag('unlockAll'));
    return open ? openLevel(id) : showLevels(id);
  };
  if (typeof history.state?.n === 'number') entry = history.state.n;
  else history.replaceState({ ...history.state, n: entry }, '');
  addEventListener('popstate', () => {
    // An entry without a number comes from a link inside the page, such as "Skip to content". It follows the present entry.
    if (typeof history.state?.n !== 'number') history.replaceState({ n: entry + 1 }, '');
    const to: number = history.state.n, back = entry - to;
    // The open project keeps its board when the address still names it.
    if (shown && levelInUrl() === shown) { entry = to; return; }
    if (back && !leaving && unfinished()) {
      // Go back to the entry of the project at once. The player can then stay, and Back works again later.
      history.go(back);
      askToLeave(() => history.go(-back));
      return;
    }
    entry = to;
    void route();
  });
  root.toggleAttribute('data-still', save.settings.reducedMotion === true);

  if (debugActive(params)) {
    w.__bench = createDebug({
      screen: () => (gameEl.hidden ? 'levels' : 'game'),
      game: () => game,
      left: () => left,
      async open(id) {
        setUiFlag('safetySeen', true);
        if (!PROJECTS.some((p) => p.id === id)) throw new Error(`Unknown project: ${id}`);
        await go(id);
      },
      async levels() { push(null); await showLevels(); },
    });
  }
  void route();
}

if (hasWebGL2()) start();
else {
  status.hidden = true;
  root.querySelector<HTMLElement>('[data-fallback]')!.hidden = false;
  w.__ready = true;
}
