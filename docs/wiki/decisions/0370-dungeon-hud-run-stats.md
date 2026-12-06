# ADR-0370: 던전 PLAY LAYER에 런 방어도·핸드 노출 — 크롤러에 읽기 전용 스냅샷 주입

**상태**: Accepted
**날짜**: 2026-12-06
**결정자**: 사용자
**우선순위**: P2 (게임 옵션)

## 컨텍스트 (Context)

ADR-0367은 세로 레이어드 뷰의 `PLAY LAYER` HUD를 만들면서 두 항목을 **보류**했다
([0367](./0367-portrait-layered-view.md) "보류 (Deferred)"):

> **던전 PLAY LAYER의 ARMOR와 카드 핸드**: 크롤러에 **해당 상태가 없다**.
> `getPlayerStats()`는 `{hp, maxHp, alarm, level, turnCount}`만 준다 — armor도, trace도,
> 덱/핸드도 없다. … 없는 수치를 지어내지 않는다.

이 진단은 **크롤러에 대해서는 맞지만 런에 대해서는 틀리다**. 크롤러(`DungeonCrawler`)는
`DungeonState`만 들고 서 있는 독립 객체지만(ADR-0359는 인-런 다이브 동안 런의 `GameState`를
살려 두되, 크롤러는 그걸 **본 적이 없다**), 실제 값은 이미 런 쪽에 존재한다:

- **방어도**: 플레이어에게 `armor` 스탯은 **없다**. `Ice.armor`는 적(ICE)의 것이다. 플레이어의
  실제 피해 감소는 `playerDefense(state)` → `{ iceResistance(0–75 캡), defense(고정값) }`
  이고, 이는 `state.equipmentLoadout.totalStats().defense`에서 온다(ADR-0326이 인커밍 경로에
  연결). 전투 UI의 "ARMOR"(`floating_damage.ts`의 `blocked` → `ARMOR`, `combat_vfx_render_combat.ts`의
  `armor_block`)는 **ICE의 armor가 막은 것**을 뜻하지 플레이어 수치가 아니다.
- **핸드**: `GameState.deck`(주석 `// hand`), `drawPile`, `discardPile`, 그리고 용량
  `player.handSize`가 있다. 전투 HUD도 이 `state.deck.length`를 `HAND` 섹션으로 그린다.

즉 "없는 수치"가 아니라 "크롤러가 못 보는 수치"였다. 값은 이미 있는데 배선만 없었다.

목표는 **런 상태에 이미 있는 값만 읽기 전용으로 노출**하는 것이다. 수치를 지어내지 않고,
밸런스/규칙도 바꾸지 않는다. 표시 라벨·`colorFor`(ALM 틴트) 계약과 70/30 레이아웃, 가로 모드,
캐릭터 ASCII 아트, 다른 화면은 그대로 둔다.

## 고려한 옵션

### Option 1: `DungeonState`에 방어도·핸드 필드를 추가한다
- **설명**: 크롤러가 자기 상태로 값을 들고 있게 한다.
- **장점**: 크롤러만 보고 그릴 수 있다.
- **단점**: 런 값의 **복제**다. 크롤러가 그 값을 갱신하지 않으므로 곧 런과 어긋난다.
  크롤러가 독립적이라는 전제(ADR-0359)도 흐려진다.
- **Pillar 정합**: P5(Style)만 얻고 P1(The Run)의 단일 진실을 해친다.

### Option 2: 크롤러가 살아 있는 `GameState`를 직접 참조한다
- **설명**: 생성 시 런 상태를 넘겨 매 프레임 읽는다.
- **장점**: 항상 최신.
- **단점**: 크롤러를 런과 강결합한다. 크롤러의 순수성/테스트 용이성이 깨지고, 다이브 중
  런이 변하면 크롤러가 그 변화에 끌려다닌다. 이 슬라이스의 범위를 넘는다.
- **Pillar 정합**: P2(The Matrix) 격리 원칙에 역행.

### Option 3: 생성 시 **불변 읽기 전용 스냅샷**을 주입하고 `getRunStats()`로 노출한다 (채택)
- **설명**: `DungeonRunStats { defense, hand }`를 크롤러 생성자/팩토리에 선택 인자로 넘긴다.
  런이 없으면 `null`. 렌더러는 레이어드 분기에서만 이 값을 한 줄 더 그린다.
- **장점**:
  - 값을 **지어내지 않는다** — 둘 다 런에서 유도(`playerDefense(state).defense`,
    `state.deck.length`).
  - 크롤러는 여전히 `DungeonState`만 소유한다. 스냅샷은 **읽기 전용**이고 크롤러가 변이하지 않는다.
  - 런이 없는 타이틀/레거시 크롤은 `null` → HUD가 **정확히 예전 그대로**.
  - 기존 테스트 스텁(`getPlayerStats`만 쓰고 `as unknown as DungeonCrawler` 캐스팅)을 깨지 않는다.
- **단점**: 스냅샷은 **다이브 시작 시점 한 번**이라 다이브 중 갱신되지 않는다. 아래 Consequences 참조.
- **Pillar 정합**: P1(단일 런 진실 유지) · P2(크롤러 격리 유지) · P5(HUD 한 줄 추가, 톤 유지).

## 사용자 결정 (Decision)

[x] Option 3 — 읽기 전용 스냅샷 주입

