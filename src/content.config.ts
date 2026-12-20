import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const apps = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/apps' }),
  schema: z.object({
    title: z.string().min(1),
    tagline: z.string().min(1),
    version: z.string().min(1),
    status: z.string().min(1),
    repo: z.url(),
    playUrl: z.url().optional(),
    privacy: z.string().startsWith('/').optional(),
    featured: z.boolean(),
    published: z.boolean(),
    order: z.number().int(),
    highlights: z
      .array(
        z.object({
          title: z.string().min(1),
          text: z.string().min(1),
        }),
      )
      .optional(),
  }),
});

const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: z.object({
    title: z.string().min(1),
    date: z.coerce.date(),
    kind: z.enum(['note', 'release']),
    app: z.string().min(1).optional(),
    summary: z.string().min(1).optional(),
    published: z.boolean(),
  }),
});

const privacy = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/privacy' }),
  schema: z.object({
    title: z.string().min(1),
    effectiveDate: z.coerce.date(),
    source: z.string().min(1),
    sourceCommit: z.string().regex(/^[0-9a-f]{7,40}$/),
  }),
});

export const collections = { apps, notes, privacy };
