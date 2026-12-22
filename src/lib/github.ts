import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from 'astro/markdown';
import { site } from '../config/site';

export type GithubMode = 'live' | 'fallback';

export interface GithubRelease {
  tag: string;
  name?: string;
  publishedAt: string;
  url: string;
  summary: string;
  body: string;
}

export interface GithubReadme {
  path: string;
  markdown: string;
  url: string;
}

export interface GithubApp {
  id: string;
  name: string;
  fullName: string;
  description: string;
  topics: string[];
  homepage?: string;
  repoUrl: string;
  defaultBranch: string;
  hasLocalApp: boolean;
  order: number;
  privacyPath?: string;
  release?: GithubRelease;
  readme?: GithubReadme;
}

export interface GithubPrivacyDoc {
  id: string;
  repoName: string;
  fullName: string;
  defaultBranch: string;
  title: string;
  effectiveDate?: string;
  markdown: string;
  sourceUrl: string;
  repoUrl: string;
}

export interface GithubSnapshot {
  mode: GithubMode;
  fetchedAt: string;
  apps: GithubApp[];
  remotePrivacy: GithubPrivacyDoc[];
  reason?: string;
}

interface GithubRepo {
  name: string;
  full_name: string;
  description: string | null;
  topics?: unknown;
  homepage: string | null;
  fork: boolean;
  archived: boolean;
  private: boolean;
  html_url: string;
  default_branch?: string;
  updated_at?: string;
}

interface GithubReleasePayload {
  tag_name?: unknown;
  name?: unknown;
  published_at?: unknown;
  html_url?: unknown;
  body?: unknown;
  draft?: unknown;
}

interface GithubContentPayload {
  type?: unknown;
  encoding?: unknown;
  content?: unknown;
  path?: unknown;
}

interface LocalAppMeta {
  id: string;
  repoFullName?: string;
  published: boolean;
  order: number;
}

const API_BASE = (process.env.GITHUB_API_BASE?.trim() || 'https://api.github.com').replace(/\/+$/, '');
const TOKEN = process.env.GITHUB_TOKEN?.trim();
const API_HEADERS: Record<string, string> = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'minchopa-site-build',
  'X-GitHub-Api-Version': '2022-11-28',
};
if (TOKEN) API_HEADERS.Authorization = `Bearer ${TOKEN}`;

const globalStore = globalThis as typeof globalThis & {
  __minchopaGithubSnapshot?: Promise<GithubSnapshot>;
};

/** `https://github.com/<owner>/<repo>` 주소에서 소문자 `owner/repo`를 꺼냅니다. */
export function githubRepoFullName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = value.trim().match(/^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)/i);
  if (!match) return undefined;
  return `${match[1]}/${match[2].replace(/\.git$/i, '')}`.toLowerCase();
}

function readLocalAppMeta(): Map<string, LocalAppMeta> {
  const appsDir = path.resolve(process.cwd(), 'src/content/apps');
  const apps = new Map<string, LocalAppMeta>();
  if (!fs.existsSync(appsDir)) return apps;
  for (const file of fs.readdirSync(appsDir)) {
    if (!file.endsWith('.md')) continue;
    const id = file.slice(0, -3);
    try {
      const raw = fs.readFileSync(path.join(appsDir, file), 'utf8');
      const { frontmatter } = parseFrontmatter(raw);
      apps.set(id.toLowerCase(), {
        id,
        repoFullName: githubRepoFullName(frontmatter.repo),
        published: frontmatter.published === true,
        order: typeof frontmatter.order === 'number' ? frontmatter.order : 0,
      });
    } catch {
      continue;
    }
  }
  return apps;
}

function readLocalPrivacyIds(): Set<string> {
  const privacyDir = path.resolve(process.cwd(), 'src/content/privacy');
  const ids = new Set<string>();
  if (!fs.existsSync(privacyDir)) return ids;
  for (const file of fs.readdirSync(privacyDir)) {
    if (file.endsWith('.md')) ids.add(file.slice(0, -3).toLowerCase());
  }
  return ids;
}

function isGithubRepo(value: unknown): value is GithubRepo {
  if (!value || typeof value !== 'object') return false;
  const repo = value as Record<string, unknown>;
  return (
    typeof repo.name === 'string' &&
    typeof repo.full_name === 'string' &&
    typeof repo.html_url === 'string' &&
    typeof repo.fork === 'boolean' &&
    typeof repo.archived === 'boolean' &&
    typeof repo.private === 'boolean'
  );
}

function isGithubRelease(value: unknown): value is GithubReleasePayload {
  return Boolean(value && typeof value === 'object');
}

function isExcludedRepo(repo: GithubRepo): boolean {
  return (
    repo.name.toLowerCase() === 'minchopa.github.io' ||
    repo.fork ||
    repo.archived ||
    repo.private
  );
}

const MAX_ATTEMPTS = 3;

