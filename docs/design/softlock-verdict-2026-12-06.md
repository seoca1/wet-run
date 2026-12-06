# 소프트락 판정 — 외부 게이머가 잡은 "screen=menu + 라이브 런" (2026-12-06)

**질문**: ADR-0371 의 외부 게이머가 `screen=menu` 인데 `window.wetrun.state` 가 살아 있고
"Escape 외의 모든 키가 무시되는" 상태를 보고했다. 이게 **게임 결함**인가, **게이머(브리지/두뇌)
아티팩트**인가? (디스패치 작업 1, 재현: `npm run gamer -- --runs 1 --seed 20261207`)

**판정**: **게이머 아티팩트다. 게임 결함이 아니다.** 게임은 그 상태에서도 정상 플레이 가능하다.

## 증거

### 1. 코드 — `screen="menu"` 는 "멈춘 메뉴"가 아니라 게임 내부 라벨
- `web/src/app/screen_input.ts:148` (`bankAndLeaveCrawl`): 크롤을 나갈 때 `host.screen = "menu"` 로
  되돌리되 **런 상태(`host.state`)는 살려 둔다**(다이브 수확을 런에 bank 하기 위해).
  `continueRun` 도 같은 규약을 쓴다: `web/src/app/run_lifecycle.ts:217`
  `host.screen = "menu"; // game-internal state; main screen renderer picks up state != null`.
- `web/src/main.ts:786`: `state !== null && ["matrix","ending","loot","dead"].includes(runPhase)`
  이면 **런 보드**를 렌더한다. 즉 `runPhase="matrix"` 인 동안 `screen` 값과 무관하게 **보드는 정상
  렌더**된다. `getScreen() === "menu"` 는 이 프레임에서 **라벨일 뿐**이다.
- 입력도 런 리듀서로 간다(`handleGameAction`: `state !== null` 이면 `screen` 이 소유 화면이 아닌 한
  리듀서 경로). 키가 "버려지는" 지점은 없다.

### 2. 행동 — 브라우저 재현에서 이동 키가 실제로 상태를 바꾼다
임시 프로브(미커밋, `scripts/zz_softlock_probe.ts`)로 게이머 경로를 그대로 돌려 그 상태에 도달한 뒤
키를 눌렀다. 시드 20261207:

```
HIT at step 51: context=menu|matrix/approach runPhase=matrix/approach cur=2 sel=null vaultHere=true
visited=[1,26,2]
press ArrowDown : change=true  (sel 21)
press ArrowDown : change=true  (sel 26)
press ArrowUp   : change=true  (sel 21)
press ArrowRight: change=true  (sel 26)
press Enter     : change=true  (cur 26)
```

`cur=2` 는 **Data Vault 노드**이고, 이미 다이브되어 `visited` 에 들어 있다. 이 지점에서
**이동 키와 Enter 모두 상태를 바꾼다** → 게임은 잠기지 않았다.

### 3. 기제 — 두뇌가 "이미 다이브한 vault" 에서 Enter 를 반복
- 기존 `brain.ts` `policyKey`: `if (st.nodes[st.cur]?.vault) return "Enter";` — vault 위에 서면
  Enter 로 다이브하려 한다. 그런데 **이미 다이브한 vault** 는 `divedVaults` 에 들어가 있어
  `crawlVaultReady` 가 false → `sel=null` 에서 Enter 는 **무효**다.
- 두뇌는 Enter 만 반복 → `semantic_change=false` 누적 → `STALL_THRESHOLD(12)` 도달 →
  탐색(정체 탈출)이 **Enter/숫자(무효)** 를 훑다가 결국 Escape(= `jack_out`)로 런을 끝냈다.
- 근본 원인: **투영이 `divedVaults` 를 노출하지 않았다** → 두뇌가 "신선한 vault" 와 "소비된 vault" 를
  구분할 수 없었다. (프로브 초기 출력에서 `divedVaults=undefined`.)

## 최소 수정 (아티팩트 측)

- `web/scripts/gamer/projection.ts`: `StateProjection.divedVaults` 추가(런 `state.divedVaults` 노출).
- `web/scripts/gamer/brain.ts`:
  - `policyKey`: vault 위에서도 **다이브 안 된 경우에만** Enter. `divedVaults` 에 있으면 일반 노드로
    취급해 이동한다.
  - `nearestVault`: 방문/소비된 vault 는 제외(`divedVaults` 포함).
- 회귀 테스트: `web/tests/gamer_brain.test.ts` — 다이브된 vault 위에서는 `ArrowDown`(이동),
  신선한 vault 위에서는 `Enter`.

수정 후 같은 프로브: `divedVaults=[2]` 노출 · 그 지점에서 두뇌 선택이 **`ArrowDown`**(이전 `Enter`).
게임 코드는 **한 줄도 바꾸지 않았다.**

## 결론 (요약)

| 질문 | 답 |
|---|---|
| 게임이 `screen=menu`+라이브 런에서 입력을 버리는가? | **아니오.** 보드는 정상 렌더·정상 입력(프로브로 확인) |
| 게임 결함인가? | **아니오** |
| 아티팩트인가? | **예** — 두뇌가 다이브된 vault 에서 Enter 반복(투영에 `divedVaults` 부재) |
| 수정 | 투영에 `divedVaults` 추가 + 두뇌 게이팅 + 회귀 테스트 |

**남은 것**: `bankAndLeaveCrawl` 이후 `screen` 이 `"menu"` 로 남는 것은 **의도된 내부 규약**이나
`getScreen()` 소비자(외부 게이머·e2e)에게 혼란을 준다. 라벨을 더 정직하게(예: `"run"`) 바꾸는 것은
**별도 결정**이 필요하다 — 이번 범위(게임 수정 금지)에서는 보고만 한다.
