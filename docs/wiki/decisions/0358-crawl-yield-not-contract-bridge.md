# ADR-0358: 던전 크롤은 계약 다리가 아니라 유인이다 — B 기각, 수확 구현

**상태**: Accepted (오너: *"위임할게"*, 2026-11-30)
**날짜**: 2026-11-30
**결정자**: 사용자 (AI 위임)
**우선순위**: P2 (메뉴 표면 · 게임 옵션)
**선행**: ADR-0354 (조건부 노출 — 크롤은 SIDE JOB), ADR-0323 (런 수확은 hoard에 남는다)

## 컨텍스트 (Context)

설계 문서(`docs/design/menu-interaction-2026-11-28.md` §4-b.3)는 던전 크롤 통합을 세 안으로
나눴다: **A** 픽서 사이드 잡, **B** 3미션 계약의 한 다리, **C** 인런 다이버전. 권고는
"A로 시작, B를 목표로"였다. A는 ADR-0354에서 착지했다(메뉴 행 제거 → SIDE JOB +
`menuCrawlOffer(profile)`). 남은 것은 B였다.

B를 구현하려고 코드를 읽었고, **B가 문서가 가정한 것보다 훨씬 비어 있다**는 것을 확인했다.

1. **크롤에는 완료 조건이 없다.** `DungeonCrawler.isGameOver()`는 `playerHp <= 0` 하나뿐이다
   (`dungeon_crawler_core.ts:215`). 계단은 더 깊이 내려갈 뿐이고, "다 끝냈다"는 상태가 없다.
   계약의 한 다리는 *완료*가 있어야 끝나는데, 완료가 없다.
2. **크롤에는 수확이 없다.** 세 아이템(`HEALTH_POTION`·`ENERGY_CELL`·`DATA_CHIP`)은 모두
   소모품이다 — 회복·알람 감소. 인벤토리·재료로 넘어가는 경로가 없다. 즉 크롤을 깨도
   계약에 낼 것이 없다.
3. **계약 다리는 엔딩 규칙과 맞물린다.** `CONTRACT_LENGTH = 3`이고 `liberation` 엔딩은
   `missionsFinished >= 3`에서 열린다(`campaign.ts:29`). 크롤을 한 다리로 넣으면
   `missionsFinished` 계산과 엔딩 게이트를 함께 고쳐야 한다.

그리고 더 근본적인 문제: **B는 오너의 원칙과 반대다.** 오너의 지시는 "옵션들은 필요할 때
나타나는 방식"이었다. 계약의 한 다리는 크롤을 **필수 경로**로 만든다. 선택적으로 나타나는
옵션이 아니라, 매 계약마다 지나가야 하는 관문이 된다. A는 원칙을 지키고, B는 어긴다.

## 결정 (Decision)

1. **B를 기각한다.** "크롤은 계약의 한 다리"는 채택하지 않는다. 근거는 위의 세 가지 코드
   사실 + 원칙 충돌이다. 재검토 조건: 오너가 **크롤 자체를 재설계**할 때(완료 조건·수확
   경제·계약 연동을 한 문서에서 결정). 그때는 새 ADR로 다룬다.
2. **A가 최종 통합이다.** 크롤은 메뉴 목적지가 아니라, 필요할 때 나타나는 픽서의 사이드 잡.
3. **A의 빈 구멍을 메운다 — 크롤의 수확.** A의 조건은 "재료가 0일 때"인데, 크롤이 아무것도
   주지 않으면 그 제안은 **거짓말**이다. 깨진 플레이어에게 "옛 서버가 열려 있어"라고
   권해 놓고 아무것도 안 주는 셈이다. 깊이를 수확으로 정의한다:
   - **깊이 1층당 `data_fragment` 1개.** 입구 층(level 0)은 0개 — 들어갔다 나오는 것만으로
     재료를 찍어내지 않는다(ADR-0323의 "잭인 직후 잭아웃은 아무것도 민트하지 않는다" 규칙).
   - **죽어도 남는다.** 평평해져도(flatline) 잭아웃해도 hoard에 들어간다. ADR-0323의
     "이기든 지든 런이 남긴 것은 남는다"를 따른다.
   - **제안이 스스로 닫힌다.** 재료가 생기면 `menuCrawlOffer`(저장 없음 + 재료 0)가 거짓이
     되어 크롤 행이 사라진다. 파산 → 크롤 → 재충전 → 제안 소멸의 고리가 닫힌다.

