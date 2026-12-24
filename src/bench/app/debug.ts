/**
 * Test hooks: window.__bench. Active with debug=1 in the URL, or when a test robot controls the browser.
 *
 * The bots play a project to the end in this order. It works in one script, with no waits:
 *
 *   const { bot, dispatch } = __bench;
 *   bot.buyAnswers();                                // does nothing in a project with no shop
 *   bot.placeAnswers();                              // all parts that get soldered
 *   dispatch({ type: 'phase', phase: 'solder' });
 *   bot.solderAll();
 *   bot.plugAnswers();                               // parts that push into a socket, after its joints are solid
 *   dispatch({ type: 'phase', phase: 'inspect' });
 *   dispatch({ type: 'phase', phase: 'test' });
 *   for (const i of bot.inputs()) dispatch(i);       // moves each switch of the board to its position 1
 *   dispatch({ type: 'power', on: true });
 *   dispatch({ type: 'power', on: false });          // only for the battery
 *   dispatch({ type: 'battery' });                   // only in a project with a battery, and not necessary for the stars
 *   dispatch({ type: 'finish' });                    // 3 stars
 */
import type { Action, Pt } from '../contract';
import { getPart } from '../data/parts';
import { needList } from '../game/market';
import { DESOLDERED } from '../game/session';
import { badJoint, goodJoint, solderAll, wickJoint, type BadKind } from '../sim/bots';
import type { Game } from './game';
import { TOUCH_OFFSET } from './input';

export type PointKind = 'spot-pad' | 'spot-both' | 'spot-lead' | 'feed' | 'center';

export interface DebugHost {
  screen(): 'levels' | 'game';
  game(): Game | null;
  left(): { geometries: number; textures: number } | null;
  open(levelId: string): Promise<void>;
  levels(): Promise<void>;
}

export function debugActive(q: URLSearchParams): boolean {
  return q.get('debug') === '1' || navigator.webdriver === true;
}

