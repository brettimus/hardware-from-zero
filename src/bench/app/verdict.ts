/**
 * The result card after each joint: grade, one line for the cause, one line for the repair, and the next actions.
 * It stands above the prompt. In the compact layout the card of a good joint is one line, and its Why button shows the cause.
 */
import type { JointReport, PadDef } from '../contract';
import { el, gameButton, ICON, setHidden, svg } from '../ui/shell';
import { fixText, jointName, shortText } from './words';

export interface Verdict {
  /** Joint of the card, or null when no card shows. */
  readonly joint: string | null;
  /** Grade of the card. */
  readonly grade: JointReport['grade'];
  /** The card on the page. */
  readonly card: HTMLElement;
  /** Returns the text for the live region, or '' when a more important card stays. `stay`: the card has no time limit. The card of a joint that is not good never has one. */
  show(pad: PadDef, report: JointReport, o?: { stay?: boolean }): string;
  /** What the player can do now. Call it when the view changes. */
  update(o: { /** The lead of the joint of the card is long, and cutters are on the bench. */ long: boolean; /** Another joint has no solder. */ next: boolean;
    /** The action that the prompt asks for, when the session names it. Its button is blue. */ main?: string | null }): void;
  hide(): void;
  /** Press the first button of a card that asks for work. Returns false when there is none. */
  act(): boolean;
  tick(dt: number): void;
  destroy(): void;
}

export interface VerdictActions {
  freeRetry: boolean;
  onRetry(joint: string): void;
  onDetails(joint: string): void;
  onCut(joint: string): void;
  onNext(): void;
  /** The card went away. `timeUp`: nobody pressed a button and no new contact started. */
  onHide(timeUp: boolean): void;
}

