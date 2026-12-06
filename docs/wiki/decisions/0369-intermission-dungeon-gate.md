# ADR-0369: 인터미션 던전 게이트 — 초기 2계약은 항상, 이후 팩션 ≥10

**상태**: Accepted (오너: 디스패치 *"던전 배치 (B) 계속"* + 직접 확정, 2026-12-06)
**날짜**: 2026-12-06
**결정자**: 사용자 (오너 직접 확정)
**우선순위**: P2 (게임 옵션)

## 컨텍스트 (Context)

인터미션 화면(미션 완료 → 다음 미션 선택 전)은 ADR-0366 배치 B part 1로 착지했다
(커밋 `7605b8a6`, 머지 `b5128254`). 그 구현의 **던전 게이트**는 *아무 팩션이나 TRUSTED(≥20)*
이었다 — ADR에 수치가 없어 `TIER_THRESHOLDS`에서 읽고, 프로브(`faction_reach_probe.ts`)로
"한 계약에 한 팩션이 닿는 최고점 20"을 근거로 삼았다.

그러나 디스패치가 처음부터 명시한 조건은 달랐다:

> 던전 진입 조건: **`contractsCompleted < 2` 항상 / 이후 팩션 ≥10.**

오너가 이 조건을 재확인했다(2026-12-06). 이 ADR은 그 조건을 확정하고, 배치 B part 1의
게이트 규칙(**TRUSTED≥20, `contractsCompleted` 무관**)을 **대체**한다.

## 결정 (Decision)

**인터미션의 던전 행 노출은 두 단계다 — 초기 프로필은 항상, 이후에는 팩션 평판으로.**

1. **초기 2계약은 항상** (`DUNGEON_FREE_CONTRACTS = 2`):
   `contractsCompleted < 2` 이면 **던전 행을 항상 노출**한다. 프로필이 아직 초기라
   크롤을 배우는 구간이므로 팩션 평판을 요구하지 않는다.
2. **이후에는 팩션 ≥10** (`DUNGEON_FACTION_SCORE = 10`):
   `contractsCompleted ≥ 2` 이면 **아무 팩션이든 10 이상**일 때 던전 행을 노출한다.
3. **`contractsCompleted`의 출처**: 프로필의 **지속 카운터**(ADR-0364,
   키 `wetrun_progress`) — 런 종료마다 `noteContractCompleted`가 +1 한다. 런 내 값이 아니다
   (계약 = 런이므로 런이 끝나야 오른다).
4. **순수 함수**: `dungeonGateMet(scores, contractsCompleted)`. 화면·컨트롤러·테스트가
   한 답을 읽는다. 컨트롤러(`game_input.ts`)가 `readPersistentProgress(localStorage)`로
   카운터를 읽어 넘긴다.

**게이트 미충족이면 화면 자체가 뜨지 않는다** — 선택지 하나는 선택이 아니다(ADR-0354).

## 결과 (Consequences)

**장점**
- 초기 플레이어가 **첫 인터미션부터 크롤을 만난다** — 던전이 "발견되는 옵션"이 된다
  (오너 원칙: 옵션은 필요할 때 나타난다).
- 게이트가 **하나의 순수 함수**에 있고 두 입력(카운터·평판)만 읽는다 — 화면도 테스트도 같은 답.
- 팩션 평판이 **후반 던전 접근의 이유**가 된다 — 메타 진행(ADR-0364)과 맞물린다.

**비용 / 리스크**
- 임계값 **10은 티어 경계가 아니다**(TRUSTED=20, NEUTRAL=-19). 그래서 수치를 `TIER_THRESHOLDS`가
  아니라 이 ADR의 상수로 둔다 — "티어 이름"이 아니라 "평판 점수"로 말한다.
- 초기 구간에서는 **팩션 평판이 안 좋아도** 던전이 뜬다 — 의도된 동작(후반 게이트가 목적).
- 던전 노출이 **두 곳**(인터미션 게이트 · 스프롤 맵 힌트, ADR-0368)에서 각각 표현된다.
  스프롤 맵의 구역 조건은 이 ADR의 범위 밖이며 손대지 않는다.

**검증**
- `tests/mission_intermission.test.ts`: 초기(<2) 항상 노출 · 이후 팩션 경계(9/10) ·
  순수 함수 정합 · 컨트롤러 배선(초기=노출, 이후 평판 미달=화면 생략).
- 러틴 11/11 · 골든 무영향(크롤은 하네스 밖).

## 구현 상태 (2026-12-06)

**Status**: ✅ Implemented

**Evidence**:
- `web/src/core/dungeon/intermission_gate.ts` — `dungeonGateMet(scores, contractsCompleted)` ·
  `DUNGEON_FREE_CONTRACTS`(2) · `DUNGEON_FACTION_SCORE`(10). `DUNGEON_GATE_TIER`/`dungeonGateScore`
  (TRUSTED 기반) 제거.
- `web/src/app/game_input.ts` — advance 종료 시 `readPersistentProgress(localStorage).contractsCompleted`
  를 읽어 게이트 계산.
- `web/tests/mission_intermission.test.ts` — 규칙·배선 갱신
- `web/e2e/mission_intermission.spec.ts` — 시드(`contractsCompleted`)로 초기/이후 경로 구동

## 관련 결정

- ADR-0366 (인터미션 화면 + 장비 드롭 — 이 ADR이 그 **게이트 규칙을 대체**)
- ADR-0364 (런 간 메타 진행 — `contractsCompleted`의 출처)
- ADR-0354 (목적지 레지스트리 — "필요할 때 나타난다" 규칙)
- ADR-0359 (런 안 데이터 금고 — 던전이 들어가는 crawl 플로우)
- ADR-0368 (스프롤 맵 힌트 — 별도 조건, 범위 밖)

## 변경 이력

- 2026-12-06: Accepted (오너 직접 확정). 배치 B part 1의 TRUSTED≥20 게이트를 대체.
  초기 2계약 항상 + 이후 팩션 ≥10.
