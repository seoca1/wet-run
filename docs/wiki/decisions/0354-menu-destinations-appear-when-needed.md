# ADR-0354: 메뉴 목적지는 "필요할 때" 나타난다 — 레지스트리 + 조건부 노출

**상태**: Accepted (오너: *"권장안대로"*, 2026-11-28)
**날짜**: 2026-11-28
**결정자**: 사용자 (AI 위임)
**우선순위**: P2 (메뉴 표면 · UX)

## 컨텍스트 (Context)

ADR-0315는 메뉴를 그룹 + 한 줄 설명으로 바꿨지만, 노출 조건은 **`runsFinished > 0` 하나**로
뭉뚱그렸다. 그 결과:

- 런을 한 번 끝내면 CRAFT·EQUIPMENT·DUNGEON·HALL·ENDINGS·STATS가 **한꺼번에** 열린다.
- 그중 **5개가 스텁**이다(`selectMenuOption` default 분기 → "coming soon"). 즉 "열 것이 없는 행"을
  이미 보여주고 있다.
- 던전 크롤은 메뉴 행으로 남아 **게임 옵션이 아니라 런처 항목**처럼 보인다.
- 메뉴가 지금 상태(저장·사망·엔딩)를 말하지 않는다. CONTINUE/NEW RUN의 무게가 평평하다.

오너 제안: **"던전 스크롤은 게임의 옵션 요소로 결합되어야 한다. 다른 옵션들도 필요할 때
나타나는 방식으로."** Manus lite 리뷰도 같은 진단을 냈다(`request-changes`) — 목록은 제어
표면으로 강하지만 **런처처럼 동작**한다.

## 결정 (Decision)

목록을 **버리지 않고** 같은 **목적지 레지스트리** 위에 조건부 노출을 얹는다.

1. **레지스트리 canonical** (`renderer/menu_registry.ts`): 13개 목적지의 안정 ID·라벨·설명·그룹·
   `implemented`·`appears(profile)`를 한 표가 소유한다. 렌더러와 컨트롤러는 같은 키로 라우팅한다.
2. **조건부 노출**: 목적지는 `appears(profile)`가 참일 때만 보인다. **콘텐츠는 조건부, 시스템은
   항상** — SETTINGS는 어떤 상태에서도 도달 가능하다.
3. **스텁은 목적지가 아니다**: `implemented: false`인 행(HELP·CREDITS·HALL·ENDINGS·STATS)은
   메뉴에서 숨긴다. 구현되면 predicate가 참이 되는 순간 나타난다.
4. **프로필 스냅샷** (`renderer/menu_profile.ts`): 저장·런 수·튜토리얼·재료·미장착 장비·마지막 런
   결과를 한 번 읽어 순수 판정에 넘긴다. 쓰기는 없다.
5. **상황 요약 + 추천 커서**: 메뉴 상단에 한 줄 상태(저장/턴, 마지막 런 사망/엔딩)를 그리고,
   추천 목적지에 `*` 마커를 붙인다. 커서는 세션당 1회만 추천으로 시드한다.
6. **던전 크롤 = 사이드 잡**: 메뉴 행에서 제거하고, 조건 충족 시(`menuCrawlOffer`)만 SIDE JOB
   그룹에 나타난다. 목표는 계약의 한 다리(B)로 통합하는 것이고, A(사이드 잡)로 먼저 착수한다.
7. **컴팩트 선행 수정**: 32열 폭에서 문자열이 잘리던 결함을 고친다. 컴팩트에서는 인라인 설명을
   빼고 선택 항목 설명을 하단 한 줄로 옮긴다.

**첫 릴리스 범위**: 0a(컴팩트 가드) + 0(레지스트리) + 0b(조건부 노출) + 1(상황 요약/추천).
셸(2)·픽서(3)·콜드오픈(4)은 후속.

## 결과 (Consequences)

**장점**
- 메뉴가 **기능 인벤토리 → 지금 할 수 있는 일**이 된다. 스텁 행이 사라진다.
- 새 옵션이 열릴 때만 나타나므로 인지 부하가 줄고, 시스템 행은 항상 남아 빈 화면이 없다.
- 레지스트리가 단일 소유자라 렌더러/라우터/테스트가 같은 표를 읽는다. 드리프트가 줄어든다.

**비용 / 리스크**
- 조건부 노출의 최대 실패는 **발견 가능성**이다. 완화: SYSTEM 그룹 항상, 새 옵션 열림 시 픽서
  패킷 한 줄(후속), `NEW` 배지 1회(후속).