/** Time that the card of a good joint stays, s. The card of another joint stays until the player acts. */
const STAY_GOOD_S = 7;
/** A better result of another joint does not replace a bad one in this time, s. */
const KEEP_S = 1.5;
/** Most characters for the cause. One line on a desktop. The repair can be longer, see fixText(). */
const LINE = 76;
/** The card has this button, so the sentence about it is not necessary. */
const RETRY = /^Press "Try again" on this joint\.\s*(Then (\w))?/;
const afterRetry = (t: string) => t.replace(RETRY, (_all, _then, first?: string) => first?.toUpperCase() ?? '');
const GRADES = {
  good: { word: 'Good', icon: ICON.check },
  usable: { word: 'Usable', icon: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>') },
  rework: { word: 'Rework', icon: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v5M12 17.6v.1"/>') },
} as const;
/** After a tap, a touch screen keeps the hover state on the button. */
const canHover = matchMedia('(hover: hover)');
const RANK = { good: 0, usable: 1, rework: 2 } as const;

/** The report without the long lead, which has its own line on the card. */
export function shownGrade(r: JointReport): { grade: JointReport['grade']; cause: string; fix: string } {
  const only = r.defects.length > 0 && r.defects.every((d) => d === 'untrimmed');
  if (!only) return r;
  return { grade: 'good', cause: 'The solder joins the pad and the lead.', fix: '' };
}

export function createVerdict(root: HTMLElement, opts: VerdictActions): Verdict {
  const icon = el('span', { class: 'sba-verdict-icon' });
  const word = el('strong');
  const name = el('span');
  const cause = el('p', { class: 'sba-verdict-reason' });
  const fix = el('p', { class: 'sba-verdict-fix' });
  const lead = el('p', { class: 'sba-verdict-lead', hidden: true }, 'The lead is still long.', el('span', { class: 'sba-verdict-more' }, ' Cut it when the solder is solid.'));
  let joint: string | null = null;
  let grade: JointReport['grade'] = 'good';
  let age = 0;
  let stays = false;
  /** Close the card and do something with its joint. */
  const press = (run: (id: string) => void) => () => {
    if (!joint) return;
    const id = joint;
    hide();
    run(id);
  };
  const retryNow = press(opts.onRetry), detailsNow = press(opts.onDetails);
  const retry = gameButton({ class: 'btn sba-verdict-btn' }, retryNow, 'Try again');
  const details = gameButton({ class: 'btn sba-verdict-btn sba-details' }, detailsNow, 'Details');
  // R is the key of the first button for a joint that needs work.
  (opts.freeRetry ? retry : details).setAttribute('aria-keyshortcuts', 'R');
  // The card stays, so that the player sees the line go away.
  const cut = gameButton({ class: 'btn sba-verdict-btn', 'aria-label': 'Cut this lead' }, () => { if (joint) { age = 0; opts.onCut(joint); } }, 'Cut');
  const next = gameButton({ class: 'btn sba-verdict-btn', 'aria-keyshortcuts': 'N' }, press(() => opts.onNext()), 'Next joint');
  const why = gameButton({ class: 'btn sba-why', 'aria-expanded': 'false' }, () => setOpen(!card.hasAttribute('data-open')));
  function setOpen(open: boolean): void {
    card.toggleAttribute('data-open', open);
    why.setAttribute('aria-expanded', String(open));
    why.textContent = open ? 'Less' : 'Why';
    why.setAttribute('aria-label', open ? 'Hide the reason for this result' : 'Why: show the reason for this result');
  }
  // The live region of the game says the result, so the card itself is not one.
  const card = el('section', { class: 'sb-card sba-verdict', 'aria-label': 'Result of the last joint', hidden: true },
    icon, el('div', { class: 'sba-verdict-text' }, el('p', { class: 'sba-verdict-head' }, word, ' ', name), cause, fix, lead),
    el('div', { class: 'sba-verdict-acts' }, why, retry, cut, details, next));
  setOpen(false);
  root.prepend(card);

  function hide(timeUp = false): void {
    if (!joint) return;
    joint = null;
    setHidden(card, true);
    opts.onHide(timeUp);
  }
  // The number and its unit stay on one line.
  const units = (t: string) => t.replaceAll(' °C', '\u00a0°C');
  return {
    get joint() { return joint; },
    get grade() { return grade; },
    card,
    show(pad, report, o = {}) {
      const r = shownGrade(report);
      if (joint && joint !== pad.id && age < KEEP_S && RANK[r.grade] < RANK[grade]) return '';
      joint = pad.id;
      grade = r.grade;
      age = 0;
      stays = !!o.stay || r.grade !== 'good';
      // The reason of a joint that needs work shows at once, also in a small window.
      setOpen(r.grade !== 'good');
      icon.innerHTML = GRADES[r.grade].icon;
      word.textContent = `${GRADES[r.grade].word}.`;
      name.textContent = jointName(pad);
      const short = { cause: shortText(r.cause, LINE), fix: fixText(opts.freeRetry ? afterRetry(r.fix) : r.fix, LINE) };
      cause.textContent = units(short.cause);
      fix.textContent = units(short.fix);
      setHidden(fix, !short.fix);
      setHidden(why, r.grade !== 'good');
      setHidden(retry, !opts.freeRetry || r.grade === 'good');
      card.dataset.grade = r.grade;
      setHidden(card, false);
      return `${jointName(pad)}. ${GRADES[r.grade].word}. ${r.grade === 'good' ? '' : `${short.cause} ${short.fix}`}`.trim();
    },
    update(o) {
      if (!joint) return;
      const cuts = o.long && grade !== 'rework';
      setHidden(lead, !cuts);
      setHidden(cut, !cuts);
      setHidden(next, !o.next);
      // A repair comes first, so the button that skips it is not blue.
      next.classList.toggle('main', grade !== 'rework' && (o.main ? o.main === 'next-joint' : grade === 'good'));
      retry.classList.toggle('main', o.main === 'retry');
      card.toggleAttribute('data-long', cuts);
    },
    hide: () => hide(),
    act() {
      if (!joint || grade === 'good') return false;
      (opts.freeRetry ? retryNow : detailsNow)();
      return true;
    },
    tick(dt) {
      if (!joint || stays) return;
      // Reading with the pointer or the focus on the card does not run out of time.
      if ((canHover.matches && card.matches(':hover')) || card.contains(document.activeElement)) return;
      age += dt;
      if (age > STAY_GOOD_S) hide(true);
    },
    destroy() { card.remove(); },
  };
}
