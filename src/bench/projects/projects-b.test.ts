import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BridgeState, IWorld, OutputState, PartType, PlacedPart, ProjectDef, TestResult } from '../contract';
import { PARTS, getPart } from '../data/parts';
import { fits, needList, priceFen } from '../game/market';
import { solderAll } from '../sim/bots';
import { createCircuit } from '../sim/circuit';
import { createWorld } from '../sim/world';
import { ringProject } from './ring';
import { sensorProject } from './sensor';
import { switchProject } from './switch';

const PROJECTS = [switchProject, sensorProject, ringProject];

interface Change {
  /** Slot to part id. Null leaves the slot empty. */
  parts?: Record<string, string | null>;
  flip?: string[];
  /** Pads that get no solder. */
  open?: string[];
  weak?: string[];
  bridges?: [string, string][];
  damaged?: string[];
  seed?: number;
  /** Position of S1 in project 4. */
  s1?: 0 | 1;
}

const EXTRA: Record<string, PartType> = {
  // Not sold in the game. The rule for a slow charge needs it.
  'res-100k-0805': { ...getPart('res-47k-0805'), id: 'res-100k-0805', value: 100e3, short: '100 kΩ' },
};
const part = (id: string) => EXTRA[id] ?? getPart(id);

function build(p: ProjectDef, c: Change = {}): { world: IWorld; placed: PlacedPart[] } {
  const placed = p.board.slots
    .map((s): PlacedPart => ({ ref: s.ref, partId: c.parts?.[s.ref] ?? s.answer, flipped: c.flip?.includes(s.ref) ?? false }))
    .filter((q) => c.parts?.[q.ref] !== null);
  const world = createWorld({ board: p.board, alloy: p.alloy, seed: 5, parts: placed.map((q) => ({ placed: q, type: part(q.partId) })) });
  return { world, placed };
}

const done = new Map<string, IWorld>();
/** The board with the answer parts, soldered by the bot. */
function soldered(p: ProjectDef): IWorld {
  let w = done.get(p.id);
  if (!w) {
    w = build(p).world;
    solderAll(w);
    done.set(p.id, w);
  }
  return w;
}

/** Test the board. The joints come from the soldered board, and `c` changes single facts. */
function run(p: ProjectDef, c: Change = {}): TestResult {
  const good = soldered(p);
  const { placed } = build(p, c);
  const slotOf = (pad: string) => pad.split('.')[0];
  const ids = new Set(p.board.pads.map((x) => x.id));
  for (const id of [...(c.open ?? []), ...(c.weak ?? []), ...(c.bridges ?? []).flat()]) if (!ids.has(id)) throw new Error(`No pad ${id}`);
  return p.evaluate(createCircuit({
    board: p.board, placed, getPart: part, supply: p.supply, seed: c.seed ?? 1, inputs: { S1: c.s1 ?? 1 },
    world: {
      joints: good.joints,
      bridges: (c.bridges ?? []).map(([a, b]): BridgeState => ({ a, b, solder: 0.3 })),
      partHeat: Object.fromEntries((c.damaged ?? []).map((r) => [r, { dose: 9, damaged: true }])),
      electrical: (id) => (!placed.some((q) => q.ref === slotOf(id)) || c.open?.includes(id) ? 'open' : c.weak?.includes(id) ? 'weak' : good.electrical(id)),
    },
  }));
}

const out = <K extends OutputState['kind']>(r: TestResult, kind: K) => r.outputs.find((o) => o.kind === kind) as Extract<OutputState, { kind: K }> | undefined;
const text = (r: TestResult, label: string) => r.outputs.find((o) => o.kind === 'text' && o.label === label) as Extract<OutputState, { kind: 'text' }> | undefined;
const causes = (r: TestResult) => r.symptoms.map((s) => s.cause).join(' | ');
const seen = (r: TestResult) => r.symptoms.map((s) => s.text).join(' | ');
const broken = (r: TestResult, cause: RegExp) => {
  expect(r.works).toBe(false);
  expect(r.summary).toBe('');
  expect(causes(r)).toMatch(cause);
};

