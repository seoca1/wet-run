# 폰트 셀프호스트 + 로딩 후 재그리기 — 구현 (dispatch-26 item 4 / dispatch-29, 2026-12-13)

> **상태: 구현 완료.** `wetrun/font-bundle`. CDN 폰트 → **셀프호스트 JetBrains Mono(OFL)** + `document.fonts` 후 재그리기
> + SW 프리캐시.

## 배경 / 원인 (재현 결과)
- 기존: `index.html` 이 **Google Fonts CDN** 에서 JetBrains Mono 를 로드 → 오프라인/차단망 콜드스타트에서 **폴백 폰트**로 렌더.
- **재현**: 모바일 393×851@2.75, 360×640@2.75, 360×640@DPR1, 데스크톱 — 로컬(폰트 정상 로드)에서는 **글자 잘림(E→F/I→T) 재현 안 됨**.
  하지만 **CDN 차단** 조건에서 구 빌드는 **다른 폰트 face 로 폴백**됨을 재현(글리프 모양 변화). → Muse가 본 "E→F, I→T, y→v" 는
  **폴백 face 의 글리프 차이**로 판단(canvas 클리핑 아님). 셀프호스트가 이를 제거.

## 구현
- `public/fonts/JetBrainsMono.woff2` (variable, 400–700, latin) + `public/fonts/OFL.txt`(SIL OFL 재배포 허용).
- `index.html`: Google `preconnect`/`link` **제거** → 인라인 `@font-face`(`./fonts/JetBrainsMono.woff2`, `font-display: swap`).
- `main.ts`: 부팅 시 `document.fonts.ready.then(draw)` + `loadingdone` 재그리기 → 첫 프레임이 폴백이어도 로드 후 정정.
- `sw.js`: `STATIC_ASSETS` 에 폰트 추가 + `CACHE_NAME` v2→v3(프리캐시로 오프라인 콜드스타트 보장).

## 검증
- **전후 스크린샷**: [`before-after.png`](before-after.png) — CDN 차단 시 `BEFORE`(폴백 face) vs `AFTER`(JetBrains Mono). 모바일.
- e2e `font_bundle.spec.ts`: CDN **차단** 상태에서 (a) 구글폰트 요청 **0건**, (b) `./fonts/JetBrainsMono.woff2` 동일 오리진 로드,
  (c) `document.fonts.check('16px "JetBrains Mono"')` true — 데스크톱·모바일 4/4.
- 단위 `tests/font_bundle.test.ts`: index.html 에 CDN URL 없음 + 셀프호스트 woff2(`wOF2`) 존재.
- typecheck 0 · lint 0 error · format clean · **npm test 4893** · **전체 e2e**(아래) · `playrun.golden.json` 무변화.

## 확인하지 못한 것
- Muse 의 정확한 기기/폴백 폰트에서 "E→F/I→T" 가 나온 글리프 조합(라이브 스크린샷 필요) — 단, CDN 차단 시 폴백 face 로 바뀌는
  원인 자체는 재현·제거됨.
- 실제 **오프라인 PWA 콜드스타트**(SW 설치 후 네트워크 완전 차단)의 캐시 동작은 sw 프리캐시 추가로 보장했으나 e2e 로는 미검증.
