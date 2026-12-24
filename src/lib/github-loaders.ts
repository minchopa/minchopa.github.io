import type { Loader, LoaderContext } from 'astro/loaders';
import { getGithubSnapshot, type GithubApp } from './github';
import { prepareReadmeHtml, sanitizeMarkdownHtml } from './readme';

async function storeEntry(
  context: LoaderContext,
  id: string,
  data: Record<string, unknown>,
  body: string,
): Promise<void> {
  const parsedData = await context.parseData({ id, data });
  const digest = context.generateDigest(JSON.stringify({ id, data: parsedData, body }));
  const rendered = await context.renderMarkdown(body);
  const html = sanitizeMarkdownHtml(rendered.html) ?? '';
  context.store.set({
    id,
    data: parsedData,
    body,
    rendered: { ...rendered, html },
    digest,
  });
}

/** README를 안전한 HTML로 렌더링합니다. 실패하면 undefined를 돌려 요약 본문을 쓰게 합니다. */
async function renderReadme(context: LoaderContext, app: GithubApp) {
  if (!app.readme) return undefined;
  try {
    const { html } = await context.renderMarkdown(app.readme.markdown);
    const safeHtml = prepareReadmeHtml(html, {
      fullName: app.fullName,
      branch: app.defaultBranch,
      path: app.readme.path,
    });
    // 이미지는 이미 절대 주소이므로 Astro 이미지 처리에 넘길 메타데이터는 남기지 않습니다.
    return safeHtml ? { html: safeHtml } : undefined;
  } catch (error) {
    const message = error instanceof Error ? error.message : '알 수 없는 오류';
    context.logger.warn(`${app.fullName} README 렌더링 실패, 요약 본문으로 표시: ${message}`);
    return undefined;
  }
}

function slugPart(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'release'
  );
}

export const githubMetaLoader: Loader = {
  name: 'github-meta',
  load: async (context) => {
    const snapshot = await getGithubSnapshot();
    context.store.clear();
    const data = await context.parseData({
      id: 'status',
      data: {
        mode: snapshot.mode,
        fetchedAt: snapshot.fetchedAt,
        appCount: snapshot.apps.length,
        releaseCount: snapshot.apps.filter((app) => app.release).length,
        remotePrivacyCount: snapshot.remotePrivacy.length,
      },
    });
    context.store.set({
      id: 'status',
      data,
      digest: context.generateDigest(JSON.stringify(data)),
    });
    if (snapshot.mode === 'live') {
      context.logger.info(
        `GitHub 공개 앱 ${snapshot.apps.length}개, 최신 릴리스 ${snapshot.apps.filter((app) => app.release).length}개, 자동 방침 ${snapshot.remotePrivacy.length}개`,
      );
    } else {
      context.logger.warn('GitHub 공개 API를 사용할 수 없어 로컬 콘텐츠로 폴백합니다.');
    }
  },
};

export const githubAppsLoader: Loader = {
  name: 'github-apps',
  load: async (context) => {
    const snapshot = await getGithubSnapshot();
    context.store.clear();
    if (snapshot.mode !== 'live') return;
    for (const app of snapshot.apps) {
      const data: Record<string, unknown> = {
        name: app.name,
        fullName: app.fullName,
        description: app.description,
        topics: app.topics,
        repoUrl: app.repoUrl,
        defaultBranch: app.defaultBranch,
        hasLocalApp: app.hasLocalApp,
        order: app.order,
      };
      if (app.homepage) data.homepage = app.homepage;
      if (app.privacyPath) data.privacyPath = app.privacyPath;
      if (app.release) {
        data.releaseTag = app.release.tag;
        data.releasePublishedAt = new Date(app.release.publishedAt);
        data.releaseUrl = app.release.url;
        data.releaseSummary = app.release.summary;
        if (app.release.name) data.releaseName = app.release.name;
      }
      const rendered = await renderReadme(context, app);
      if (rendered) data.readmeUrl = app.readme?.url;
      const parsedData = await context.parseData({ id: app.id, data });
      context.store.set({
        id: app.id,
        data: parsedData,
        rendered,
        digest: context.generateDigest(JSON.stringify({ data: parsedData, html: rendered?.html })),
      });
    }
  },
};

export const githubReleasesLoader: Loader = {
  name: 'github-releases',
  load: async (context) => {
    const snapshot = await getGithubSnapshot();
    context.store.clear();
    if (snapshot.mode !== 'live') return;
    for (const app of snapshot.apps) {
      if (!app.release) continue;
      const id = `${slugPart(app.id)}-${slugPart(app.release.tag)}`;
      const data: Record<string, unknown> = {
        title: app.release.name?.trim() || `${app.name} ${app.release.tag}`,
        date: new Date(app.release.publishedAt),
        kind: 'release',
        app: app.id,
        summary: app.release.summary,
        releaseTag: app.release.tag,
        releaseUrl: app.release.url,
        published: true,
      };
      await storeEntry(context, id, data, app.release.body);
    }
  },
};

export const remotePrivacyLoader: Loader = {
  name: 'github-remote-privacy',
  load: async (context) => {
    const snapshot = await getGithubSnapshot();
    context.store.clear();
    if (snapshot.mode !== 'live') return;
    for (const doc of snapshot.remotePrivacy) {
      const data: Record<string, unknown> = {
        title: doc.title,
        source: `${doc.fullName}/PRIVACY_POLICY.md`,
        sourceUrl: doc.sourceUrl,
        repoUrl: doc.repoUrl,
      };
      if (doc.effectiveDate) data.effectiveDate = new Date(`${doc.effectiveDate}T00:00:00Z`);
      await storeEntry(context, doc.id, data, doc.markdown);
    }
  },
};