describe.each(PROJECTS.map((p) => [p.id, p] as const))('project %s: data', (_id, p) => {
  const slot = (ref: string) => p.board.slots.find((s) => s.ref === ref)!;

  it('has the fixed fields and links to chapters that exist', () => {
    expect([p.id, p.n]).toEqual({ 4: ['switch', 4], 6: ['sensor', 6], 7: ['ring', 7] }[p.n]);
    expect(p.lessons.length).toBeGreaterThanOrEqual(2);
    expect(p.lessons.length).toBeLessThanOrEqual(4);
    expect(p.chapters.length).toBeGreaterThan(0);
    for (const c of p.chapters) expect(existsSync(new URL(`../../content/chapters/${c.slug}.md`, import.meta.url)), c.slug).toBe(true);
    expect(p.help).toEqual({ heatView: 'replay', freeRetry: false });
  });
  it('every answer is in the catalogue, fits its slot and has a matching direction rule', () => {
    for (const s of p.board.slots) {
      expect(PARTS[s.answer], s.answer).toBeDefined();
      expect(fits(PARTS[s.answer], s), s.ref).toBe(true);
      expect(!!PARTS[s.answer].polarized, s.ref).toBe(s.polarized);
    }
  });
  it('the stalls sell every answer, every item is in the catalogue, and wrong parts are on offer', () => {
    const items = p.shop!.stalls.flatMap((s) => s.items);
    for (const i of items) expect(PARTS[i.partId], i.partId).toBeDefined();
    const sold = new Set(items.map((i) => i.partId));
    expect(sold.size).toBe(items.length);
    const answers = new Set(needList(p).map((s) => s.answer));
    for (const a of answers) expect(sold.has(a), a).toBe(true);
    const wrongThatFit = [...sold].filter((id) => !answers.has(id) && p.board.slots.some((s) => fits(getPart(id), s)));
    expect(wrongThatFit.length).toBeGreaterThanOrEqual(3);
    expect([...sold].some((id) => !p.board.slots.some((s) => fits(getPart(id), s)))).toBe(true);
  });
  it('the budget covers the answers at the minimum quantities, with money for spares', () => {
    const need = new Map<string, number>();
    for (const s of needList(p)) need.set(s.answer, (need.get(s.answer) ?? 0) + 1);
    let sum = 0;
    for (const [id, n] of need) sum += priceFen(id, Math.max(n, getPart(id).minQty));
    expect(sum).toBeLessThanOrEqual(p.shop!.budgetFen * 0.8);
  });
  it('the copper joins all pads and test points of each net', () => {
    const { pads, traces, probes, solderSide } = p.board;
    const near = (q: { x: number; z: number }, t: (typeof traces)[number], reach: number) => t.pts.some((b, i) => {
      if (i === 0) return false;
      const a = t.pts[i - 1];
      const len2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2;
      const k = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.z - a.z) * (b.z - a.z)) / len2));
      return Math.hypot(q.x - a.x - k * (b.x - a.x), q.z - a.z - k * (b.z - a.z)) <= reach;
    });
    for (const net of new Set(pads.map((x) => x.net))) {
      const plane = pads.some((x) => x.net === net && x.plane);
      const mine = traces.filter((t) => t.net === net);
      const nodes = [...pads.filter((x) => x.net === net), ...probes.filter((x) => x.net === net)];
      // Pour copper joins every place of its net on the solder side.
      if (plane) { expect(nodes.every((n) => n.side === solderSide)).toBe(true); continue; }
      const parent = [...nodes, ...mine].map((_, i) => i);
      const find = (i: number): number => (parent[i] === i ? i : find(parent[i]));
      mine.forEach((t, i) => {
        nodes.forEach((n, j) => { if (near(n, t, 'w' in n ? Math.min(n.w, n.h) / 2 + t.width / 2 : t.width / 2)) parent[find(j)] = find(nodes.length + i); });
        mine.forEach((u, j) => { if (t.side === u.side && (t.pts.some((q) => near(q, u, (t.width + u.width) / 2)) || u.pts.some((q) => near(q, t, (t.width + u.width) / 2)))) parent[find(nodes.length + j)] = find(nodes.length + i); });
      });
      expect(new Set(nodes.map((_, i) => find(i))).size, `${p.id} ${net}`).toBe(1);
    }
  });
  it('tracks of different nets do not touch each other or the pads of another net', () => {
    const { pads, traces } = p.board;
    const walk = (t: (typeof traces)[number]) => t.pts.slice(1).flatMap((b, i) => {
      const a = t.pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
      return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }));
    });
    const points = traces.map(walk);
    traces.forEach((t, i) => {
      for (const pad of pads) {
        if (pad.net === t.net || (pad.kind !== 'tht' && pad.side !== t.side)) continue;
        const gap = Math.min(...points[i].map((q) => (pad.shape === 'round' ? Math.hypot(q.x - pad.x, q.z - pad.z) - pad.w / 2
          : Math.hypot(Math.max(0, Math.abs(q.x - pad.x) - pad.w / 2), Math.max(0, Math.abs(q.z - pad.z) - pad.h / 2))))) - t.width / 2;
        expect(gap, `${t.net} to ${pad.id}`).toBeGreaterThan(0.1);
      }
      traces.forEach((u, j) => {
        if (j <= i || u.net === t.net || u.side !== t.side) return;
        const gap = Math.min(...points[i].map((q) => Math.min(...points[j].map((r) => Math.hypot(q.x - r.x, q.z - r.z))))) - (t.width + u.width) / 2;
        expect(gap, `${t.net} to ${u.net}`).toBeGreaterThan(0.1);
      });
    });
  });
  it('has test points for supply and ground, and a schematic that names every part', () => {
    expect(p.board.probes.some((x) => x.net === 'GND')).toBe(true);
    expect(p.board.probes.some((x) => ['5V', 'VBUS'].includes(x.net))).toBe(true);
    expect(p.schematic).toMatch(/^<svg viewBox="0 0 \d+ \d+"[^>]*currentColor/);
    expect(p.schematic).not.toMatch(/NaN|undefined/);
    for (const s of p.board.slots) expect(p.schematic, s.ref).toMatch(new RegExp(`>${s.ref}[ <]`));
    expect(p.schematic).toContain('>?<');
  });
  it('uses only known coach conditions, each once', () => {
    const known = ['start-solder', 'tip-dirty', 'first-contact', 'both-hot', 'first-feed', 'fed-tip', 'first-lift', 'first-freeze', 'first-bad-joint',
      'placed-all', 'flipped', 'first-inspect', 'before-power', 'power-fail', 'power-ok', 'plane-pad', 'close-pads'];
    for (const c of p.coach) expect(known).toContain(c.when);
    expect(new Set(p.coach.map((c) => c.when)).size).toBe(p.coach.length);
    expect(new Set(p.coach.map((c) => c.id)).size).toBe(p.coach.length);
  });
  it.each([1, 2, 3])('the bot makes every joint good (seed %i)', (seed) => {
    const parts = p.board.slots.map((s) => ({ placed: { ref: s.ref, partId: s.answer, flipped: false }, type: getPart(s.answer) }));
    const w = createWorld({ board: p.board, alloy: p.alloy, seed, parts });
    const bad = solderAll(w).filter((r) => r.grade !== 'good').map((r) => `${r.id} ${r.score} ${r.cause}`);
    expect(bad).toEqual([]);
    expect(w.bridges).toEqual([]);
    expect(Object.keys(w.partHeat).filter((r) => w.partHeat[r].damaged)).toEqual([]);
  });
  it('an empty board fails with a symptom and does not throw', () => {
    const r = run(p, { parts: Object.fromEntries(p.board.slots.map((s) => [s.ref, null])) });
    expect(r.works).toBe(false);
    expect(r.symptoms.length).toBeGreaterThan(0);
  });
  it('no single fault throws, and each result agrees with itself', () => {
    const cases: Change[] = [
      ...p.board.pads.map((x) => ({ open: [x.id] })),
      ...p.board.slots.flatMap((s): Change[] => [{ parts: { [s.ref]: null } }, { flip: [s.ref] }, { damaged: [s.ref] },
        ...Object.values(PARTS).filter((t) => fits(t, s)).map((t) => ({ parts: { [s.ref]: t.id } }))]),
      ...p.board.pads.flatMap((a, i) => p.board.pads.slice(i + 1).map((b) => ({ bridges: [[a.id, b.id]] as [string, string][] }))),
    ];
    for (const c of p.inputs ? cases.flatMap((x): Change[] => [x, { ...x, s1: 0 }]) : cases) {
      const r = run(p, c);
      const name = JSON.stringify(c);
      expect(r.works, name).toBe(r.symptoms.length === 0);
      expect(r.summary !== '', name).toBe(r.works);
      expect(r.supply.ma, name).toBeLessThanOrEqual(p.supply.limitMa);
      for (const s of r.symptoms) {
        expect(`${s.text} ${s.area} ${s.cause}`, name).not.toMatch(/undefined|NaN|null|Infinity|!/);
        for (const ref of s.refs) expect(!!slot(ref) || p.board.pads.some((x) => x.id === ref), `${name} ${ref}`).toBe(true);
      }
      if (r.works) expect(r.outputs.every((o) => (o.kind === 'text' || o.kind === 'wave' ? o.ok : true)), name).toBe(true);
    }
  });
});

