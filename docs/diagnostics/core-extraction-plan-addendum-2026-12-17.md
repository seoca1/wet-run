# 코어 추출 계획 — 독립 검증 부록 (addendum)

**Date:** 2026-12-17 (KST)
**Task:** Orca「코어(순수 규칙) 추출 → HTML을 셸 중 하나로 강등 → 이후 Godot/네이티브 셸 부착」task `task_3ffdcc7d93d0`
**대상 문서:** [`core-extraction-plan-2026-12-17.md`](core-extraction-plan-2026-12-17.md) (동시 작업자 작성)
**관계:** 본 부록은 위 계획서를 **반복하지 않는다**. 위 계획서가 못 한 것 — **1단계 실행 결과의 실측 채증**과
**후보 우선순위를 뒤집는 새 사실** — 만 보충한다.

---

## TL;DR

1. **1단계(SFX 어휘 이동) 실행 결과는 실측 기준으로 통과한다.** 단, 커밋 전에 **typecheck 게이트를 깨는
   버그 1건**이 있었고 이를 수정했다 (§2). 지금 상태는 **13/13 게이트 PASS + vitest 285파일/4,901테스트 PASS
   + 골든 diff 0**이다.
2. **C1(VFX) 우선순위가 뒤집힌다.** 계획서는 VFX를 "4순위 · diff 42참조 · 후순위"로 두었으나, 실측 결과
   **코어가 `combat_vfx`에서 필요로 하는 것은 타입 2개뿐**이고, 그 타입의 **소유 파일
   `renderer/combat_vfx_core.ts`는 순수 규칙 파일**(DOM/canvas 0건)이다. → **C1은 (a)안(GameState에서
   제거)이 아니라 "타입 소유 파일을 core로 이동"하는 것으로 격하된다**(core 5 + renderer 4 = 9파일).
   **이안은 드라이런으로 검증했다**(§3.2.5): typecheck exit 0, 대조군과 동일한 vitest 결과.
3. **C4(저장 매핑)의 "1순위" 권고는 재검토 대상**이다. C4는 이미 3층으로 분리돼 있어 **개입 필요성이 가장 낮다**
   (옮길 것이 없다). 실제 포트 완성의 병목은 **C2(오디오 부작용 2곳)** 이다(§4).
4. **패키지 형태(B안: web/ 내부 폴더) 결정은 실측으로 뒷받침된다** — 독립 npm 패키지가 강제하는 테스트 재배치
   비용을 정량화했다(§5).

---

## 1. 실측 기준선 (본 조사 재실행 — 인용 아님)

| 항목 | 결과 | 방법 |
|---|---|---|
| vitest | **285 파일 / 4,901 테스트 PASS** | `npx vitest run` (기준선 이전 284/4,895 → Stage 1이 순수성 테스트 6건 추가) |
| 게이트 | **13/13 PASS** | `python3 scripts/wet_run_verify.py --tests` (메인 체크아웃 v3.5.0) |
| 골든 | **diff 0** | `git diff web/scripts/balance.golden.json web/scripts/gear.golden.json` → 공백 |
| typecheck | **PASS (exit 0)** | `npx tsc --noEmit` — §2의 버그 수정 후 |
| lint | **PASS** (경고 1건은 기존 `input/keyboard.ts`의 `any`) | `npm run lint` |
| e2e (14번째) | **미실행** | Playwright 브라우저 바이너리 부재. `--full` 14/14은 HEAD `0d5cf8d0` 기록 인용 |

> ⚠️ **게이트 스크립트 경로 주의 (계획서에 미기재)** — 워크트리 사본은 **v3.1.0 (10게이트)** 이고
> `1c_format`·`1d_typecheck`·`1e_lint`·`1f_campaign` **4게이트가 없다**. canonical 14게이트는
> **메인 체크아웃** `/Users/emilio/projects/opencodework/scripts/wet_run_verify.py` (v3.5.0)다.
> 워크트리 사본으로 돌리면 "14/14"이 실제로는 "10/10"이 된다. **작업 루트 = 메인 체크아웃.**

---

## 2. 1단계 실행 결과 — 실측 채증

### 2.1 Stage 1이 실제로 제거한 것 (검증)

`core/combat/combat_sfx.ts`가 `core → shell` **값 역방향 import 목록에서 사라졌다**. 측정 결과:

