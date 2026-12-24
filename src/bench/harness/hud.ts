/**
 * Harness for the shell and the heads-up display, with a mock view.
 * Params: phase=brief|shop|place|solder|inspect|test|done, heat=1, tip=clean|dry|oxidised|blob, tips=2, side=top, coach=0, panel=1,
 * screen=levels|settings|safety|limits, real=1 (levels use the real projects), notice=1.
 */
import type { Action, BoardDef, IWorld, PadDef, Phase, ProjectDef, SaveData, SessionView, ToolId } from '../contract';
import { createModal, createShell, el } from '../ui/shell';
import { createHud } from '../ui/hud';
import { createLevels } from '../ui/levels';
import { createSettings } from '../ui/settings';
import { createLimitsCard, createSafetyCard } from '../ui/cards';

function mockBoard(n: number): BoardDef {
  const smd = n > 5;
  const w = 34 + n * 3, h = 24 + n * 2;
  const pads: PadDef[] = Array.from({ length: 4 + n * 2 }, (_, i) => ({
    id: `J1.${i + 1}`, x: -w / 2 + 5 + (i % 7) * 4.4, z: -h / 2 + 7 + Math.floor(i / 7) * 7.62,
    side: smd ? 'top' : 'bottom', kind: smd ? 'smd' : 'tht', shape: smd ? 'rect' : 'round', w: 1.9, h: smd ? 1.2 : 1.9,
    hole: smd ? undefined : 0.9, net: `N${i}`, slot: 'J1', index: i + 1,
  }));
  return {
    w, h, thickness: 1.6, color: (['tan', 'green', 'blue', 'black', 'green', 'purple', 'black'] as const)[n - 1], solderSide: smd ? 'top' : 'bottom', pads,
    slots: [{ ref: 'J1', package: 'header', pins: pads.length, x: 0, z: 0, rot: 0, mount: 'solder', pads: pads.map((p) => p.id), polarized: false, want: 'Pin header', answer: 'hdr-6' }],
    traces: pads.slice(1).map((p, i) => ({ net: p.net, side: 'bottom', width: 0.8, pts: [pads[i], { x: p.x, z: pads[i].z }, p] })),
    silk: [{ kind: 'rect', side: 'top', x: w / 4, z: h / 4, w: 9, h: 6 }, { kind: 'circle', side: 'top', x: -w / 4, z: h / 4 + 1, r: 3 }], probes: [],
  };
}
const TEXT: [string, string, string, string[]][] = [
  ['practice', 'Practice board', 'Solder six pins in a row.', ['Heat the pad and the lead together', 'Feed the joint, not the tip', 'Keep the tip clean']],
  ['light', 'First light', 'A coin cell lights a red LED.', ['Which way round an LED goes', 'Read resistor colour bands', 'Buy your first parts']],
  ['blinker', 'Blinker', 'A timer chip blinks an LED once per second.', ['Which way round a chip goes', 'Capacitor polarity', 'Joints 2.54 mm apart']],
  ['switch', 'Fan switch', 'A small signal switches a 5 V fan.', ['Large copper needs more heat', 'When to use a chisel tip', 'Diode direction']],
  ['repair', 'Repair job', 'A customer sends back a blinker that does not work.', ['Measure before you heat', 'Remove solder with flux and braid']],
  ['sensor', 'Sensor board', 'Your first surface-mount board.', ['Small pads, small amounts of solder', 'Use flux', 'Look for shorts before power']],
  ['ring', 'Ring electronics', 'A flat test version of a smart ring.', ['Close pads and bridges', 'Set a safe charge current', 'Turn on one part at a time']],
];
const projects: ProjectDef[] = TEXT.map(([id, title, tagline, lessons], i) => ({
  id, n: i + 1, title, tagline, lessons, story: '', chapters: [], board: mockBoard(i + 1), alloy: 'sac305',
  supply: { volts: 5, limitMa: 100, label: '5 V' }, schematic: '', shop: i ? { budgetFen: 3000, stalls: [] } : null,
  tools: (i < 4 ? ['solder', 'cutters', 'meter'] : ['solder', 'flux', 'braid', 'cutters', 'meter']) as ToolId[],
  tips: i >= 3 ? ['conical', 'chisel'] : ['conical'], help: { heatView: i ? 'replay' : 'live', freeRetry: !i }, coach: [],
  evaluate: () => ({ works: true, supply: { volts: 5, ma: 10, limited: false }, outputs: [], symptoms: [], summary: '' }),
}));

const PROMPT: Partial<Record<Phase, string>> = {
  place: 'All parts are in place. Turn the board over to reach the pads.',
  solder: 'Hold to feed solder into the joint.',
  inspect: 'Select a joint to see its report.',
  test: 'Pick two places for the probes.',
};
const COACH: Partial<Record<Phase, string>> = {
  place: 'Press the part flat against the board before you turn it over.',
  solder: 'Feed the solder where the pad and the lead meet. Do not feed the tip.',
};
const TIP = {
  clean: { oxide: 0.05, tinned: 0.95, blob: 0 }, dry: { oxide: 0.2, tinned: 0.1, blob: 0 },
  oxidised: { oxide: 0.9, tinned: 0, blob: 0 }, blob: { oxide: 0.2, tinned: 0.6, blob: 0.8 },
};

