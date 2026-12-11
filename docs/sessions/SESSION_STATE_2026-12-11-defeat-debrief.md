# 세션 상태 — 2026-12-11 (defeat-debrief: C2 최소판)

> 리셋 대비. wet_run 트랙. main = `d19bf587`.

## 배경(머지됨)
- 설계안 `docs/design/defeat-comeback/README.md`: 권고 C1(리매치)+C2(디브리프), 첫 슬라이스=C2. 모델: C1 스텝당 최고, deathWeight 전 안 0.00. Manus 1콜(C2 우선)·Jev choice C 0.66.

## In-flight: 브랜치 `wetrun/defeat-debrief`, worktree `~/orca/workspaces/opencodework/wr-defeat-debrief`
- **구현**: `src/core/state/defeat_debrief.ts`(순수 빌더), `src/renderer/defeat_debrief.ts`(격자 렌더 EN/KO), `core/i18n.ts` `debrief.*` 16키, `tests/defeat_debrief.test.ts`, 캡처 `docs/design/defeat-comeback/debrief/`.
- **미구현(남은 단계)**: 인게임 흐름 연결 — ScreenKind `"defeat_debrief"` + `game_input.runFailed` 에서 state null **전에** 스냅샷 → screen 설정 + 렌더 dispatch + 입력(craft/equip/menu/ESC) + e2e. **런 라이프사이클이라 `playrun.golden.json` 보호 하에 별도 진행**(이번엔 위험 회피로 미연결).

## 핵심 사실
- 죽음 경로: `game_input.ts` `runFailed` → `settleRun`(재료 KEPT) → `host.state=null` → `screen="menu"`.
- 디브리프 값: KEPT=`earnedMaterials(run.inventory.materials, seed.materials)`(settleRun 과 동일 수학), RESET=덱/크레딧, craftable=`recipes.json`(host.recipes).
- i18n: `t(key, language)`; in-run/화면은 `language` 파라미터 패턴(조우 화면 슬라이스 참조).

## 다음
- defeat-debrief 연결(위 남은 단계) → e2e → 오너 문구 검토. 이후 C1(리매치 기억)은 **착수 금지**(디스패치).
