# ADR-0359: 던전 크롤은 런 안의 데이터 금고다 — 메뉴에서 런으로

**상태**: Accepted (오너: *"별도 메뉴가 아니라 게임에서 자연스럽게 진행하는 요소로. 아이템을 얻는 추가 미션처럼"*, 2026-12-02)
**날짜**: 2026-12-02
**결정자**: 사용자 (오너 지시 + AI 설계 선택)
**우선순위**: P2 (게임 옵션 · 런 구조)
**선행**: ADR-0354 (조건부 노출) · ADR-0358 (B 기각 · 깊이 수확) · ADR-0323 (수확은 hoard)

## 컨텍스트 (Context)

ADR-0358에서 크롤을 **메뉴 SIDE JOB 행**으로 두는 A안이 최종 통합이었고, 계약 다리(B)는 기각했다.
오너가 다음을 지시했다:

> "던전 크롤을 별도 메뉴가 아니라 게임에서 자연스럽게 진행하는 요소로 설계하고 싶어.
> 아이템을 얻는 추가 미션처럼."

즉 **메뉴 항목이 아니라 런의 일부**여야 하고, 보상은 **아이템**이어야 한다. 설계 문서 §4-b.3의
C(인런 다이버전)가 가장 가까운 안이었다.

코드를 읽어 통합 지점을 확인했다.

- 런의 매트릭스는 `generateProceduralMatrix()`(BSP → `dungeonToMatrix`)가 만든다. 방 종류에
  `data`("Data Vault")가 이미 있고, `dungeonToMatrix`는 ICE를 `roomType === "ice"`에만 준다.
- `MatrixNode.eventKind`(combat/discovery/trap/cache/rest/merchant)와 도착 결정
  (`encounterDecision`)이 이미 존재하고, 크롤러 화면(`screen: "dungeon"`)은 런 상태가 살아
  있어도 렌더 가능하다(제작/장비 화면과 같은 패턴).
- 밸런스 하네스(`playRun`)는 **ICE 노드만 목표로 삼고 no-ICE 노드는 지나간다**. 그래서 금고를
  no-ICE로 두면 시뮬레이터 골든이 바뀌지 않는다.

## 결정 (Decision)

**크롤은 메뉴를 떠나 런의 "데이터 금고" 노드가 된다. 도착해 ENTER로 잠입하고, 탈출하면
수확이 런에 들어온다.**

1. **금고 배치** (`dungeonToMatrix`): 런마다 **데이터 금고 1개**를 그래프에서 **결정적으로**
   고른다(새 RNG 없음). 조건: `roomType === "data"`, 보스 아님, ICE 없음. 시드가 같으면 같은
   노드 → 저장이 같은 금고를 복원한다. 표시: 글리프 `▤`, 라벨 `DATA VAULT`.
2. **잠입 = 옵션** (`game_input`): 금고 위에서 **경로를 고르지 않은 채 ENTER**하면 잠입한다.
   이동(경로 선택 후 ENTER)은 잠입이 아니다. 도착 메시지가 "Data Vault — ENTER to dive, ↑↓ to
   move on"으로 알려준다. **컨트롤러가 잠입을 소유**한다(리듀서는 크롤러를 만들 수 없다).
3. **보상** (`state/crawl_vault.applyDiveReward`): **깊이 1층당 `data_fragment` 1개**, 그리고
   **깊이 3 이상이면 프로그램 카드 1장**(`offeredCardIds`에서 결정적으로). 입구 층(level 0)은
   0개 — 들어갔다 나오는 것만으로 민트하지 않는다(ADR-0323).
4. **1회성** (`state.divedVaults`): 잠입한 금고는 표시되어 다시 잠입할 수 없다. 저장 슬롯에
   **선택 필드**로 실려 새로고침 파밍도 막는다(구 슬롯은 없어도 로드된다).
5. **메뉴 행 제거**: `dungeon_crawl` 목적지·`menuCrawlOffer`·픽서 `crawl_offer`를 제거한다.
   크롤은 더 이상 타이틀에 없다. (i18n 키는 미사용으로 남겨둔다 — EN/KO 짝은 유지.)
6. **죽음은 런을 끝내지 않는다**: 금고에서 평평해지면(또는 ESC) 런으로 돌아온다. 사이드 잡이
   본 런을 죽이는 것은 과하다. 그때까지의 깊이 수확은 남는다.

**범위 밖**: 크롤의 완료 조건 자체(무한 하강)와 계약 연동(B)은 여전히 범위 밖(ADR-0358).

## 결과 (Consequences)

**장점**
- 크롤이 **런 안의 선택**이 된다: 금고를 만나면 잠입하거나 지나가거나. "필요할 때 나타나는
  옵션" 원칙과 맞는다.
- 수확이 **런의 자원**으로 들어간다 — 재료는 제작, 카드는 다음 셔플. "아이템을 얻는 추가
  미션"에 부합한다.
- **밸런스 골든 무영향**: 금고는 no-ICE이고 하네스는 it을 목표로 삼지 않는다. `balance:check`·
  `gear:check` byte-identical로 확인했다.
- 저장 포맷은 **선택 필드 1개**만 늘어 구 슬롯과 호환된다(`intelNodes` 선례).

**비용 / 리스크**
- **시뮬레이터 사각지대**: 하네스는 잠입을 시뮬하지 않으므로 금고 보상의 밸런스 영향은
  **측정되지 않는다**. 크롤은 실플레이에서만 검증된다(계약 다리와 같은 한계).
- **발견 가능성**: 금고는 도착 메시지와 `▤`/`DATA VAULT` 표시에 의존한다. 튜토리얼은 없다.
- **깊이 수확은 밸런스 레버**다. 1개/층이 적정한지는 별도 측정 과제.
- 메뉴 행이 사라져 **크롤을 모르는 플레이어**는 금고를 만나야 알게 된다(의도된 트레이드오프).

