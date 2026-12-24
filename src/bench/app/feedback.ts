/** Sounds, smoke puffs and spoken messages for the events of a session. */
import { LIQUIDUS } from '../contract';
import type { Action, GameEvent, ISession, PadDef, Phase } from '../contract';
import type { Sfx } from '../audio/sfx';
import { announce, el } from '../ui/shell';
import { burning, type BenchScene } from './scene';
import { jointName, jointStateText, SPOT_TEXT, type JointMark } from './words';

export interface Feedback {
  /** True: events make no sound and no message. For the test robots. */
  quiet: boolean;
  /** Speak the effect of an action that has no event of its own. Call it after the action. */
  acted(a: Action): void;
  /** Add a message for the live region. A message with the same topic that still waits is replaced. */
  say(text: string, topic?: string): void;
  /** Drive the continuous sounds. Call it on each step of the loop. */
  tick(dt: number): void;
  /** Stop the continuous sounds. Call it when the game stops, and do not call tick() until the game goes on. */
  hush(): void;
  destroy(): void;
}

export interface FeedbackHost {
  root: HTMLElement;
  session: ISession;
  scene: BenchScene;
  sfx: Sfx;
  notify(text: string): void;
  /** True while the player can see the live temperatures. */
  heat(): boolean;
  /** A joint is solid. Returns the sentence to speak, or '' for none. */
  onFreeze(pad: PadDef): string;
  /** The grade that the player knows from the result card of a joint that is not good. */
  mark(joint: string): JointMark;
}

const BEEP_S = 0.7;
/** The same sentence is not spoken again within this time, s. */
const REPEAT_S = 3;
/** Time from the push of the wire until the game says that the wire does not melt, s. */
const COLD_S = 0.4;
const STEP: Record<Phase, string> = { brief: 'Brief', shop: 'Shop', place: 'Place the parts', solder: 'Solder', inspect: 'Inspect the joints', test: 'Test the board', done: 'Project ended' };

