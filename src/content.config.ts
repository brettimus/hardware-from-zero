import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

const chapters = defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/chapters' }) });
const notes = defineCollection({ loader: glob({ pattern: '*.md', base: './research' }) });

export const collections = { chapters, notes };
