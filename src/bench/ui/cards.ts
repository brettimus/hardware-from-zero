import { el, svg } from './shell';

const SAFETY: [title: string, text: string, icon: string][] = [
  ['Wear glasses', 'Hot solder can spit. Hold each lead (the metal leg of a part) while you cut it, because the cut end flies off fast.',
    svg('<path d="M3 10h18"/><path d="M4 10v3a3.5 3.5 0 0 0 7 0v-1.5a1 1 0 0 1 2 0V13a3.5 3.5 0 0 0 7 0v-3"/><path d="M3 10l1-3M21 10l-1-3"/>')],
  ['Move the fumes away', 'The smoke comes from flux, the cleaner inside the wire. It can cause asthma. Keep your head out of the smoke. Use a fume extractor, or a fan near an open window that pulls the air away from your face.',
    svg('<path d="M8 20c-3-3 3-5 0-8s2-5 0-8"/><path d="M13 9h6.5a2 2 0 1 0-2-2M13 13h7M13 17h5a2 2 0 1 1-2 2"/>')],
  ['Use the stand', 'Put the iron in its stand each time you let go. If it falls, do not catch it.',
    svg('<path d="M3 20h14"/><path d="M6 20l3-7M13 20l-2.5-5"/><path d="M7.5 11.5l4 4 2-2-4-4z"/><path d="M11.5 11.5l7.5-7.5 1.5 1.5-7.5 7.5"/>')],
  ['Hot metal looks cold', 'The tip is near 350 °C. A joint and its lead stay hot after the solder sets. Hold small parts with a tool. Cool a burn under running water for 20 minutes.',
    svg('<path d="M4 20h16"/><path d="M6 16h12v4H6z"/><path d="M8 12.5c-1.5-1.5 1.5-3 0-4.5s1-2.5 0-4M12 12.5c-1.5-1.5 1.5-3 0-4.5s1-2.5 0-4M16 12.5c-1.5-1.5 1.5-3 0-4.5s1-2.5 0-4"/>')],
  ['Wash your hands', 'Solder and flux leave residue on your skin. Wash before you eat. This matters most with solder that contains lead.',
    svg('<path d="M12 3c2.3 2.8 3.5 4.5 3.5 6.2a3.5 3.5 0 0 1-7 0C8.5 7.5 9.7 5.8 12 3z"/><path d="M3 17l4-2.5h5a1.5 1.5 0 0 1 0 3H9M12.5 17.3L19 14.5a1.5 1.5 0 0 1 1.3 2.7L14 21H7l-1.5-1H3"/>')],
];

/** Show once before project 1. The caller remembers that it was shown: see setUiFlag('safetySeen') in settings.ts. */
export function createSafetyCard(root: HTMLElement, onDone: () => void) {
  const card = el('div', { class: 'sb-safety' },
    el('div', { class: 'sb-safety-head' },
      el('span', { html: svg('<path d="M12 3.5L22 20.5H2z"/><path d="M12 10v5M12 17.8v.1"/>') }),
      el('h2', {}, 'Before you use a real iron')),
    el('p', { class: 'sb-lede' }, 'Nothing here can burn you. Learn these five rules now, because a real bench can.'),
    el('ul', {}, ...SAFETY.map(([t, d, icon]) => el('li', {}, el('span', { class: 'sb-safety-icon', html: icon }), el('div', {}, el('h3', {}, t), el('p', {}, d))))),
    el('button', { type: 'button', class: 'btn main', onclick: () => onDone() }, 'Go to the bench'));
  root.append(card);
  return { destroy() { card.remove(); } };
}

const LIMITS: [string, string][] = [
  ['Parts that move', 'Here, the game holds each part in place for you. On a bench, a part falls out when you turn the board over. Bend its leads (its metal legs) a little, or hold the part with tape. For a chip part, put solder on one pad, hold the part with tweezers and melt that solder. Then solder the other end.'],
  ['Removing a part', 'Here, one button removes a soldered part. On a bench, you must first melt or remove the solder of all its joints.'],
  ['A steady hand', 'In the game, the iron stays where you put it. On a bench, you hold it still for some seconds while your other hand feeds the wire. This takes practice.'],
  ['Touch and smell', 'You cannot feel the tip rest on the pad or the wire go soft. You cannot smell flux that burns.'],
  ['Your own iron', 'Irons differ in power, tip shape and how exact the temperature is. Start near 350 °C with lead-free solder. Then watch how fast the solder melts.'],
  ['Exact times', 'The times and temperatures here are game values. They are set to feel right. They are not measured data.'],
];

export function createLimitsCard(root: HTMLElement, onDone: () => void) {
  const card = el('div', { class: 'sb-limits' },
    el('h2', {}, 'What this game cannot teach'),
    el('p', { class: 'sb-lede' }, 'The order of the steps to make a joint, the causes of bad joints, and the use of flux and braid are the same on a real bench. These things are different:'),
    el('dl', {}, ...LIMITS.flatMap(([t, d]) => [el('dt', {}, t), el('dd', {}, d)])),
    el('div', { class: 'sb-limits-next' }, el('h3', {}, 'Do this next'),
      el('p', {}, 'Solder a pin header and 30 joints on a cheap practice board before you start a kit. ',
        el('a', { href: '/learn/bench-and-safety' }, 'Read the chapter about your bench'), '.')),
    el('button', { type: 'button', class: 'btn main', onclick: () => onDone() }, 'Close'));
  root.append(card);
  return { destroy() { card.remove(); } };
}