describe('every fault tells one story (R7)', () => {
  const pairs = (list: string[]) => list.flatMap((a, i) => list.slice(i + 1).map((b): [string, string] => [a, b]));
  /** The stages of projects 6 and 7, and the words that a symptom of the stage uses. */
  const STAGES: Record<string, RegExp> = {
    'Charge current setting': /charge|5 V is present|current limit|battery voltage/i, 'Battery voltage': /battery voltage/i, 'Battery connector': /battery connector/i,
    '3.3 V rail': /3\.3 V rail|current limit|battery voltage/i, 'I2C address': /sensor|device|LED/, 'I2C address of the pulse sensor': /sensor|device/, radio: /radio/i,
  };
  it.each(PROJECTS.map((p) => [p.id, p] as const))('%s: supply values, stages and symptoms agree', (_id, p) => {
    const slots = p.board.slots.map((s) => s.ref);
    const cases: Change[] = [
      ...p.board.pads.map((x) => ({ open: [x.id] })), ...slots.flatMap((ref) => [{ flip: [ref] }, { damaged: [ref] }, { parts: { [ref]: null } }]),
      ...p.board.slots.flatMap((s) => Object.values(PARTS).filter((t) => fits(t, s)).map((t) => ({ parts: { [s.ref]: t.id } }))),
      ...pairs(p.board.pads.map((x) => x.id)).map((b) => ({ bridges: [b] })),
      // Two faults: a short, and one part that is turned or wrong.
      ...pairs(p.board.pads.filter((x) => ['GND', '3V3', 'VBAT', 'VBUS', '5V'].includes(x.net)).map((x) => x.id)).flatMap((b) => slots.map((ref) => ({ bridges: [b], flip: [ref] }))),
    ];
    for (const c of p.inputs ? cases.flatMap((x): Change[] => [x, { ...x, s1: 0 }]) : cases) {
      const r = run(p, c), name = `${JSON.stringify(c)} ${seen(r)} ${JSON.stringify(r.supply)}`;
      const words = r.symptoms[0]?.text ?? '';
      // Project 4 has a second supply of 3.3 V, and its texts name it.
      const says = /(?<!3\.3 V )supply (goes into|is in|is at its) current limit/.test(words);
      expect(says, name).toBe(r.supply.limited);
      if (r.supply.limited) expect(r.supply, name).toMatchObject({ ma: p.supply.limitMa });
      else expect(r.supply.volts, name).toBe(p.supply.volts);
      expect(r.supply.volts < p.supply.volts, name).toBe(r.supply.limited);
      const rail = text(r, '3.3 V rail');
      if (/3\.3 V rail[^.]* shows 0 V/.test(words)) expect(rail?.value, name).toBe('0 V');
      if (rail?.ok && p === ringProject) expect(text(r, 'Battery voltage')?.value, name).toMatch(/^4\.2 V/);
      if (/shows 0 mA|board is dead/.test(words)) expect(r.supply.ma, name).toBe(0);
      if (p === switchProject || r.works) continue;
      const first = r.outputs.find((o) => ((o.kind === 'text' || o.kind === 'wave') && !o.ok) || (o.kind === 'radio' && !o.advertising));
      const label = first?.kind === 'text' ? first.label : first?.kind;
      // Only the LED of project 6 is not a stage.
      if (!label) expect(words, name).toMatch(/LED/);
      else if (STAGES[label]) expect(words, `${name} first failed stage: ${label}`).toMatch(STAGES[label]);
    }
  });
});