```
수정 전: core/combat/combat_sfx.ts:20  import { SFX_IDS } from "../../audio/manager";
수정 후: core/combat/combat_sfx.ts:20  import { SFX_IDS } from "../contract/sound";
```

현재 `src/core/`에서 셸로 나가는 **값 import는 3건**만 남았다 (SFX 어휘 이동의 직접 효과):

| 파일 | 대상 | 성격 |
|---|---|---|
| `core/combat/state_actions_programs.ts:23` | `AudioManager` | **부작용** (`:291` playSfx) |
| `core/state/state_actions_phases.ts:25` | `AudioManager` | **부작용** (`:84` playSfx) |
| `core/grid.ts:9` | `PALETTE` | 값 (기본 색) |

타입 전용 역방향은 2건 (`state_actions_combat.ts:14`, `state_actions_programs.ts:13`).
→ **§3의 VFX 발견이 성립하는 이유다.**

### 2.2 발견·수정한 게이트 블로커 (typecheck)

Stage 1이 추가한 `web/tests/core_purity.test.ts`에 **typecheck을 깨는 타입 버그**가 있었다.

```
tests/core_purity.test.ts(70,10): error TS2503: Cannot find namespace 're'.
```

원인: `let m: re.exec;` — `re`는 이 파일의 지역 `const`이며 **타입이 아니다**. `RegExp.exec`의
반환 타입은 `RegExpExecArray | null` 이다.

**수정**: `let m: RegExpExecArray | null;` (1줄, 동작 변화 없음).

> 이 버그가 왜 중요하냐면 — vitest는 **타입 검사를 하지 않는다**. `npx vitest run`은 285파일/4,901테스트
> PASS였지만 **`1d_typecheck` 게이트만 red**였다. 즉 "테스트가 통과한다"는 근거만으로는 게이트 통과를
> 보장할 수 없다. **typecheck은 vitest와 별개 게이트로 반드시 따로 돌려야 한다.**

### 2.3 `core_purity.test.ts`가 실제로 작동하는지 (무효 테스트 배제)

새 테스트가 "항상 통과하는 무효 테스트"가 아닌지 **의도적 위반을 주입**해 확인했다.

```
# src/core/grid.ts 끝에 `import { SFX_IDS } from "../audio/manager";` 추가
FAIL  tests/core_purity.test.ts > core purity > every shell-layer crossing is on the ledger
Test Files  1 failed | 5 passed (6)
→ 즉시 복원 (git diff src/core/grid.ts → 공백)
```

**판정: 라셋(ratchet)으로 유효하다.** 새 셸 역방향이 생기면 즉시 red가 된다.

설계상 4중 안전장치:
1. `every shell-layer crossing is on the ledger` — 새 역방향 → red
2. `the ledger has no stale entries` — 제거된 항목이 원장에 남으면 red (원장 방치 금지)
3. `the ledger only shrinks` — `KNOWN_CROSSINGS` ≤ 5건 강제 (재유입은 회귀로 간주)
4. `the sound contract is the core's own module` — `core/contract/sound.ts`에 howler/DOM/localStorage 금지

현재 원장(5건)은 §2.1 실측과 **정확히 일치**한다 — 독립 재측정으로 확인.

---

## 3. ★ C1(VFX) 재평가 — 계획서 우선순위 뒤집힘

### 3.1 계획서의 전제

> "C1 VFX … (a)안(GameState에서 제거)이 가장 깨끗하나 **core 9파일 / 참조 42건** 영향 … **4순위** (후순위)"
> — `core-extraction-plan-2026-12-17.md:104`

### 3.2 실측이 말하는 것

**(a) 코어가 `combat_vfx`에서 가져오는 것은 "타입 2개"뿐이다.**

`src/core/`에서 `combat_vfx`를 참조하는 전량:

| 파일 | 참조 형태 |
|---|---|
| `core/types.ts:256` | `import("../renderer/combat_vfx.ts").CombatVfxInstance` (인라인 타입 쿼리) |
| `core/state/state_helpers.ts` | `CombatVfxKind`/`CombatVfxInstance` **10건** (인라인 타입 쿼리) |
| `core/combat/ice_combat_effects.ts:90` | `CombatVfxInstance` (인라인 타입 쿼리) |
| `core/combat/state_actions_combat.ts:14` | `import type { CombatVfxInstance }` |
| `core/combat/state_actions_programs.ts:13,356` | `import type` + 인라인 타입 쿼리 |

