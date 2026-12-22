import { getCollection, getEntry } from 'astro:content';
import { site } from '../config/site';
import { githubRepoFullName } from './github';

export interface SiteRelease {
  tag: string;
  name?: string;
  publishedAt: Date;
  url: string;
  summary: string;
}

export interface SiteHighlight {
  title: string;
  text: string;
}

export interface SiteApp {
  id: string;
  title: string;
  tagline: string;
  version: string;
  status: string;
  repo: string;
  homepage?: string;
  topics: string[];
  playUrl?: string;
  downloadUrl?: string;
  privacy?: string;
  featured: boolean;
  order: number;
  highlights: SiteHighlight[];
  source: 'local' | 'github';
  release?: SiteRelease;
}

export interface SiteNote {
  id: string;
  title: string;
  date: Date;
  kind: 'note' | 'release';
  app?: string;
  summary?: string;
  releaseTag?: string;
  releaseUrl?: string;
  source: 'local' | 'github';
}

export interface SitePrivacyDoc {
  id: string;
  title: string;
  effectiveDate?: Date;
  source: string;
  sourceKind: 'local' | 'remote';
  sourceUrl?: string;
  repoUrl?: string;
}

function normalizeTag(value: string): string {
  return value.trim().replace(/^v/i, '');
}

function extractVersionFromTitle(title: string): string | undefined {
  return title.match(/(v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/)?.[1];
}

function compareApps(a: SiteApp, b: SiteApp): number {
  return a.order - b.order || a.title.localeCompare(b.title, 'ko');
}

function compareNotes(a: SiteNote, b: SiteNote): number {
  return b.date.valueOf() - a.date.valueOf() || a.title.localeCompare(b.title, 'ko');
}

export async function getSiteApps(): Promise<SiteApp[]> {
  const localApps = await getCollection('apps', ({ data }) => data.published);
  const meta = await getEntry('githubMeta', 'status');
  const isLive = meta?.data.mode === 'live';

  const localOnly = (app: (typeof localApps)[number]): SiteApp => ({
    id: app.id,
    title: app.data.title,
    tagline: app.data.tagline,
    version: app.data.version,
    status: app.data.status,
    repo: app.data.repo,
    topics: [],
    playUrl: app.data.playUrl,
    downloadUrl: app.data.downloadUrl,
    privacy: app.data.privacy,
    featured: app.data.featured,
    order: app.data.order,
    highlights: app.data.highlights ?? [],
    source: 'local',
  });

  if (!isLive) return localApps.map(localOnly).sort(compareApps);

  const [githubApps, localPrivacy] = await Promise.all([
    meta.data.appCount > 0 ? getCollection('githubApps') : Promise.resolve([]),
    getCollection('privacy'),
  ]);
  const localMap = new Map(localApps.map((app) => [app.id.toLowerCase(), app]));
  const localPrivacyIds = new Set(localPrivacy.map((doc) => doc.id.toLowerCase()));
  const apps: SiteApp[] = [];

  for (const entry of githubApps) {
    const local = localMap.get(entry.id.toLowerCase());
    const release =
      entry.data.releaseTag &&
      entry.data.releasePublishedAt &&
      entry.data.releaseUrl
        ? {
            tag: entry.data.releaseTag,
            name: entry.data.releaseName,
            publishedAt: entry.data.releasePublishedAt,
            url: entry.data.releaseUrl,
            summary: entry.data.releaseSummary ?? '',
          }
        : undefined;
    const privacy =
      local?.data.privacy ??
      entry.data.privacyPath ??
      (localPrivacyIds.has(entry.id.toLowerCase()) ? `/privacy/${entry.id}/` : undefined);

    if (local) {
      apps.push({
        id: local.id,
        title: local.data.title,
        tagline: local.data.tagline,
        version: release?.tag ?? local.data.version,
        status: local.data.status,
        repo: local.data.repo,
        homepage: entry.data.homepage,
        topics: entry.data.topics,
        playUrl: local.data.playUrl,
        downloadUrl: local.data.downloadUrl,
        privacy,
        featured: local.data.featured,
        order: local.data.order,
        highlights: local.data.highlights ?? [],
        source: 'local',
        release,
      });
    } else {
      apps.push({
        id: entry.id,
        title: entry.data.name,
        tagline: entry.data.description || 'GitHub에 공개된 프로젝트입니다.',
        version: release?.tag ?? '',
        status: release ? 'GitHub Releases' : '공개 프로젝트',
        repo: entry.data.repoUrl,
        homepage: entry.data.homepage,
        topics: entry.data.topics,
        privacy,
        featured: false,
        order: entry.data.order,
        highlights: [],
        source: 'github',
        release,
      });
    }
  }

  // 다른 계정·다른 호스팅의 앱은 공개 저장소 목록에 없으므로 로컬 정보로 보여 줍니다.
  // 이 계정의 저장소인데 목록에 없으면 비공개·보관·삭제된 것이라 계속 숨깁니다.
  const shown = new Set(apps.map((app) => app.id.toLowerCase()));
  const ownPrefix = `${site.githubUsername.toLowerCase()}/`;
  for (const local of localApps) {
    if (shown.has(local.id.toLowerCase())) continue;
    if (githubRepoFullName(local.data.repo)?.startsWith(ownPrefix)) continue;
    apps.push(localOnly(local));
  }

  return apps.sort(compareApps);
}

export async function getSiteNotes(): Promise<SiteNote[]> {
  const localNotes = await getCollection('notes', ({ data }) => data.published);
  const meta = await getEntry('githubMeta', 'status');
  const isLive = meta?.data.mode === 'live';
  const notes: SiteNote[] = localNotes.map((note) => ({
    id: note.id,
    title: note.data.title,
    date: note.data.date,
    kind: note.data.kind,
    app: note.data.app,
    summary: note.data.summary,
    releaseTag: note.data.releaseTag,
    releaseUrl: note.data.releaseUrl,
    source: 'local',
  }));
  const localIds = new Set(notes.map((note) => note.id));
  const localReleaseKeys = new Set<string>();

  for (const note of localNotes) {
    const tag = note.data.releaseTag ?? extractVersionFromTitle(note.data.title);
    if (note.data.kind === 'release' && note.data.app && tag) {
      localReleaseKeys.add(`${note.data.app}::${normalizeTag(tag)}`);
    }
  }

  if (isLive && meta.data.releaseCount > 0) {
    const remoteReleases = await getCollection('githubReleases');
    for (const entry of remoteReleases) {
      if (localIds.has(entry.id)) continue;
      const tag = entry.data.releaseTag;
      if (entry.data.app && tag && localReleaseKeys.has(`${entry.data.app}::${normalizeTag(tag)}`)) {
        continue;
      }
      notes.push({
        id: entry.id,
        title: entry.data.title,
        date: entry.data.date,
        kind: entry.data.kind,
        app: entry.data.app,
        summary: entry.data.summary,
        releaseTag: entry.data.releaseTag,
        releaseUrl: entry.data.releaseUrl,
        source: 'github',
      });
    }
  }

  return notes.sort(compareNotes);
}

export async function getSitePrivacyDocs(): Promise<SitePrivacyDoc[]> {
  const meta = await getEntry('githubMeta', 'status');
  const [localDocs, remoteDocs] = await Promise.all([
    getCollection('privacy'),
    meta?.data.remotePrivacyCount && meta.data.remotePrivacyCount > 0
      ? getCollection('remotePrivacy')
      : Promise.resolve([]),
  ]);
  const localIds = new Set(localDocs.map((doc) => doc.id));
  return [
    ...localDocs.map<SitePrivacyDoc>((doc) => ({
      id: doc.id,
      title: doc.data.title,
      effectiveDate: doc.data.effectiveDate,
      source: doc.data.source,
      sourceKind: 'local',
    })),
    ...remoteDocs
      .filter((doc) => !localIds.has(doc.id))
      .map<SitePrivacyDoc>((doc) => ({
        id: doc.id,
        title: doc.data.title,
        effectiveDate: doc.data.effectiveDate,
        source: doc.data.source,
        sourceKind: 'remote',
        sourceUrl: doc.data.sourceUrl,
        repoUrl: doc.data.repoUrl,
      })),
  ].sort((a, b) => a.title.localeCompare(b.title, 'ko'));
}