export function createDebug(host: DebugHost) {
  const game = (): Game => {
    const g = host.game();
    if (!g) throw new Error('No project is open. Call __bench.open(levelId) first.');
    return g;
  };
  const world = () => {
    const w = game().view().world;
    if (!w) throw new Error('There is no world before the solder phase.');
    return w;
  };
  const round = (v: number, k = 1000) => Math.round(v * k) / k;
  /** Go to the solder phase with the solder side up. */
  const toSolder = () => {
    const g = game();
    if (g.view().phase !== 'solder') g.dispatch({ type: 'phase', phase: 'solder' });
    if (g.view().phase !== 'solder') throw new Error(`Cannot solder now: ${g.view().prompt}`);
    if (g.view().side !== g.project.board.solderSide) g.dispatch({ type: 'flip' });
  };

  /** All joints of a socket are solid, so its part can go in. */
  const socketSolid = (ref: string | undefined): boolean => {
    const g = game(), v = g.view(), pads = g.project.board.pads.filter((p) => p.slot === ref);
    return !!ref && !!v.placed[ref] && pads.every((p) => { const j = v.world?.joints[p.id]; return j?.phase === 'solid' && j.solder > 0; });
  };
  /** Take the solder off the joints of a part with flux, braid and the iron, in a project where the solder comes off first. */
  const desolder = (ref: string) => {
    const g = game();
    if (!g.project.rules?.desolderFirst || !g.view().world) return;
    const held = g.project.board.pads.filter((p) => p.slot === ref && world().joints[p.id].solder >= DESOLDERED * world().joints[p.id].target);
    if (!held.length) return;
    toSolder();
    g.silently(() => { for (const p of held) wickJoint(world(), p.id, DESOLDERED / 2); world().ironHome(); });
    g.dispatch({ type: 'phase', phase: 'place' });
  };
  /** Put the correct part in these places, in the correct direction. */
  const placeIn = (mount: 'solder' | 'plug') => {
    const g = game();
    if (g.view().phase !== 'place') g.dispatch({ type: 'phase', phase: 'place' });
    for (const s of g.project.board.slots) {
      if (s.mount !== mount) continue;
      const have = g.view().placed[s.ref];
      if (have?.partId === s.answer && !g.view().world?.partHeat[s.ref]?.damaged) {
        if (have.flipped) { desolder(s.ref); g.dispatch({ type: 'turn', ref: s.ref }); }
        if (g.view().placed[s.ref].flipped) throw new Error(`Cannot turn ${s.ref}: ${g.view().prompt}`);
        continue;
      }
      if (have) desolder(s.ref);
      if (have) g.dispatch({ type: 'unplace', ref: s.ref });
      g.dispatch({ type: 'place', ref: s.ref, partId: s.answer, flipped: false });
      if (!g.view().placed[s.ref]) throw new Error(`Cannot place ${s.ref}: ${g.view().prompt}`);
    }
  };

  return {
    get ready(): boolean { return (window as { __ready?: unknown }).__ready === true; },
    /** Distance in px between a finger and the point that it aims at. */
    touchOffset: TOUCH_OFFSET,
    state() {
      const g = host.game();
      if (!g) return { screen: host.screen() };
      const v = g.view(), w = v.world;
      const late = v.phase === 'inspect' || v.phase === 'test' || v.phase === 'done';
      return JSON.parse(JSON.stringify({
        screen: host.screen(), project: v.project.id, phase: v.phase, side: v.side, tool: v.tool, hand: v.hand, aim: v.aim, selection: v.selection,
        prompt: v.prompt, coach: v.coach, wallet: v.walletFen, inventory: v.inventory, placed: v.placed,
        time: w ? round(w.time) : 0,
        iron: w?.iron ?? null, tip: w?.tip ?? null, feed: w?.feed ?? null,
        joints: w ? Object.fromEntries(Object.values(w.joints).map((j) => [j.id, {
          solder: round(j.solder), target: round(j.target), phase: j.phase, wetPad: round(j.wetPad), wetLead: round(j.wetLead),
          padC: round(j.padC, 10), leadC: round(j.leadC, 10), lifted: j.lifted, trimmed: j.trimmed,
        }])) : {},
        bridges: w?.bridges ?? [], progress: v.progress ?? null, plug: v.plug ?? null, removing: v.removing ?? null, focusPart: v.focusPart ?? null, mainAction: v.mainAction ?? null, repair: v.repair ?? null, untrimmed: v.untrimmed ?? [], seen: v.seen ?? [], inputs: v.inputs ?? {},
        reports: late && w ? w.reports() : null,
        meter: v.meter, power: v.power, score: v.score, habits: v.habits,
      }));
    },
    open: (levelId: string) => host.open(levelId),
    levels: () => host.levels(),
    dispatch(a: Action) { game().dispatch(a); },
    /** Advance the session by fixed steps of 1/60 s, and draw once. */
    step(seconds: number) { game().step(seconds); },
    /** Client coordinates of a joint, a probe place or a board point, for real pointer events. */
    point(at: string | Pt, kind: PointKind = 'center'): { x: number; y: number } {
      const g = game();
      if (typeof at !== 'string') return g.clientPoint(at);
      const { board } = g.project;
      const place = board.pads.find((p) => p.id === at) ?? board.probes.find((p) => p.id === at) ?? board.slots.find((s) => s.ref === at);
      if (!place) throw new Error(`Unknown joint, probe or slot: ${at}`);
      if (kind === 'center') return g.clientPoint(place);
      return g.clientPoint(kind === 'feed' ? g.feedPoint(at) : g.spotPoint(at, kind.slice(5) as 'pad' | 'both' | 'lead'));
    },
    setRealtime(on: boolean) { game().setRealtime(on); },
    memory: () => game().memory(),
    /** What the renderer still held after the last project closed. */
    left: () => host.left(),
    /** Lose the graphics context, to test the message. */
    loseContext() { game().stage.renderer.forceContextLoss(); },
    bot: {
      /** Actions that move each control of the board, for example a slide switch, to its position 1. Send them in the test phase. */
      inputs: (): Action[] => (game().project.inputs ?? []).map((i) => ({ type: 'input', ref: i.ref, value: 1 })),
      /** Buy one correct part for each line of the list. */
      buyAnswers() {
        const g = game(), { project } = g;
        if (!project.shop) return;
        if (g.view().phase !== 'shop') g.dispatch({ type: 'phase', phase: 'shop' });
        for (const s of needList(project)) {
          const need = needList(project).filter((x) => x.answer === s.answer).length;
          while ((g.view().inventory[s.answer] ?? 0) < need) {
            const before = g.view().inventory[s.answer] ?? 0;
            g.dispatch({ type: 'buy', partId: s.answer, qty: getPart(s.answer).minQty });
            if ((g.view().inventory[s.answer] ?? 0) === before) throw new Error(`Cannot buy ${s.answer}: ${g.view().prompt}`);
          }
        }
        g.draw();
      },
      /** Put the correct part in each place, in the correct direction. A part for a socket stays in the bag until the socket is soldered. */
      placeAnswers() {
        placeIn('solder');
        const plugs = game().project.board.slots.filter((s) => s.mount === 'plug');
        if (plugs.length && plugs.every((s) => socketSolid(s.into))) placeIn('plug');
        game().draw();
      },
      /** Push the parts into their soldered sockets. Goes to the place phase. Does nothing on a board with no socket. */
      plugAnswers() {
        const plugs = game().project.board.slots.filter((s) => s.mount === 'plug');
        if (!plugs.length) return;
        const open = plugs.find((s) => !socketSolid(s.into));
        if (open) throw new Error(`Cannot push ${open.ref} into ${open.into}: the socket is not soldered. Call solderAll() first.`);
        placeIn('plug');
        game().draw();
      },
      /** Make every joint good. Goes to the solder phase. After it, any phase can follow in the same script. */
      solderAll() { toSolder(); return game().silently(() => solderAll(world())); },
      goodJoint(id: string) { toSolder(); return game().silently(() => { const r = goodJoint(world(), id); world().ironHome(); return r; }); },
      badJoint(id: string, kind: BadKind) { toSolder(); return game().silently(() => { const r = badJoint(world(), id, kind); world().ironHome(); return r; }); },
    },
  };
}
export type BenchDebug = ReturnType<typeof createDebug>;