**코어는 `renderCombatVfx`/`composeCombatVfx`를 쓰지 않는다.** 셸 렌더 함수 2개는 코어에서 **참조 0건**.

**(b) 그 타입의 소유 파일은 이미 순수 규칙 파일이다.**

`renderer/combat_vfx_core.ts` (187 LOC):
- `document`/`window`/`canvas`/`Canvas` **0건** (grep 실측)
- `renderer/`에서 다른 파일 import **0건** → **완전 독립**
- 내용: 타입 정의 2개 + `WEB_TICK_MS` + 스폰/advance/tick 생명주기

즉 이 파일은 **셸 파일이 아니라 core에 잘못 놓인 규칙 파일**이다. 파일명은 `renderer/`에, 내용은 전부 규칙이다.

**(c) 더 나아가 — 코어는 그 파일의 스폰 함수도 쓰지 않는다.**

| 함수 | 코어 사용 | 셸/테스트 사용 |
|---|---|---|
| `triggerCombatVfx` / `triggerCombatVfxMs` | **0건** | `tests/screen_shake.test.ts`, `tests/adr0320_effective_damage.test.ts` |
| `advanceVfxListBy` | **0건** | `src/main.ts:22,1081` (셸이 매 프레임 진행) |
| `state_helpers.import_vfx` / `import_vfx_ms` | **전부** (코어 전용) | — |

`state_helpers.ts:20-69`의 `import_vfx`/`import_vfx_ms`는 `combat_vfx_core.ts`의
`triggerCombatVfx`/`triggerCombatVfxMs`를 **복제**한 것이다. 차이는 **id 결정 방식**뿐:
코어 쪽은 `deterministicVfxId(kind, payload, payloadNum, duration)`(ADR-0239 RNG-중립 content hash),
셸 쪽은 `nextVfxId++`(모듈 전역 카운터). 코어는 RNG-neutral해야 하므로 **자기 복제본을 쓰는 것이 의도된
설계**다 — 중복이지만 버그가 아니다.

### 3.3 결론 — C1은 "타입 소유 파일 이동"으로 격하된다

**제안 (C1-신규): `renderer/combat_vfx_core.ts` → `core/contract/vfx.ts` 로 이동.**

| 항목 | 내용 |
|---|---|
| 이동 파일 | `renderer/combat_vfx_core.ts` (187 LOC, 순수) → `core/contract/vfx.ts` |
| 코어 변경 | `CombatVfxKind`/`CombatVfxInstance` 참조 **5파일** → `core/contract/vfx.ts`로 경로 교체<br>(`core/types.ts`, `core/state/state_helpers.ts`, `core/combat/ice_combat_effects.ts`, `core/combat/state_actions_combat.ts`, `core/combat/state_actions_programs.ts`)<br>※ `core/combat/combat_entry_vfx.ts`는 **주석만** 참조 → 변경 없음 |
| 렌더러 변경 | **4파일** — `combat_vfx.ts`(`export * from`), `combat_vfx_render_combat.ts`, `combat_vfx_render_scene.ts`, `combat_overlay.ts` (전부 타입 import) |
| 셸 유지 | `combat_vfx.ts`의 `renderCombatVfx`/`composeCombatVfx` (실제 렌더), `combat_vfx_render_*.ts` |
| **diff 규모** | **core 5 + renderer 4 = 9파일** — 계획서의 "core 9파일/42참조"와 비교하면 **참조 수가 42 → 17로 감소**하고, 변경 대상이 renderer로 **확산**됨 |
| **SCC-13** | 해소됨 (타입 소유가 core로 이동 → core→renderer 타입 역방향 0건) |
| **동작 변화** | **0** (타입 이동만. `nextVfxId` 전역 카운터는 이동 대상 아님) |

### 3.2.5 ★ 드라이런 실측 검증 (제안안, 미구현 상태)

위 (C1-신규)를 **실제 코드로 드라이런**해 검증했다 (원본 저장소 무수정 — `/tmp/wetrun_c1dry` 사본에서 수행).

**시행한 변경**:
1. `src/renderer/combat_vfx_core.ts` → `src/core/contract/vfx.ts` 이동
2. core 5파일의 `renderer/combat_vfx` 참조 → `contract/vfx.ts`로 경로 교체
3. renderer 4파일의 `combat_vfx_core` 참조 → `../core/contract/vfx`로 경로 교체
4. `tests/adr0320_effective_damage.test.ts:28`의 `../src/renderer/combat_vfx_core` → `../src/core/contract/vfx`
5. `core_purity.test.ts`의 `KNOWN_CROSSINGS`에서 **stage 3 항목 2건 삭제** (라셋이 요구)

