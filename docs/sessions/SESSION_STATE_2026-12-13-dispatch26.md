# 세션 상태 — 2026-12-13 (dispatch-26: Muse 검증 실패 5건 대응)

> wet_run. main = `c9385d37`. 브랜치별 worktree: item1 `wetrun/esc-confirm` (`~/orca/workspaces/opencodework/wr-esc-confirm`).
> 각 항목 **별도 브랜치**, push·merge 금지, web 단위 테스트 + e2e 통과 근거 필요. 공개 배포 금지.

## 0. 사전 조사 — Muse 05:34/05:39 `[요청·opencode]` 수신 여부
- **이 터미널(orca mailbox)에는 도착 안 함**: dispatch-26(coordinator)만 있었고, Muse 요청 없음.
- **task-router 로그**(`~/.hermes/logs/task-router.log`)에도 ESC/챕터/Storage/폰트 관련 `[요청·opencode]` 없음 —
  `[요청·opencode]` 항목은 모두 무관(블로그 LaunchAgent·audit·orca probe).
- → 요청이 **라우팅/전달 단계에서 멈춤**(터미널 미수신). 라우터 내부 원인 규명은 task-router 소관.

## 1. 전투 중 ESC/Q 확인 UI (진행) — `wetrun/esc-confirm`
- 현황: `KEYBOARD_MAPPING`: `Escape`·`q` → `jack_out`. 전투에서 `applyCombatAction` jack_out → **즉시 사망**
  (`runPhase:"dead", phase:"defeat"`, message "Jacked out — mission failed"). 가상 패드 B 버튼 → jack_out.
- 설계(골든·세이브 불변):
  - **호스트 필드** `quitConfirm: boolean`(GameState 아님 → 골든/세이브 무관).
  - `game_input.ts handleGameAction` 초기(비트 카드 다음): 전투 중(`runPhase==="combat" && phase==="combat"`)이면
    `jack_out` 을 **가로챔** — 미확인이면 다이얼로그 open, 확인 중이면 **취소**(전투 복귀). 확인 중 `confirm` → `action` 을
    `{type:"jack_out"}` 로 바꿔 기존 사망→debrief 경로로 진행.
  - 렌더: main.ts 전투 경로(`composeCombatScreen` 뒤)에서 `quitConfirm` 이면 `overlayQuitConfirm(grid)` 로 중앙 확인 패널.
  - Pillar 3/ADR-0264/0263 유지(사망 흐름·정산·retire 불변), 새 보상/부활 없음.
- 테스트: 단위(결정 헬퍼 + 렌더 폭) + e2e(전투 ESC → 확인 표시, 취소 → 전투 복귀, 확인 → 데스/debrief).
- 영향 스펙: `e2e/encounter_verbs.spec.ts`(JACK OUT 이 전투가 보드라 무관), `e2e/defeat_debrief.spec.ts`(전투 사망 경로는 hp0 방식 → 영향 확인).

## 2~4. (대기)
- 2 챕터 순서 고정(셔플 제거, 진행률 60% 정체·튜토리얼 Step1/6 원인).
- 3 Storage/PWA UNAVAILABLE 표시 오류(작게).
- 4 폰트 로컬 번들(JetBrains Mono) + `document.fonts` 후 재그리기(범위 크면 설계만).
- main `452c4bbf` 에서 모바일 HUD 겹침 수정 완료(이번 범위 아님).

## 검증
- typecheck·lint·format:check·npm test·balance:check·gear:check·doc_claims + 전체 e2e(5197 정리, git status 깨끗).
- 골든(`playrun.golden.json`)·세이브 포맷·Pillar 3 불변.
