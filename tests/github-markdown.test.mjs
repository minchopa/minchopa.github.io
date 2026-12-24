import assert from 'node:assert/strict';
import module from 'node:module';
import test from 'node:test';

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context);
      }
      throw error;
    }
  },
});

const { githubReleasesLoader, remotePrivacyLoader } = await import(
  '../src/lib/github-loaders.ts'
);

function releaseSnapshot(body) {
  return {
    mode: 'live',
    fetchedAt: '2026-12-20T00:00:00.000Z',
    apps: [
      {
        id: 'demo',
        name: 'demo',
        fullName: 'minchopa/demo',
        description: 'Demo',
        topics: ['app'],
        repoUrl: 'https://github.com/minchopa/demo',
        defaultBranch: 'main',
        hasLocalApp: false,
        order: 1,
        privacyPath: '/privacy/demo/',
        release: {
          tag: 'v1.0.0',
          publishedAt: '2026-12-20T00:00:00Z',
          url: 'https://github.com/minchopa/demo/releases/tag/v1.0.0',
          summary: 'Demo release',
          body,
        },
      },
    ],
    remotePrivacy: [],
  };
}

function privacySnapshot(markdown) {
  return {
    mode: 'live',
    fetchedAt: '2026-12-20T00:00:00.000Z',
    apps: [],
    remotePrivacy: [
      {
        id: 'demo',
        repoName: 'demo',
        fullName: 'minchopa/demo',
        defaultBranch: 'main',
        title: 'Demo privacy',
        markdown,
        sourceUrl: 'https://github.com/minchopa/demo/blob/main/PRIVACY_POLICY.md',
        repoUrl: 'https://github.com/minchopa/demo',
      },
    ],
  };
}

async function runLoader(loader, snapshot) {
  globalThis.__minchopaGithubSnapshot = Promise.resolve(snapshot);
  const entries = new Map();
  const context = {
    collection: 'test',
    meta: new Map(),
    logger: { info() {}, warn() {}, error() {} },
    store: {
      clear() {
        entries.clear();
      },
      set(entry) {
        entries.set(entry.id, entry);
      },
    },
    parseData: async ({ data }) => data,
    generateDigest: () => 'digest',
    renderMarkdown: async (body) => ({
      html: `<p>${body}</p>`,
    }),
  };
  await loader.load(context);
  return entries;
}

const malicious =
  '<img src=x onerror="alert(1)"><script>window.__xss=1</script>' +
  '<iframe src="https://evil.example"></iframe>' +
  '<a href="javascript:alert(2)">tap</a>' +
  '<p style="position:fixed">본문</p>';

function assertSanitized(html) {
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<iframe/i);
  assert.doesNotMatch(html, /onerror/i);
  assert.doesNotMatch(html, /javascript:/i);
  assert.doesNotMatch(html, /style=/i);
  assert.match(html, /본문/);
  assert.match(html, /tap/);
}

test('정상 마크다운 HTML은 보존한다', async () => {
  const safe =
    '<h2 id="sec">제목</h2>' +
    '<p><a href="https://example.com/a">링크</a></p>' +
    '<p><img src="https://example.com/a.png" alt="그림"></p>' +
    '<table><thead><tr><th style="text-align:center">열</th></tr></thead></table>' +
    '<pre style="background-color:#0d1117;overflow-x:auto"><code><span style="color:#e1e4e8">code</span></code></pre>';
  const entries = await runLoader(githubReleasesLoader, releaseSnapshot(safe));
  const html = entries.get('demo-v1-0-0')?.rendered?.html ?? '';
  assert.match(html, /<h2 id="sec">제목<\/h2>/);
  assert.match(html, /href="https:\/\/example\.com\/a"/);
  assert.match(html, /<img src="https:\/\/example\.com\/a\.png" alt="그림" \/>/);
  assert.match(html, /style="text-align:center"/);
  assert.match(html, /style="background-color:#0d1117;overflow-x:auto"/);
});

test('원격 릴리스 노트의 HTML을 정화한다', async () => {
  const entries = await runLoader(githubReleasesLoader, releaseSnapshot(malicious));
  const rendered = entries.get('demo-v1-0-0')?.rendered;
  assert.ok(rendered, '릴리스 항목이 저장되어야 한다');
  assertSanitized(rendered.html);
});

test('원격 개인정보처리방침의 HTML을 정화한다', async () => {
  const entries = await runLoader(remotePrivacyLoader, privacySnapshot(malicious));
  const rendered = entries.get('demo')?.rendered;
  assert.ok(rendered, '방침 항목이 저장되어야 한다');
  assertSanitized(rendered.html);
});
