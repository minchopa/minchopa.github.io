import sanitizeHtml from 'sanitize-html';

export interface ReadmeSource {
  /** `owner/repo` */
  fullName: string;
  branch: string;
  /** 저장소 루트 기준 README 경로. 예: `README.md`, `docs/README.md` */
  path: string;
}

const ANCHOR_PREFIX = 'readme-';
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const ALLOWED_TAGS = [
  ...HEADINGS,
  'p', 'div', 'span', 'section', 'blockquote', 'pre', 'hr', 'br',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'input',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'a', 'img', 'picture', 'source', 'figure', 'figcaption',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'small', 'sub', 'sup',
  'code', 'kbd', 'samp', 'var', 'abbr', 'q', 'cite', 'details', 'summary',
];
const ALLOWED_ATTRIBUTES: sanitizeHtml.IOptions['allowedAttributes'] = {
  '*': ['id', 'align'],
  a: ['href', 'title', 'aria-label'],
  img: ['src', 'srcset', 'alt', 'title', 'width', 'height', 'loading'],
  source: ['srcset', 'media', 'type', 'sizes'],
  input: ['type', 'checked', 'disabled'],
  ol: ['start', 'reversed'],
  // style은 아래 allowedStyles에 규칙이 있는 태그에만 허용해야 임의 CSS가 통과하지 않습니다.
  th: ['colspan', 'rowspan', 'scope', 'style'],
  td: ['colspan', 'rowspan', 'style'],
  pre: ['tabindex', 'style'],
  span: ['style'],
  details: ['open'],
  abbr: ['title'],
};
const COLOR_STYLES = [/^#[0-9a-f]{3,8}$/i];
// 코드 강조 색과 표 정렬만 남깁니다.
const ALLOWED_STYLES: sanitizeHtml.IOptions['allowedStyles'] = {
  pre: { color: COLOR_STYLES, 'background-color': COLOR_STYLES, 'overflow-x': [/^auto$/] },
  span: { color: COLOR_STYLES, 'font-style': [/^italic$/], 'font-weight': [/^bold$/] },
  th: { 'text-align': [/^(?:left|center|right)$/] },
  td: { 'text-align': [/^(?:left|center|right)$/] },
};

/** 원격 마크다운 렌더링 결과처럼 신뢰할 수 없는 HTML에서 허용한 태그·속성만 남깁니다. */
export function sanitizeMarkdownHtml(html: string): string | undefined {
  const result = sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedStyles: ALLOWED_STYLES,
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
  }).trim();
  return result || undefined;
}

function encodePath(value: string): string {
  return value.split('/').map(encodeURIComponent).join('/');
}

function parseUrl(value: string, base?: string): URL | undefined {
  try {
    return new URL(value, base);
  } catch {
    return undefined;
  }
}

/** 상대 경로는 README 위치, `/`로 시작하는 경로는 저장소 루트를 기준으로 절대 URL로 바꿉니다. */
function resolveRepoUrl(raw: string, root: string, readmePath: string): URL | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return parseUrl(value.replace(/^\/+/, './'), root);
  }
  return parseUrl(value, `${root}${encodePath(readmePath)}`);
}

export function resolveReadmeLink(raw: string, source: ReadmeSource): string | undefined {
  const value = raw.trim();
  if (value.startsWith('#')) {
    return value.length > 1 ? `#${ANCHOR_PREFIX}${value.slice(1)}` : undefined;
  }
  const root = `https://github.com/${source.fullName}/blob/${encodePath(source.branch)}/`;
  const url = resolveRepoUrl(value, root, source.path);
  return url && ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : undefined;
}

export function resolveReadmeImage(raw: string, source: ReadmeSource): string | undefined {
  const root = `https://raw.githubusercontent.com/${source.fullName}/${encodePath(source.branch)}/`;
  const url = resolveRepoUrl(raw, root, source.path);
  if (!url || !['http:', 'https:'].includes(url.protocol)) return undefined;
  // GitHub의 blob 주소는 이미지가 아니라 HTML 페이지이므로 raw 주소로 바꿉니다.
  const blob = url.hostname === 'github.com' && url.pathname.match(/^\/([^/]+\/[^/]+)\/blob\/(.+)$/);
  return blob ? `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}` : url.href;
}

