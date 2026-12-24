/** Test panel: first the meter, then the power supply. */
import type { MeterReading, OutputState, SessionView, TestResult } from '../contract';
import { h, s } from '../../widgets/lib.js';
import { type Dispatch, type Panel, icon, liveLine, padLabel, reveal, section, slotOrder, steady } from './brief';
import { nextStep, pairName, supplyCheck, supplyPair, waitingInput, type Place, type Step } from './next';
import { endsProject, namePanel, openSheet } from './shell';

export function ohmsText(r: MeterReading): string {
  if (!Number.isFinite(r.ohms)) return 'No connection';
  if (r.ohms >= 1e6) return `${(r.ohms / 1e6).toFixed(1)} MΩ`;
  if (r.ohms >= 1e3) return `${(r.ohms / 1e3).toFixed(1)} kΩ`;
  return `${r.ohms < 100 ? r.ohms.toFixed(1) : Math.round(r.ohms)} Ω`;
}

export function outputText(o: OutputState): { name: string; text: string; ok: boolean } {
  switch (o.kind) {
    case 'led': {
      const name = `LED ${o.ref}`;
      if (o.burnt) return { name, text: 'burnt out', ok: false };
      if (!o.on) return { name, text: 'dark', ok: false };
      if (o.blinkHz && o.blinkHz > 25) return { name, text: `looks steady, but blinks at about ${Math.round(o.blinkHz)} Hz`, ok: true };
      if (o.blinkHz) return { name, text: `blinking, about ${o.blinkHz.toFixed(o.blinkHz < 0.1 ? 2 : 1)} Hz (blinks per second)`, ok: true };
      return { name, text: o.brightness < 0.05 ? 'too dim to see' : o.brightness < 0.35 ? 'on, but dim' : 'on', ok: o.brightness >= 0.05 };
    }
    case 'motor': return { name: `Motor ${o.ref}`, text: o.on ? 'turning' : 'not turning', ok: o.on };
    case 'smoke': return { name: o.ref, text: 'smoke. Switch the power off', ok: false };
    case 'radio': return { name: `Radio ${o.ref}`, text: o.advertising ? 'sends its name' : 'no signal', ok: o.advertising };
    case 'wave': return { name: `Pulse sensor ${o.ref}`, text: o.ok ? (o.bpm ? `about ${Math.round(o.bpm)} beats per minute` : 'pulse found') : 'no pulse signal', ok: o.ok };
    // The board has no battery in the test, so this current is a setting and not a measurement.
    case 'text': return { name: /^charge current$/i.test(o.label) ? 'Charge current setting' : o.label, text: o.value, ok: o.ok };
  }
}

/**
 * True when the results are the stages of a first power-on: the supply rail first, and then the parts that it feeds.
 * Other boards give independent results, for example the fan with the switch at ON and at OFF.
 */
const isStaged = (outs: OutputState[]) => outs.some((o) => o.kind === 'text' && /\brail\b/i.test(o.label));
const isStage = (o: OutputState) => o.kind === 'text' || o.kind === 'radio' || o.kind === 'wave';

/** The lamps of a continuity tester, one for each pin: 'Test lamp 1 (3V3)'. */
const LAMP = /^Test lamp (\d+) \((.+)\)$/;
const isLamp = (o: OutputState): boolean => o.kind === 'text' && LAMP.test(o.label);
function lampRow(outs: OutputState[]): HTMLElement | null {
  const lamps = outs.flatMap((o) => { const m = o.kind === 'text' ? LAMP.exec(o.label) : null; return m ? [{ n: m[1], pin: m[2], on: outputText(o).ok }] : []; });
  return lamps.length ? h('ul', { class: 'sbp-lamps', 'data-lamps': true, 'aria-label': 'Test lamps' }, lamps.map((l) => h('li', { class: l.on ? 'sbp-lamp sbp-on' : 'sbp-lamp' },
    h('i', { 'aria-hidden': 'true' }), h('span', {}, h('span', { class: 'sbp-sr' }, `Lamp ${l.n}, `), l.pin), h('b', {}, l.on ? 'on' : 'dark')))) : null;
}

