# ADR-0360: 크롤 수확량 재조정 — 측정이 Jev hesitation 을 확인했다

**상태**: Accepted (오너: 오케스트레이션 위임 *"조정이 필요하면 밸런스 파라미터 수정"*, 2026-12-06)
**날짜**: 2026-12-06
**결정자**: 사용자 (오케스트레이션 디스패치)
**우선순위**: P2 (게임 옵션 · 밸런스)
**선행**: ADR-0358 (크롤 수확) · ADR-0359 (런 안 데이터 금고)

## 컨텍스트 (Context)

ADR-0358/0359가 크롤 수확을 **깊이 1층당 `data_fragment` 1개**로 정하고 런 안 데이터 금고로
옮겼다. 그러나 밸런스 하네스는 크롤을 시뮬하지 않아(금고는 no-ICE, `playRun`이 지나감)
수확량이 **한 번도 측정되지 않았다**. Jev 머지 준비도 리뷰(2026-12-03)가 정확히 이 점을
주저 사유로 들었다(2.33/5).

디스패치가 측정을 지시했다. 기준: **"크롤 1회 평균 수확이 레시피 최소 1개 재료를
충당하는가"**. 최소 레시피는 `data_fragment` 3개(`src/data/recipes.json`).

## 측정 (Measurement)

`web/scripts/crawl_yield_probe.ts` (신규, read-only) — 데이터 금고 잠입을 시뮬한다:
`createDungeonCrawlerFromMission(mission, seed)`로 크롤러를 만들고, 매 턴 down-stairs로 BFS
이동(`tryMovePlayer`가 경로의 몬스터를 자동 공격), 죽을 때까지 하강. 결정적(시드별). 수확은
`crawlYield(deepestLevel)`로 계산한다.

**400 시드 (`aleph_fragment`)**:

| 항목 | 값 |
|---|---|
| 평균 도달 깊이 | **2.02** (p50=2, p90=3, max=5) |
| 사망률 | 100% (하강 정책은 죽음에서 끝) |
| 평균 수확 | **≈2.05 다만 `data_fragment`** |
| 카드(깊이≥3) | 35.5% |
| 최소 레시피(3) 대비 | **0.68× — 충당 NO** |

**판단**: Jev hesitation은 **타당**하다. 크롤은 "파산 시 재충전"으로 설계됐는데
(ADR-0358), 평균 수확이 최소 레시피조차 못 채운다 → 제안의 약속이 여전히 반쯤 거짓.

## 결정 (Decision)

**층당 수확을 1 → 2 `data_fragment` 로 올린다** (`CRAWL_YIELD_PER_FLOOR = 2`).
입구 층(level 0)은 그대로 0개 — 무한 민트 없음(ADR-0323). 카드 임계(깊이 3)는 유지.

**재측정 (400 시드)**:

| 항목 | 값 |
|---|---|
| 평균 수확 | **≈4.04 `data_fragment`** |
| 최소 레시피(3) 대비 | **1.35× — 충당 YES** |

## 결과 (Consequences)

**장점**
- 크롤 1회가 **예산 레시피 1개**를 실제로 충당한다(여유분으로 다음 레시피에 일부 진척).
- 측정 도구가 생겼다(`crawl_yield_probe.ts`) — 후속 튜닝(층당 수확, 카드 임계, 크롤 난이도)을
  수치로 판단할 수 있다.
- 밸런스 하네스 import 그래프 밖이라 **골든은 무영향**(기존 난이도 무회귀).

**비용 / 리스크**
- 상위 레시피(최대 14)는 여전히 **여러 번의 크롤**을 요구한다 — 의도된 저티어 재충전 축.
- 인런 크롤 사망은 런을 끝내지 않으므로(ADR-0359), 크롤은 사실상 **시간 비용의 자원**이다.
  런당 금고 1개(1회성)라 무한 파밍은 막혀 있다.
- 프로브의 "하강 최대" 정책은 **깊이 상한**이다. 신중한 플레이어는 더 얕게 멈출 수 있으므로
  실측 평균은 2.02 이하일 수 있다 → 2/floor 재조정이 더 정당하다.

**검증**
- `scripts/crawl_yield_probe.ts` 400 시드 (before/after).
- 영향 테스트 갱신: `crawl_yield.test.ts` · `crawl_vault.test.ts` · `crawl_dive_wiring.test.ts`.
- 러틴 11/11 · 골든 byte-identical.

## 구현 상태 (2026-12-06)

**Status**: ✅ Implemented

**Evidence**:
- `web/src/core/dungeon/crawl_yield.ts` — `CRAWL_YIELD_PER_FLOOR = 2` (1→2)
- `web/scripts/crawl_yield_probe.ts` (신규) — 측정 프로브(결정적, read-only)
- `web/tests/{crawl_yield,crawl_vault,crawl_dive_wiring}.test.ts` — 2/floor 반영

**검증**: vitest **250 files / 4562 tests** · typecheck 0 · lint 0 error · 러틴 **11/11** ·
balance/gear 골든 byte-identical.

## 영향 받는 항목

- `web/src/core/dungeon/crawl_yield.ts`
- `web/scripts/crawl_yield_probe.ts` (신규)
- `web/tests/crawl_yield.test.ts` · `crawl_vault.test.ts` · `crawl_dive_wiring.test.ts`

## 관련 결정

- ADR-0358 (깊이 수확 — 이 ADR이 그 비율을 재조정)
- ADR-0359 (런 안 데이터 금고 — 수확이 들어가는 곳)
- ADR-0323 (입구 층 0개·죽어도 남음)

## 변경 이력

- 2026-12-06: Accepted (오케스트레이션 디스패치). 측정 후 1→2 `data_fragment`/층.
