import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(repoRoot, 'dist');
const failures = [];

function pass(message) {
  console.log(`  OK  ${message}`);
}

function fail(message) {
  failures.push(message);
  console.error(`  FAIL  ${message}`);
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function walk(dir, ignore = new Set()) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignore.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full, ignore));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

function relativePath(file) {
  return path.relative(repoRoot, file).split(path.sep).join('/');
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function stripTags(value) {
  return value.replace(/<[^>]*>/g, '');
}

console.log('1. 빌드 산출물');
const requiredFiles = [
  'dist/index.html',
  'dist/apps/kirok/index.html',
  'dist/apps/hushbox/index.html',
  'dist/privacy/kirok/index.html',
  'dist/notes/index.html',
  'dist/404.html',
];
for (const relative of requiredFiles) {
  if (fs.existsSync(path.join(repoRoot, relative))) pass(`${relative} 존재`);
  else fail(`${relative} 없음`);
}
if (!fs.existsSync(distDir)) {
  console.error('dist/가 없어 검사를 계속할 수 없습니다. 먼저 npm run build를 실행하세요.');
  process.exit(1);
}

console.log('2. 내부 링크 검사');
const htmlFiles = walk(distDir).filter((file) => file.endsWith('.html')).sort();
let internalLinkCount = 0;
const brokenLinks = [];
const attrPattern = /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

function resolveTarget(htmlFile, value) {
  const clean = value.split('#')[0].split('?')[0];
  if (!clean) return null;
  const decoded = decodeURIComponent(decodeEntities(clean));
  let target;
  if (decoded.startsWith('/')) {
    target = path.resolve(distDir, decoded.replace(/^\/+/, ''));
  } else {
    target = path.resolve(path.dirname(htmlFile), decoded);
  }
  if (target !== distDir && !target.startsWith(distDir + path.sep)) {
    return { target, candidates: [] };
  }
  const candidates = decoded.endsWith('/')
    ? [path.join(target, 'index.html')]
    : [target, path.join(target, 'index.html')];
  return { target, candidates };
}

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(attrPattern)) {
    const value = (match[1] ?? match[2] ?? '').trim();
    if (!value) {
      brokenLinks.push(`${relativePath(file)}: 빈 href/src`);
      continue;
    }
    if (value.startsWith('#')) continue;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) continue;
    internalLinkCount += 1;
    const resolved = resolveTarget(file, value);
    if (!resolved) continue;
    const found = resolved.candidates.some(
      (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
    );
    if (!found) brokenLinks.push(`${relativePath(file)} -> ${value}`);
  }
}

if (brokenLinks.length === 0) {
  pass(`HTML ${htmlFiles.length}개에서 내부 href/src ${internalLinkCount}개 모두 실제 파일로 해석`);
} else {
  fail(`깨진 내부 링크 ${brokenLinks.length}개`);
  for (const entry of brokenLinks) console.error(`    - ${entry}`);
}

const sitemapFiles = walk(distDir).filter((file) => /sitemap-\d+\.xml$/.test(file));
let sitemapCount = 0;
const brokenSitemap = [];
for (const file of sitemapFiles) {
  const xml = fs.readFileSync(file, 'utf8');
  for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    sitemapCount += 1;
    let url;
    try {
      url = new URL(decodeEntities(match[1]));
    } catch {
      brokenSitemap.push(match[1]);
      continue;
    }
    if (url.protocol !== 'https:' || url.hostname !== 'minchopa.github.io') continue;
    const resolved = resolveTarget(path.join(distDir, 'index.html'), url.pathname);
    const found = resolved?.candidates.some(
      (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
    );
    if (!found) brokenSitemap.push(url.href);
  }
}
if (brokenSitemap.length === 0) pass(`사이트맵 URL ${sitemapCount}개가 모두 실제 파일로 해석`);
else fail(`사이트맵의 깨진 URL ${brokenSitemap.length}개: ${brokenSitemap.join(', ')}`);

console.log('3. 개인정보처리방침 일치');
const contentFile = path.join(repoRoot, 'src/content/privacy/kirok.md');
const builtPrivacyFile = path.join(distDir, 'privacy/kirok/index.html');
const originalPath = process.env.PRIVACY_SOURCE
  ? path.resolve(process.env.PRIVACY_SOURCE)
  : path.resolve(repoRoot, '..', 'kirok-release', 'PRIVACY_POLICY.md');

