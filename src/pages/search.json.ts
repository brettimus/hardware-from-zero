import { getCollection } from 'astro:content';
import { chapter, glossary } from '../data';
import projects from '../data/projects.json';
import people from '../data/people.json';

const plain = (md: string) => md.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\]\([^)]*\)/g, ' ').replace(/[#*`|[\]]/g, ' ').replace(/\s+/g, ' ').trim();

export async function GET() {
  const chapters = await getCollection('chapters');
  return Response.json([
    ...chapters.map((c) => ({ kind: 'Chapter', title: chapter(c.id)?.title ?? c.id, url: `/learn/${c.id}`, text: plain(c.body ?? '') })),
    ...glossary.map((t) => ({ kind: 'Term', title: t.term, url: `/glossary#${t.id}`, text: t.short })),
    ...projects.map((p) => ({ kind: 'Project', title: p.name, url: p.url, text: `${p.what} ${p.chip}` })),
    ...people.map((p) => ({ kind: 'Scene', title: p.name, url: p.url, text: p.what })),
  ]);
}
