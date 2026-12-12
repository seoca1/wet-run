# 세션 상태 — 2026-12-12 (C2 디브리프 다듬기: 재료 이름 / 긴 목록 / HUD 조사)

> wet_run. 브랜치 `wetrun/debrief-polish`, worktree `~/orca/workspaces/opencodework/wr-debrief-polish` (base = main `b7912280`).
> 직전 병합본(b7912280)의 디브리프 PNG 리뷰에서 나온 3건 + 테스트.

## 완료한 결정/구현
- **재료 표시 이름**: `materials.json`의 `name`(= 제작 화면이 읽는 `MaterialDef.name`과 동일 소스)로 표시.
  `buildDefeatDebrief(..., materialNames)` 추가, `kept.materials` 를 `{id,name,qty}[]` 로. KO 번역 경로는 **없음**(materials.json에 name_ko 0건) → **영어 이름 유지**, 문서 "오너 확인 필요"에 등록.
- **긴 목록**: `fitList(parts, width)` — 넘치면 뒷부분을 숨기고 **` +N`(총 개수)** 을 붙인다. **1줄 유지(세로 공간 절약)** vs 줄바꿈 중 1줄 선택, 이유는 README. 잘려도 총 개수는 항상 표시(정보 손실 없음). 재료·장비 동일 원칙.
- **HUD `DEFEAT` 겹침**: 조사만. 원인 = layered 뷰에서 HUD 밴드(하단 30%, `SCENE_LAYER_RATIO=0.7`)의 첫 줄(`hud[0]`)이 밴드 좌상단에 그려지고, 모바일 D-pad는 `position: fixed` 오버레이(portrait 중앙 18vw/75vh)라 겹침. 모든 pre-game/런 화면 공통(기존 동작). README "알려진 기존 이슈"에 최소수정안+위험 기록.

## 검증 방법(중요)
- **전체 e2e**: `(npm run preview -- --port 5197 --strictPort &)` + `PLAYWRIGHT_BASE_URL=http://localhost:5197 npx playwright test`, 종료 후 5197 정리. baseURL 기본값은 라이브 Pages — 반드시 로컬로.
- web/ gates: typecheck·lint·format:check·npm test·balance:check·gear:check·`python3 -I scripts/check_doc_claims.py`.
- 골든 불변: `playrun.golden.json`/balance/gear. Pillar 3: 부활 affordance 금지.

## 파일
- `src/core/state/defeat_debrief.ts` (builder: materialNames + DefeatMaterial[])
- `src/renderer/defeat_debrief.ts` (fitList + name-aware lines)
- `src/app/game_input.ts` (buildRunDebrief helper, materials 주입)
- `src/renderer/pre_game_screen.ts` (fallback `materials: []`)
- `tests/defeat_debrief.test.ts` (재료 이름=제작 화면, fallback, +N 총개수, 80×50/40×60)
- `e2e/defeat_debrief.spec.ts` (injectKept, 긴 목록 1장 추가)
- `docs/design/defeat-comeback/debrief/README.md` (표시 규칙 + HUD 기존 이슈)
- `docs/design/defeat-comeback/debrief/debrief-filled-*.png` 재촬영 + `debrief-filled-long-mobile-portrait-chromium-en.png` 추가

## 다음
- 전체 e2e 결과 확인 → gates → 커밋 → status. 변경 ≤15파일.