**결과**:

| 측정 | 결과 |
|---|---|
| `tsc --noEmit` | **exit 0** (깨끗) |
| `core → renderer` **타입** 역방향 | **0건** (기존 2건 해소) |
| `core → renderer` **값** 역방향 | 1건 잔류 (`grid.ts` PALETTE — 별개 단계 4) |
| vitest 파일 수 | **285 유지** (감소 0) |
| vitest | 대조군과 **동일한 실패 집합** (아래) |

**대조군 실험** (중요): 동일한 스크래치 환경에서 **수정하지 않은 원본**을 돌려 기준선을 만들었다.

| | 대조군 (원본) | C1-신규 적용 |
|---|---|---|
| 실패 파일 | 4 (`index_html`, `font_bundle`, `precommit_hook`, `pwa`) | 4 (**동일**) |
| 실패 테스트 | 6 | 6 (**동일**) |
| typecheck | exit 0 | exit 0 |

→ 실패 4파일은 **스크래치 환경 아티팩트**다(`index.html` 미복사, git 저장소 없음). **C1-신규가 추가한 실패는 0건이다.**

**단, 처음 적용했을 때 `core_purity` 1건이 red였다:**

```
FAIL  tests/core_purity.test.ts > core purity > the ledger has no stale entries
  + "core/combat/state_actions_combat.ts|../../renderer/combat_vfx"
  + "core/combat/state_actions_programs.ts|../../renderer/combat_vfx"
```

이는 **동시 작업자가 만든 라셋이 설계대로 작동한 것**이다 — 역방향을 제거하면 **원장도 같은 커밋에서
가지치기해야 한다**(원장 방치 = red). 원장 2건을 삭제하니 6/6 PASS로 복구됐다.

> **실행 지침 (C1-신규 채택 시)**: `KNOWN_CROSSINGS`에서 stage 3 항목 2건을 **같은 커밋에서** 삭제할 것.
> 그러지 않으면 `1d_typecheck`는 통과하지만 `2_tests`가 red가 된다.

**(a)안(GameState에서 `vfxInstances` 제거)과 비교:**

| | (a) GameState에서 제거 | (C1-신규) 타입 소유 파일 이동 |
|---|---|---|
| diff | core 9파일 / 참조 42건 | core 5 + renderer 4 = 9파일 / 참조 17건 |
| `GameState` 순수성 | 완전 달성 | `vfxInstances` 필드는 남음 (표시 상태가 규칙 상태에 실림) |
| 셸 교체 시 | Godot 셸이 VFX 상태 자체를 소유 | Godot 셸이 코어 타입을 그대로 씀 |
| 순수성 개선 폭 | 최대 | **중간 — 핵심 결함(셸→코어 타입 역방향)은 해소** |

**권고**: (a)는 여전히 최종 목표로 남겨 두되, **순서는 (C1-신규)를 먼저** 한다. 이유:
(C1-신규)는 (a)의 **선행조건이자 (a)와 독립**이며, (a)를 적용하려면 어차피 VFX 타입이 core 소유여야
`GameState.vfxInstances: CombatVfxInstance[]`가 셸 타입을 참조하지 않는다.

> **결론**: C1은 "4순위 · 후순위"가 아니라 **"2순위(오디오 부작용 다음)"**로 승격한다. (C1-신규)는
> 코어→셸 역방향을 **3건(값) → 2건(값)** 으로 줄이고 **타입 역방향은 2건 → 0건**으로 만든다.
> (a)안은 그 뒤에 별도 판단한다.

### 3.4 (a)안의 세이브 호환성은 재확인됨

`save/slot_schema.ts`의 `SLOT_FIELDS` 테이블에 **vfx 필드 0건** (grep 실측).
→ `vfxInstances`를 `GameState`에서 제거해도 **저장 슬롯 스키마는 불변**. 세이브 호환 영향 0.

---

## 4. C4(저장 매핑) 우선순위 재검토

### 4.1 실측

`stateToSaveSlot`/`slotToGameState`는 `core/state/state.ts:330,401`에 있고, **외부 소비자 3곳**:
`app/run_lifecycle.ts:50`(import), `:210`(복원), `:275`(직렬화). 셸 밖 소비자 **0건**.

