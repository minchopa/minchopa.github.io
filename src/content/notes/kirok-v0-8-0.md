---
title: Kirok v0.8.0 릴리스 노트
date: 2026-12-20
kind: release
app: kirok
summary: 이 폰 전사가 앱 안의 Rust 디코더(Symphonia)로 AAC-LC · MP3 · WAV · FLAC 파일을 더 빠르게 처리합니다.
releaseTag: v0.8.0
published: true
---

## 이 폰 전사가 더 빨라졌습니다

Kirok v0.8.0은 온디바이스 전사의 오디오 디코딩 경로를 개선한 릴리스입니다.

- 앱 녹음을 포함한 AAC-LC · MP3 · WAV · FLAC 파일을 앱 안의 Rust 디코더(Symphonia, MPL-2.0)로 읽어 더 빠르게 처리합니다.
- 시험 태블릿에서 60분 48kHz 녹음을 측정한 결과, 전사 시간이 약 21분에서 5분 10~30초로 줄었고 정답 자막 기준 정확도 차이는 없었습니다.
- AMR · HE-AAC v1/v2 · Opus 등 그 밖의 형식은 기존 MediaCodec 경로를 그대로 사용합니다.
- 파일이 중간에 손상돼 Rust 디코더가 멈추면 MediaCodec으로 처음부터 다시 전사합니다.

이전 버전의 전체 변경 내역은 [Kirok 업데이트 기록](https://github.com/minchopa/kirok/blob/main/CHANGELOG.md)에서 확인할 수 있습니다.

---

[Kirok 소개 보기](/apps/kirok/)