describe('project 4: fan switch', () => {
  const p = switchProject;
  const go = (c?: Change) => run(p, c);
  it('works: the fan follows S1', () => {
    const r = go();
    expect(r).toMatchObject({ works: true, supply: { volts: 5, ma: 150, limited: false } });
    expect(out(r, 'motor')).toMatchObject({ on: true, ref: 'J2' });
    expect([text(r, 'S1 at on')?.value, text(r, 'S1 between its positions')?.value]).toEqual(['the fan turns', 'the fan stands still']);
  });
  it('S1 starts at off: the fan stands still, and that is correct', () => {
    expect(p.inputs).toEqual([{ ref: 'S1', label: 'S1', states: ['off', 'on'] }]);
    const r = go({ s1: 0 });
    expect(r).toMatchObject({ works: true, symptoms: [], supply: { ma: 0 } });
    expect(out(r, 'motor')?.on).toBe(false);
    expect(r.summary).toMatch(/S1 is at off.*Slide S1 to on/);
    // A fault of the on position does not show at off, and an empty place does.
    expect(go({ s1: 0, flip: ['D1'] }).works).toBe(true);
    broken(go({ s1: 0, parts: { D1: null } }), /D1 has no part/);
  });
  it('has remarks for values that work and do not agree with the order', () => {
    expect(go({ parts: { R2: 'res-100k-axial' } })).toMatchObject({ works: true, summary: expect.stringMatching(/R2 is 100 kΩ.*order asks for 10 kΩ/) });
    expect(go().summary).not.toMatch(/order asks/);
  });
  it('the source, the pull-down and both supply grounds are on the plane', () => {
    expect(p.board.pads.filter((x) => x.plane).map((x) => x.id).sort()).toEqual(['J1.2', 'J3.2', 'Q1.3', 'R2.2']);
    expect(p.board.solderSide).toBe('bottom');
  });
  it('says that the logic-level MOSFET is only partly on at 3.3 V', () => {
    expect(go().summary).toMatch(/specifies its on-resistance at 4 V.*only partly on.*0\.15 A fan.*simplified rule.*specified at 2\.5 V/);
  });
  it('a MOSFET that is not logic level only just moves the fan', () => {
    const r = go({ parts: { Q1: 'mos-irf540n-to220' } });
    broken(r, /IRF540N.*10 V.*3\.3 V/);
    expect(out(r, 'motor')?.on === true && r.supply.ma >= 150).toBe(false);
    expect(seen(r)).toMatch(/only just moves/);
  });
  it('a reversed diode puts the supply in current limit', () => {
    const r = go({ flip: ['D1'] });
    broken(r, /D1 is the wrong way round/);
    expect(r.supply).toEqual({ volts: 0.6, ma: 500, limited: true });
    expect(out(r, 'motor')?.on).toBe(false);
    expect(text(r, 'D1')?.value).toBe('gets hot');
    expect(out(r, 'smoke')).toBeUndefined();
  });
  it('a reversed small diode smokes', () => {
    expect(out(go({ flip: ['D1'], parts: { D1: 'dio-1n4148-axial' } }), 'smoke')?.ref).toBe('D1');
    // After that it is open, and the cause names both faults.
    const r = go({ flip: ['D1'], parts: { D1: 'dio-1n4148-axial' }, damaged: ['D1'] });
    broken(r, /D1 is damaged.*new part of the same kind.*wrong way round/);
    expect(out(r, 'smoke')).toBeUndefined();
  });
  it('a missing diode gives a voltage peak', () => broken(go({ parts: { D1: null } }), /D1 is missing/));
  it('the small diode works with a note', () => {
    const r = go({ parts: { D1: 'dio-1n4148-axial' } });
    expect(r.works).toBe(true);
    expect(r.summary).toMatch(/only 200 mA/);
  });
  it('an open pull-down joint makes the fan random between the switch positions', () => {
    const states = Array.from({ length: 12 }, (_, seed) => {
      const r = go({ open: ['R2.2'], seed });
      broken(r, /R2 pad 2 does not conduct/);
      expect(text(r, 'S1 at on')?.ok).toBe(true);
      return text(r, 'S1 between its positions')!.value;
    });
    expect(new Set(states).size).toBe(2);
    expect(go({ open: ['R2.2'], seed: 3 })).toEqual(go({ open: ['R2.2'], seed: 3 }));
  });
  it.each(['Q1.3', 'J1.2'])('a cold ground joint at %s leaves the fan off', (pad) => {
    const r = go({ open: [pad] });
    broken(r, new RegExp(`${pad.replace('.', ' pad ')} does not conduct`));
    expect(out(r, 'motor')?.on).toBe(false);
  });
  it('the 3.3 V supply needs its ground joint too', () => {
    const r = go({ open: ['J3.2'] });
    broken(r, /J3 pad 2/);
    expect(out(r, 'motor')?.on).toBe(false);
  });
  it('a MOSFET that is turned round leaves the fan off', () => broken(go({ flip: ['Q1'] }), /Q1 is the wrong way round/));
  it('swapped R1 and R2 give too little gate voltage', () => broken(go({ parts: { R1: 'res-10k-axial', R2: 'res-100r-axial' } }), /gate gets only 0\.0 V/));
  it('two equal resistors give half of the signal', () => broken(go({ parts: { R1: 'res-10k-axial' } }), /gate gets only 1\.6|gate gets only 1\.7/));
  it('drain to source bridge: the fan never stops', () => {
    const r = go({ bridges: [['Q1.2', 'Q1.3']] });
    broken(r, /drain of Q1 to ground/);
    const off = go({ bridges: [['Q1.2', 'Q1.3']], s1: 0 });
    broken(off, /drain of Q1 to ground/);
    expect(text(off, 'S1 at off')?.ok).toBe(false);
    expect(out(off, 'motor')?.on).toBe(true);
  });
  it('bridges at S1 load the 3.3 V supply', () => {
    const high = go({ bridges: [['S1.1', 'S1.2']] });
    broken(high, /middle lead of S1/);
    expect(text(high, 'S1 between its positions')?.ok).toBe(false);
    broken(go({ bridges: [['S1.1', 'S1.2']], s1: 0 }), /middle lead of S1/);
    broken(go({ bridges: [['S1.2', 'S1.3']] }), /signal to ground/);
  });
  it('gate to drain bridge: the fan turns slowly all the time', () => broken(go({ bridges: [['Q1.1', 'Q1.2']] }), /gate and the drain/));
  it('an open joint that this test does not need is named in the summary', () => {
    const r = go({ open: ['S1.3'] });
    expect(r.works).toBe(true);
    expect(r.summary).toMatch(/does not conduct.*S1 pad 3/);
  });
  it('a supply bridge gives current limit', () => {
    const r = go({ bridges: [['J1.1', 'J1.2']] });
    broken(r, /5 V to ground/);
    expect(r.supply.limited).toBe(true);
  });
  it('resistors, terminals and the switch work either way round', () => expect(go({ flip: ['R1', 'R2', 'S1', 'J1', 'J2', 'J3'] }).works).toBe(true));
  it('a weak joint works at first and the summary names it', () => {
    const r = go({ weak: ['Q1.3'] });
    expect(r.works).toBe(true);
    expect(r.summary).toMatch(/weak.*Q1 pad 3/);
  });
});

