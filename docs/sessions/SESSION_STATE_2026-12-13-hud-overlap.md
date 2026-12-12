# 세션 상태 — 2026-12-13 (HUD-D-pad 겹침 수정 + `+N` 라벨 명료화)

> wet_run. 브랜치 `wetrun/hud-overlap-and-more-label`, worktree `~/orca/workspaces/opencodework/wr-hud-overlap` (base = main `bfe2d9f2`).

## 1. `+N` 표기 모호성
`materials ICE Shard 12 · Loose Data 3 +4` 의 `+4` 가 수량처럼 읽힘 → 단어 부착: EN `(+N more)`, KO 재료 `외 N종` / 장비 `외 N개`.
사전 **추가 전용**. `renderer/defeat_debrief.ts fitList()` 접미사 길이를 폭 계산에 반영. 80×50/40×60 EN/KO 단위 테스트 + 긴 목록 PNG 재촬영.

## 2. 모바일 portrait HUD 첫 줄 ↔ D-pad 겹침
- 조사(직전): layered 뷰에서 `canvas.ts drawLayeredHud()` 가 하단 HUD 밴드 좌상단에 `hud[0]` 그림; `input/touch.ts` 의 fixed D-pad 가 같은 좌하단.
- **핵심 사실**: D-pad 버튼 위치는 `input/touch.ts LAYOUTS.portrait` 의 `dpadCenterX/Y`(18vw/75vh) **JS 상수**로 정한다. `layout.ts getLayoutVars()` 의 `--gamepad-area-top/bottom` 은 **어디에서도 소비되지 않는 dead var** → (a)안(그 변수 상향)은 **no-op**.
- (a)안 = D-pad 자체 이동: 위로 → 장면(전투/보드)을 가림(금지 조건) / 아래로 → 화면 밖. 둘 다 불가.
- (b)안 = layered HUD 텍스트의 **좌측 인셋**으로 D-pad 열(≈32vw) 회피. portrait 한정. scene 불변, landscape(side view)는 `drawHud` 경로라 불변.
→ **둘 다 캡처로 비교 후 (b) 채택 예정**(근거 문서화).

## 검증 도구
- 캡처 스펙 `e2e/hud_overlap_shots.spec.ts` — `HUD_SHOTS=1` 일 때만 실행. mobile portrait 화면들 + desktop 1장(불변 확인)을 `docs/design/defeat-comeback/hud-overlap/{before,after}/` 에 저장.
- 합성은 Pillow(PIL 12.2.0)로 before|after 나란히.
- 전체 e2e: `(npm run preview -- --port 5197 --strictPort &)` + `PLAYWRIGHT_BASE_URL=http://localhost:5197 npx playwright test`, 종료 후 5197 정리.

## 파일(예상, ≤15)
- `src/core/i18n.ts`, `src/renderer/defeat_debrief.ts`, `src/renderer/canvas.ts`
- `web/tests/defeat_debrief.test.ts`, `web/tests/` (landscape 불변)
- `web/e2e/hud_overlap_shots.spec.ts`
- `docs/design/defeat-comeback/hud-overlap/README.md` + before/after 합성 PNG
- `docs/design/defeat-comeback/debrief/README.md` 갱신
- `docs/sessions/SESSION_STATE_2026-12-13-hud-overlap.md`

## 다음
캡처 스펙 작성 → before 캡처 → (b) 구현 + after 캡처 → 채택/문서 → task1 라벨 → PNG 재촬영 → gates → 커밋 → status.
