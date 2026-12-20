# minchopa.github.io

`https://minchopa.github.io`에 배포할 정적 개인 홈페이지입니다. Astro 정적 출력과 순수 CSS로 만듭니다.

## 요구 사항

- Node.js 22.23.4 이상 (GitHub Actions는 Node 24 사용)
- npm

## 로컬 실행과 빌드

```sh
npm ci
npm run dev       # 개발 서버
npm run build     # dist/ 생성
npm run preview   # dist/ 로컬 미리보기
npm run check     # 링크·방침 일치·민감정보 검사
```

`npm run check`는 `dist/`와 방침 원본을 읽으므로 `npm run build` 뒤에 실행합니다. 방침 원본은 기본으로 현재 저장소의 형제 폴더 `../kirok-release/PRIVACY_POLICY.md`를 읽고, 다른 위치라면 환경 변수 `PRIVACY_SOURCE`로 파일 경로를 지정합니다.

## 구조

| 경로 | 내용 |
|---|---|
| `src/pages/` | 홈, 앱 상세, 개인정보처리방침, 기록 목록·상세, 404 라우트 |
| `src/content/apps/` | 앱 소개 마크다운 |
| `src/content/notes/` | 기록·릴리스 노트 마크다운 |
| `src/content/privacy/` | 개인정보처리방침 마크다운 |
| `src/content.config.ts` | 콘텐츠 컬렉션 로더와 zod 스키마 |
| `src/config/site.ts` | 사이트 이름, 소개 문구, GitHub 사용자명, 문의 링크 |
| `src/styles/global.css` | 디자인 토큰과 전체 스타일 |
| `scripts/check.sh`, `scripts/check.mjs` | 완료 기준 검사 스크립트 |
| `.github/workflows/deploy.yml` | GitHub Pages 배포 워크플로 |

## 앱 추가

`src/content/apps/<slug>.md` 파일을 만들고 아래 프런트매터를 채웁니다. 파일 이름이 `/apps/<slug>/` 주소가 됩니다.

필수 필드: `title`, `tagline`, `version`, `status`, `repo`, `featured`, `published`, `order`

선택 필드: `playUrl`, `privacy`, `highlights`

- `published: false` 항목은 홈 목록, 상세 경로, 사이트맵에 나오지 않습니다.
- `published: false`여도 파일은 공개 저장소에 그대로 남습니다. 비공개 프로젝트는 플래그를 쓰지 말고 저장소에 넣지 않습니다.
- `playUrl`이 없으면 Google Play 버튼은 비활성 상태로 표시되고 `status` 문구가 안내로 붙습니다.
- `privacy`에는 `/privacy/kirok/`처럼 사이트 안 방침 경로를 넣습니다.
- `highlights`는 `title`과 `text`를 가진 항목 배열이며 앱 상세의 기능 카드가 됩니다.
- 본문 마크다운은 앱 상세 페이지 아래에 그대로 렌더링됩니다.

## 글 추가

`src/content/notes/<slug>.md` 파일을 만들고 아래 프런트매터를 채웁니다. 파일 이름이 `/notes/<slug>/` 주소가 됩니다.

필수 필드: `title`, `date`, `kind`(`note` 또는 `release`), `published`

선택 필드: `app`(연결할 앱 slug), `summary`

`published: false` 항목은 홈의 최근 기록, 기록 목록, 상세 경로, 사이트맵에 나오지 않습니다. 공개 저장소 노출 규칙은 앱과 같습니다.

## 개인정보처리방침 갱신

방침 갱신 시 `src/content/privacy/kirok.md` 본문을 원본 `../kirok-release/PRIVACY_POLICY.md`와 다시 맞추고 프런트매터의 `sourceCommit`을 갱신한 뒤 `npm run check`로 본문 일치를 확인합니다.

## 디자인과 동작

- 디자인 토큰은 Apple 스타일 디자인 문서의 색·타이포·반경·간격·컴포넌트 값을 `src/styles/global.css`의 CSS 변수로 옮겼습니다.
- 폰트는 Pretendard Variable이며 jsDelivr의 dynamic subset CSS만 외부에서 불러옵니다.
- 테마는 시스템 설정을 따르고, 상단 내비의 토글은 선택을 `localStorage`에 저장합니다. 첫 페인트 전에 `<head>`의 인라인 스크립트가 저장값을 적용합니다.
- 클라이언트 스크립트는 테마용 인라인 스크립트 하나뿐입니다. JavaScript를 끄면 본문은 모두 읽히고 테마는 시스템 설정을 따릅니다.
- 개인정보처리방침의 넓은 표는 페이지가 아니라 표 영역만 가로로 스크롤합니다.

## 배포

`.github/workflows/deploy.yml`이 `main` 푸시와 수동 실행(`workflow_dispatch`) 시 공식 Astro 액션(`withastro/action@v6`)으로 빌드하고 `actions/deploy-pages@v5`로 GitHub Pages에 배포합니다. 권한은 `contents: read`, `pages: write`, `id-token: write`만 사용합니다.

처음 배포하려면 GitHub에 저장소를 만든 뒤 GitHub 저장소의 Settings > Pages > Build and deployment에서 Source를 GitHub Actions로 설정하고 `main` 브랜치를 푸시합니다. 로컬 구현과 커밋까지만 끝낸 상태이며 원격 저장소 생성과 푸시, 배포는 별도 승인 뒤에 진행합니다.

## 검사 항목

`npm run check`는 다음을 확인합니다.

- 빌드 결과의 모든 내부 `href`와 `src`가 실제 파일로 해석되는지
- 방침 콘텐츠 본문이 원본과 정확히 같은지, 빌드된 방침 페이지에 8개 절 제목과 English summary가 있는지
- 소스, `dist/`, 커밋 기록에 비공개 프로젝트 이름·이메일·전화번호·로컬 경로·계정·호스트명·비밀 키 패턴이 없는지
- `README.md`에 굵게 표시용 별표 두 개 연속 문법이 없는지