describe('project 6: temperature sensor', () => {
  const p = sensorProject;
  const go = (c?: Change) => run(p, c);
  it('works: rail, LED and address', () => {
    const r = go();
    expect(r.works).toBe(true);
    expect(text(r, '3.3 V rail')).toMatchObject({ value: '3.3 V', ok: true });
    expect(text(r, 'I2C address')).toMatchObject({ value: '0x48 found', ok: true });
    expect(out(r, 'led')).toMatchObject({ on: true });
    expect(r.supply.ma).toBeCloseTo(4.8, 1);
  });
  it('the 1.8 V regulator gives a 1.8 V rail and no sensor answer', () => {
    const r = go({ parts: { U1: 'reg-1v8-sot23' } });
    broken(r, /A18/);
    expect(text(r, '3.3 V rail')).toMatchObject({ value: '1.8 V', ok: false });
    expect(text(r, 'I2C address')?.ok).toBe(false);
    expect(out(r, 'led')?.on).toBe(false);
  });
  it.each([['R1', 'SDA'], ['R2', 'SCL']])('a missing pull-up %s gives no answer', (ref, net) => {
    const r = go({ parts: { [ref]: null } });
    broken(r, new RegExp(`Nothing pulls ${net}`));
    expect(text(r, 'I2C address')?.value).toBe('none found');
    expect(out(r, 'led')?.on).toBe(true);
  });
  it('a pull-up that is too weak or too strong gives no answer', () => {
    broken(go({ parts: { R1: 'res-47k-0805' } }), /too weak/);
    broken(go({ parts: { R2: 'res-330r-0805' } }), /too strong/);
    expect(go({ parts: { R1: 'res-10k-0805' } }).works).toBe(true);
  });
  it('a bridge between regulator pins 1 and 2 shorts the rail', () => {
    const r = go({ bridges: [['U1.1', 'U1.2']] });
    broken(r, /3\.3 V copper to ground/);
    expect(r.supply).toEqual({ volts: 0.5, ma: 100, limited: true });
    expect(text(r, '3.3 V rail')?.value).toBe('0 V');
  });
  it('a bridge from input to output puts 5 V on the rail', () => {
    const r = go({ bridges: [['U1.2', 'U1.3']] });
    broken(r, /input and the output of U1/);
    expect(text(r, '3.3 V rail')?.value).toBe('5.0 V');
  });
  it('a reversed LED stays dark while the sensor answers', () => {
    const r = go({ flip: ['D1'] });
    broken(r, /D1 is the wrong way round/);
    expect(out(r, 'led')?.on).toBe(false);
    expect(text(r, 'I2C address')?.ok).toBe(true);
  });
  it('LED current follows R3', () => {
    expect(out(go({ parts: { R3: 'res-1k-0805' } }), 'led')!.brightness).toBeLessThan(out(go(), 'led')!.brightness);
    broken(go({ parts: { R3: 'res-4k7-0805' } }), /0\.26 mA/);
  });
  it('a 100 nF output capacitor leaves the rail unsteady', () => broken(go({ parts: { C2: 'cap-100n-0805' } }), /C2 is 100 nF/));
  it('a turned regulator is destroyed', () => {
    const r = go({ flip: ['U1'] });
    broken(r, /U1 is the wrong way round/);
    expect(out(r, 'smoke')?.ref).toBe('U1');
    expect(r.supply).toEqual({ volts: 1.5, ma: 100, limited: true });
  });
  it('a bridge from SDA to SCL and an open sensor joint give no answer', () => {
    broken(go({ bridges: [['U2.3', 'U2.4']] }), /two signal wires/);
    broken(go({ open: ['U2.2'] }), /U2 pad 2 does not conduct/);
    broken(go({ flip: ['U2'] }), /U2 is the wrong way round/);
  });
  it('a burnt LED and a destroyed regulator stay broken until a new part comes', () => {
    const r = go({ bridges: [['R3.1', 'R3.2']] });
    broken(r, /new LED of the same kind/);
    expect(out(r, 'led')).toMatchObject({ on: false, burnt: true });
    broken(go({ bridges: [['R3.1', 'R3.2']], damaged: ['D1'] }), /D1 is damaged.*First remove the solder/);
    const u = go({ damaged: ['U1'], flip: ['U1'] });
    broken(u, /U1 is damaged.*wrong way round/);
    expect(out(u, 'smoke')).toBeUndefined();
  });
  it('a pulse sensor in place of the temperature sensor fails with its real address', () => {
    const r = go({ parts: { U2: 'brk-ppg-4' } });
    broken(r, /U2 is a pulse sensor.*read the print.*marked TEMP/);
    expect(text(r, 'I2C address')).toMatchObject({ value: '0x57 found, but this board needs 0x48', ok: false });
    expect(text(r, 'Temperature')?.ok).toBe(false);
  });
  it('has remarks for a bright LED and for a strong pull-up', () => {
    expect(go({ parts: { R3: 'res-100r-0805' } })).toMatchObject({ works: true, summary: expect.stringMatching(/R3 is 100 Ω.*12 mA.*about 4 mA/) });
    expect(go({ parts: { R1: 'res-1k-0805' } })).toMatchObject({ works: true, summary: expect.stringMatching(/R1 is 1 kΩ.*4\.7 kΩ/) });
    expect(go().summary).not.toMatch(/order asks/);
  });
  it('two separate faults give two symptoms', () => expect(go({ flip: ['D1'], parts: { R1: null } }).symptoms).toHaveLength(2));
});