async function fetchWithRetry(pathname: string): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    let failure: string;
    try {
      const response = await fetch(`${API_BASE}${pathname}`, {
        headers: API_HEADERS,
        signal: AbortSignal.timeout(10000),
      });
      if (response.status < 500 || attempt >= MAX_ATTEMPTS) return response;
      failure = `HTTP ${response.status}`;
    } catch (error) {
      failure = error instanceof Error ? error.message : '알 수 없는 네트워크 오류';
      if (attempt >= MAX_ATTEMPTS) throw new Error(`GitHub API 연결 실패: ${failure}`);
    }
    console.warn(`[github] ${pathname} 재시도 ${attempt}/${MAX_ATTEMPTS - 1}: ${failure}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 500));
  }
}

async function githubFetchJson<T>(
  pathname: string,
  options: { allow404?: boolean } = {},
): Promise<T | null> {
  const response = await fetchWithRetry(pathname);

  if (options.allow404 && response.status === 404) return null;
  if (!response.ok) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const suffix = remaining === '0' ? ', rate limit 소진' : '';
    throw new Error(`GitHub API 오류 HTTP ${response.status}${suffix}`);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new Error('GitHub API 응답을 해석할 수 없습니다');
  }
}

function repoApiPath(fullName: string, suffix: string): string {
  const segments = fullName.split('/').map((segment) => encodeURIComponent(segment));
  return `/repos/${segments.join('/')}${suffix}`;
}

function normalizeHomepage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

function firstLineSummary(body: string, fallback: string): string {
  const firstLine = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!firstLine) return fallback;
  const cleaned = firstLine
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s*/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.length > 160 ? `${cleaned.slice(0, 159).trimEnd()}…` : cleaned;
}

function stripFrontmatterBlock(markdown: string): string {
  if (!markdown.startsWith('---')) return markdown;
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

function extractPrivacyTitle(markdown: string, fallback: string): string {
  const match = stripFrontmatterBlock(markdown).match(/^\s*#\s+(.+)$/m);
  if (!match) return fallback;
  const title = match[1].replace(/[`*_]/g, '').trim();
  return title || fallback;
}

function extractEffectiveDate(markdown: string): string | undefined {
  const source = stripFrontmatterBlock(markdown);
  const patterns = [
    /시행일\s*[:：]?\s*(\d{4})[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})/,
    /(?:effective\s+date|last\s+updated)\s*[:：]?\s*(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})/i,
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (!match) continue;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      continue;
    }
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return undefined;
}

function decodeContent(file: GithubContentPayload | null): string {
  if (!file || file.type !== 'file' || typeof file.content !== 'string') return '';
  return Buffer.from(
    file.encoding === 'base64' ? file.content.replace(/\s+/g, '') : file.content,
    file.encoding === 'base64' ? 'base64' : 'utf8',
  )
    .toString('utf8')
    .replace(/^\uFEFF/, '');
}

