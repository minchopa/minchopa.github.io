---
title: Kirok
tagline: 휴대폰 녹음을 알아서 글로 바꾸고 정리해 주는 오픈소스 Android 앱
version: v0.8.0
status: Google Play 출시 준비 중
repo: https://github.com/minchopa/kirok
privacy: /privacy/kirok/
featured: true
published: true
order: 1
highlights:
  - title: 자동 감지
    text: >-
      기기 기본 음성·통화 녹음 폴더에 새 녹음이 생기면 자동으로 전사합니다(설치 이후 녹음만,
      10초 미만 제외). 다른 폴더도 직접 등록할 수 있습니다.
  - title: 멀티 전사 엔진
    text: >-
      이 폰에서 무료로 쓰는 온디바이스 전사, 본인 키로 쓰는 클라우드 API(Google Gemini ·
      MAI-Transcribe 2.5 · 자동 선택), PC 로컬 전사 중 용도와 예산에 맞게 고릅니다.
  - title: 요약·마인드맵·AI 질문
    text: >-
      PC 브리지를 연결하면 통화·회의·강의·메모 템플릿과 내 템플릿으로 요약하고, 여러
      녹음에 한꺼번에 질문합니다. PC에 로그인된 구독 AI CLI를 쓰므로 추가 API 요금이 없습니다.
  - title: PC 자동 저장
    text: >-
      완료된 요약을 PC의 Markdown 폴더, Hindsight, Notion(PC 설정에서 켠 경우)에 자동
      저장합니다. 통화 녹음은 기본 제외이며, 시간당 요약 호출 상한으로 구독 CLI 반복 호출을
      제한합니다.
  - title: 이 기기에 머무는 기록
    text: >-
      녹음·전사문·요약·화자 음성 지문은 휴대폰에만 저장하고 API 키는 Android Keystore로
      암호화합니다. 개발자가 운영하는 서버는 없습니다.
  - title: 백업과 내보내기
    text: >-
      Markdown·PDF·SRT 자막으로 내보내고, PC 백업·.kirokbackup 파일(암호 선택)·Google
      Drive 백업(선택, 기본 꺼짐)으로 새 기기에 복원합니다.
---

## Kirok v0.8.0

Kirok은 휴대폰 녹음과 통화 녹음을 알아서 글로 바꾸고(전사) 정리(요약·마인드맵)하는 오픈소스 Android 앱입니다. Android 13 이상에서 동작하며, 개발자가 운영하는 서버는 없고 현재 UI는 한국어만 지원합니다.

### 이번 버전의 변화

- 이 폰 전사에서 앱 녹음을 포함한 AAC-LC · MP3 · WAV · FLAC 파일을 앱 안의 Rust 디코더(Symphonia, MPL-2.0)로 읽어 더 빠르게 처리합니다.
- 시험 태블릿에서 60분 48kHz 녹음 기준으로 전사 시간이 약 21분에서 5분 10~30초로 줄었고, 정답 자막 기준 정확도 차이는 없었습니다.
- AMR · HE-AAC v1/v2 · Opus 등 그 밖의 형식은 기존 MediaCodec 경로를 그대로 사용합니다. 파일이 중간에 손상돼 Rust 디코더가 멈추면 MediaCodec으로 처음부터 다시 전사합니다.

### 비용

Kirok 자체는 무료입니다. 전사는 이 폰에서 무료(온디바이스)로 하거나, 클라우드 엔진을 고르면 본인 Gemini/MAI 요금이 청구됩니다(월 예산 상한 설정 가능). 요약은 PC에 로그인된 본인 구독을 쓰므로 추가 API 요금이 없습니다.

### 설치

[GitHub Releases](https://github.com/minchopa/kirok/releases)에서 APK를 받아 설치할 수 있습니다. Google Play 출시는 준비 중입니다. 요약까지 쓰려면 같은 Releases에서 PC용 `kirok-bridge`를 받습니다(Linux·macOS·Windows, amd64·arm64).

### 개인정보와 백업

녹음·전사문·요약·화자 음성 지문은 휴대폰에 저장되고, API 키는 Android Keystore로 암호화됩니다. PC 브리지를 연결하지 않으면 전사 텍스트는 휴대폰 밖으로 나가지 않습니다. 백업은 기본 꺼짐이며, PC 백업·`.kirokbackup` 파일·Google Drive 백업을 사용자가 직접 켜거나 만들 때만 동작합니다. 자세한 내용은 [Kirok 개인정보처리방침](/privacy/kirok/)에서 확인할 수 있습니다.
