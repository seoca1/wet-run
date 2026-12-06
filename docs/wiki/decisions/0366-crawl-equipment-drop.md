# ADR-0366: 던전 깊이 장비 드롭 — 인터미션 화면은 후속

**상태**: Accepted (오너: 디스패치 *"던전 배치 (B) 계속"*, 2026-12-06)
**날짜**: 2026-12-06
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (게임 옵션)

## 컨텍스트 (Context)

디스패치 "던전 배치 B": (1) 인터미션에서 던전 진입(팩션 조건), (2) 깊이 기반 장비 드롭.
코디네이터가 `(C)→(B)` 순서를 확정했고, 메타 5단계(런 사이 화면)가 먼저 착지했다
(ADR-0364, 커밋 5ffd01a2). 인터미션 화면은 그 화면 언어를 공유한다.

ADR-0358/0359가 크롤 수확을 **`data_fragment`(깊이 기반)** 로 정의했고, ADR-0360이 비율을
2/층으로 재조정했다. 장비는 **수확 경로에 없었다** — 재료만 있고 장비·카드 축은 별개였다.

## 결정 (Decision)

**던전 깊이가 장비를 드롭한다. 인터미션 화면은 다음 슬라이스로 둔다.**

1. **드롭 규칙** (`core/dungeon/crawl_yield.ts`):
   - 1–2층 → 재료만(기존).
   - **3–4층 → T1–T2 장비, 25%** (`CRAWL_DROP_CHANCE`).
   - **5층+ → T2–T3 장비, 25%**.
   - `crawlEquipmentDrop(level, roll)` — **순수 함수**. 하나의 `roll`이 (a) 확률(≥0.25면 없음)과
     (b) 밴드 내 선택(roll/0.25 → 인덱스)을 함께 결정한다. 카탈로그 티어는
     `equipment_catalog.ts`에서 필터(디스패치의 `items.json`은 존재하지 않음).
2. **반영 경로**: `applyDiveReward(state, depth, roll=1)`이 드롭을 `state.droppedEquipment`에
   넣는다 → **런 종료 시 owned 장비로 귀속**(ADR-0329). 기본 `roll=1`은 드롭 없음 —
   순수 테스트가 안정적으로 유지된다. 실제 롤은 `bankAndLeaveCrawl`이 `Math.random()`으로 준다.
3. **인터미션 화면은 보류**: 미션 완료 지점과 선택지("다음 미션으로"/"던전 탐색", 팩션 조건)는
   `between_contract` 화면 언어로 후속 구현한다. 이 ADR은 드롭만 확정한다.

## 결과 (Consequences)

**장점**
- 크롤이 재료에 더해 **장비 축**을 제공한다 — 메타 진행(장비가 전투를 지배, 덱 vs 장비 프로브)과
  맞물린다. 깊이를 강요하되 상한은 자연스럽다(생존).
- 드롭 규칙이 **순수 함수**라 시드 RNG 아래 결정적이고, 테스트가 확률·티어 밴드를 고정한다.
- 밸런스 하네스 밖(크롤은 시뮬되지 않음) → 골든 무영향.

**비용 / 리스크**
- **드롭률·티어는 밸런스 레버**다. 25%가 적정한지는 실플레이 측정 대상(하네스 밖).
- 드롭된 장비는 **런 종료 시 귀속**되므로, 사망해도(T1–T3) 일부 남는다 — ADR-0323의 규칙과 일치.
- 인터미션 화면이 없으면 던전 진입은 여전히 **런 안의 데이터 금고**(ADR-0359)뿐이다.

**검증**
- `tests/crawl_equipment_drop.test.ts`(4): 2층 이하 없음, 확률 경계, 3–4층 T1–T2, 5층+ T2–T3.
- 러틴 11/11 · 골든 무영향.

## 구현 상태 (2026-12-06)

**Status**: ✅ Implemented (장비 드롭 + 인터미션 화면)

**Evidence**:
- `web/src/core/dungeon/crawl_yield.ts` — `crawlEquipmentDrop` · `CRAWL_DROP_CHANCE`
- `web/src/core/state/crawl_vault.ts` — `applyDiveReward(state, depth, roll)` → `droppedEquipment`
- `web/src/app/screen_input.ts` — `Math.random()` 롤
- `web/tests/crawl_equipment_drop.test.ts` (신규)
- **인터미션 화면 (배치 B part 1)**:
  - `web/src/core/dungeon/intermission_gate.ts` (신규) — `dungeonGateMet` · `dungeonGateScore` · `intermissionChoices`
  - `web/src/renderer/between_contract.ts` — `renderMissionIntermission` (같은 화면 언어)
  - `web/src/app/game_input.ts` — advance 종료 시 게이트 계산 → `mission_intermission`
  - `web/src/main.ts` — 화면 렌더 분기
  - `web/tests/mission_intermission.test.ts` (신규, 18) · `web/e2e/mission_intermission.spec.ts` (신규, 2)

**Notes**:
- **게이트 = 아무 팩션이나 TRUSTED(≥20)**. ADR에 수치가 없어 `TIER_THRESHOLDS`에서 읽는다.
  근거: `web/scripts/faction_reach_probe.ts` — 한 계약 안에서 한 팩션이 닿는 최고 점수는 **20**,
  FRIENDLY(50)는 한 계약으로는 도달 불가(런 간 누적이 필요, ADR-0364).
- **⚠️ 2026-12-06 갱신: 이 게이트 규칙은 [ADR-0369](./0369-intermission-dungeon-gate.md)가 대체한다**
  (초기 2계약 항상 / 이후 팩션 ≥10). 위 TRUSTED 규칙은 배치 B part 1 시점의 기록으로 남긴다.
- **인터미션은 다리 사이(advance 직후)** 에만 뜬다. 런이 살아 있어 기존 crawl 플로우
  (`startInRunCrawl` → `applyDiveReward`)로 **장비 드롭이 실제로 작동**한다. 런 종료
  `between_contract`(state=null)는 KEPT/RESET 그대로 — 그 지점의 크롤은 호드 수확뿐이고 드롭이 없다.
- **게이트 미충족이면 화면 자체가 뜨지 않는다** — 선택지 하나는 선택이 아니다(ADR-0354 규칙).
- ESC = 기본값(다음 미션). 던전은 ENTER로 명시 선택했을 때만 들어간다.
- 드롭률·티어는 여전히 밸런스 레버(하네스 밖) — 이 슬라이스는 밸런스를 움직이지 않는다.

## 관련 결정

- ADR-0358 (크롤 수확 — 재료 축) · ADR-0360 (수확 재조정)
- ADR-0359 (런 안 데이터 금고 — 드롭이 반영되는 곳)
- ADR-0329/0346 (소유 장비 귀속 — `droppedEquipment`의 출처)
- ADR-0364 (메타 진행 — 인터미션 화면 언어의 기준)

## 변경 이력

- 2026-12-06: Accepted (디스패치 "배치 B"). 장비 드롭 구현, 인터미션 화면 보류.
- 2026-12-06: 구현 상태 갱신 — 인터미션 화면(배치 B part 1) 구현. §3의 결정 내용은 불변, 보류가 구현으로 해소됨.