## 결과 (Consequences)

- `DungeonRunStats { defense, hand }`를 **leaf 타입 모듈**(`dungeon_crawler_types.ts`)에 두어
  크롤러 코어와 렌더러가 `GameState`를 끌어들이지 않고 이름 붙일 수 있게 했다.
- 유도는 새 모듈 `dungeon_run_stats.ts`의 `dungeonRunStats(state)`가 맡는다. `null`이면 `null`.
- `DungeonCrawler` 생성자/팩토리에 **선택적 세 번째 인자**로 주입하고 `getRunStats()`로 노출.
  기존 2인자 호출은 그대로 유효(기본값 `null`).
- 레이어드 `renderDungeonUi`는 `LVL/TRN` 줄 다음, 계단 줄 앞에 **한 줄** `DEF: <n>  HAND: <n>`을
  추가한다. `null`이면 이 줄이 **없다**. side 뷰(`WET`)는 주입 여부와 무관하게 불변.
- `startInRunCrawl`이 `dungeonRunStats(host.state)`를 넘긴다 — 인-런 다이브에서만 값이 실린다.
- **밸런스/규칙 무변경**: 이 값은 **표시 전용**이다. 크롤러의 피해 경로
  (`playerTakeDamage`, `dungeon_crawler_actions.ts`)는 defense를 **읽지 않는다**. 표시되는
  `DEF`는 "런의 장비 방어도"이지 크롤러의 전투 수식이 아니다. 이 구분을 ADR에 남긴다.
- **갱신 시점 caveat**: 스냅샷은 다이브 시작 시 한 번 뜬다. 다이브 중 장비/핸드가 바뀌어도
  HUD는 갱신되지 않는다(크롤러 안에 카드 플레이가 없으므로 실사용상 문제 없음). 라이브 갱신이
  필요해지면 후속 ADR에서 다룬다.
- **ARMOR가 아니라 DEF**: 플레이어에게 armor 스탯이 없으므로, 코드의 이름(`defense`)을 따라
  `DEF`로 표기했다. `ARMOR`는 ICE armor와 혼동을 부른다.
- **여전히 보류**: 캐릭터 ASCII 아트(ADR-0367 그대로 — 아트 자산이 선행 조건이라 이 슬라이스
  범위 밖).

## Implementation Status (2026-12-06)

**Status**: ✅ Implemented (레이어드 던전 HUD의 런 방어도·핸드) · 🟢 Deferred (캐릭터 ASCII 아트 — ADR-0367 소관)

**Evidence**:
- `web/src/core/dungeon/dungeon_crawler_types.ts` — `DungeonRunStats { defense, hand }` (leaf 타입)
- `web/src/core/dungeon/dungeon_run_stats.ts` — `dungeonRunStats(state)` (`playerDefense` + `state.deck.length`, `null`→`null`)
- `web/src/core/dungeon/dungeon_crawler_core.ts` — 생성자 3번째 인자 · `getRunStats()` · 팩토리 인자
- `web/src/core/dungeon/dungeon_crawler.ts` — `DungeonRunStats` 재노출
- `web/src/renderer/dungeon.ts` — `renderDungeonUi` 레이어드 분기의 `DEF: … HAND: …` 한 줄
- `web/src/app/run_lifecycle.ts` — `startInRunCrawl`이 `dungeonRunStats(host.state)` 주입
- `web/tests/adr0370_dungeon_hud_run_stats.test.ts` (신규, 8) — 값 존재/부재/좁은 밴드 폭/사이드 뷰 불변/배선

**Notes**: 크롤러의 피해 경로는 defense를 읽지 않는다 — 표시 전용임을 테스트와 코드 주석으로 남겼다.

## 검증

- `web/tests/adr0370_dungeon_hud_run_stats.test.ts` (8): `dungeonRunStats(null)`→null · 장비 defense +
  `deck.length` 유도 · 무장비 0/0 · 주입 시 `DEF: 8  HAND: 3` 한 줄 · 좁은 밴드(30열) 이내 ·
  미주입 시 예전 줄 그대로 · 사이드 뷰 불변 · `startInRunCrawl` 배선.
- 기존 `adr0367_portrait_layered_view.test.ts`(41) · `crawl_dive_wiring.test.ts`(5) ·
  `dungeon_player.test.ts`(6) 무변경 통과.
- **vitest 259 files / 4713 tests, 0 fail** · typecheck 0 · lint 0 error(기존 warning 1) ·
  `format:check` 통과 · `balance:check` 골든 일치 · `gear:check` 골든 일치.
- `python3 -I scripts/check_doc_claims.py` 통과(본 워크트리 루트).

## 관련 결정

- ADR-0367 (세로 레이어드 뷰 — 본 ADR이 그 "보류" 중 던전 항목을 완료)
- ADR-0326 (플레이어 방어 단계 — `playerDefense`의 출처)
- ADR-0359 (인-런 Data Vault 다이브 — 런이 크롤 뒤에 살아 있음)
- ADR-0195 (Implementation status 워크플로우)

## 변경 이력

- 2026-12-06: Accepted (디스패치 "런 상태에 이미 있는 값만 읽기 전용 노출"). DEF·HAND 구현,
  캐릭터 ASCII 아트는 ADR-0367 소관으로 계속 보류.