/** README는 부가 정보이므로 없거나 조회에 실패해도 빌드를 멈추지 않고 요약 본문을 씁니다. */
async function fetchReadme(fullName: string, branch: string): Promise<GithubReadme | undefined> {
  try {
    const file = await githubFetchJson<GithubContentPayload>(repoApiPath(fullName, '/readme'), {
      allow404: true,
    });
    const markdown = decodeContent(file);
    const readmePath = typeof file?.path === 'string' && file.path ? file.path : 'README.md';
    if (!markdown.trim() || !/\.(?:md|markdown)$/i.test(readmePath)) return undefined;
    const encode = (value: string) => value.split('/').map(encodeURIComponent).join('/');
    return {
      path: readmePath,
      markdown,
      url: `https://github.com/${fullName}/blob/${encode(branch)}/${encode(readmePath)}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '알 수 없는 오류';
    console.warn(`[github] ${fullName} README 조회 실패, 요약 본문으로 표시: ${message}`);
    return undefined;
  }
}

async function fetchGithubSnapshot(): Promise<GithubSnapshot> {
  const reposPayload = await githubFetchJson<unknown>(
    `/users/${encodeURIComponent(site.githubUsername)}/repos?type=public&per_page=100&sort=updated`,
  );
  if (!Array.isArray(reposPayload)) {
    throw new Error('GitHub 저장소 목록 형식이 올바르지 않습니다');
  }

  const localApps = readLocalAppMeta();
  const localAppsByRepo = new Map(
    [...localApps.values()].flatMap((app) =>
      app.repoFullName ? [[app.repoFullName, app] as const] : [],
    ),
  );
  const localPrivacyIds = readLocalPrivacyIds();
  const repos = reposPayload.filter(isGithubRepo);
  const candidates = repos.filter((repo) => !isExcludedRepo(repo));
  const apps: GithubApp[] = [];
  const remotePrivacy: GithubPrivacyDoc[] = [];
  let fallbackOrder = 0;

  for (const repo of candidates) {
    // 파일 이름이 저장소 이름과 달라도 프런트매터의 repo 주소로 같은 앱을 찾습니다.
    const localApp =
      localAppsByRepo.get(repo.full_name.toLowerCase()) ?? localApps.get(repo.name.toLowerCase());
    if (localApp && !localApp.published) continue;

    const topics = Array.isArray(repo.topics)
      ? [
          ...new Set(
            repo.topics
              .filter((topic): topic is string => typeof topic === 'string')
              .map((topic) => topic.trim())
              .filter(Boolean),
          ),
        ]
      : [];

    const releasesPayload = await githubFetchJson<unknown>(
      repoApiPath(repo.full_name, '/releases?per_page=30'),
      { allow404: true },
    );
    const releases = (
      Array.isArray(releasesPayload)
        ? releasesPayload.filter(isGithubRelease).filter((release) => release.draft !== true)
        : []
    ).filter(
      (release): release is GithubReleasePayload & { published_at: string } =>
        typeof release.published_at === 'string' && release.published_at.length > 0,
    );
    releases.sort(
      (a, b) => Date.parse(b.published_at) - Date.parse(a.published_at),
    );

    const localPublished = localApp?.published === true;
    const hasAppTopic = topics.some((topic) => {
      const normalized = topic.toLowerCase();
      return normalized === 'app' || normalized === 'homepage';
    });
    if (!localPublished && !hasAppTopic && releases.length === 0) continue;

    let release: GithubRelease | undefined;
    const latest = releases[0];
    if (latest) {
      const tag =
        (typeof latest.tag_name === 'string' && latest.tag_name.trim()) ||
        (typeof latest.name === 'string' && latest.name.trim()) ||
        '';
      if (tag) {
        const releaseUrl =
          (typeof latest.html_url === 'string' && latest.html_url.trim()) ||
          `https://github.com/${repo.full_name}/releases/tag/${encodeURIComponent(tag)}`;
        const body = typeof latest.body === 'string' ? latest.body : '';
        const releaseName =
          typeof latest.name === 'string' && latest.name.trim() ? latest.name.trim() : undefined;
        release = {
          tag,
          name: releaseName,
          publishedAt: latest.published_at,
          url: releaseUrl,
          summary: firstLineSummary(body, releaseName ?? `${repo.name} ${tag}`),
          body,
        };
      }
    }

    const id = localApp?.id ?? repo.name;
    const defaultBranch =
      typeof repo.default_branch === 'string' && repo.default_branch.trim()
        ? repo.default_branch.trim()
        : 'main';
    const hasLocalPrivacy =
      localPrivacyIds.has(id.toLowerCase()) || localPrivacyIds.has(repo.name.toLowerCase());
    let hasRemotePrivacy = false;

    if (!hasLocalPrivacy) {
      const file = await githubFetchJson<GithubContentPayload | null>(
        repoApiPath(repo.full_name, '/contents/PRIVACY_POLICY.md'),
        { allow404: true },
      );
      const markdown = decodeContent(file);
      if (markdown.trim()) {
        remotePrivacy.push({
          id,
          repoName: repo.name,
          fullName: repo.full_name,
          defaultBranch,
          title: extractPrivacyTitle(markdown, `${repo.name} 개인정보처리방침`),
          effectiveDate: extractEffectiveDate(markdown),
          markdown,
          sourceUrl: `https://github.com/${repo.full_name}/blob/${defaultBranch}/PRIVACY_POLICY.md`,
          repoUrl: repo.html_url,
        });
        hasRemotePrivacy = true;
      }
    }

    apps.push({
      id,
      name: repo.name,
      fullName: repo.full_name,
      description: typeof repo.description === 'string' ? repo.description.trim() : '',
      topics,
      homepage: normalizeHomepage(repo.homepage),
      repoUrl: repo.html_url,
      defaultBranch,
      hasLocalApp: Boolean(localApp),
      order: localApp?.order ?? 1000 + fallbackOrder,
      privacyPath: hasLocalPrivacy || hasRemotePrivacy ? `/privacy/${id}/` : undefined,
      release,
      readme: localApp ? undefined : await fetchReadme(repo.full_name, defaultBranch),
    });
    fallbackOrder += 1;
  }

  apps.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ko'));
  console.log(
    `[github] 공개 저장소 ${repos.length}개 조회, 공개 앱 ${apps.length}개 선정` +
      (apps.length
        ? ` (${apps.map((app) => (app.release ? `${app.id}@${app.release.tag}` : app.id)).join(', ')})`
        : ''),
  );

  return {
    mode: 'live',
    fetchedAt: new Date().toISOString(),
    apps,
    remotePrivacy,
  };
}

export function getGithubSnapshot(): Promise<GithubSnapshot> {
  if (!globalStore.__minchopaGithubSnapshot) {
    globalStore.__minchopaGithubSnapshot = fetchGithubSnapshot().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      if (process.env.GITHUB_SNAPSHOT_REQUIRED === 'true') {
        // 예약 배포에서 폴백하면 자동 생성 페이지가 사라진 사이트로 덮어씁니다.
        throw new Error(`GitHub 공개 API 조회 실패로 배포를 중단합니다: ${message}`);
      }
      console.warn(`[github] GitHub 공개 API 조회 실패, 로컬 콘텐츠로 폴백: ${message}`);
      return {
        mode: 'fallback' as const,
        fetchedAt: new Date().toISOString(),
        apps: [],
        remotePrivacy: [],
        reason: message,
      };
    });
  }
  return globalStore.__minchopaGithubSnapshot;
}
