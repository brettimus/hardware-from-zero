/** Sounds, smoke puffs and spoken messages for the events of a session. */
import type { GameEvent, ISession, PadDef } from '../contract';
import type { Sfx } from '../audio/sfx';
import { announce, el } from '../ui/shell';
import { burning, type BenchScene } from './scene';

export interface Feedback {
  /** True: events make no sound and no message. For the test robots. */
  quiet: boolean;
  /** Drive the continuous sounds. Call it on each step of the loop. */
  tick(dt: number): void;
  /** Stop the continuous sounds. */
  hush(): void;
  destroy(): void;
}

const BEEP_S = 0.7;

export function createFeedback(root: HTMLElement, session: ISession, scene: BenchScene, sfx: Sfx, notify: (text: string) => void): Feedback {
  // The HUD has its own live region. Joint grades have a second one, so that the coach text does not replace them.
  const live = el('div', { class: 'sb-hush', 'aria-live': 'polite' });
  root.append(live);
  const pads = new Map<string, PadDef>(session.view().project.board.pads.map((p) => [p.id, p]));
  const name = (id: string) => { const p = pads.get(id); return p ? `${p.slot} pad ${p.index}` : id; };
  let quiet = false;
  let beep = 0;
  let queue: string[] = [];
  let wait = 0;
  const say = (text: string) => { queue.push(text); if (queue.length > 3) queue = queue.slice(-3); };

  function onEvent(e: GameEvent): void {
    if (quiet) return;
    const world = session.view().world;
    switch (e.type) {
      case 'contact': sfx.contact(); if (e.joint) say(`The iron rests on ${name(e.joint)}.`); break;
      case 'flow': sfx.flow(); break;
      case 'freeze': {
        sfx.tink();
        const r = world?.report(e.joint);
        if (!r) break;
        const long = r.defect === 'untrimmed';
        const grade = long ? 'good' : r.grade === 'rework' ? 'needs rework' : r.grade;
        say(`${name(e.joint)} is solid. Grade: ${grade}. ${long ? 'Its lead is still long.' : r.grade === 'good' ? '' : `${r.cause} ${r.fix}`}`.trim());
        break;
      }
      case 'snip': sfx.snip(); scene.tools.snip(); break;
      case 'wipe': sfx.scrape(); say('The tip is wiped.'); break;
      case 'tin': sfx.flow(); say('The tip is tinned.'); break;
      case 'flux': sfx.click(); scene.tools.dab?.(); say(`Flux is on ${name(e.joint)}.`); break;
      case 'braid': if (e.joint) { sfx.click(); say(`Braid is on ${name(e.joint)}.`); } break;
      case 'wicked': say(`The braid removed solder from ${name(e.joint)}.`); break;
      case 'bridge': say(`Solder joins ${name(e.a)} and ${name(e.b)}. This is a bridge.`); break;
      case 'bridge-cleared': say(`The bridge between ${name(e.a)} and ${name(e.b)} is gone.`); break;
      case 'pad-lifted': sfx.pop(); say(`Too much heat lifted the pad of ${name(e.joint)}.`); break;
      case 'part-damaged': sfx.pop(); scene.fx.puff(scene.partAt(e.ref)); say(`Heat damaged ${e.ref}.`); break;
      case 'placed': case 'unplaced': case 'bought': sfx.click(); break;
      case 'flipped': sfx.click(); say(`The ${e.side === 'top' ? 'top' : 'bottom'} side of the board is up.`); break;
      case 'probe': sfx.click(); if (e.reading.beep) beep = BEEP_S; break;
      case 'power': {
        sfx.power(e.on);
        const smoke = e.result?.outputs.filter((o) => o.kind === 'smoke' || (o.kind === 'led' && o.burnt)) ?? [];
        for (const o of smoke) scene.fx.puff(scene.partAt(o.ref));
        if (smoke.length) sfx.pop();
        break;
      }
      case 'refused': notify(e.reason); break;
    }
  }
  const off = session.on(onEvent);

  return {
    get quiet() { return quiet; },
    set quiet(v) { quiet = v; },
    tick(dt) {
      const world = session.view().world;
      const { feed } = world ?? {};
      const burn = world ? burning(world) : null;
      sfx.sizzle(Math.max(burn?.level ?? 0, feed?.active && feed.melting ? 0.7 : 0));
      if (beep > 0) beep -= dt;
      sfx.beep(beep > 0);
      wait -= dt;
      if (queue.length && wait <= 0) { announce(live, queue.shift()!); wait = 1.2; }
    },
    hush() { beep = 0; sfx.sizzle(0); sfx.beep(false); },
    destroy() { off(); sfx.sizzle(0); sfx.beep(false); live.remove(); },
  };
}