/** A drawing of an optical pulse signal: a steep rise, a peak, a small second peak, a slow fall. Flat when there is no signal. */
function waveform(o: Extract<OutputState, { kind: 'wave' }>): SVGSVGElement {
  const W = 340;
  const beats = 5;
  let d = o.ok ? 'M0 52' : 'M0 34';
  if (o.ok) {
    const w = W / beats;
    for (let i = 0; i < beats; i++) {
      const x = i * w;
      d += `C${x + w * 0.1} 60 ${x + w * 0.14} 8 ${x + w * 0.24} 8S${x + w * 0.4} 32 ${x + w * 0.48} 31S${x + w * 0.58} 26 ${x + w * 0.64} 30S${x + w * 0.9} 50 ${x + w} 52`;
    }
  } else d += `H${W}`;
  return s('svg', { viewBox: `0 0 ${W} 62`, class: 'sbp-wave', role: 'img', 'aria-label': o.ok ? 'Drawing of a regular pulse signal' : 'Drawing of a flat signal' },
    s('path', { d })) as SVGSVGElement;
}

/** A small current needs its decimals, or it reads as zero. */
const amps = (ma: number) => (ma <= 0 ? '0' : ma < 1 ? ma.toFixed(2) : ma < 10 ? ma.toFixed(1) : String(Math.round(ma)));

