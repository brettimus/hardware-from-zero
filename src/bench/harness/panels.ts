/**
 * Harness for the phase panels, with a mock session.
 * /bench-harness?h=panels&panel=brief|place|inspect|test|result
 * Extra parameters: shell=1 (use the real game shell), state=ring|fail|short (test), joint=<pad id> (inspect), free=1, noshop=1, skip=1.
 * window.__panel gives the view and the list of dispatched actions to test scripts.
 */
import type { Action, IWorld, JointReport, JointState, PadDef, ProjectDef, SessionView, SlotDef, TestResult, TraceSample } from '../contract';
import { getPart } from '../data/parts';
import { createBrief, type Panel } from '../ui/brief';
import { createInspect } from '../ui/inspect';
import { createPlaceTray } from '../ui/placeTray';
import { createResult } from '../ui/result';
import { createShell } from '../ui/shell';
import { createTestPanel } from '../ui/testPanel';

const SCHEMATIC = `<svg viewBox="0 0 320 150" fill="none" stroke="currentColor" stroke-width="2"><title>Coin cell, resistor and LED in series</title>
<path d="M50 60V30H110M180 30H250V55M250 95V125H50V84M36 60H64M42 84H58M236 55H264L250 82ZM236 84H264M250 84V95"/><path d="M110 30l6-8 11 16 11-16 11 16 11-16 11 16 5-8h4"/>
<g fill="currentColor" stroke="none" font-size="14"><text x="70" y="78">BT1 3 V</text><text x="136" y="60">R1</text><text x="272" y="74">D1</text></g></svg>`;

function slot(ref: string, pkg: SlotDef['package'], pads: string[], want: string, answer: string, polarized = false): SlotDef {
  return { ref, package: pkg, pins: pads.length, x: 0, z: 0, rot: 0, mount: 'solder', pads, polarized, want, answer };
}
const pad = (id: string, ref: string, index: number, net: string): PadDef =>
  ({ id, x: 0, z: 0, side: 'bottom', kind: 'tht', shape: 'round', w: 2, h: 2, hole: 1, net, slot: ref, index });

function makeProject(q: URLSearchParams): ProjectDef {
  const hdr = q.get('noshop') === '1';
  const slots = [
    slot('BT1', 'coin-holder', ['BT1-1', 'BT1-2'], 'Holder for the 3 V coin cell', 'hold-cr2032', true),
    slot('R1', 'axial', ['R1-1', 'R1-2'], 'Resistor that limits the LED current to about 5 mA', 'res-220r-axial'),
    slot('D1', 'led-5mm', ['D1-1', 'D1-2'], 'Red LED, 5 mm', 'led-red-5mm', true),
    slot('J1', 'header', [1, 2, 3, 4, 5, 6].map((n) => `J1-${n}`), 'Pin header with 6 pins', 'hdr-1x6'),
  ];
  slots[3].given = 'hdr-1x6';
  const nets: Record<string, string[]> = { BT1: ['VCC', 'GND'], R1: ['VCC', 'LED_A'], D1: ['LED_A', 'GND'], J1: ['A', 'B', 'C', 'D', 'E', 'F'] };
  return {
    id: 'mock', n: 2, title: 'Coin cell light', tagline: 'One LED, one resistor and a 3 V battery.',
    lessons: ['An LED works in one direction only.', 'A resistor limits the current.', 'Colour bands show the value of a resistor.'],
    story: 'A friend wants a small light for a model house. The light runs from a coin cell.',
    chapters: [{ slug: 'voltage-current-power', label: 'Voltage, current, resistance, power and ground' }, { slug: 'bench-and-safety', label: 'Your bench: tools, measurement and safety' }],
    board: {
      w: 40, h: 30, thickness: 1.6, color: 'green', solderSide: 'bottom', slots, traces: [], silk: [],
      pads: slots.flatMap((x) => x.pads.map((id, i) => pad(id, x.ref, i + 1, nets[x.ref][i]))),
      probes: [{ id: 'TP1', label: 'VCC test point', x: 0, z: 0, side: 'bottom', net: 'VCC' }, { id: 'TP2', label: 'GND test point', x: 0, z: 0, side: 'bottom', net: 'GND' }],
    },
    alloy: 'sac305', supply: { volts: 3, limitMa: 30, label: '3 V coin cell' }, schematic: SCHEMATIC,
    shop: hdr ? null : { budgetFen: 1200, stalls: [] }, tools: ['solder', 'cutters', 'meter'], tips: ['conical'],
    help: { heatView: 'replay', freeRetry: q.get('free') === '1' }, coach: [], evaluate: () => FAIL,
  };
}