검증 단일 공급원: `save/slot_schema.ts:59-92`의 `SLOT_FIELDS`. 전송: `save/storage.ts`.

### 4.2 판정

C4는 **이미 원하는 상태에 있다.** 계획서의 "1순위" 권고("개입점 3곳뿐 → 포트 완성도 최고")는
**이동할 것이 없다**는 뜻이지, **해야 할 것이 없다는 뜻이 아니다.** C4를 1순위에 두면
**아무것도 안 하는 단계가 1단계가 된다** — 추출 순서에서 이득이 없다.

**정정**: C4는 **"확인만 하면 되는 항목"**으로 옮기고, 실제 포트를 막는 병목인
**C2(오디오 부작용 2곳)** 를 1순위로 올린다.

**C2가 진짜 1순위인 이유 (실측)**:
- `state_actions_programs.ts:291` — `void AudioManager.getInstance().playSfx(...)`
- `state_actions_phases.ts:84` — `void AudioManager.getInstance().playSfx(...)`

이 두 줄이 **코어 → 오디오 포트의 역방향**이다. Godot 셸이 `AudioManager`를 import하면 **Howler를
끌고 온다**(브라우저 전용 의존성). Stage 1이 `SFX_IDS`를 코어로 옮긴 것으로 *어휘*는 분리됐지만,
**재Playback 호출**은 아직 코어에 남아 있다. **어휘 이동만으로는 Godot 셸이 Howler를 피할 수 없다.**

→ **재정정 우선순위**: `C2(오디오 부작용)` → `C1-신규(VFX 타입 소유 이동)` → `C2-어휘(완료)` → `C5(HUD)` → `C3(패키지 구현)`

---

## 5. C3(패키지 형태) 결정 — 독립 근거 정량화

### 5.1 판정: **B안 (web/ 내부 폴더 + 계약 계층)** — 계획서와 동일, 근거를 정량화

**독립 npm 패키지가 강제하는 테스트 재배치 비용을 실측했다.**

| 분류 | 파일 수 | 비고 |
|---|---:|---|
| 전체 테스트 파일 | 285 | `web/tests/*.test.ts` |
| 코어만 import (셸 무관) | **164** | 핵심 패키지로 **이동 가능** |
| 셸만 import | **26** | 셸에 남음 |
| **둘 다 import** | **80** | **이동 불가** — 코어·셸 경계를 함께 건드림 |
| 둘 다 아님 | 43 | 데이터·그 외 |

**코어만 import하는 164개를 `packages/wetrun-core/tests/`로 옮기면 `check_doc_claims.py`가 red가 된다.**

근거(실측): `check_doc_claims.py:216-217`
```python
def measure_test_files() -> int:
    return len(list(TESTS_DIR.glob("*.test.ts")))   # TESTS_DIR = ROOT / "web/tests"
```
경로가 **하드코딩**이다. `web/tests/*.test.ts`가 비면 파일 수는 121(285−164)이 되어
문언의 `180+ files` **하한 규칙**(`+` = 하한)에 위반된다. `180+`는 121에서 실패한다.

→ **테스트를 지우지 말고 재배치만 하라는 계획서의 규칙이, 독립 패키지 선택의 결정적 이유**다.
물리 이동 없이 계약 계층(`core/contract/`)만 신설하면 이 비용이 0이 된다.

**부가 논거 (Godot 셸 빌드)**:
- 독립 npm 패키지 → Godot 셸이 JS 빌드 파이프라인(번들러·node_modules)에 진입 → "네이티브 셸"이 아니라
  "JS 런타임을 붙인 셸"이 되어 **강등의 목적이 무력화**된다.
- B안 + JSON-RPC over stdio → Godot 셸은 JSON만 주고받으면 되고 **JS 빌드가 필요 없다**.

**결론: C3 결정은 B안으로 확정. 구현(단계 6)은 셸 교체 이후로 미룬다** — 지금 물리 이동하면
게이트 비용만 늘고 이득이 0(물리 이동 없이도 계약 계층만으로 포트 경계는 세워진다).

---

## 6. C5(HUD) — 실측 (결정 보류 근거)

`buildHudLines`는 `core/state/state.ts:267`에 있고:
- **셸 소비자 1곳**: `renderer/run_screen.ts:9,434`
- **테스트 소비자 3곳**: `combat_status_feedback.test.ts`, `hp_nan_bug.test.ts` 등

