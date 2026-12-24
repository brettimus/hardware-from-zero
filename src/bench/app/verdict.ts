/**
 * The result card after each joint: grade, cause, repair, and one button. It stands above the prompt.
 * In the compact layout it is one line with the grade, and the Why button shows the cause and the repair.
 */
import type { JointReport, PadDef } from '../contract';
import { el, gameButton, ICON, setHidden, svg } from '../ui/shell';
import { jointName } from './words';

export interface Verdict {
  /** Joint of the card, or null when no card shows. */
  readonly joint: string | null;
  /** Returns the text for the live region, or '' when a more important card stays. */
  show(pad: PadDef, report: JointReport): string;
  hide(): void;
  /** Press the button of the card. Returns false when there is none. */
  act(): boolean;
  tick(dt: number): void;
  destroy(): void;
}

/** Time that the card stays, s. */
const STAY_S = 12;
/** A better result of another joint does not replace a bad one in this time, s. */
const KEEP_S = 1.5;
const GRADES = {
  good: { word: 'Good', icon: ICON.check },
  usable: { word: 'Usable', icon: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>') },
  rework: { word: 'Rework', icon: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v5M12 17.6v.1"/>') },
} as const;
const RANK = { good: 0, usable: 1, rework: 2 } as const;

/** Grade for this step: a joint whose only fault is the long lead is good for now. */
export function shownGrade(r: JointReport): { grade: JointReport['grade']; cause: string; fix: string } {
  if (r.defect !== 'untrimmed') return r;
  return { grade: 'good', cause: 'The solder joins the pad and the lead.', fix: '' };
}

export function createVerdict(
  root: HTMLElement, opts: { freeRetry: boolean; onRetry(joint: string): void; onDetails(joint: string): void; onHide(): void },
): Verdict {
  const icon = el('span', { class: 'sba-verdict-icon' });
  const word = el('strong');
  const name = el('span');
  const cause = el('p', { class: 'sba-verdict-reason' });
  const fix = el('p', { class: 'sba-verdict-fix' });
  let joint: string | null = null;
  let grade: JointReport['grade'] = 'good';
  let age = 0;
  const press = () => {
    if (!joint) return;
    const id = joint;
    hide();
    if (opts.freeRetry) opts.onRetry(id); else opts.onDetails(id);
  };
  const button = gameButton({ class: 'btn sba-verdict-btn', 'aria-keyshortcuts': 'R' }, press, opts.freeRetry ? 'Try again' : 'Details');
  const why = gameButton({ class: 'btn sba-why', 'aria-expanded': 'false' }, () => setOpen(!card.hasAttribute('data-open')));
  function setOpen(open: boolean): void {
    card.toggleAttribute('data-open', open);
    why.setAttribute('aria-expanded', String(open));
    why.textContent = open ? 'Less' : 'Why';
    why.setAttribute('aria-label', open ? 'Hide the reason for this result' : 'Why: show the reason for this result');
  }
  // The live region of the game says the result, so the card itself is not one.
  const card = el('section', { class: 'sb-card sba-verdict', 'aria-label': 'Result of the last joint', hidden: true },
    icon, el('div', { class: 'sba-verdict-text' }, el('p', { class: 'sba-verdict-head' }, word, ' ', name), cause, fix), why, button);
  setOpen(false);
  root.prepend(card);

  function hide(): void {
    if (!joint) return;
    joint = null;
    setHidden(card, true);
    opts.onHide();
  }
  return {
    get joint() { return joint; },
    show(pad, report) {
      const r = shownGrade(report);
      if (joint && joint !== pad.id && age < KEEP_S && RANK[r.grade] < RANK[grade]) return '';
      joint = pad.id;
      grade = r.grade;
      age = 0;
      setOpen(false);
      icon.innerHTML = GRADES[r.grade].icon;
      word.textContent = `${GRADES[r.grade].word}.`;
      name.textContent = jointName(pad);
      // The number and its unit stay on one line.
      cause.textContent = r.cause.replaceAll(' °C', '\u00a0°C');
      fix.textContent = r.fix.replaceAll(' °C', '\u00a0°C');
      setHidden(fix, !r.fix);
      setHidden(button, r.grade === 'good');
      card.dataset.grade = r.grade;
      setHidden(card, false);
      return `${jointName(pad)}. ${GRADES[r.grade].word}. ${r.grade === 'good' ? '' : `${r.cause} ${r.fix}`}`.trim();
    },
    hide,
    act() { if (!joint || button.hidden) return false; press(); return true; },
    tick(dt) {
      if (!joint) return;
      // Reading with the pointer or the focus on the card does not run out of time.
      if (card.matches(':hover') || card.contains(document.activeElement)) return;
      age += dt;
      if (age > STAY_S) hide();
    },
    destroy() { card.remove(); },
  };
}