function resolveSrcset(raw: string, source: ReadmeSource): string | undefined {
  const candidates = raw.split(/,\s+|,$/).flatMap((candidate) => {
    const [url, ...descriptor] = candidate.trim().split(/\s+/);
    const resolved = url ? resolveReadmeImage(url, source) : undefined;
    return resolved ? [[resolved, ...descriptor].join(' ')] : [];
  });
  return candidates.length > 0 ? candidates.join(', ') : undefined;
}

/** Astro는 상대 경로 마크다운 이미지의 `src`를 이 속성의 JSON으로 옮겨 둡니다. */
function restoreAstroImage(attribs: sanitizeHtml.Attributes): sanitizeHtml.Attributes {
  const marker = attribs.__astro_image_ ?? attribs.__ASTRO_IMAGE_;
  if (!marker) return attribs;
  try {
    const image = JSON.parse(marker) as Record<string, unknown>;
    const restored = { ...attribs };
    for (const key of ['src', 'alt', 'title']) {
      if (typeof image[key] === 'string') restored[key] = image[key];
    }
    return restored;
  } catch {
    return attribs;
  }
}

function setOrDelete(
  attribs: sanitizeHtml.Attributes,
  key: string,
  value: string | undefined,
): void {
  if (value === undefined) delete attribs[key];
  else attribs[key] = value;
}

/**
 * 렌더링된 원격 README HTML에서 허용한 태그·속성만 남기고, 상대 주소를 GitHub 절대 주소로 바꿉니다.
 * 문서의 첫 제목이 H1이면 페이지 제목과 겹치므로 제거합니다. 보여 줄 내용이 없으면 undefined입니다.
 */
export function prepareReadmeHtml(html: string, source: ReadmeSource): string | undefined {
  let headingSeen = false;
  const titleAttribs = new WeakSet<object>();

  const heading: sanitizeHtml.Transformer = (tagName, attribs) => {
    const isFirst = !headingSeen;
    headingSeen = true;
    if (tagName !== 'h1') return { tagName, attribs };
    if (isFirst) titleAttribs.add(attribs);
    // 페이지 제목이 이미 H1이므로 본문에 남는 H1은 H2로 낮춥니다.
    return { tagName: 'h2', attribs };
  };

  const result = sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedStyles: ALLOWED_STYLES,
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      ...Object.fromEntries(HEADINGS.map((tag) => [tag, heading])),
      a: (tagName, attribs) => {
        const next = { ...attribs };
        // 옛 방식의 `<a name="...">` 앵커도 문서 안 링크로 동작하게 합니다.
        if (!next.id && next.name) next.id = next.name;
        setOrDelete(next, 'href', resolveReadmeLink(next.href ?? '', source));
        return { tagName, attribs: next };
      },
      img: (tagName, attribs) => {
        const next: sanitizeHtml.Attributes = { ...restoreAstroImage(attribs), loading: 'lazy' };
        setOrDelete(next, 'src', resolveReadmeImage(next.src ?? '', source));
        setOrDelete(next, 'srcset', resolveSrcset(next.srcset ?? '', source));
        return { tagName, attribs: next };
      },
      source: (tagName, attribs) => {
        const next = { ...attribs };
        setOrDelete(next, 'srcset', resolveSrcset(next.srcset ?? '', source));
        return { tagName, attribs: next };
      },
      input: (tagName, attribs) => ({ tagName, attribs: { ...attribs, disabled: '' } }),
      // 본문 id가 사이트 자체 id와 겹치지 않게 접두사를 붙입니다.
      '*': (tagName, attribs) => {
        // titleAttribs가 객체 자체로 제목을 찾으므로 복사하지 않고 바꿉니다.
        if (attribs.id) attribs.id = `${ANCHOR_PREFIX}${attribs.id}`;
        return { tagName, attribs };
      },
    },
    exclusiveFilter: (frame) =>
      titleAttribs.has(frame.attribs) ||
      (frame.tag === 'input' && frame.attribs.type?.toLowerCase() !== 'checkbox') ||
      (frame.tag === 'img' && !frame.attribs.src),
  }).trim();

  const hasContent = /<img\b/i.test(result) || result.replace(/<[^>]*>/g, '').trim().length > 0;
  return hasContent ? result : undefined;
}
