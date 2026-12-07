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

---

## 부록 — A 버튼 단발 탭 실패 판정 (2026-12-07, 브랜치 `wetrun/touch-a-tap-probe`)

위 "확인하지 못한 것"의 첫 항목(loot#1 의 `TAP A` 단발 실패)을 닫는다.

**판정: (A) — 게임 결함이 아니다. ADR-0317 3b 의 첫 승리 비트 카드가 첫 입력을 소비한 것이며,
키보드와 터치에 **동일**하다.**

### 증거 (393×851 · hasTouch, 시드 20261206·20261207)

키보드로 loot 에 도달한 뒤, loot 마다 상태(`getBeatCard()` 포함)를 기록하고 A 를 순서대로 탭했다.

| loot | BEFORE `beat` | 첫 입력 | 결과 |
|---|---|---|---|
| #1 (런의 첫 loot, 승리 직후) | **true** | `KEY Enter` | `beat` true→false, `runPhase` loot 유지 → **소비됨** |
| #1 (이어서) | false | `TAP A` | **`runPhase` loot → matrix (진행)** |
| #1 (다른 시드) | **true** | `TAP A` | `beat` true→false, loot 유지 → **소비됨** |
| #1 (이어서) | false | `TAP A` | 진행 |
| #2·#3 (beat 없음) | false | `TAP A` | 진행 |
| (대조군) | false | `KEY Enter` | 진행 |

- **첫 입력만** 소비되고 **두 번째 입력은 진행**한다 — 키(`Enter`)든 탭(`A`)이든 동일.
- 소비 여부는 `beat` 플래그와 정확히 일치한다(소비 시 `beat` true→false).
- 탭 지점은 `elementFromPoint` 로 **A 버튼 위**임을 확인했다(가림 아님).

### 원인 (코드)

`web/src/app/game_input.ts` 의 `handleGameAction` **최상단**이 비트 카드를 먼저 소비한다:

```ts
if (host.beatCard !== null) { host.beatCard = host.beatQueue.shift() ?? null; host.draw(); return; }
```

첫 승리에서 ADR-0317 3b 의 "first_victory" 비트 카드가 큐에 들어가고, 그 카드가 화면을 소유하며
**첫 키/탭을 삼킨다**(설계: "a beat card owns the screen until a key"). 이는 의도된 가드다.

### 실패율 표 (A 탭, 지연별)

| 조건 | A 성공 |
|---|---|
| 첫 loot + 비트 카드 대기 중 (지연 0/100/300/600ms) | **0/1** (설계상 첫 입력 소비) |
| 비트 카드 없는 loot (지연 0/100/300/600ms) | 전부 성공 |
| **키보드 `Enter` 대조군** | 첫 loot 에서도 **동일하게 0/1** |

→ **터치 특이 실패는 없다. 두 입력 경로가 동일하다.**

### 결론

- 게임 수정 없음(의도된 동작). 게이머도 이미 `ui.beat` 를 보고 Enter 를 누른다(`policyKey`) → 정체하지 않는다.
- 이 "실패"는 조사 프로브가 비트 카드를 고려하지 않고 **한 번만** 눌렀기 때문에 생긴 관측이었다.
- 게이머·ADR 기록: 이 문서 + ADR-0373 변경 이력.
