# ADR-0355: 메뉴 셸 — 사이버덱 + 픽서 패킷

**상태**: Accepted (오너: *"권장안대로"*, 2026-11-29)
**날짜**: 2026-11-29
**결정자**: 사용자 (AI 위임)
**우선순위**: P2 (메뉴 표면 · UX)
**선행**: ADR-0354 (목적지 레지스트리 + 조건부 노출)

## 컨텍스트 (Context)

ADR-0354는 메뉴를 **목적지 레지스트리**로 정리하고 조건부 노출을 얹었다. 그러나 표면은
여전히 **평평한 목록**이다. 설계 문서(`docs/design/menu-interaction-2026-11-28.md`)의 후보
A–E 중 오너가 **E(하이브리드)** 를 선택했다: 목록을 버리지 않고, 같은 레지스트리 위에
**사이버덱 셸 + 픽서 패킷**을 입힌다.

목록의 문제는 세 가지다.

- **런처처럼 동작한다.** 무엇을 할 수 있는지는 말하지만, *누가 왜 부르는지*가 없다.
- **상태를 말하지 않는다.** 저장·사망·엔딩은 상황 요약 한 줄로만 남아 서사가 없다.
- **반복 방문이 무미건조하다.** 런을 끝내고 돌아와도 같은 화면이다.

## 결정 (Decision)

**셸을 기본 표면으로 하고, 목록은 폴백/테스트 표면으로 남긴다.**

1. **셸 스킨** (`renderer/menu_main.ts`): `shell` 플래그가 켜지면 타이틀을
   `WET RUN // DECK 7`로 바꾸고, 픽서 패킷의 **발신자 + 한 줄**을 부제 자리에 넣는다.
   정적이다 — 타이핑 효과·실시간 전환 없음. 레이아웃 골격(상태 → 패킷 → 팔레트 → 상세 →
   푸터)은 그대로다.
2. **픽서 패킷** (`renderer/menu_fixer.ts`): `fixerPacket(profile)`가 프로필 상태에 따라
   **결정적으로** 한 패킷을 고른다. 프로즈는 테스트로 고정하지 않고 **패킷 ID**를 고정한다.
   우선순위: `resume` → `after_death` → `after_ending` → `crawl_offer` → `orbit` →
   `first_return` → `null`.
3. **패킷 없음 = 셸 없음**: 새 프로필(부팅 직후)은 패킷이 없으므로 셸이 부제를 바꾸지
   않는다. 이때는 기존 타이틀/부제를 그대로 쓴다.
4. **폴백 보존**: `shell=false`면 기존 목록 렌더러가 그대로 동작한다. 테스트·스크린리더·
   긴급 폴백이 같은 레지스트리를 공유한다.
5. **크롤 제공 정리**: `menuCrawlOffer`는 저장이 없고 재료가 0일 때만 참이다. 이전의
   "마지막 결과가 none" 분기는 도달 불가능한 상태였으므로 제거했다.

**이번 슬라이스 범위**: 셸(2) + 픽서(3). 콜드오픈(4)·크롤 계약 다리(B)는 후속.

## 결과 (Consequences)

**장점**
- 메뉴가 **런처 → 사이버덱**이 된다. 누가 부르는지, 지금이 언제인지가 한 줄로 전달된다.
- 패킷이 조건부 노출의 **발견 가능성** 문제를 완화한다(새 목적지가 열리면 픽서가 말한다).
- 결정적 순수 함수라 테스트가 쉽고, 프로즈 변경이 게임 로직을 건드리지 않는다.

**비용 / 리스크**
- 패킷은 **한 줄**이다. 32×50에서 두 줄 패킷은 잘릴 수 있어 첫 슬라이스는 한 줄로 제한했다.
- 셸이 기본이 되면 기존 목록 스냅샷 테스트가 깨질 수 있다. `shell=false` 기본값으로
  기존 호출 경로를 보존했다.
- 프로즈 톤은 주관적이다. 테스트는 ID만 고정하고, 문구는 오너 검토 대상으로 남긴다.

**검증**
- `tests/menu_fixer.test.ts` — 패킷 우선순위 9건.
- `tests/menu_shell.test.ts` — 셸 렌더 5건 + 32×50/40×60/80×50 절단 0.
- 러틴 11/11 pass · e2e 106 passed / 6 skipped.

## 구현 상태 (2026-11-29)

**Status**: ✅ Implemented (슬라이스 2·3)

**Evidence**:
- `web/src/renderer/menu_fixer.ts` (신규) — `fixerPacket(profile)`
- `web/src/renderer/menu_main.ts` — `shell` 플래그 + 패킷 렌더
- `web/src/renderer/pre_game_screen.ts` — `shell: Boolean(view.menuProfile)`
- `web/src/core/i18n.ts` — `menu.shell.title` · `menu.fixer.*` (EN/KO)
- `web/tests/menu_fixer.test.ts` (신규)
- `web/tests/menu_shell.test.ts` (신규)

**검증**: vitest **244 files / 4504 tests** · typecheck 0 · lint 0 error · 러틴 **11/11** ·
e2e **106 passed / 6 skipped** · balance/gear 골든 byte-identical.

**Notes**: 미션 선택과 런 루프는 변경하지 않았다. 콜드오픈(4)·크롤 계약 다리(B)는 후속.
설계 원문: `docs/design/menu-interaction-2026-11-28.md`.

## 영향 받는 항목

- `web/src/renderer/menu_fixer.ts` (신규)
- `web/src/renderer/menu_main.ts`
- `web/src/renderer/pre_game_screen.ts`
- `web/src/renderer/menu_profile.ts` (`menuCrawlOffer` 정리)
- `web/src/core/i18n.ts`

## 관련 결정

- ADR-0354 (목적지 레지스트리 + 조건부 노출 — 이 결정이 그 위에 셸을 얹는다)
- ADR-0315 (메뉴 그룹·점진 노출)
- ADR-0300 (텍스트 잘림 금지 — 32×50 가드의 근거)

## 변경 이력

- 2026-11-29: Accepted (오너 "권장안대로"). 슬라이스 2·3 구현.