- 0행 조합은 이론상 없지만(CONTINUE/NEW RUN/SETTINGS 중 최소 하나), **테스트로 금지**한다.
- 던전 크롤의 계약 다리 통합(B)은 계약/다리 시스템을 건드리므로 **별도 ADR** 규모다.

**검증**
- 레지스트리/프로필 단위 테스트 + fixture 10종.
- `adr0300_no_text_is_cut_off.test.ts`에 32×50 케이스 추가.
- e2e: 스텁이 메뉴에 없다는 계약으로 교체.

## 구현 상태 (2026-11-28)

**Status**: ✅ Implemented (슬라이스 0a·0·0b·1)

**Evidence**:
- `web/src/renderer/menu_registry.ts` — 13개 목적지 + `visibleDestinations`
- `web/src/renderer/menu_profile.ts` — 프로필 스냅샷 + `menuCrawlOffer` + `recommendedDestination`
- `web/src/core/state/last_run.ts` — 마지막 런 결과 1건(`wetrun_last_run`)
- `web/src/core/state/equip_slots.ts` — 슬롯 상수 잎 모듈 (부팅 TDZ 수정)
- `web/src/renderer/menu_main.ts` — 컴팩트 폭 수정 + 상황 요약 + 추천 마커
- `web/src/main.ts` — `menuProfile()` / `visibleMenu()` / 세션 1회 커서 시드
- `web/tests/adr0315_menu_reveal.test.ts` — fixture 10종 + 노출 계약
- `web/tests/adr0300_no_text_is_cut_off.test.ts` — 32×50 가드
- `web/e2e/menu.spec.ts` · `web/e2e/continue.spec.ts` — 스텁 미노출/ CONTINUE 조건부 계약

**검증**: vitest **242 files / 4486 tests** · typecheck 0 · lint 0 error · 러틴 **11/11** ·
e2e **106 passed / 6 skipped** · balance/gear 골든 byte-identical.

**Notes**: 미션 선택과 런 루프는 변경하지 않았다. 셸(2)·픽서(3)·콜드오픈(4)·크롤 계약 다리(B)는
후속. 설계 원문: `docs/design/menu-interaction-2026-11-28.md`.

## 영향 받는 항목

- `web/src/renderer/menu_registry.ts` (신규)
- `web/src/renderer/menu_profile.ts` (신규)
- `web/src/core/state/last_run.ts` (신규)
- `web/src/core/state/equip_slots.ts` (신규 — 부팅 TDZ 수정)
- `web/src/renderer/menu_main.ts`
- `web/src/main.ts`
- `web/src/app/pre_game_render.ts`
- `web/src/app/run_lifecycle.ts`
- `web/src/app/game_input.ts`
- `web/src/core/i18n.ts`
- `web/vite.config.ts` (manualChunks 제거)

## 부팅 TDZ 수정 (같은 세션)

메뉴 프로필이 `owned_equipment` → `equipment` → `loadout` 을 타면서 **런타임 순환**이 드러났다.
`loadout.ts` 가 모듈 스코프에서 `EMPTY_LOADOUT` 을 만들 때 `equipment.ts` 의 `EQUIP_SLOTS` 를
읽는데, 두 파일이 서로를 import 해 `EQUIP_SLOTS` 가 아직 초기화되지 않은 상태(TDZ)였다.

- **수정**: 슬롯 상수를 `equip_slots.ts` 잎 모듈로 분리. `equipment.ts` 는 재수출해 기존 import 경로 유지.
- **추가**: `vite.config.ts` 의 손수 쓴 `manualChunks` 가 `ui`/`game-core`/`story` 청크 사이에
  순환을 만들어 같은 TDZ 를 청크 경계에서 재발시켰다. Rollup 자동 분할로 전환.
- **검증**: `npm run build` → 부팅 스모크(`window.wetrun` 존재, `screen === "jockey_select"`, pageerror 0).
  `manualChunks` 를 되돌리면 즉시 `Cannot access 'Ot' before initialization` 로 재발함을 확인.

## 관련 결정

- ADR-0315 (메뉴 그룹·점진 노출 — 이 결정이 그 위에 조건부 노출을 얹는다)
- ADR-0317 (스토리는 런의 프롤로그)
- ADR-0318 (런 = 계약 — 던전 크롤의 최종 통합 지점)
- ADR-0300 (텍스트 잘림 금지 — 32×50 가드의 근거)

## 변경 이력

- 2026-11-28: Accepted (오너 "권장안대로"). 슬라이스 0a·0·0b·1 구현.