export async function mount(root: HTMLElement, params: URLSearchParams): Promise<void> {
  const shell = createShell(root);
  // Grey stand-in for the 3D view. The cross marks the centre, where the joint is.
  const draw = () => {
    const { canvas } = shell;
    canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight;
    const g = canvas.getContext('2d')!;
    const { width: w, height: h } = canvas;
    g.fillStyle = '#8a8f9c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6d7280'; g.fillRect(w / 2 - 130, h / 2 - 85, 260, 170);
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.arc(w / 2, h / 2, 60, 0, 7); g.moveTo(w / 2 - 12, h / 2); g.lineTo(w / 2 + 12, h / 2); g.moveTo(w / 2, h / 2 - 12); g.lineTo(w / 2, h / 2 + 12); g.stroke();
  };
  draw();
  new ResizeObserver(draw).observe(shell.canvas);

  const many = params.get('tips') === '2';
  const phase = (params.get('phase') ?? 'solder') as Phase;
  const heat = params.get('heat') === '1';
  const project = projects[params.has('p') ? +params.get('p')! - 1 : many ? 4 : 0];
  const joints = Object.fromEntries(project.board.pads.map((p, i) => [p.id, { id: p.id, hasLead: true, padC: heat ? 241 : 25, leadC: heat ? 164 : 25, solder: i < 2 ? 1 : 0, phase: i < 2 ? 'solid' : 'none', trimmed: false }]));
  const world = {
    board: project.board, alloy: 'sac305', time: 0, joints, bridges: [],
    tip: { kind: 'conical', setC: 350, tempC: 342, ...TIP[(params.get('tip') ?? 'clean') as keyof typeof TIP] },
    iron: { where: heat ? 'down' : 'air', x: 0, z: 0, joint: heat ? 'J1.1' : null, padK: 1, leadK: 1, onBraid: false },
    feed: { usedMm: 34.4 },
  } as unknown as IWorld;
  const view: SessionView = {
    project, phase, world, side: params.get('side') === 'top' || phase === 'place' && params.get('side') !== 'bottom' ? 'top' : 'bottom',
    tool: phase === 'test' ? 'meter' : ((params.get('tool') ?? 'solder') as ToolId), hand: heat ? 'tool' : 'iron', aim: null, selection: { joint: null, spot: 'both', feedTarget: 'joint' },
    walletFen: 1840, spentFen: 1160, inventory: {}, placed: { J1: { ref: 'J1', partId: 'x', flipped: false } },
    meter: { a: null, b: null, reading: null }, power: { on: false, result: null, hintLevel: 0 },
    prompt: PROMPT[phase] ?? '', coach: params.get('coach') === '0' || !COACH[phase] ? null : { id: phase, text: COACH[phase]! }, habits: {}, score: null,
  };
  const save: SaveData = {
    v: 1, levels: { practice: { stars: 3, best: 94, done: true }, light: { stars: 2, best: 81, done: true } }, habits: {},
    settings: { sound: true, heatView: true, slow: false, reducedMotion: null },
  };

  const log: Action[] = [];
  (window as any).__log = log;
  (window as any).__shell = shell;
  (window as any).__view = view;
  // A small part of the real session, so that the controls react.
  const dispatch = (a: Action) => {
    log.push(a);
    const t = world.tip;
    if (a.type === 'tool') { view.tool = a.tool; view.hand = 'tool'; }
    else if (a.type === 'temp') t.setC = a.c;
    else if (a.type === 'tip') t.kind = a.kind;
    else if (a.type === 'wipe') { t.blob = 0; t.oxide = 0.05; t.tinned = 0.2; }
    else if (a.type === 'tin') t.tinned = 1;
    else if (a.type === 'lift') { world.iron.where = 'air'; view.hand = 'iron'; }
    else if (a.type === 'flip') view.side = view.side === 'top' ? 'bottom' : 'top';
    else if (a.type === 'phase') { view.phase = a.phase; view.prompt = PROMPT[a.phase] ?? ''; view.coach = COACH[a.phase] ? { id: a.phase, text: COACH[a.phase]! } : null; }
  };

  const modal = (label: string, build: (body: HTMLElement, close: () => void) => void, wide = false) => {
    const m = createModal(shell.canvas.parentElement!, { label, wide, onClose: () => m.destroy() });
    build(m.body, m.close);
    m.open();
  };
  let list = projects;
  if (params.get('real') === '1') {
    const found = import.meta.glob('../projects/index.ts');
    const mod: any = await found['../projects/index.ts']?.();
    if (mod?.PROJECTS) list = mod.PROJECTS;
  }
  const screens: Record<string, () => void> = {
    levels: () => modal('Levels', (b, close) => { createLevels(b, { projects: list, save, onPick: (id) => { (window as any).__picked = id; close(); } }); }, true),
    settings: () => modal('Settings', (b) => { createSettings(b, { settings: save.settings, unlockAll: false, onChange: (s) => { save.settings = s; hud.setPrefs(s); }, onUnlockAll: () => {}, onReset: () => { save.levels = {}; } }); }),
    safety: () => modal('Safety', (b, close) => { createSafetyCard(b, close); }),
    limits: () => modal('What this game cannot teach', (b, close) => { createLimitsCard(b, close); }),
  };
  const hud = createHud(shell, dispatch, { onLevels: screens.levels, onSettings: screens.settings, onLimits: screens.limits, reducedMotion: true });
  (window as any).__hud = hud;
  const tick = () => { hud.update(view); requestAnimationFrame(tick); };
  tick();

  if (params.get('panel') === '1') {
    shell.panel.append(el('h2', {}, 'Panel'), ...Array.from({ length: 14 }, (_, i) => el('p', {}, `Row ${i + 1}. Another module mounts its screen here.`)));
    shell.setPanelOpen(true);
  }
  if (params.get('notice') === '1') hud.notify('Lift the iron before you turn the board over.');
  screens[params.get('screen') ?? '']?.();
  await document.fonts.ready;
}
