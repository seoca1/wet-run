# 세션 상태 — 2026-12-13 (증거 PNG 덮어쓰기 방지 / state.message i18n 감사·설계)

> wet_run. 브랜치 `wetrun/message-audit`, worktree `~/orca/workspaces/opencodework/wr-message-audit` (base = main `452c4bbf`).

## 1. 증거 PNG 덮어쓰기 방지 (구현)
`web/e2e/defeat_debrief.spec.ts` 의 `shot()` 이 `docs/design/defeat-comeback/debrief/*.png` 를 e2e 마다 덮어씀 →
`DEBRIEF_SHOTS=1` 일 때만 쓰도록 게이트(기본 실행은 스크린샷 미기록, 단언 유지).
**다른 덮어쓰기 지점 grep 결과**: e2e 스크린샷 경로는 다음뿐 —
- `defeat_debrief.spec.ts` → `docs/.../debrief/` (**추적됨 → 게이트**) 
- `demo-screenshots.spec.ts` → `web/test-results/demo-shots` (gitignored, 안전)
- `encounter_verbs.spec.ts` → `testInfo.outputPath` (test-results, 안전)
- `story_trace.spec.ts` → `web/story-out/` (`.gitignore` 등록, 안전)
- `hud_overlap_shots.spec.ts` → `docs/.../hud-overlap/` (이미 `HUD_SHOTS=1` 게이트)
→ **추가 정리 대상 없음**. e2e 후 `git status` 깨끗 확인 예정.

## 2. state.message 한국어화 감사 + 설계 (문서만, 동작 변경 없음)
산출: `docs/design/message-i18n-audit-2026-12-13.md`.
- 소비자: 쓰는 곳 ≈83(11파일, `state_actions_phases.ts` 42 주도) / 파서 등 내용 의존 읽기 **5곳**(`run_screen.ts` 3 + `ending.ts` 2).
- 핵심 발견: 런 골든 `signatureOf()` = **전체 state JSON 의 FNV-1a 해시**(message 포함) → 포맷 변경 시 골든 전부 깨짐.
- 설계: ① 구조화 저장(`{key,params}`) vs ② 표시 계층 패턴 매핑. **권고 ②**(세이브·골든·파서 불변, 낮은 위험; 불완전 가능).
- 특성화 테스트 추가: `tests/message_format.test.ts`(골든 message 민감도 + 전리품 파서 포맷 계약).
- 첫 슬라이스 제안(미구현): 파서 미의존 정적 메시지 3~5개만 표시 매핑 + EN 바이트 동일 고정.

## 검증
- typecheck·lint·format:check·npm test·balance:check·gear:check·doc_claims.
- **전체 e2e** `(npm run preview -- --port 5197 --strictPort &)` + `PLAYWRIGHT_BASE_URL=http://localhost:5197 npx playwright test`, 종료 후 정리 + `git status` 깨끗.
- 골든/세이브 포맷 불변. Pillar 3 유지.

## 변경 파일 (예상 ≤15)
- `web/e2e/defeat_debrief.spec.ts`(M), `docs/design/defeat-comeback/debrief/README.md`(M: 재촬영 안내)
- `docs/design/message-i18n-audit-2026-12-13.md`(A), `web/tests/message_format.test.ts`(A), `docs/sessions/…`(A)
