import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareReadmeHtml, resolveReadmeImage, resolveReadmeLink } from '../src/lib/readme.ts';

const source = { fullName: 'minchopa/demo', branch: 'main', path: 'README.md' };
const blob = 'https://github.com/minchopa/demo/blob/main';
const raw = 'https://raw.githubusercontent.com/minchopa/demo/main';

test('상대 링크를 GitHub 절대 주소로 바꾼다', () => {
  assert.equal(resolveReadmeLink('LICENSE', source), `${blob}/LICENSE`);
  assert.equal(resolveReadmeLink('./docs/a.md#b', source), `${blob}/docs/a.md#b`);
  assert.equal(resolveReadmeLink('/docs/a.md', source), `${blob}/docs/a.md`);
  assert.equal(resolveReadmeLink('../../issues', source), 'https://github.com/minchopa/demo/issues');
  assert.equal(
    resolveReadmeLink('guide.md', { ...source, path: 'docs/README.md' }),
    `${blob}/docs/guide.md`,
  );
  assert.equal(resolveReadmeLink('https://example.com/x', source), 'https://example.com/x');
  assert.equal(resolveReadmeLink('#usage', source), '#readme-usage');
});

test('허용하지 않은 스킴은 버린다', () => {
  for (const value of ['javascript:alert(1)', ' JaVaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x']) {
    assert.equal(resolveReadmeLink(value, source), undefined);
    assert.equal(resolveReadmeImage(value, source), undefined);
  }
});

test('이미지는 raw 주소로 바꾼다', () => {
  assert.equal(resolveReadmeImage('docs/a b.png', source), `${raw}/docs/a%20b.png`);
  assert.equal(resolveReadmeImage(`${blob}/a.png`, source), `${raw}/a.png`);
  assert.match(
    prepareReadmeHtml('<img __ASTRO_IMAGE_="{&quot;alt&quot;:&quot;화면&quot;,&quot;src&quot;:&quot;a.png&quot;}">', source),
    new RegExp(`src="${raw}/a.png"`),
  );
  assert.ok(
    prepareReadmeHtml('<picture><source srcset="d.png 1x, e.png 2x"><img src="f.png"></picture>', source)
      .includes(`srcset="${raw}/d.png 1x, ${raw}/e.png 2x"`),
  );
});

test('문서의 첫 제목인 H1만 제거하고 나머지 H1은 H2로 낮춘다', () => {
  const html = prepareReadmeHtml('<p>배지</p><h1 id="demo">Demo <em>앱</em></h1><p>본문</p><h1 id="use">사용</h1>', source);
  assert.equal(html, '<p>배지</p><p>본문</p><h2 id="readme-use">사용</h2>');
  assert.equal(
    prepareReadmeHtml('<h2>개요</h2><h1>다음</h1>', source),
    '<h2>개요</h2><h2>다음</h2>',
  );
});

test('스크립트·이벤트·임의 클래스와 스타일을 제거한다', () => {
  const html = prepareReadmeHtml(
    '<p class="btn" style="position:fixed" onclick="x()">글</p><script>alert(1)</script><style>p{}</style>' +
      '<iframe src="https://example.com"></iframe><img src=x onerror=alert(1)><form><input type="text"></form>',
    source,
  );
  assert.equal(html, `<p>글</p><img src="${raw}/x" loading="lazy" />`);
});

test('보여 줄 내용이 없으면 undefined를 돌려준다', () => {
  assert.equal(prepareReadmeHtml('<h1>Demo</h1>\n<!-- 주석 -->', source), undefined);
});
