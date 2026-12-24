import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const timestamp = z.union([z.string(), z.date()]);
const page = z.object({
  title: z.string(),
  subtitle: z.string().nullable().optional(),
  description: z.string(),
  date: timestamp,
  updated: timestamp.optional(),
  lang: z.string().default('zh-CN'),
  banner_img: z.string().optional(),
});
const terms = z.union([z.string(), z.array(z.string())]).nullish();
export const collections = {
  posts: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './source/_posts', generateId: ({ entry }) => entry.slice(0, -3) }),
    schema: page.extend({
      short_slug: z.string().optional(),
      section: z.enum(['engineering', 'essay', 'pulse', 'weekly']).optional(),
      featured: z.boolean().optional(),
      archive: z.boolean().optional(),
      math: z.boolean().optional(),
      categories: terms, category: terms, tags: terms, tag: terms,
    }),
  }),
  about: defineCollection({ loader: glob({ pattern: 'index.md', base: './source/about' }), schema: page }),
};
