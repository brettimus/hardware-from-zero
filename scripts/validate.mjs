// Checks the content files against curriculum.json. Run: npm run check
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const errors = [];
const need = (ok, msg) => ok || errors.push(msg);
const cur = json('src/data/curriculum.json');
const slugs = new Set(cur.chapters.map((c) => c.slug));
const widgets = new Set(json('src/data/widgets.json').map((w) => w.id));
const routes = new Set(['/', '/learn', '/bench', '/plan', '/lab', '/projects', '/scene', '/kit', '/glossary', '/notes']);
// Solder Bench project ids, read from the source text because this script does not import TypeScript.
const gameDir = 'src/bench/projects';
const gameIds = new Set(readdirSync(gameDir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
  .flatMap((f) => [...readFileSync(`${gameDir}/${f}`, 'utf8').matchAll(/^\s*id: '([a-z0-9-]+)',\s*n: \d/gm)].map((m) => m[1])));
need(gameIds.size > 0, `no project ids found in ${gameDir}`);
const checkLevels = (text, from) => { for (const [link, id] of text.matchAll(/\/bench\/?\?[^)\s"]*?\blevel=([\w-]*)/g)) need(gameIds.has(id), `${from}: unknown Solder Bench project in ${link}`); };

for (const { slug, prerequisites } of cur.chapters) {
  prerequisites.forEach((p) => need(slugs.has(p), `${slug}: unknown prerequisite ${p}`));
  const md = `src/content/chapters/${slug}.md`;
  if (!existsSync(md)) { errors.push(`${slug}: chapter file missing`); continue; }
  const text = readFileSync(md, 'utf8');
  need(!/^# /m.test(text.replace(/```[\s\S]*?```/g, '')), `${slug}: contains an H1`);
  for (const [, id] of text.matchAll(/<hw-widget[^>]*name="([^"]+)"/g)) need(widgets.has(id), `${slug}: unknown widget ${id}`);
  for (const [svg] of text.matchAll(/<svg[\s\S]*?<\/svg>/g)) need(!/\n\s*\n/.test(svg), `${slug}: blank line inside an SVG`);
  for (const [, url] of text.matchAll(/\]\((\/[^)#\s]*)/g)) {
    const path = url.replace(/\?.*$/, '').replace(/\/$/, '') || '/';
    const known = routes.has(path) || (path.startsWith('/learn/') && slugs.has(path.slice(7))) || (path.startsWith('/notes/') && existsSync(`research/${path.slice(7)}.md`));
    need(known, `${slug}: broken internal link ${url}`);
  }
  checkLevels(text, slug);
  try {
    const quiz = json(`src/data/quiz/${slug}.json`);
    need(quiz.length >= 3, `${slug}: quiz has fewer than 3 questions`);
    quiz.forEach((q, i) => need(q.q && q.why && q.options?.length >= 3 && Number.isInteger(q.answer) && q.options[q.answer], `${slug}: quiz question ${i + 1} is malformed`));
    json(`src/data/glossary/${slug}.json`).forEach((t) => need(/^[a-z0-9-]+$/.test(t.id ?? '') && t.term && t.short, `${slug}: bad glossary entry ${JSON.stringify(t)}`));
  } catch (e) { errors.push(`${slug}: ${e.message}`); }
}
cur.plan.forEach((w) => w.chapters.forEach((c) => need(slugs.has(c), `plan week ${w.week}: unknown chapter ${c}`)));
checkLevels(readFileSync('src/data/curriculum.json', 'utf8'), 'curriculum.json');
widgets.forEach((w) => need(existsSync(`src/widgets/${w}.js`), `widget file missing: ${w}`));
readdirSync('src/content/chapters').forEach((f) => need(slugs.has(f.replace('.md', '')), `chapter not in curriculum: ${f}`));

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${slugs.size} chapters, ${widgets.size} interactives, ${cur.plan.length} weeks, ${gameIds.size} game projects`);
