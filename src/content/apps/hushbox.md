---
title: Hushbox
tagline: 창을 닫으면 작은 데몬만 남는, 가볍고 조용한 데스크톱 메일 클라이언트
version: v0.2.0
status: Linux · Windows
repo: https://github.com/minchopa/hushbox
downloadUrl: https://github.com/minchopa/hushbox/releases
featured: false
published: true
order: 2
highlights:
  - title: 가벼운 상주
    text: >-
      창을 닫으면 메일 화면과 WebView 보조 프로세스가 모두 종료되고, 대기 중 약 10MB를 쓰는
      Rust 데몬만 남습니다.
  - title: 조용한 새 메일 알림
    text: >-
      메일 창이 꺼져 있어도 데몬이 가벼운 Atom 피드로 새 메일을 확인해 알려 줍니다.
  - title: 여러 계정을 트레이에서
    text: >-
      로그인한 모든 계정과 읽지 않은 메일 수를 시스템 트레이에 보여 주고, 계정을 고르면 열린
      창이 그 계정으로 바뀝니다.
  - title: 클릭 한 번 업데이트
    text: >-
      하루에 한 번 새 버전을 확인해 알려 주고, 클릭하면 서명을 검증한 뒤 설치합니다. 새 버전이
      시작되지 않으면 이전 버전으로 되돌립니다.
  - title: 안전한 외부 링크
    text: >-
      앱 안에는 허용된 Google 페이지만 열고, 다른 링크는 주소를 검사한 뒤 시스템 브라우저로
      보냅니다.
  - title: 이 PC에 머무는 세션
    text: >-
      로그인 세션은 내 PC의 사용자 전용 프로필 폴더에 저장됩니다. 데몬은 쿠키를 메모리에만
      두고, 쿠키나 메일 피드 내용을 로그로 남기지 않습니다.
---

## Hushbox 소개

Hushbox는 Rust와 Tauri v2로 만든 오픈소스 데스크톱 웹메일 클라이언트입니다. Linux와 Windows에서 동작하며, 현재 Gmail과 Google Workspace를 지원합니다.

### 두 개로 나눈 구조

- 데몬은 트레이, 알림, 새 메일 확인을 맡아 계속 실행됩니다. GUI 라이브러리를 쓰지 않아 대기 메모리가 작습니다.
- 뷰어는 메일을 볼 때만 실행됩니다. 창을 닫거나 최소화하면 기본 180초 뒤에 종료되어 메모리를 돌려줍니다.
- Wayland에서는 대부분 최소화 상태를 알 수 없어, 창을 닫을 때만 뷰어가 종료됩니다.

### 설치

[GitHub Releases](https://github.com/minchopa/hushbox/releases)에서 운영체제에 맞는 압축 파일을 받아 `hushbox-daemon`과 `hushbox-viewer`를 같은 폴더에 둡니다. Windows는 Windows 10/11에 포함된 WebView2를 사용합니다. 사용자가 쓸 수 있는 폴더에 두어야 앱 안에서 업데이트할 수 있습니다.

### 업데이트

새 버전이 있으면 알림과 트레이 항목으로 알려 주며, 클릭하기 전에는 아무것도 내려받지 않습니다. 확인할 때는 계정 정보 없이 GitHub에 요청 한 번만 보냅니다. 설정 파일에서 `update_check = false`로 끌 수 있습니다.

### 알아 둘 점

- 여러 계정이 하나의 로그인 프로필을 함께 씁니다. 계정을 서로 분리해야 한다면 운영체제 사용자 계정을 나눠 쓰는 편이 안전합니다.
- 세션 쿠키는 일반 브라우저와 같은 수준으로 사용자 폴더에 보관되며, 키링 암호화는 아직 지원하지 않습니다.

Hushbox는 MIT 라이선스로 공개합니다. Gmail과 Google Workspace는 Google LLC의 상표이며, Hushbox는 Google LLC와 제휴하거나 보증을 받은 앱이 아닙니다.
