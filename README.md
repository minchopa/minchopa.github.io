# minchopa.github.io

`https://minchopa.github.io`에 배포되는 정적 개인 홈페이지입니다. Astro 정적 출력과 순수 CSS로 만듭니다. 공개 GitHub 저장소의 최신 릴리스와 공개 앱 정보는 빌드 시 GitHub Public API로 자동 반영됩니다.

## 요구 사항

- Node.js 22.23.4 이상 (GitHub Actions는 Node 24 사용)
- npm

## 로컬 실행과 빌드

```sh
npm ci
npm run dev       # 개발 서버
npm run build     # dist/ 생성 (GitHub Public API 빌드 타임 조회)
npm run preview   # dist/ 로컬 미리보기
npm test          # README 변환 단위 테스트
npm run check     # 링크·방침 일치·민감정보 검사
```

`npm run build`는 빌드 타임에 GitHub Public API를 호출합니다. 환경 변수 `GITHUB_TOKEN`이 있으면 `Authorization: Bearer` 헤더를 붙이고, 없으면 무인증 공개 API를 호출합니다. 네트워크 오류나 rate limit이면 빌드를 실패시키지 않고 로컬 `src/content/` 데이터로 폴백합니다. 테스트용으로 `GITHUB_API_BASE` 환경 변수로 API 기본 주소를 바꿀 수 있습니다.

`npm run check`는 `dist/`와 방침 원본을 읽으므로 `npm run build` 뒤에 실행합니다. 방침 원본은 기본으로 현재 저장소의 형제 폴더 `../kirok-release/PRIVACY_POLICY.md`를 읽고, 다른 위치라면 환경 변수 `PRIVACY_SOURCE`로 파일 경로를 지정합니다.

## 구조

| 경로 | 내용 |
|---|---|
| `src/pages/` | 홈, 앱 상세, 개인정보처리방침, 기록 목록·상세, 404 라우트 |
| `src/content/apps/` | 앱 소개 마크다운 |
| `src/content/notes/` | 기록·릴리스 노트 마크다운 |
| `src/content/privacy/` | 개인정보처리방침 마크다운 |
| `src/lib/github.ts` | GitHub Public API 조회, 공개 앱 선정, 최신 릴리스·방침 수집, 폴백 |
| `src/lib/readme.ts` | 원격 README HTML 정화, 상대 주소의 GitHub 절대 주소 변환 |
| `src/lib/github-loaders.ts` | GitHub 자동 수집 데이터를 콘텐츠 컬렉션으로 적재 |
| `src/lib/site-data.ts` | 로컬 콘텐츠와 GitHub 자동 수집 데이터 병합, 중복 제거 |
| `src/content.config.ts` | 콘텐츠 컬렉션 로더와 zod 스키마 |
| `src/config/site.ts` | 사이트 이름, 소개 문구, GitHub 사용자명, 문의 링크 |
| `src/styles/global.css` | 디자인 토큰과 전체 스타일 |
| `scripts/check.sh`, `scripts/check.mjs` | 완료 기준 검사 스크립트 |
| `.github/workflows/deploy.yml` | GitHub Pages 배포 워크플로 |

## 앱 추가

`src/content/apps/<slug>.md` 파일을 만들고 아래 프런트매터를 채웁니다. 파일 이름이 `/apps/<slug>/` 주소가 됩니다.

필수 필드: `title`, `tagline`, `version`, `status`, `repo`, `featured`, `published`, `order`

선택 필드: `playUrl`, `downloadUrl`, `privacy`, `highlights`

- `published: false` 항목은 홈 목록, 상세 경로, 사이트맵에 나오지 않습니다. 공개 GitHub 저장소여도 자동 노출하지 않습니다.
- `published: false`여도 파일은 공개 저장소에 그대로 남습니다. 비공개 프로젝트는 플래그를 쓰지 말고 저장소에 넣지 않습니다.
- `downloadUrl`은 Google Play에 올리지 않는 앱(데스크톱 앱 등)의 다운로드 주소입니다. `playUrl`이 없고 이 값이 있으면 다운로드 버튼으로 표시합니다.
- 둘 다 없으면 Google Play 버튼은 비활성 상태로 표시되고 `status` 문구가 안내로 붙습니다.
- `privacy`에는 `/privacy/kirok/`처럼 사이트 안 방침 경로를 넣습니다.
- `highlights`는 `title`과 `text`를 가진 항목 배열이며 앱 상세의 기능 카드가 됩니다.
- 본문 마크다운은 앱 상세 페이지 아래에 그대로 렌더링됩니다. 최신 버전·릴리스 날짜·링크는 GitHub API 최신값이 우선합니다.

## 글 추가

`src/content/notes/<slug>.md` 파일을 만들고 아래 프런트매터를 채웁니다. 파일 이름이 `/notes/<slug>/` 주소가 됩니다.

필수 필드: `title`, `date`, `kind`(`note` 또는 `release`), `published`

선택 필드: `app`(연결할 앱 slug), `summary`, `releaseTag`, `releaseUrl`

`published: false` 항목은 홈의 최근 기록, 기록 목록, 상세 경로, 사이트맵에 나오지 않습니다. 공개 저장소 노출 규칙은 앱과 같습니다.

## 공개 앱·릴리스 자동 업데이트

빌드 시 `src/lib/github.ts`가 `https://api.github.com/users/minchopa/repos?type=public&per_page=100&sort=updated`를 조회하고, 선정된 공개 저장소의 최신 비-드래프트 Release를 합칩니다. 이 과정은 무료 GitHub Actions 빌드 안에서만 실행됩니다.

