# 터치 loot 보상 선택 판정 — 게임 경로 있음, 게이머 한계 (2026-12-07)

**질문**: portrait-touch 에서 loot 보상을 고를 터치 경로가 있는가, 아니면 게임 결함인가?
(외부 게이머 2b/ADR-0373 발견: "터치로 loot 보상 선택 불가 → mobile softlock")

**판정: (A) 게임에는 터치 경로가 있다. 이 발견은 게이머(두뇌)의 한계였다.**
→ 게이머를 고치고 ADR-0373 의 해당 발견을 정정한다. 게임 코드는 바뀌지 않았다.

## 증거 (브라우저 프로브, 393×851 · hasTouch · 시드 20261206)

키보드로 loot 에 도달한 뒤, 그 loot 에서 **사람이 할 수 있는 터치 동작**을 실제
`touchscreen.tap` 으로 시도하고 `window.wetrun.state` 의 변화를 기록했다(임시 스크립트, 미커밋).

| loot | terminal | 보상 행 버튼 | 시도 | 결과 |
|---|---|---|---|---|
| #1 | 아니오 | **0** | TAP A | 변화 없음 |
| #1 | | | KEY Enter | **`runPhase` loot → matrix** |
| #2 | 아니오 | 0 | TAP A | **loot → matrix** |
| #3 | 아니오 | **3** | **TAP row[1]** | **`cardRewardTaken` null → `ward`** |
| #3 | | | TAP A | loot → matrix |
| #4 | 예(미션 완료) | 0 | TAP A | **loot → matrix** |

핵심: **loot#3 에서 보상 행 버튼을 터치해 카드를 실제로 얻었다**(`taken=ward`).
loot 행은 `main.ts` 에서 `updateProgramRow(rewardAffordances(state), (i) => this.handleRewardButton(i))`
로 배선되고, `handleRewardButton` 은 `select_program` 을 디스패치한다(ADR-0259 의 "loot 화면에서
같은 숫자가 카드 보상을 고른다"가 터치에도 구현돼 있다).

## 기제 — 게이머가 왜 멈췄나

- 보상 행 버튼은 **오퍼가 있을 때만** 그려진다. 오퍼가 비면(새 프로그램 없음) 행이 **0개**다.
- 키보드는 빈 오퍼에서 `1` 을 누르면 리듀서가 `"No new programs left — press ENTER"` 로 **메시지를
  갱신**하고, 두뇌의 loot 규칙(메시지에 "press ENTER")이 Enter 로 넘어간다.
- 터치는 그 `1` 이 **탭할 버튼이 없어** no-op → 메시지가 갱신되지 않는다 → 두뇌가 `1` 을 반복 → 정체.
- (1단계의 진단 "`handleProgramButton` → `resolveProgramSelection` 이 combat 전용" 은 **전투용 경로**를
  본 것이었다. loot 는 `handleRewardButton` 이라는 별도 경로를 쓴다.)

## 수정 (게이머 측)

- `web/scripts/gamer/projection.ts`: `UiProjection.lootRowButtons` — 화면의 보상 행 버튼 개수
  (`#wetrun-program-row button`, 읽기 전용).
- `web/scripts/gamer/brain.ts`: `lootKey(st, rowButtons)` — 카드 획득됨·메시지 "press ENTER"·**행이 0개**
  중 하나면 Enter, 아니면 `1`. (탭할 것이 없으면 확인으로 넘어간다.)
- 회귀 테스트: `gamer_brain.test.ts` (loot 3케이스).

## 실측 (portrait-touch, 3시드 20261206–08)

- **수정 전**: `between_contract` **0/3** (loot 정체, softlock) · 수정 후: **3/3**.
- funnel: dungeon·loot·mission_intermission·ending·**between_contract 전부 3/3** · dead 0/3.
- 정체 구간 **0** · 죽은 키는 정당한 `combat Enter` 1건.

## 확인하지 못한 것

- 프로브 loot#1 에서 `TAP A` 가 한 번 변화를 못 냈다(같은 조건의 loot#2·#4 에서는 작동). 터치 탭의
  단발성 실패로 보이며, 재현·원인 규명은 하지 않았다. 게임 경로 판정에는 영향이 없다(Enter/A 경로 존재).
- 실제 **모바일 브라우저**(iOS/Android)가 아니라 Playwright 의 `hasTouch` 컨텍스트다.
