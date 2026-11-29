# ADR-0356: 콜드오픈 — 마일스톤당 한 화면, 한 키로 건너뛴다

**상태**: Accepted (오너: *"위임할게"*, 2026-11-29)
**날짜**: 2026-11-29
**결정자**: 사용자 (AI 위임)
**우선순위**: P2 (메뉴 표면 · UX)
**선행**: ADR-0354 (레지스트리 + 조건부 노출) · ADR-0355 (셸 + 픽서 패킷)

## 컨텍스트 (Context)

ADR-0355는 메뉴를 **사이버덱 셸**로 만들고 픽서가 한 줄로 말하게 했다. 그러나 런이
끝난 **직후**의 복귀는 여전히 같은 화면으로 곧장 떨어진다. 사망·엔딩·해금 같은
**마일스톤**은 서사적으로 가장 무거운 순간인데, 그 무게를 전달할 자리가 팔레트의
"LAST RUN: FLATLINE" 한 줄뿐이다.

설계 문서(`docs/design/menu-interaction-2026-11-28.md`)의 슬라이스 4는 이 지점을
**콜드오픈**으로 정의했다: 팔레트 앞에 한 화면짜리 비트를 두고, 한 키로 건너뛴다.

실패 모드는 명확하다 — ADR-0354 §10이 이미 지목한 **"건너뛸 수 없는 컷신"**. 콜드오픈이
여러 화면이 되거나, 매 방문마다 재생되거나, 키를 삼키면 그 자체로 적대적 표면이 된다.

## 결정 (Decision)

**마일스톤당 한 화면, 계정당 1회, ENTER/ESC 한 키로 건너뛴다.**

1. **선택은 순수 함수** (`renderer/menu_cold_open.ts`): `menuColdOpen(profile, seen)`가
   프로필과 "이미 본 씬" 집합으로 이번 방문에 재생할 씬 하나를 고른다. 저장이 있으면
   (resume) **항상 null** — 그 순간은 픽서 패킷의 것이지 콜드오픈의 것이 아니다.
2. **우선순위**: `after_death` → `after_ending` → `orbit` → `first_return`. 각 씬은
   적격일 때만 due 목록에 들어가고, **아직 안 본 것 중 첫 번째**를 반환한다. 모두
   봤으면 null. 두 서사 비트를 연속으로 두지 않는다.
3. **재생 1회**: 본 씬은 `wetrun_cold_open_seen`(JSON 배열)에 기록한다. 기록 시점은
   **노출 즉시**(dismiss 시점이 아니라) — 키를 누르지 않고 이탈해도 한 방문으로 끝난다.
   손상/쿼터 실패는 다음 부팅에 재생될 뿐, 부팅을 막지 않는다.
4. **입력 소유**: `menuColdOpen !== null`이면 `handlePreGameInput`이 **ENTER/ESC만**
   받아 dismiss하고 나머지 키는 삼킨다. 팔레트가 씬에 온 키를 절대 받지 않는다.
5. **표현 분리**: `renderColdOpen(coldOpen, cols, rows, lang)`가 제목·본문 2줄·한 키
   안내를 그린다. 정적이다 — 타이핑·전환 없음. 본문은 32열에서 잘리지 않게 줄인다.
6. **폴백**: 씬이 없으면(대부분의 방문) 기존 메뉴 렌더 경로가 그대로 동작한다.
   `view.menuColdOpen`이 null이면 셸/목록이 평소처럼 그려진다.

**이번 슬라이스 범위**: 콜드오픈(4)만. 크롤 계약 다리(B)·베테랑 속도(5)는 후속.

## 결과 (Consequences)

**장점**
- 런 종료 → 복귀가 **서사적 전환**이 된다. 사망·엔딩·해금이 화면 하나를 받는다.
- 선택이 순수 함수라 프로즈 없이 **씬 ID**로 테스트된다. 재생 1회 규칙도 단위로 고정된다.
- 한 키 skip은 실패 모드(강제 컷신)를 구조적으로 막는다.

**비용 / 리스크**
- **재생 시점**에 의미가 있다: 노출 즉시 기록하므로, 씬을 읽지 않고 ENTER를 눌러도
  다시 못 본다. 의도된 트레이드오프(반복 피로 < 재생 보장)이며, 문구는 오너 검토 대상이다.
- 새 저장 키 1개(`wetrun_cold_open_seen`). 프로필 저장과 분리돼 있어 save 스키마는 무변경.
- e2e는 씬을 읽지 않으므로 `ensureMenu`가 **콜드오픈을 먼저 dismiss**한다. 이로써
  기존 스펙은 씬 도입에 영향받지 않는다. `run_end_save.spec.ts`가 회귀 가드다.

**검증**
- `tests/menu_cold_open.test.ts` — 선택 8건 + 저장 3건 + 잘림/문구 6건 = 17건.
- 32×50 / 40×60 / 60×40 / 80×50 절단 0.
- 러틴 11/11 pass · e2e 106 passed / 6 skipped.

## 구현 상태 (2026-11-29)

**Status**: ✅ Implemented (슬라이스 4)

**Evidence**:
- `web/src/renderer/menu_cold_open.ts` (신규) — `menuColdOpen` · `readColdOpenSeen` ·
  `markColdOpenSeen` · `renderColdOpen`
- `web/src/main.ts` — `menuColdOpen` 필드, `normalizeMenuSelection`에서 산출+기록,
  `dismissMenuColdOpen`, e2e 훅 `getMenuColdOpenId`
- `web/src/app/pre_game_input.ts` — 콜드오픈 키 가로채기
- `web/src/app/pre_game_render.ts` · `web/src/renderer/pre_game_screen.ts` — 뷰 전달/렌더
- `web/e2e/menu-nav.ts` — `ensureMenu`가 `dismissColdOpen` 호출
- `web/src/core/i18n.ts` — `menu.cold_open.*` (EN/KO)
- `web/tests/menu_cold_open.test.ts` (신규)

**검증**: vitest **245 files / 4521 tests** · typecheck 0 · lint 0 error · 러틴 **11/11** ·
e2e **106 passed / 6 skipped** · balance/gear 골든 byte-identical.

**Notes**: 콜드오픈은 팔레트를 **대체**한다(설계 §6). 씬을 닫으면 곧바로 팔레트다.
설계 원문: `docs/design/menu-interaction-2026-11-28.md` §5.3, §6, 슬라이스 4.

## 영향 받는 항목

- `web/src/renderer/menu_cold_open.ts` (신규)
- `web/src/renderer/pre_game_screen.ts`
- `web/src/app/pre_game_render.ts`
- `web/src/app/pre_game_input.ts`
- `web/src/main.ts`
- `web/src/core/i18n.ts`
- `web/e2e/menu-nav.ts`

## 관련 결정

- ADR-0354 (목적지 레지스트리 + 조건부 노출 — §10 실패 모드가 이 결정의 제약)
- ADR-0355 (셸 + 픽서 패킷 — 콜드오픈은 패킷 앞에 온다)
- ADR-0315 (메뉴 그룹·점진 노출 — 마일스톤의 출처)

## 변경 이력

- 2026-11-29: Accepted (오너 "위임할게"). 슬라이스 4 구현.