describe('project 7: ring', () => {
  const p = ringProject;
  const go = (c?: Change) => run(p, c);
  it('works: rail, charge current, address, radio and pulse', () => {
    const r = go();
    expect(r.works).toBe(true);
    expect(text(r, '3.3 V rail')?.value).toBe('3.3 V');
    expect(text(r, 'Charge current setting')).toMatchObject({ value: '30 mA, safe for this cell', ok: true });
    expect(text(r, 'I2C address of the pulse sensor')?.value).toBe('0x57 found');
    expect(out(r, 'radio')).toMatchObject({ advertising: true, name: 'ring-dev' });
    const wave = out(r, 'wave')!;
    expect(wave.ok).toBe(true);
    expect(wave.bpm).toBeGreaterThanOrEqual(60);
    expect(wave.bpm).toBeLessThanOrEqual(80);
    expect(r.outputs.map((o) => o.ref)).toEqual(['U1', 'C2', 'J1', 'U2', 'M1', 'S1', 'S1']);
    expect(r.summary).toMatch(/battery comes last/);
    expect(r.summary).toMatch(/Never solder a battery/);
  });
  it('a temperature sensor in place of the pulse sensor fails with its real address', () => {
    const r = go({ parts: { S1: 'brk-temp-4' } });
    broken(r, /S1 is a temperature sensor.*read the print.*marked PULSE/);
    expect(text(r, 'I2C address of the pulse sensor')).toMatchObject({ value: '0x48 found, but this board needs 0x57', ok: false });
    expect(out(r, 'wave')?.ok).toBe(false);
    expect(out(r, 'radio')?.advertising).toBe(true);
  });
  it('shows only the first failed stage, and each failure has a failed stage', () => {
    expect(go({ flip: ['J1'], parts: { S1: 'brk-temp-4', R1: 'res-2k-0805' } }).symptoms).toHaveLength(1);
    const c2 = go({ parts: { C2: 'cap-100n-0805' } });
    expect(c2.outputs.find((o) => o.kind === 'text' && !o.ok)).toMatchObject({ ref: 'C2', label: 'Battery voltage' });
  });
  it('runs from the battery at the end, and the coach says so', () => {
    expect(p.battery?.ref).toBe('J1');
    expect(p.coach.find((c) => c.when === 'power-ok')!.text).toMatch(/Switch the power off.*Plug in the battery/);
  });
  it('the housing of J1 stays on the board', () => {
    const x = p.board.slots.find((s) => s.ref === 'J1')!.x;
    expect(Math.abs(x) + 4).toBeLessThan(p.board.w / 2 - 0.5);
  });
  it('the parts list and the schematic give the rule for the charge resistor', () => {
    expect(p.board.slots.find((s) => s.ref === 'R1')!.want).toMatch(/mA = 1000 \/ R1 in kΩ.*20 mA to 40 mA.*more than 40 mA is not safe/);
    expect(p.schematic).toMatch(/mA = 1000 \/ kΩ/);
  });
  it('the reference of the battery connector is nearer to its own pads than to other parts', () => {
    const at = p.board.silk.find((s) => s.kind === 'text' && s.text === 'J1' && s.side === 'top') as { x: number; z: number };
    const near = (ref: string) => Math.min(...p.board.pads.filter((q) => q.slot === ref)
      .map((q) => Math.hypot(Math.max(0, Math.abs(q.x - at.x) - q.w / 2), Math.max(0, Math.abs(q.z - at.z) - q.h / 2))));
    for (const s of p.board.slots) if (s.ref !== 'J1') expect(near(s.ref), s.ref).toBeGreaterThan(near('J1') - 0.2);
  });
  it('the board and the story say that a real ring is smaller', () => {
    const silk = p.board.silk.map((s) => (s.kind === 'text' ? s.text : '')).join(' ');
    expect(silk).toMatch(/DEVELOPMENT VERSION.*SEVERAL TIMES RING SIZE/);
    expect(p.story).toMatch(/smaller.*flexible board.*machine/);
    expect([p.board.w, p.board.h, p.board.solderSide]).toEqual([46, 30, 'top']);
  });
  it('the 2 kΩ resistor sets 500 mA, which is unsafe', () => {
    const r = go({ parts: { R1: 'res-2k-0805' } });
    broken(r, /asks for 500 mA/);
    expect(seen(r)).toMatch(/more than ten times its limit of 40 mA\. Do not connect the battery/);
    expect(text(r, 'Charge current setting')).toMatchObject({ value: '500 mA (limit of this cell: 40 mA)', ok: false });
    expect(out(r, 'radio')?.advertising).toBe(true);
  });
  it.each([['res-27k-0805', '37 mA, safe for this cell'], ['res-33k-0805', '30 mA, safe for this cell'], ['res-47k-0805', '21 mA, safe for this cell']])('%s is a safe value: %s', (id, value) => {
    const r = go({ parts: { R1: id } });
    expect(r.works).toBe(true);
    expect(text(r, 'Charge current setting')?.value).toBe(value);
  });
  it('10 kΩ is still too much current', () => {
    const r = go({ parts: { R1: 'res-10k-0805' } });
    broken(r, /asks for 100 mA/);
    expect(seen(r)).toMatch(/about 3 times/);
  });
  it('100 kΩ works but charges slowly', () => {
    const r = go({ parts: { R1: 'res-100k-0805' } });
    expect(r.works).toBe(true);
    expect(text(r, 'Charge current setting')?.value).toBe('10 mA, safe for this cell');
    expect(r.summary).toMatch(/slow.*more than 4 hours/);
  });
  it('an open PROG resistor switches the charger off, and the board is dead', () => {
    const r = go({ open: ['R1.2'] });
    broken(r, /R1 pad 2 does not conduct/);
    expect(out(r, 'radio')?.advertising).toBe(false);
  });
  it('a short across R1 removes the current limit of the charger', () => broken(go({ bridges: [['R1.1', 'R1.2']] }), /PROG pin to ground/));
  it('a bridge from PROG to STAT also removes the limit', () => broken(go({ bridges: [['U1.1', 'U1.5']] }), /pads 1 and 5 of U1/));
  it('a missing input capacitor is a note, and a small charger capacitor is a fault', () => {
    expect(go({ parts: { C1: null } }).summary).toMatch(/no working capacitor.*C1 is missing/);
    broken(go({ parts: { C2: 'cap-100n-0805' } }), /C2 is 100 nF/);
  });
  it('module bridge SDA to SCL: no sensor answer, but the radio works', () => {
    const r = go({ bridges: [['M1.3', 'M1.4']] });
    broken(r, /two signal wires/);
    expect(out(r, 'radio')?.advertising).toBe(true);
    expect(out(r, 'wave')?.ok).toBe(false);
    expect(text(r, 'I2C address of the pulse sensor')?.ok).toBe(false);
  });
  it('module bridge VCC to GND: the charger limits the current, so the supply does not (R7)', () => {
    const r = go({ bridges: [['M1.1', 'M1.2']] });
    broken(r, /3\.3 V copper to ground/);
    expect(r.supply).toEqual({ volts: 5, ma: 30.3, limited: false });
    expect(r.symptoms[0].text).toBe('The battery voltage and the 3.3 V rail are both near 0 V. The charger U1 limits the current to 30 mA, so the supply does not reach its limit.');
    expect([text(r, 'Charge current setting')?.ok, text(r, 'Battery voltage')?.ok, text(r, '3.3 V rail')?.value]).toEqual([true, false, '0 V']);
  });
  it('the same for the battery copper, and for a regulator that is the wrong way round', () => {
    const bat = go({ bridges: [['C2.1', 'C2.2']] });
    broken(bat, /battery copper to ground/);
    expect(bat.supply).toEqual({ volts: 5, ma: 30.3, limited: false });
    const turned = go({ flip: ['U2'] });
    broken(turned, /U2 is the wrong way round.*did not destroy it/);
    expect(turned.supply).toEqual({ volts: 5, ma: 30.3, limited: false });
    expect(out(turned, 'smoke')).toBeUndefined();
  });
  it('a charger that is set to more than the supply gives lets the supply reach its limit', () => {
    const r = go({ parts: { R1: 'res-2k-0805' }, bridges: [['M1.1', 'M1.2']] });
    broken(r, /R1 is 2 kΩ/);
    expect(r.supply).toEqual({ volts: 0.5, ma: 100, limited: true });
    expect(r.symptoms[0].text).toMatch(/The supply is in current limit\.$/);
  });
  it('module bridge GND to SDA: no sensor answer', () => broken(go({ bridges: [['M1.2', 'M1.3']] }), /SDA to ground/));
  it('a bridge between unused module pads has no effect, and the summary says so', () => {
    const r = go({ bridges: [['M1.11', 'M1.12']] });
    expect(r.works).toBe(true);
    expect(r.summary).toMatch(/Solder joins two pads/);
  });
  it('one ground pad of the module is enough, and with none the radio is silent', () => {
    expect(go({ open: ['M1.16'] }).works).toBe(true);
    broken(go({ open: ['M1.2', 'M1.16'] }), /Neither of the two ground pads/);
  });
  it('a swapped battery connector is found before a battery is connected', () => {
    const r = go({ flip: ['J1'] });
    broken(r, /J1 is the wrong way round/);
    expect(seen(r)).toMatch(/Do not connect it/);
  });
  it('a bridge across the charger puts 5 V on the battery net', () => {
    const r = go({ bridges: [['U1.3', 'U1.4']] });
    broken(r, /input and the output of the charger/);
    expect(seen(r)).toMatch(/Do not connect the battery/);
  });
  it('a turned charger or module fails', () => {
    expect(out(go({ flip: ['U1'] }), 'smoke')?.ref).toBe('U1');
    broken(go({ flip: ['M1'] }), /M1 is the wrong way round/);
  });
  it('the 1.8 V regulator stops the radio and the sensor', () => {
    const r = go({ parts: { U2: 'reg-1v8-sot23' } });
    broken(r, /1\.8 V regulator/);
    expect(out(r, 'radio')?.advertising).toBe(false);
  });
  it('a missing pull-up gives no pulse', () => broken(go({ parts: { R3: null } }), /Nothing pulls SCL/));
});

beforeAll(() => PROJECTS.forEach(soldered));