- 제외: `minchopa.github.io` 본인 저장소, `fork`, `archived`, `private` 저장소, 그리고 로컬 앱 파일이 `published: false`인 저장소.
- 선정: 제외 뒤 ① `src/content/apps/<slug>.md`에 `published: true`로 등록된 앱, 또는 ② GitHub Release가 1개 이상이거나 저장소 topics에 `app` 또는 `homepage`가 있는 공개 저장소.
- 기존 로컬 앱: 마크다운의 소개·기능·메타데이터는 유지하고 최신 버전·릴리스 날짜·릴리스 URL·첫 줄 요약만 GitHub API 최신값으로 바꿉니다. `kirok`의 로컬 개인정보처리방침 본문은 기존 파일을 그대로 유지합니다.
- 신규 공개 앱: 로컬 마크다운이 없으면 저장소 이름·설명·topics·homepage·최신 Release로 홈 카드와 `/apps/<repo>/` 상세를 자동 생성합니다. 로컬 방침 파일이 없고 저장소 루트에 `PRIVACY_POLICY.md`가 있으면 빌드 시 가져와 `/privacy/<repo>/`를 생성하고 앱 상세에 연결합니다.
- 신규 공개 앱의 본문: 저장소 `README.md`를 빌드 시 읽어 상세 페이지 본문으로 씁니다. 첫 제목인 H1은 빼고, 상대 링크와 이미지는 GitHub `blob`·`raw` 절대 주소로 바꾸며, 스크립트 등 허용하지 않은 HTML은 제거합니다. README가 없거나 조회·렌더링에 실패하면 빌드를 멈추지 않고 요약 본문을 보여 줍니다(예약 배포에서도 같습니다). `src/content/apps/<slug>.md`를 만들면 그 파일이 우선합니다.
- 최근 기록: 공개 앱의 최신 릴리스가 `/notes/<앱>-<태그>/` 항목으로 홈 최근 기록과 `/notes/`에 최신순으로 합쳐집니다. 같은 앱·태그의 로컬 릴리스 노트(`releaseTag`)가 있으면 로컬 글을 우선해 중복을 피합니다.
- 공개 저장소의 새 앱을 노출하려면 저장소를 Public으로 공개하고 topics에 `app` 또는 `homepage`를 넣거나 Release를 발행하면 됩니다. 홈페이지 코드는 수정하지 않아도 됩니다.
- 연결 오류와 5xx 응답은 최대 3번까지 시도합니다. 그래도 실패하거나 rate limit이면 자동 수집 결과를 비우고 로컬 `src/content/` 앱·글·방침만으로 빌드합니다.
- 예약 배포는 예외입니다. `GITHUB_SNAPSHOT_REQUIRED=true`가 설정돼 있어 API가 실패하면 빌드를 실패시키고, 이미 배포된 사이트를 그대로 둡니다.
- 로컬 앱은 프런트매터의 `repo` 주소 또는 파일 이름으로 저장소와 연결합니다. `repo`가 다른 계정이나 다른 호스팅이면 로컬 정보만으로 표시합니다.
- 릴리스 날짜는 한국 시간 기준으로 표시합니다.

## 개인정보처리방침 갱신

방침 갱신 시 `src/content/privacy/kirok.md` 본문을 원본 `../kirok-release/PRIVACY_POLICY.md`와 다시 맞추고 프런트매터의 `sourceCommit`을 갱신한 뒤 `npm run check`로 본문 일치를 확인합니다.

## 디자인과 동작

- 디자인 토큰은 Apple 스타일 디자인 문서의 색·타이포·반경·간격·컴포넌트 값을 `src/styles/global.css`의 CSS 변수로 옮겼습니다.
- 폰트는 Pretendard Variable이며 jsDelivr의 dynamic subset CSS만 외부에서 불러옵니다.
- 테마는 시스템 설정을 따르고, 상단 내비의 토글은 선택을 `localStorage`에 저장합니다. 첫 페인트 전에 `<head>`의 인라인 스크립트가 저장값을 적용합니다.
- 클라이언트 스크립트는 테마용 인라인 스크립트 하나뿐입니다. JavaScript를 끄면 본문은 모두 읽히고 테마는 시스템 설정을 따릅니다.
- 개인정보처리방침의 넓은 표는 페이지가 아니라 표 영역만 가로로 스크롤합니다.

## 배포

`.github/workflows/deploy.yml`은 `main` 푸시, 수동 실행(`workflow_dispatch`), 6시간마다 실행되는 스케줄(`cron: '0 */6 * * *'`, KST 03:00·09:00·15:00·21:00)에 공식 Astro 액션(`withastro/action@v6`)으로 빌드하고 `actions/deploy-pages@v5`로 GitHub Pages에 배포합니다. 빌드 스텝에는 `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}`만 전달하며 별도 PAT는 쓰지 않습니다. 권한은 `contents: read`, `pages: write`, `id-token: write`만 사용합니다.

새 저장소에 처음 배포할 때는 Settings > Pages > Build and deployment에서 Source를 GitHub Actions로 설정하고 `main` 브랜치를 푸시합니다.

## 검사 항목

`npm run check`는 다음을 확인합니다.

- 빌드 결과의 모든 내부 `href`와 `src`가 실제 파일로 해석되는지
- 방침 콘텐츠 본문이 원본과 정확히 같은지, 빌드된 방침 페이지에 8개 절 제목과 English summary가 있는지
- 소스, `dist/`, 커밋 기록에 비공개 프로젝트 이름·이메일·전화번호·로컬 경로·계정·호스트명·비밀 키 패턴이 없는지
- `README.md`에 굵게 표시용 별표 두 개 연속 문법이 없는지
