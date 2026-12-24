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
import { createLevels } from '../ui/levels';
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
  const leaveYes = el('button', { type: 'button', class: 'btn main', onclick: () => { leaveModal.close(); toLevels(); } }, 'Leave the project');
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
  /** Open a project and add it to the browser history. */
  async function go(id: string): Promise<void> {
    history.pushState({ level: id, inside: true }, '', levelUrl(id));
    await openLevel(id);
  }
  /** Back to the list. The Back button of the browser does the same. */
  function toLevels(): void {
    if (history.state?.inside) history.back();
    else { history.pushState(null, '', levelUrl(null)); void showLevels(); }
  }

  function closeGame(): void {
    if (game) left = game.destroy();
    game = null;
    gameEl.replaceChildren();
  }

  async function showLevels(): Promise<void> {
    turn++;
    w.__ready = false;
    const from = game?.project.id;
    closeWindows();
    closeGame();
    document.body.classList.remove('bench-playing');
    gameEl.hidden = true;
    status.hidden = true;
    intro.hidden = false;
    listEl.hidden = false;
    levels.update(save, getUiFlag('unlockAll'));
    scrollTo(0, 0);
    if (from) document.getElementById(`sb-kit-${from}`)?.closest('.sb-kit')?.querySelector('button')?.focus({ preventScroll: false });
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
          if (!v || v.phase === 'brief' || v.phase === 'done') toLevels(); else leaveModal.open();
        },
        onSettings: openSettings,
        onLimits: () => limitsModal.open(),
        onSound: (sound) => applySettings({ ...save.settings, sound }),
        onFinish(score, habits) { save = saveResult(storage(), id, score, habits); },
        onReplay: () => void openLevel(id),
        onNext: next ? () => { history.replaceState(history.state, '', levelUrl(next.id)); void openLevel(next.id); } : null,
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
    if (id === 'practice' && !test && !getUiFlag('safetySeen') && mine === turn && game) safetyModal.open();
  }

  // ----------------------------------------------------------------- start

  /** Show the screen that the address names. */
  const route = () => {
    const id = new URLSearchParams(location.search).get('level');
    return id ? openLevel(id) : showLevels();
  };
  addEventListener('popstate', () => void route());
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
      async levels() { history.pushState(null, '', levelUrl(null)); await showLevels(); },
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