/** First-order heating and cooling. The tip dips when it touches the joint. */
function makeTrace(kind: 'good' | 'cold-lead' | 'tip-fed'): TraceSample[] {
  const out: TraceSample[] = [];
  let p = 25, l = 25, tip = 350, solder = 0;
  const dt = 0.05;
  for (let t = 0; t < 9; t += dt) {
    const contact = t >= 1 && t < 4.2;
    const feed: 0 | 1 | 2 = kind === 'tip-fed' ? (t >= 0.3 && t < 1.1 ? 2 : 0) : t >= 2.1 && t < 3.1 ? 1 : 0;
    p += dt * (contact ? (tip - p) * 1.5 - (p - 25) * 0.35 : -(p - 25) * 0.42);
    l += dt * (contact ? (tip - l) * (kind === 'cold-lead' ? 0.12 : 1.15) - (l - 25) * 0.35 : -(l - 25) * 0.42);
    tip += dt * ((350 - tip) * 2.2 - (contact ? (tip - p) * 0.55 : 0));
    if (feed === 1) solder += dt * 1.4;
    out.push({ t: 12 + t, padC: p, leadC: l, tipC: tip, contact, feed, solder });
  }
  return out;
}

const REPORTS: Record<string, Partial<JointReport> & { trace?: 'good' | 'cold-lead' | 'tip-fed' }> = {
  'R1-1': { grade: 'rework', score: 25, defect: 'cold-lead', defects: ['cold-lead', 'untrimmed'], electrical: 'open', cause: 'The lead reached 86 °C. This solder melts at 217 °C.', fix: 'Rest the tip where the pad and the lead meet.', trace: 'cold-lead' },
  'R1-2': { grade: 'usable', score: 68, defect: 'burnt', defects: ['burnt', 'untrimmed'], cause: 'The solder was fed to the tip, so most of the flux burnt off.', fix: 'Touch the wire to the pad and the lead, not to the tip.', trace: 'tip-fed' },
  'J1-4': { grade: 'usable', score: 70, defect: 'starved', defects: ['starved'], cause: 'The joint has 55% of the solder that it needs.', fix: 'Heat the joint again and feed a little more wire.' },
};

function makeWorld(board: ProjectDef['board']): IWorld {
  const joints: Record<string, JointState> = {};
  for (const p of board.pads) {
    joints[p.id] = { id: p.id, hasLead: true, padC: 25, leadC: 25, solder: 1.4, target: 1.4, phase: 'solid', flux: 0, wetPad: 1, wetLead: 1, burnt: 0, grain: 0, disturbed: false, damage: 0, lifted: false, trimmed: !p.id.startsWith('R1'), peakPadC: 260, peakLeadC: 250 };
  }
  const report = (id: string): JointReport => {
    const { trace: _t, ...over } = REPORTS[id] ?? {};
    const base: JointReport = { id, grade: 'good', score: 96, defect: null, defects: [], electrical: 'ok', cause: 'The solder covers the pad and the lead, and its sides are smooth.', fix: 'Do the same on the next joint.' };
    if (joints[id].solder === 0) return { ...base, grade: 'rework', score: 0, defect: 'no-solder', defects: ['no-solder'], electrical: 'open', cause: 'This joint has no solder.', fix: 'Heat the pad and the lead together, and then feed the wire.' };
    const r = { ...base, ...over };
    return joints[id].trimmed ? { ...r, defects: r.defects.filter((d) => d !== 'untrimmed') } : r;
  };
  return {
    board, alloy: 'sac305', time: 30, joints, bridges: [], partHeat: {}, braidOn: null,
    trim: (id: string) => { joints[id].trimmed = true; },
    resetJoint: (id: string) => { joints[id].solder = 0; joints[id].phase = 'none'; },
    report, reports: () => board.pads.map((p) => report(p.id)), electrical: (id: string) => report(id).electrical,
    trace: (id: string) => (joints[id].solder ? makeTrace(REPORTS[id]?.trace ?? 'good') : []),
  } as unknown as IWorld;
}

const FAIL: TestResult = {
  works: false, supply: { volts: 0.62, ma: 30, limited: true },
  outputs: [{ kind: 'led', ref: 'D1', on: false, brightness: 0 }, { kind: 'smoke', ref: 'R1' }],
  symptoms: [{ text: 'The LED stays dark, and the supply is at its limit.', area: 'Look at the joints between BT1 and R1.', cause: 'Solder joins two pads of BT1. Remove it with braid.', refs: ['BT1'] }], summary: '',
};
const GOOD: TestResult = { works: true, supply: { volts: 3, ma: 4.6, limited: false }, outputs: [{ kind: 'led', ref: 'D1', on: true, brightness: 0.8, blinkHz: 1.02 }], symptoms: [], summary: 'The LED blinks about once per second.' };
const RING: TestResult = {
  works: true, supply: { volts: 3.7, ma: 18, limited: false }, symptoms: [], summary: 'The radio sends its name and the sensor finds a pulse.',
  outputs: [{ kind: 'wave', ref: 'U3', ok: true, bpm: 68 }, { kind: 'radio', ref: 'U1', advertising: true, name: 'RING-01' }, { kind: 'text', ref: 'U2', label: 'Charge current', value: '30 mA', ok: true }],
};