3층 경계가 이미 분리돼 있다(문자열 조립=core, 표시=renderer). Godot 셸이 HUD를 네이티브 위젯으로
그릴지 여부가 관건이라 **결정은 셸 선택 이후로 보류**가 맞다. 계획서와 동일.

---

## 7. 수정된 추출 순서 (실측 반영)

| 단계 | 내용 | 규모 | 순위 근거 |
|---|---|---|---|
| **1** ✅ 완료 | SFX 어휘 → `core/contract/sound.ts` | 5 src + 5 test | **완료** (§2) |
| **1.5** ✅ 완료 | `core_purity.test.ts` typecheck 버그 수정 | 1줄 | §2.2 |
| **2** | **C2 오디오 부작용 2곳** → 큐 반환 (O4(c)) | 2 src + 호출자 | **1순위** — 유일하게 코어가 셸을 *호출*하는 지점 (§4.2) |
| **3** | **C1-신규: `renderer/combat_vfx_core.ts` → `core/contract/vfx.ts`** | core 5 + renderer 1 | **2순위** — 타입 역방향 0건화 (§3.3) |
| **4** | `core/grid.ts`의 `PALETTE` 기본색 중립화 | 1 src + `makeGrid` 호출자 | 3순위 — 값 역방향 잔여 1건 |
| **5** | localStorage 5포켓 → 기성 포트 패턴 | 5 src | 4순위 |
| **6** | 플랫폼 6파일 이동 (`layout`/`responsive`/`pwa_*`/`accessibility`/`performance`) | 6 src + 임포트처 | 5순위 — **`--full` 14/14 요구** |
| **7** | C3 패키지 물리 이동 | — | **셸 교체 이후로 연기** (§5.1) |

**각 단계의 골든 규칙(불변)**: `balance`/`gear`/`campaign` 골든은 **어떤 단계에서도 재기록하지 않는다.**
골든이 흔들리면 그 단계는 "이동 중 의미 변경"이므로 즉시 중단한다.

**단계별 게이트**:

| 단계 | 매 단계 | 단계 완료 시 |
|---|---|---|
| 2–5 | `format:check` · `typecheck` · `lint` · 해당 vitest 부분집합 | `wet_run_verify.py --tests` (13/13 + **vitest 파일/테스트 수 불변**) |
| 6 | 위 + 이동 모듈 전체 vitest | **`--full` 14/14** (`4_doc_claims`가 경로 검사) |

**추가 권장 (본 조사 검증)**: `typecheck`을 vitest와 **별개로** 반드시 돌릴 것.
§2.2가 보여준 대로 vitest는 타입 버그를 잡지 못한다. `1d_typecheck`는 14게이트 중 독립 게이트다.

---

## 8. 미검증 / 리스크

1. **e2e 게이트(14번째) 미실행** — Playwright 바이너리 부재. `--full` 14/14는 HEAD `0d5cf8d0` 기록 인용.
   **다음 단계 첫 행동은 `--full` 14/14 재확인**이어야 한다.
2. **동시 작업자와 같은 체크아웃을 공유한다.** 본 부록 작성 시점에도 `feature/core-extraction-stage1`에
   미커밋 변경이 있었다. 커밋 시점에 다른 작업자의 변경과 충돌하지 않는지 확인할 것.
3. **§3의 C1-신규는 드라이런으로 검증했으나, 원본 저장소에는 적용하지 않았다.** 검증은 `/tmp/wetrun_c1dry`
   사본에서 수행했고(원본 무수정), typecheck exit 0 + 대조군과 동일한 vitest 실패 집합을 확인했다.
   **실제 적용·커밋은 owner 승인 후** 별도 단계로 한다. 적용 시 §3.2.5의 지침대로
   `KNOWN_CROSSINGS` stage 3 항목 2건을 **같은 커밋에서** 삭제해야 한다.
4. **C2의 "큐 반환" 방식(O4(c))**은 계획서 채택안이지만, `state_helpers.ts:174,200-201`의 기존 주석
   의도와 일치하는지는 확인했으나 **구현·타이밍 검증은 전 단계**다. e2e smoke 필요.
5. **`core_purity.test.ts`의 원장 5건 하한(`≤5`)**은 Stage 1 이후 기준이다. 단계가 진행되면
   **원장 항목 삭제와 테스트 수 갱신을 같은 커밋에서** 해야 한다(원장 방치 = `stale entries` red).
