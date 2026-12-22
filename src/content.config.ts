import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import {
  githubAppsLoader,
  githubMetaLoader,
  githubReleasesLoader,
  remotePrivacyLoader,
} from './lib/github-loaders';

const apps = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/apps' }),
  schema: z.object({
    title: z.string().min(1),
    tagline: z.string().min(1),
    version: z.string().min(1),
    status: z.string().min(1),
    repo: z.url(),
    playUrl: z.url().optional(),
    downloadUrl: z.url().optional(),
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

const noteSchema = z.object({
  title: z.string().min(1),
  date: z.coerce.date(),
  kind: z.enum(['note', 'release']),
  app: z.string().min(1).optional(),
  summary: z.string().min(1).optional(),
  releaseTag: z.string().min(1).optional(),
  releaseUrl: z.url().optional(),
  published: z.boolean(),
});

const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: noteSchema,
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

const githubMeta = defineCollection({
  loader: githubMetaLoader,
  schema: z.object({
    mode: z.enum(['live', 'fallback']),
    fetchedAt: z.string(),
    appCount: z.number().int().nonnegative(),
    releaseCount: z.number().int().nonnegative(),
    remotePrivacyCount: z.number().int().nonnegative(),
  }),
});

const githubApps = defineCollection({
  loader: githubAppsLoader,
  schema: z.object({
    name: z.string().min(1),
    fullName: z.string().min(1),
    description: z.string(),
    topics: z.array(z.string()),
    homepage: z.string().optional(),
    repoUrl: z.url(),
    defaultBranch: z.string().min(1),
    hasLocalApp: z.boolean(),
    order: z.number().int(),
    privacyPath: z.string().optional(),
    releaseTag: z.string().min(1).optional(),
    releaseName: z.string().min(1).optional(),
    releasePublishedAt: z.coerce.date().optional(),
    releaseUrl: z.url().optional(),
    releaseSummary: z.string().min(1).optional(),
    readmeUrl: z.url().optional(),
  }),
});

const githubReleases = defineCollection({
  loader: githubReleasesLoader,
  schema: noteSchema,
});

const remotePrivacy = defineCollection({
  loader: remotePrivacyLoader,
  schema: z.object({
    title: z.string().min(1),
    effectiveDate: z.coerce.date().optional(),
    source: z.string().min(1),
    sourceUrl: z.url(),
    repoUrl: z.url(),
  }),
});

export const collections = {
  apps,
  notes,
  privacy,
  githubMeta,
  githubApps,
  githubReleases,
  remotePrivacy,
};