export function createTestPanel(root: HTMLElement, dispatch: Dispatch): Panel {
  namePanel(root, 'Test the board');
  const meterEl: HTMLElement = h('section', { class: 'sbp-step' });
  const readingEl: HTMLElement = h('div', { class: 'sbp-reading', 'aria-live': 'polite' });
  const checkEl: HTMLElement = h('div', { class: 'sbp-block' });
  const powerEl: HTMLElement = h('section', { class: 'sbp-step' });
  const resultEl: HTMLElement = h('div', { class: 'sbp-block' });
  const foot: HTMLElement = h('div', { class: 'sbp-foot' });
  const live = liveLine('sbp-sr');
  const el: HTMLElement = h('div', { class: 'sbp' }, h('h2', { class: 'sbp-title' }, 'Test the board'), meterEl, powerEl, foot, live.node);
  root.append(el);
  const drawMeter = section(meterEl);
  const drawReading = section(readingEl);
  const drawCheck = section(checkEl);
  const drawPower = section(powerEl);
  const inputsEl: HTMLElement = h('div', { class: 'sbp-block' });
  const drawInputs = section(inputsEl);
  const batteryEl: HTMLElement = h('div', { class: 'sbp-block', 'aria-live': 'polite' });
  const drawBattery = section(batteryEl);
  const missingEl: HTMLElement = h('div', { class: 'sbp-block', 'aria-live': 'polite' });
  const drawMissing = section(missingEl);
  const drawResult = section(resultEl);
  const drawFoot = section(foot);

  const sel: Record<'a' | 'b', HTMLSelectElement | null> = { a: null, b: null };
  const seen: Record<'a' | 'b', string | null> = { a: null, b: null };
  /** Hint level that the player asked for. One press always reveals one new line. */
  let wanted = 0;
  let shownOutcome = '';
  let shownRest = '';
  /** Hints that the player opened. The session keeps them while the power is off. */
  let hints = 0;
  /** The player pressed the button for the check. The reading then scrolls into view. */
  let asked = false;
  let places = new Map<string, Place>();

  function picker(which: 'a' | 'b', label: string, view: SessionView, groups: { name: string; items: Place[] }[]): HTMLElement {
    const node = h('select', { 'data-f': `probe-${which}` },
      h('option', { value: '' }, 'Choose a place'),
      groups.map((g) => h('optgroup', { label: g.name }, g.items.map((p) => h('option', { value: p.id }, p.label))))) as HTMLSelectElement;
    node.value = view.meter[which] ?? '';
    if (node.selectedIndex < 0) node.value = '';
    seen[which] = view.meter[which];
    node.addEventListener('change', syncButton);
    sel[which] = node;
    return h('label', { class: 'sbp-field' }, label, node);
  }
  function syncButton(): void {
    const b = meterEl.querySelector<HTMLButtonElement>('[data-f="measure"]');
    const off = !sel.a?.value || !sel.b?.value || sel.a.value === sel.b.value;
    if (b && b.disabled !== off) b.disabled = off;
  }

  function buildMeter(view: SessionView): Node[] {
    const board = view.project.board;
    const groups = [
      { name: 'Test points', items: board.probes.map((p) => ({ id: p.id, label: p.label, net: p.net })) },
      ...slotOrder(view).filter((x) => x.pads.length).map((slot) => ({
        name: slot.ref,
        items: board.pads.filter((p) => p.slot === slot.ref).sort((a, b) => a.index - b.index).map((p) => ({ id: p.id, label: padLabel(p), net: p.net })),
      })),
    ].filter((g) => g.items.length);
    const all = groups.flatMap((g) => g.items);
    places = new Map(all.map((p) => [p.id, p]));
    return [
      h('h3', {}, 'Step 1: meter, power off'),
      h('p', { class: 'sbp-soft' }, 'The meter beeps when two places are connected.'),
      checkEl,
      h('details', { class: 'sbp-more', open: !supplyPair(view.project) },
        h('summary', {}, 'Measure other places'),
        h('div', { class: 'sbp-step-in' },
          h('div', { class: 'sbp-fields' }, picker('a', 'Red probe', view, groups), picker('b', 'Black probe', view, groups)),
          h('button', {
            type: 'button', class: 'btn', 'data-f': 'measure', disabled: true,
            onclick: () => { if (sel.a?.value && sel.b?.value) dispatch({ type: 'probe', a: sel.a.value, b: sel.b.value }); },
          }, 'Measure'))),
    ];
  }

  /** A key pressed a button whose work is done. The focus goes to the main button, so that a second Enter does not repeat it. */
  let moveOn = false;
  const byKey = (e: MouseEvent) => { moveOn = e.detail === 0; };

  const toPlace = (main = false) => h('button', { type: 'button', class: main ? 'btn main' : 'btn', 'data-f': 'parts', onclick: () => dispatch({ type: 'phase', phase: 'place' }) }, 'Change or turn a part');

  /** The stages in the taught order, and the first one that fails (-1 when none fails). Null for a board without stages. */
  function stagesOf(outs: OutputState[]): { stages: OutputState[]; rest: OutputState[]; fault: number } | null {
    if (!isStaged(outs)) return null;
    const stages = outs.filter(isStage);
    return { stages, rest: outs.filter((o) => !isStage(o)), fault: stages.findIndex((o) => !outputText(o).ok) };
  }
  /** What the board does. A staged board shows a numbered list. The player repairs the first fault before the later stages count. */
  function outputs(outs: OutputState[], on: boolean, waits: boolean): Node[] {
    const line = (o: OutputState, word: string | null) => {
      const t = outputText(o);
      if (o.kind === 'smoke' && !on) t.text = 'smoke';
      return h('li', {}, h('p', {}, icon(o.kind === 'radio' && t.ok ? 'radio' : t.ok ? 'good' : waits ? 'dot' : 'rework'), h('span', {}, h('b', {}, t.name), `: ${t.text}`, word ? h('b', { class: 'sbp-pass' }, word) : null)),
        o.kind === 'wave' ? waveform(o) : null,
        o.kind === 'radio' && o.advertising ? h('p', { class: 'sbp-adv' }, `Name on air: ${o.name ?? 'no name'}`) : null);
    };
    const staged = stagesOf(outs);
    if (!staged) return [h('ul', { class: 'sbp-outs' }, outs.map((o) => line(o, null)))];
    const { stages, rest, fault } = staged;
    return [
      h('p', { class: 'sbp-soft' }, fault < 0 ? 'Read the stages in this order.' : 'Read the stages in this order. Repair the first one that fails, and then test again.'),
      h('ol', { class: 'sbp-outs sbp-stages' }, stages.map((o, i) => (fault >= 0 && i > fault
        ? h('li', { class: 'sbp-soft' }, h('p', {}, icon('none'), h('span', {}, `${outputText(o).name}: not checked yet. Repair stage ${fault + 1} first.`)))
        : line(o, i === fault ? 'Fail' : 'Pass')))),
      rest.length ? h('ul', { class: 'sbp-outs' }, rest.map((o) => line(o, null))) : null,
    ].filter((n): n is HTMLElement => !!n);
  }

  /** The same list for a screen reader. */
  function spoken(outs: OutputState[]): string[] {
    const staged = stagesOf(outs), late = staged && staged.fault >= 0 ? staged.stages.slice(staged.fault + 1) : [];
    return [...outs.filter((o) => !late.includes(o)).map((o) => { const t = outputText(o); return `${t.name}: ${t.text}.`; }),
      ...(late.length ? [`The later stages are not checked yet. Repair stage ${staged!.fault + 1} first.`] : [])];
  }

  function results(view: SessionView, r: TestResult, main: Step | null): (Node | null)[] {
    const on = view.power.on;
    const level = hints, others = r.outputs.filter((o) => !isLamp(o));
    const leads = (phase: string) => !!main?.ready && main.action.type === 'phase' && main.action.phase === phase;
    const waiting = waitingInput(view);
    return [
      on ? null : h('p', { class: 'sbp-soft' }, h('b', {}, 'Last test, power is now off')),
      lampRow(r.outputs),
      r.works && !waiting ? h('p', { class: 'sbp-verdict sbp-good', 'data-verdict': true, tabindex: -1 }, r.summary) : null,
      waiting ? h('p', { class: 'sbp-verdict', 'data-verdict': true, tabindex: -1 },
        view.inputs?.[waiting.ref] ? `Switch the power on to test the board with ${waiting.ref} at ${waiting.states[1]}.`
          : r.summary || `${waiting.ref} is ${waiting.states[0]}. Slide ${waiting.ref} to ${waiting.states[1]} to test the board.`) : null,
      r.symptoms.length
        ? h('div', { class: 'sbp-verdict sbp-rework', 'data-verdict': true, tabindex: -1, role: 'group', 'aria-label': 'Symptom' }, r.symptoms.map((q) => h('div', { class: 'sbp-symptom' },
          h('p', { class: 'sbp-grade' }, q.text),
          level >= 2 ? h('p', {}, h('b', {}, 'Where to look: '), q.area) : null,
          level >= 3 ? h('p', {}, h('b', {}, 'Cause: '), q.cause) : null)))
        : null,
      r.symptoms.length
        ? h('div', { class: 'sbp-btns' },
          level < 3
            ? h('button', { type: 'button', class: 'btn', 'data-f': 'hint', onclick: () => { wanted = level < 2 ? 2 : 3; dispatch({ type: 'hint' }); } },
              level < 2 ? 'Hint: where to look' : 'Hint: show the cause')
            : null,
          toPlace(leads('place')),
          h('button', { type: 'button', class: leads('solder') ? 'btn main' : 'btn', 'data-f': 'solder', onclick: () => dispatch({ type: 'phase', phase: 'solder' }) }, 'Back to soldering'))
        : null,
      ...(others.length ? [h('h4', {}, on ? 'What the board does' : 'What the board did'), ...outputs(others, on, !!waiting)] : []),
      r.works || waiting ? null : h('p', { class: 'sbp-soft' }, 'The board does not work yet. You can repair it, or finish with fewer stars.'),
    ];
  }

  function update(view: SessionView): void {
    drawMeter(view.project.id, () => buildMeter(view));
    // The 3D view can also move the probes.
    for (const k of ['a', 'b'] as const) {
      if (view.meter[k] !== seen[k]) {
        seen[k] = view.meter[k];
        if (sel[k] && view.meter[k] && places.has(view.meter[k]!)) sel[k]!.value = view.meter[k]!;
      }
    }
    syncButton();

    const { a, b, reading } = view.meter;
    const pair = supplyPair(view.project), check = supplyCheck(view);
    const { main } = nextStep(view, 'test');
    const { on } = view.power;
    // After a test the check is done. A repaired board has no result, and then the check counts again.
    const measureNow = main?.action.type === 'probe';
    drawReading(JSON.stringify([a, b, reading, reading ? String(reading.ohms) : '']), () => (reading ? [
      h('p', { class: 'sbp-big' }, ohmsText(reading), h('span', { class: reading.beep ? 'sbp-beep sbp-on' : 'sbp-beep' }, reading.beep ? 'Beep' : 'No beep')),
      h('p', { class: 'sbp-soft' }, `${places.get(a ?? '')?.label ?? a ?? '?'} to ${places.get(b ?? '')?.label ?? b ?? '?'}`),
      h('p', {}, reading.note),
    ] : []));
    drawCheck(JSON.stringify([view.project.id, check, measureNow, on, !!reading]), () => (pair ? [
      h('div', { class: `sbp-check${check === 'short' ? ' sbp-short' : ''}` },
        icon(check === 'short' ? 'rework' : check ? 'good' : 'flag'),
        h('p', {}, h('b', {}, `${pairName(pair)} must not keep beeping.`)),
        // The button and its result stand above the explanation, so that a phone shows them without a scroll.
        h('button', {
          type: 'button', class: measureNow ? 'btn main' : 'btn', 'data-f': 'pair', disabled: on,
          onclick: (e: MouseEvent) => { asked = true; byKey(e); dispatch({ type: 'probe', a: pair.supply.id, b: pair.ground.id }); },
        }, `Measure ${pairName(pair)}`),
        readingEl,
        h('p', { class: 'sbp-why' }, check === 'short' ? 'It beeps now. This is a short circuit. Find the bridge before you use power.'
          : check ? 'You did this check.' : 'A beep that continues means a short circuit. On a real board, one short beep can be a capacitor that charges.')),
    ] : [readingEl]));
    if (asked && reading) { asked = false; reveal(readingEl); }

    // A chip that goes into a socket comes last. The session does not switch the power on without it, and its prompt says why.
    const missing = slotOrder(view).filter((x) => !view.placed[x.ref]);
    const why = !missing.length ? '' : missing.some((x) => view.prompt.includes(x.ref)) ? view.prompt
      : `${missing.map((x) => x.ref).join(', ')}: this place is empty. Push the part into its socket before you switch the power on.`;
    drawMissing(why, () => (why ? [h('div', { class: 'sbp-row sbp-missing' }, h('p', {}, why))] : []));

    const result = view.power.result ?? view.power.last ?? null;
    if (!on) wanted = 0;
    hints = view.power.hintLevel;
    const limited = on && !!result?.supply.limited;
    const volts = on && result ? result.supply.volts : 0;
    const ma = on && result ? result.supply.ma : 0;
    drawPower(JSON.stringify([view.project.id, on, volts, ma, limited, !!result, !!waitingInput(view), !!view.power.battery]), () => [
      h('h3', {}, 'Step 2: power'),
      h('p', { class: 'sbp-soft' }, view.power.battery ? 'Supply: off. Battery: connected.' : `${view.project.supply.label.replace(/\.$/, '')}. The supply gives at most ${view.project.supply.limitMa} mA.`),
      missingEl,
      h('div', { class: 'sbp-supply' },
        h('dl', {},
          h('div', {}, h('dt', {}, 'Voltage'), h('dd', {}, volts.toFixed(2), h('small', {}, ' V'))),
          h('div', {}, h('dt', {}, 'Current'), h('dd', {}, amps(ma), h('small', {}, ' mA')))),
        limited && volts < view.project.supply.volts - 0.05 ? h('p', { class: 'sbp-soft' }, 'The supply lowered its voltage to keep the current at the limit.') : null,
        h('p', { class: limited ? 'sbp-flag sbp-on' : 'sbp-flag' }, icon(limited ? 'flag' : 'none'), limited ? 'Current limit reached' : on ? 'Below the current limit' : view.power.battery ? 'The supply is off' : 'Power is off')),
      on && !waitingInput(view) ? h('p', { class: 'sbp-soft' }, 'A tap shakes the board. A weak joint can fail when you do this.')
        : result || on ? null : h('p', { class: 'sbp-soft' }, 'Switch the power on once before you finish.'),
      inputsEl,
      batteryEl,
      resultEl,
    ]);
    drawInputs(JSON.stringify([view.project.id, view.inputs]), () => (view.project.inputs ?? []).map((i) => {
      const at = view.inputs?.[i.ref] ?? 0;
      return h('div', { class: 'sbp-input', role: 'group', 'aria-label': i.label },
        h('p', {}, h('b', {}, i.ref), i.label === i.ref ? '' : ` ${i.label}`),
        h('div', { class: 'sbp-toggle' }, i.states.map((word, v) => h('button', {
          type: 'button', 'data-f': `input:${i.ref}:${v}`, 'aria-pressed': String(at === v), onclick: () => dispatch({ type: 'input', ref: i.ref, value: v as 0 | 1 }),
        }, `${i.ref}: ${word}`))));
    }));
    const { battery } = view.project;
    drawBattery(JSON.stringify([!!view.power.battery]), () => (battery && view.power.battery
      ? [h('p', { class: 'sbp-verdict sbp-good', 'data-verdict': true, tabindex: -1 }, battery.text)] : []));
    drawResult(JSON.stringify([on, result, hints, view.inputs, !!view.power.battery, !!waitingInput(view), main]), () => (result ? results(view, result, main) : []));
    // The result is below the supply. Show it, and let the keyboard go on from there.
    const outcome = on && result ? JSON.stringify([result.works, result.symptoms.map((q) => q.text)]) : '';
    if (outcome !== shownOutcome) {
      shownOutcome = outcome;
      const verdict = resultEl.querySelector<HTMLElement>('[data-verdict]');
      const lamps = resultEl.querySelector<HTMLElement>('[data-lamps]');
      if (outcome && verdict) {
        openSheet(el);
        if (el.contains(document.activeElement)) verdict.focus({ preventScroll: true });
        const next = verdict.nextElementSibling;
        if (next instanceof HTMLElement && next.matches('.sbp-btns')) reveal(next);
        reveal(verdict);
        if (lamps) reveal(lamps);
      }
    }
    // After power-off, the symptom with its buttons, or the text about the battery, stays in view.
    const rest = on ? '' : view.power.battery ? 'battery' : result?.symptoms.length ? 'repair' : '';
    if (rest !== shownRest) {
      shownRest = rest;
      const block = (rest === 'battery' ? batteryEl : resultEl).querySelector<HTMLElement>('[data-verdict]');
      const next = block?.nextElementSibling;
      if (rest && next instanceof HTMLElement && next.matches('.sbp-btns')) reveal(next);
      if (rest && block) reveal(block);
    }
    if (result) {
      live.set([on ? 'Power is on.' : 'Power is off.', ...(on ? spoken(result.outputs) : []),
        ...(on && limited ? ['The supply is in current limit.'] : []), ...(on ? result.symptoms.map((q) => q.text) : [])].join(' '));
    } else live.set('');

    // The blue button is the action that the prompt asks for. Some of these actions have their button higher up.
    const is = (type: string) => main?.action.type === type;
    const cls = (type: string) => (is(type) ? 'btn main' : 'btn');
    drawFoot(JSON.stringify([on, !!view.power.battery, !!result, !!why, !!result?.symptoms.length, main]), () => [
      is('battery') || is('input') || (is('phase') && !result?.symptoms.length)
        ? h('button', { type: 'button', 'data-f': 'main', class: 'btn main', onclick: () => dispatch(main!.action) }, main!.label) : null,
      h('button', { type: 'button', 'data-f': 'power', class: cls('power'), disabled: !!view.power.battery, onclick: (e: MouseEvent) => { if (on) byKey(e); dispatch({ type: 'power', on: !on }); } }, on ? 'Power off' : 'Power on'),
      on ? h('button', { type: 'button', 'data-f': 'tap', class: 'btn', onclick: () => dispatch({ type: 'tap' }) }, 'Tap the board') : null,
      h('button', { type: 'button', 'data-f': 'finish', class: cls('finish'), disabled: !result, onclick: () => dispatch({ type: 'finish' }) }, 'Finish'),
    ]);

    if (moveOn) {
      const next = el.querySelector<HTMLElement>('.btn.main:not(:disabled)');
      (next && !endsProject(next) ? next : el.closest<HTMLElement>('.sb-panel'))?.focus({ preventScroll: true });
    }
    moveOn = false;

    // Hint level 1 only repeats the symptom, which is already on screen. Go on to the level with a new line.
    if (wanted && view.power.hintLevel < wanted) { wanted = 0; dispatch({ type: 'hint' }); } else wanted = 0;
  }

  return steady(el, update);
}