if (!fs.existsSync(originalPath)) {
  fail(`방침 원본을 찾을 수 없음: ${originalPath}`);
} else if (!fs.existsSync(contentFile) || !fs.existsSync(builtPrivacyFile)) {
  fail('방침 콘텐츠 또는 빌드 결과 없음');
} else {
  const original = fs.readFileSync(originalPath, 'utf8');
  const content = fs.readFileSync(contentFile, 'utf8');
  const frontmatter = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  const body = frontmatter ? content.slice(frontmatter[0].length) : content;
  if (body === original) {
    pass(`방침 본문이 원본과 바이트 단위로 일치 (${Buffer.byteLength(body, 'utf8')} bytes)`);
  } else {
    const bodyLines = body.split('\n');
    const originalLines = original.split('\n');
    let firstDiff = 1;
    while (
      firstDiff <= Math.max(bodyLines.length, originalLines.length) &&
      bodyLines[firstDiff - 1] === originalLines[firstDiff - 1]
    ) {
      firstDiff += 1;
    }
    fail(`방침 본문이 원본과 다름 (첫 차이 ${firstDiff}번째 줄)`);
  }

  const html = fs.readFileSync(builtPrivacyFile, 'utf8');
  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((match) =>
    decodeEntities(stripTags(match[2])).replace(/\s+/g, ' ').trim(),
  );
  const sectionTitles = [...original.matchAll(/^## (\d+\. .+)$/gm)].map((match) => match[1]);
  if (sectionTitles.length === 8) pass('원본의 절 제목 8개 확인');
  else fail(`원본의 절 제목이 8개가 아님 (${sectionTitles.length}개)`);
  const missingHeadings = [...sectionTitles, 'English summary'].filter(
    (title) => !headings.includes(title),
  );
  if (missingHeadings.length === 0) pass('빌드된 방침 페이지에 8개 절 제목과 English summary 모두 존재');
  else fail(`빌드된 방침 페이지에서 빠진 제목: ${missingHeadings.join(', ')}`);

  const effectiveDate = original.match(/^시행일: (\d{4}-\d{2}-\d{2})/m)?.[1];
  if (!effectiveDate) {
    fail('방침 원본에서 시행일을 찾을 수 없음');
  } else if (
    html.includes(`시행일: ${effectiveDate}`) &&
    html.includes(`<time datetime="${effectiveDate}">${effectiveDate}</time>`)
  ) {
    pass(`빌드된 방침 페이지에 시행일 ${effectiveDate} 표시`);
  } else {
    fail(`빌드된 방침 페이지에 시행일 ${effectiveDate} 표시가 없음`);
  }
}

console.log('4. 비공개 이름·개인정보·시크릿 스캔');
const privateHashLengths = new Map([
  [6, new Set(['1d791747dd6749667e62140bb61b9c16ad8bd1f59e48c4ca38ae3dcda1aa1487'])],
  [7, new Set([
    'd921a3fdf6ae85a25d43a5c8414e8b896dd886b038a4a5213aa97cbb344d1a7a',
  ])],
  [13, new Set(['53882d1e29d14461884256ec0a294f881a88e7feee82dc52585eecba96cdc6db'])],
]);

function scanPrivateNames(text) {
  const hits = [];
  const runs = text.match(/[A-Za-z0-9_.-]+/g) ?? [];
  for (const rawRun of runs) {
    const run = rawRun.toLowerCase();
    for (const [length, hashes] of privateHashLengths) {
      if (run.length < length) continue;
      for (let index = 0; index <= run.length - length; index += 1) {
        const candidate = run.slice(index, index + length);
        if (hashes.has(sha256(candidate))) hits.push(candidate);
      }
    }
  }
  return hits;
}

const sourceFiles = walk(
  repoRoot,
  new Set(['.git', 'node_modules', 'dist', '.astro']),
).sort();
const distFiles = walk(distDir).sort();
const allFiles = [
  ...sourceFiles.map((file) => ({ file, group: 'source' })),
  ...distFiles.map((file) => ({ file, group: 'dist' })),
];

const allowedNoreplyEmails = new Set();
let gitLog = '';
try {
  gitLog = execFileSync('git', ['log', '--format=%an %ae %s'], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  const authorEmails = execFileSync('git', ['log', '--format=%ae'], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
    .split('\n')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  for (const email of authorEmails) {
    if (email.endsWith('@users.noreply.github.com')) allowedNoreplyEmails.add(email);
  }
} catch {
  gitLog = '';
}

const localPathPattern = new RegExp('/' + 'ho' + 'me/', 'gi');
const accountName = os.userInfo().username;
const hostname = os.hostname();
const emailPattern = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const phonePattern = /(?<!\d)(?:0\d{1,2}-\d{3,4}-\d{4}|01[016789]-?\d{3,4}-?\d{4})(?!\d)/g;
const secretPattern = new RegExp(
  [
    ['AI', 'za'].join(''),
    ['s', 'k-'].join(''),
    ['gh', 'p_'].join(''),
    ['github', '_pat_'].join(''),
    ['xox', '[bp]-'].join(''),
    ['BEGIN ', '[A-Z ]*', 'PRIVATE KEY'].join(''),
  ].join('|'),
  'gi',
);

const scanStats = {
  privateNames: 0,
  localPath: 0,
  account: 0,
  hostname: 0,
  email: 0,
  phone: 0,
  secret: 0,
};

function scanText(label, text, isGitLog = false) {
  void isGitLog;
  const privateHits = scanPrivateNames(text);
  if (privateHits.length) {
    scanStats.privateNames += privateHits.length;
    fail(`${label}: 비공개 프로젝트 이름 패턴 ${privateHits.length}건`);
  }

  const localHits = text.match(localPathPattern);
  if (localHits && localHits.length) {
    scanStats.localPath += localHits.length;
    fail(`${label}: 로컬 경로 패턴 ${localHits.length}건`);
  }

  const lower = text.toLowerCase();
  if (accountName && accountName.length >= 3) {
    const count = lower.split(accountName.toLowerCase()).length - 1;
    if (count > 0) {
      scanStats.account += count;
      fail(`${label}: 계정명 패턴 ${count}건`);
    }
  }
  if (hostname && hostname.length >= 3) {
    const count = lower.split(hostname.toLowerCase()).length - 1;
    if (count > 0) {
      scanStats.hostname += count;
      fail(`${label}: 호스트명 패턴 ${count}건`);
    }
  }

  for (const match of text.matchAll(emailPattern)) {
    const value = match[0].toLowerCase();
    if (allowedNoreplyEmails.has(value)) continue;
    scanStats.email += 1;
    fail(`${label}: 이메일 패턴 ${scanStats.email}건`);
  }

  const phoneHits = text.match(phonePattern);
  if (phoneHits && phoneHits.length) {
    scanStats.phone += phoneHits.length;
    fail(`${label}: 전화번호 패턴 ${phoneHits.length}건`);
  }

  const secretHits = text.match(secretPattern);
  if (secretHits && secretHits.length) {
    scanStats.secret += secretHits.length;
    fail(`${label}: 비밀 키 패턴 ${secretHits.length}건`);
  }
}

for (const { file } of allFiles) {
  const label = relativePath(file);
  const pathHits = scanPrivateNames(label);
  if (pathHits.length) {
    scanStats.privateNames += pathHits.length;
    fail(`${label}: 파일 경로에 비공개 프로젝트 이름 패턴`);
  }
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  scanText(label, text);
}

if (gitLog) {
  scanText('git log', gitLog, true);
  pass(`커밋 기록 ${gitLog.split('\n').length}건 스캔`);
} else {
  pass('커밋 기록 없음 (아직 커밋 전)');
}

const totalHits = Object.values(scanStats).reduce((sum, count) => sum + count, 0);
if (totalHits === 0) {
  pass(
    `소스 ${sourceFiles.length}개·dist ${distFiles.length}개·git log에서 비공개 이름·이메일·전화번호·로컬 경로·계정·호스트명·비밀 키 0건`,
  );
}

console.log('5. README 볼드 문법');
const readmePath = path.join(repoRoot, 'README.md');
if (!fs.existsSync(readmePath)) {
  fail('README.md 없음');
} else {
  const readme = fs.readFileSync(readmePath, 'utf8');
  const count = readme.split('**').length - 1;
  if (count === 0) pass('README.md에 별표 두 개 연속 0건');
  else fail(`README.md에 별표 두 개 연속 ${count}건`);
}

if (failures.length > 0) {
  console.error(`\n검사 실패: ${failures.length}개`);
  process.exit(1);
}
console.log('\n모든 검사 통과');