**이번 슬라이스 범위**: B 기각 결정 + 수확 구현(`core/dungeon/crawl_yield.ts` + 화면 배선).
크롤의 완료 조건·계약 연동은 손대지 않는다.

## 결과 (Consequences)

**장점**
- A의 제안이 **사실이 된다**. 크롤을 권하는 이유와 크롤의 보상이 일치한다.
- 크롤이 죽은 화면에서 **경제의 일부**가 된다. 깊이 = 재료라는 단순한 계약.
- 계약·엔딩 규칙을 건드리지 않는다. `missionsFinished`·`CONTRACT_LENGTH`·`liberation` 게이트
  모두 그대로다.
- 순수 함수(`crawlYield`·`bankCrawlYield`)라 테스트가 쉽고, 화면 핸들러는 얇게 유지된다.

**비용 / 리스크**
- 깊이 수확은 **밸런스 레버**다. `data_fragment` 1개/층이 크롤을 얼마나 매력적으로 만드는지는
  측정하지 않았다. 크롤은 계약이 아니라 사이드 잡이므로 balance 하네스 밖이다.
- **죽어도 남는다**는 결정은 크롤을 "죽어도 이득"으로 만든다. 입구 층 0 수확으로 무한 민트는
  막았지만, 1층만 내려가 죽어도 1개는 남는다. 필요하면 상한을 두는 후속 결정이 있다.
- B를 기각했으므로 **크롤은 계약의 서사에 등장하지 않는다.** 픽서 한 줄이 전부다.

**검증**
- `tests/crawl_yield.test.ts` — 순수 함수 12건(깊이 0·1·3·음수·NaN·소수, 병합, 화면 은행).
- 러틴 11/11 pass · e2e 110 passed / 6 skipped · balance/gear 골든 byte-identical.

## 구현 상태 (2026-11-30)

**Status**: ✅ Implemented (수확 + B 기각)

**Evidence**:
- `web/src/core/dungeon/crawl_yield.ts` (신규) — `crawlYield(level)` · `bankCrawlYield(inventory, level)`
- `web/src/app/screen_input.ts` — `bankAndLeaveCrawl()`: flatline·jack-out 양쪽에서 hoard에 은행 + `writeWalletMaterials`
- `web/tests/crawl_yield.test.ts` (신규, 12 tests)

**검증**: vitest **247 files / 4538 tests** · typecheck 0 · lint 0 error · 러틴 **11/11** ·
e2e **110 passed / 6 skipped** · balance/gear 골든 byte-identical.

**Notes**: `handleDungeonInput`의 `cancel`(ESC 아님, 취소)은 화면을 떠나지 않는다 — 그대로.
크롤의 완료 조건·계약 다리(B)는 기각 상태이며, 재검토는 오너의 크롤 재설계 결정 이후다.

## 영향 받는 항목

- `web/src/core/dungeon/crawl_yield.ts` (신규)
- `web/src/app/screen_input.ts`
- `web/tests/crawl_yield.test.ts` (신규)
- `docs/design/menu-interaction-2026-11-28.md` (상태 줄)

## 관련 결정

- ADR-0354 (목적지 레지스트리 + 조건부 노출 — 크롤을 SIDE JOB으로 옮긴 결정)
- ADR-0323 (런 수확은 hoard에 남는다 — "이기든 지든" 규칙의 출처)
- ADR-0318 (런 = 계약 — B가 건드렸을 규칙)
- ADR-0355 (셸 + 픽서 패킷 — `crawl_offer` 패킷의 출처)

## 변경 이력

- 2026-11-30: Accepted (오너 "위임할게"). B 기각 + 깊이 수확 구현.