**검증**
- `tests/crawl_vault.test.ts`(9) — 배치 결정성·유일성, 준비 조건, 깊이 보상, 카드 임계,
  1회성, 저장 왕복.
- `balance:check`·`gear:check` byte-identical (하네스 무영향).
- 러틴 11/11 pass · e2e 통과.

## 구현 상태 (2026-12-02)

**Status**: ✅ Implemented

**Evidence**:
- `web/src/core/state/crawl_vault.ts` (신규) — `isCrawlVaultNode` · `crawlVaultReady` · `applyDiveReward` · `CRAWL_CARD_DEPTH`
- `web/src/core/dungeon/dungeon.ts` — `dungeonToMatrix`가 금고 1개를 결정적으로 표시
- `web/src/app/game_input.ts` — 경로 없는 ENTER = 잠입 (`startInRunCrawl`)
- `web/src/app/run_lifecycle.ts` — `startInRunCrawl` (기존 메뉴용 `startDungeonCrawl` 제거)
- `web/src/app/screen_input.ts` — 탈출 시 `applyDiveReward`로 런에 은행
- `web/src/main.ts` — `screen === "dungeon"` 렌더 분기(런 중 크롤러), 메뉴 라우트 제거
- `web/src/core/state/state.ts` · `web/src/save/slot_schema.ts` — `divedVaults` 저장(선택)
- `web/src/renderer/menu_registry.ts` · `menu_profile.ts` · `menu_fixer.ts` — 메뉴 행/추천/패킷 제거
- `web/src/renderer/matrix.ts` · `matrix_nodes.ts` — `▤` / `DATA VAULT` 표시
- `web/tests/crawl_vault.test.ts` (신규, 9)

**검증**: vitest **248 files / 4543 tests** · typecheck 0 · lint 0 error · 러틴 **11/11** ·
balance/gear 골든 byte-identical.

**Notes**: 크롤의 완료 조건(무한 하강)은 그대로다 — 깊이가 곧 수확이라 완료는 필요 없다.
계약 연동(B)은 ADR-0358에서 기각된 상태로 남는다. 설계 원문: `docs/design/menu-interaction-2026-11-28.md` §4-b.3.

## 구현 상태 (2026-12-03 — 독립 검증 후 수정)

**Status**: ✅ Implemented (검증 후 6건 수정)

독립 코드 리뷰가 찾은 실제 결함을 수정했다. **결정 내용은 바뀌지 않는다**(이 절은 상태 주석).

- **배치 정확화**: "런마다 1개" → **최대 1개**. 비-ICE·비-입구·비-보스 방이 있으면 1개,
  그래프가 전부 ICE면 0개(최소 등급의 드문 퇴화 레이아웃). `dungeonToMatrix`가 `data` 방을
  우선하고, 없으면 아무 diveable 방으로 폴백한다.
- **수확 메시지 수정**: `applyDiveReward`가 **수확분만** 합산하도록 수정(이전엔 병합된 hoard
  전체를 "N data pulled"로 표기 — 기존 재료까지 세었다).
- **공유 Mission 변이 제거**: 인런 크롤러가 런의 카탈로그 `Mission` 싱글턴에 `runPhase`를 쓰던
  문제 → `startInRunCrawl`이 **얕은 복사본**을 넘긴다.
- **발견 가능성 수정**: 금고 위에서 보드 프롬프트가 `▸ ENTER TO DIVE THE VAULT · ↑↓ MOVE ON`을
  표시한다(그전엔 도착 메시지가 매트릭스에 렌더되지 않아 안내가 보이지 않았다). 잠입 후 사라진다.
  `renderMatrix`/`MatrixPosition`에 `divedVaults`를 전달한다.
- **죽은 코드 제거**: 도달 불가한 `Evt: DATA VAULT` 분기를 제거했다(그 패널은 cleared 노드에서만 뜬다).
- **테스트 보강**: `crawl_dive_wiring.test.ts`(3 — 잠입 배선·Mission 비변이) ·
  `crawl_vault_render.test.ts`(3 — 프롬프트) · `crawl_vault.test.ts` 확장(폴백·메시지).

**검증**: vitest **250 files / 4551 tests** · typecheck 0 · lint 0 error · 러틴 **10/11** ·
balance/gear 골든 byte-identical. (실패 1은 워크스페이스 audit — 무관한 미커밋 벤치마크 로테이션.)

## 영향 받는 항목

- `web/src/core/state/crawl_vault.ts` (신규) · `web/tests/crawl_vault.test.ts` (신규)
- `web/src/core/dungeon/dungeon.ts` · `web/src/core/types.ts` · `web/src/core/state/state.ts`
- `web/src/save/slot_schema.ts`
- `web/src/app/game_input.ts` · `run_lifecycle.ts` · `screen_input.ts` · `web/src/main.ts`
- `web/src/renderer/menu_registry.ts` · `menu_profile.ts` · `menu_fixer.ts` · `matrix.ts` · `matrix_nodes.ts`

## 관련 결정

- ADR-0354 (조건부 노출 — 크롤을 SIDE JOB으로 옮긴 결정; 이 ADR이 그 행을 없앤다)
- ADR-0358 (B 기각 · 깊이 수확 — 이 ADR이 수확을 런으로 옮긴다)
- ADR-0323 (런 수확은 hoard에 남는다 — 입구 층 0개·죽어도 남는 규칙)
- ADR-0318 (런 = 계약 — 매트릭스/엔딩 규칙은 무변경)

## 변경 이력

- 2026-12-02: Accepted (오너 "런에서 자연스럽게, 아이템을 얻는 추가 미션처럼"). 데이터 금고 구현.