export function createFeedback({ root, session, scene, sfx, notify, heat, onFreeze, mark }: FeedbackHost): Feedback {
  // The HUD has its own live region. Joint messages have a second one, so that the coach text does not replace them.
  const live = el('div', { class: 'sb-hush', 'aria-live': 'polite' });
  root.append(live);
  const pads = new Map<string, PadDef>(session.view().project.board.pads.map((p) => [p.id, p]));
  const name = (id: string) => { const p = pads.get(id); return p ? jointName(p) : id; };
  let quiet = false;
  let beep = 0;
  let queue: { text: string; topic?: string }[] = [];
  /** Real time in s. Messages follow the listener and not the speed of the game. */
  const clock = () => performance.now() / 1000;
  let nextAt = 0;
  let last = { text: '', at: -9 };
  const say = (text: string, topic?: string) => {
    if (!text || (text === last.text && clock() - last.at < REPEAT_S) || queue.some((q) => q.text === text)) return;
    if (topic) queue = queue.filter((q) => q.topic !== topic);
    queue.push({ text, topic });
    if (queue.length > 4) queue = queue.slice(-4);
  };
  /** The wire as the last message described it. */
  let wire: 'off' | 'pushed' | 'cold' | 'joint' | 'tip' = 'off';
  let pushed = 0;
  /** The hot surfaces that the last message named, for the present contact of the tip. */
  let hot: 'none' | 'pad' | 'lead' | 'both' = 'none';
  let probed: string | null = null;
  let powered = false;

  function sayWire(dt: number): void {
    const feed = session.view().world?.feed;
    if (!feed?.active) {
      if (wire !== 'off' && wire !== 'pushed') say('Feed stopped.', 'wire');
      wire = 'off';
      return;
    }
    if (wire === 'off') { wire = 'pushed'; pushed = 0; }
    pushed += dt;
    const next = feed.melting ? (feed.target === 'tip' ? 'tip' : 'joint') : pushed > COLD_S && wire === 'pushed' ? 'cold' : wire;
    if (next === wire) return;
    wire = next;
    if (next === 'tip') say('Solder melts on the tip, not in the joint.', 'wire');
    else if (next === 'joint') say(`Solder flows into ${feed.jointId ? name(feed.jointId) : 'the joint'}.`, 'wire');
    else say(feed.target === 'board' ? 'The wire touches bare board.' : 'The wire does not melt yet.', 'wire');
  }

  /** Say when the pad and the lead pass the melting temperature. The bars and the label show the same. */
  function sayHeat(): void {
    const w = session.view().world, j = w?.iron.where === 'down' && w.iron.joint ? w.joints[w.iron.joint] : null;
    if (!w || !j) { hot = 'none'; return; }
    if (!heat() || hot === 'both') return;
    const melt = LIQUIDUS[w.alloy], pad = j.padC >= melt, lead = j.leadC >= melt;
    const next = pad && lead ? 'both' : pad ? 'pad' : lead ? 'lead' : hot;
    if (next === hot) return;
    hot = next;
    if (next === 'both') say(`The pad and the lead are above ${melt} °C. Solder melts on both.`, 'heat');
    else say(`The ${next} is above ${melt} °C. The ${next === 'pad' ? 'lead' : 'pad'} is still too cold.`, 'heat');
  }

  function onEvent(e: GameEvent): void {
    if (quiet) return;
    const view = session.view(), { world } = view;
    switch (e.type) {
      case 'phase': say(`Step: ${STEP[e.phase]}.`, 'phase'); break;
      case 'contact': {
        sfx.contact();
        hot = 'none';
        if (!e.joint) { say('The tip is on bare board.', 'iron'); break; }
        const { padK = 0, leadK = 0 } = world?.iron ?? {};
        const on = padK >= 0.5 && leadK >= 0.5 ? 'the pad and the lead of ' : padK > leadK ? 'the pad only, at ' : 'the lead only, at ';
        say(`The tip is on ${world?.iron.onBraid ? '' : on}${name(e.joint)}.`, 'iron');
        break;
      }
      case 'lift': say('The iron is up.', 'iron'); break;
      case 'flow': sfx.flow(); break;
      case 'freeze': {
        sfx.tink();
        const p = pads.get(e.joint);
        const text = p && view.phase === 'solder' ? onFreeze(p) : '';
        if (text) say(text, 'verdict');
        break;
      }
      case 'snip': sfx.snip(); scene.tools.snip(); break;
      case 'wipe': sfx.scrape(); say('The tip is wiped.'); break;
      case 'tin': sfx.flow(); say('The tip is tinned.'); break;
      case 'flux': sfx.click(); scene.tools.dab?.(); say(`Flux is on ${name(e.joint)}.`); break;
      case 'braid': if (e.joint) { sfx.click(); say(`Braid is on ${name(e.joint)}.`); } break;
      case 'wicked': say(`The braid removed solder from ${name(e.joint)}.`); break;
      case 'bridge': say(`Solder joins ${name(e.a)} and ${name(e.b)}. This is a bridge.`); break;
      case 'pad-lifted': sfx.pop(); break;
      case 'part-damaged': sfx.pop(); scene.burn(e.ref, false); break;
      case 'placed': case 'unplaced': case 'bought': sfx.click(); break;
      case 'flipped': sfx.click(); say(`The ${e.side === 'top' ? 'top' : 'bottom'} side of the board is up.`); break;
      case 'probe':
        sfx.click();
        if (e.reading.beep) beep = BEEP_S;
        // In the test step the panel speaks the reading.
        if (view.phase === 'solder') say(`${e.reading.beep ? 'Beep.' : 'No beep.'} ${e.reading.note}`, 'meter');
        break;
      case 'power': {
        sfx.power(e.on);
        const smoke = e.result?.outputs.filter((o) => o.kind === 'smoke' || (o.kind === 'led' && o.burnt)) ?? [];
        // A tap on the board tests it again with the power on. The part fails only once.
        if (e.on && !powered) for (const o of smoke) scene.burn(o.ref, true);
        if (smoke.length && !powered) sfx.pop();
        powered = e.on;
        break;
      }
      // The session sends a notice for a bridge that is gone, a lifted pad and a damaged part.
      case 'notice': notify(e.text); break;
      case 'refused': notify(e.reason); break;
    }
  }
  const off = session.on(onEvent);

  return {
    get quiet() { return quiet; },
    set quiet(v) { quiet = v; },
    say,
    acted(a) {
      if (quiet) return;
      const v = session.view(), id = v.selection.joint;
      if (a.type === 'select' && id === a.joint) say(`${name(id)}, ${jointStateText(v.world?.joints[id], mark(id))}.`, 'select');
      else if (a.type === 'spot') say(SPOT_TEXT[a.spot], 'spot');
      else if (a.type === 'press' && v.meter.a !== probed && v.meter.a && !v.meter.reading) {
        const p = v.project.board.probes.find((q) => q.id === v.meter.a);
        say(`The first probe is on ${p?.label ?? name(v.meter.a)}.`, 'meter');
      }
      probed = v.meter.reading ? null : v.meter.a;
    },
    tick(dt) {
      if (!quiet) { sayWire(dt); sayHeat(); }
      const world = session.view().world;
      const { feed } = world ?? {};
      const burn = world ? burning(world) : null;
      sfx.sizzle(Math.max(burn?.level ?? 0, feed?.active && feed.melting ? 0.7 : 0));
      if (beep > 0) beep -= dt;
      sfx.beep(beep > 0);
      if (queue.length && clock() >= nextAt) {
        const { text } = queue.shift()!;
        announce(live, text);
        last = { text, at: clock() };
        nextAt = last.at + 1.2;
      }
    },
    hush() { beep = 0; sfx.sizzle(0); sfx.beep(false); },
    destroy() { off(); sfx.sizzle(0); sfx.beep(false); live.remove(); },
  };
}
