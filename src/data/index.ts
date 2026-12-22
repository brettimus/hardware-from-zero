import curriculum from './curriculum.json';

export type Quiz = { q: string; options: string[]; answer: number; why: string }[];
export type Term = { id: string; term: string; short: string; chapter: string };

const quizFiles = import.meta.glob<{ default: Quiz }>('./quiz/*.json', { eager: true });
const glossaryFiles = import.meta.glob<{ default: Omit<Term, 'chapter'>[] }>('./glossary/*.json', { eager: true });
const slugOf = (path: string) => path.split('/').pop()!.replace('.json', '');

export const site = { title: curriculum.site_title, tagline: curriculum.tagline };
export const sections = curriculum.sections;
export const plan = curriculum.plan;
export const chapters = curriculum.chapters;
export const chaptersIn = (id: string) => chapters.filter((c) => c.section === id);
export const chapter = (slug: string) => chapters.find((c) => c.slug === slug);

export const quizFor = (slug: string): Quiz => quizFiles[`./quiz/${slug}.json`]?.default ?? [];

// Several chapters can define the same term. The first chapter in reading order wins.
const order = new Map(chapters.map((c, i) => [c.slug, i]));
const byId = new Map<string, Term>();
Object.entries(glossaryFiles)
  .map(([path, mod]) => [slugOf(path), mod.default] as const)
  .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
  .forEach(([slug, terms]) => terms.forEach((t) => byId.has(t.id) || byId.set(t.id, { ...t, chapter: slug })));
export const glossary = [...byId.values()].sort((a, b) => a.term.localeCompare(b.term));