export function mount(root: HTMLElement, q: URLSearchParams): void {
  const which = q.get('panel') ?? 'brief';
  const state = q.get('state');
  const project = makeProject(q);
  const world = makeWorld(project.board);
  const view: SessionView = {
    project, phase: 'brief', world, side: 'top', tool: 'solder', hand: 'iron', aim: null,
    selection: { joint: q.get('joint'), spot: 'both', feedTarget: 'joint' }, walletFen: 700, spentFen: 500,
    inventory: { 'res-220r-axial': 9, 'res-2k-axial': 10, 'led-red-5mm': 4, 'cap-10u-radial': 5, 'cap-10u-radial-6v3': 5, 'hdr-1x6': 1 },
    placed: which === 'place' ? { BT1: { ref: 'BT1', partId: 'hold-cr2032', flipped: true } } : Object.fromEntries(project.board.slots.map((x) => [x.ref, { ref: x.ref, partId: x.answer, flipped: false }])),
    meter: { a: null, b: null, reading: null }, power: { on: false, result: null, hintLevel: 0 },
    prompt: which === 'place' ? 'Pick a part, and then pick a place on the board.' : '', coach: null,
    habits: { wipedTip: true, tinnedTip: true, heatedBoth: true, fedJoint: false, trimmedLeads: true, checkedShorts: state === 'fail' ? undefined : true },
    score: { stars: 2, works: true, allGood: false, thrifty: true, jointAvg: 84.4, spentFen: 500 },
  };
  if (which === 'test') view.habits = {};
  if (which === 'result') view.power.result = GOOD;

  // shell=1 mounts the panel in the real game shell.
  const shell = q.get('shell') === '1' ? createShell(root) : null;
  shell?.setPanelOpen(true);
  const box = shell?.panel ?? document.createElement('div');
  if (!shell) box.style.cssText = '--sbp-inset:1.1rem;position:fixed;inset:0 0 0 auto;width:min(420px,100%);overflow:auto;background:var(--paper);border-left:1px solid var(--line)';
  if (!shell) root.append(box);

  const actions: Action[] = [];
  let panel: Panel;
  const dispatch = (a: Action): void => {
    actions.push(a);
    const testResult = state === 'ring' ? RING : state === 'fail' ? FAIL : GOOD;
    if (a.type === 'place') {
      const slot = project.board.slots.find((x) => x.ref === a.ref)!;
      if (getPart(a.partId).package !== slot.package) view.prompt = `This part does not fit at ${a.ref}. The holes are for another package.`;
      else {
        view.placed[a.ref] = { ref: a.ref, partId: a.partId, flipped: false };
        view.inventory[a.partId]--;
        view.prompt = `${a.ref} is in place.`;
      }
    }
    if (a.type === 'turn') view.placed[a.ref].flipped = !view.placed[a.ref].flipped;
    if (a.type === 'unplace') { const id = view.placed[a.ref].partId; view.inventory[id] = (view.inventory[id] ?? 0) + 1; delete view.placed[a.ref]; }
    if (a.type === 'select') view.selection.joint = a.joint;
    if (a.type === 'trim-all') Object.keys(world.joints).forEach((id) => world.trim(id));
    if (a.type === 'retry') world.resetJoint(a.joint);
    if (a.type === 'probe') {
      const beep = state === 'short';
      view.meter = { a: a.a, b: a.b, reading: { mode: 'continuity', ohms: beep ? 0.4 : Infinity, beep, note: beep ? 'These two places are connected.' : 'No copper or solder joins these two places.' } };
    }
    if (a.type === 'power') view.power = { on: a.on, result: a.on ? testResult : view.power.result, hintLevel: 0 };
    if (a.type === 'hint') view.power.hintLevel = Math.min(3, view.power.hintLevel + 1) as 0 | 1 | 2 | 3;
    panel.update(view);
  };
  const say = (what: string) => () => { actions.push({ type: 'phase', phase: 'done' }); console.info(what); };
  const make: Record<string, () => Panel> = {
    brief: () => createBrief(box, dispatch), place: () => createPlaceTray(box, dispatch), inspect: () => createInspect(box, dispatch),
    test: () => createTestPanel(box, dispatch), result: () => createResult(box, dispatch, { onReplay: say('replay'), onNext: say('next'), onLevels: say('levels') }),
  };
  panel = (make[which] ?? make.brief)();
  panel.update(view);
  if (q.get('skip') === '1') box.querySelector<HTMLButtonElement>('[data-f="skip"]')?.click();
  // The real app calls update on every frame.
  const loop = () => { panel.update(view); requestAnimationFrame(loop); };
  loop();
  (window as unknown as { __panel: unknown }).__panel = { view, actions, get panel() { return panel; } };
}
