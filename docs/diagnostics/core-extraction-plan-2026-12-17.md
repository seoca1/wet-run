# 코어 추출 실행 계획 — 순수 규칙 코어 + 셸 강등 (2단계)

**Date:** 2026-12-17 (KST)
**Task:** Orca「코어(순수 규칙) 추출 → HTML을 셸 중 하나로 강등 → 이후 Godot/네이티브 셸 부착」2단계
**선행 실증:** [`core-shell-coupling-2026-12-17.md`](core-shell-coupling-2026-12-17.md) (결합도),
[`html-shell-demotion-2026-12-17.md`](html-shell-demotion-2026-12-17.md) (강등)
**기준선:** wet_run HEAD `0d5cf8d0` — vitest **284 파일 / 4,895 테스트 PASS**, 게이트 **13/13 PASS**
(14번째 `2b_e2e`는 `--e2e` 플래그 필요 → Playwright 브라우저 바이너리 부재로 미실행)

---

## TL;DR

1단계 실측은 **"코어는 이미 순수하다"**는 결론을 냈다. `core/**` 113파일 / 20,870 LOC는
bare Node에서 import되고 리듀서가 돈다. 그러므로 2단계의 작업은 **"코어를 깨끗하게 만드는 것"이
아니라 "이미 깨끗한 코어에 남아 있는 잔여 결합 5개를 끊고, 포트 계약을 코드에 세우는 것"**이다.

| # | 항목 | 결정 |
|---|---|---|
| **1** | 코어 패키지 분리 형태 | **독립 npm 패키지 ❌ → web/ 내부 폴더 + 경로 별칭 ✅** (D5/C3) |
| **2** | 5개 미결 후보 우선순위 | **저장 매핑 → 오디오 → HUD → VFX → 코어 패키지 형태** (아래 §3) |
| **3** | 추출 순서·검증 | 6단계, 단계마다 부분 게이트 + 골든 diff 0 (§4) |
| **4** | 1차 추출 | **SFX 어휘 이동** (`SFX_IDS` → `core/contract/sound.ts`) — PR 착수 완료 (§5) |

---

## 1. 코어 패키지 분리 계획 (D5 / C3)

### 1.1 결정: **web/ 내부 폴더 + TS path 별칭**

| 선택지 | Godot 셸 빌드 | 테스트 재배치 | doc_claims 게이트 | 판정 |
|---|---|---|---|---|
| **A. 독립 npm 패키지** (`packages/wetrun-core`) | Godot 셸이 **JS 빌드 파이프라인에 진입** (번들러·node_modules 필요) | 284파일 재배치 + 별도 vitest project | `web/tests/*.test.ts` 경로 패턴 깨짐 → 게이트 red | ❌ |
| **B. web/ 내부 폴더 + 별칭** (`web/src/core/**` 유지, 내부 계약 모듈 신설) | Godot 셸은 **JSON-RPC over stdio**로 코어와 대화 → JS 빌드 불필요 | 재배치 0건 | 경로 변경 없음 → 영향 최소 | ✅ |

### 1.2 B안의 실제 형태

코어의 **소유권 경계**는 패키지 경계가 아니라 **모듈 경계**로 세운다. 물리적 위치는 그대로 두고,
**계약(contract) 계층**만 신설한다:

```
web/src/
├── core/                    # 순수 규칙 (변경 없음, 순수성 유지)
│   ├── contract/            # ★ 신설: 셸이 구현할 포트 계약 (핵심 없음, 타입·상수만)
│   │   ├── sound.ts         # SoundEffectId / SFX_IDS (1차 추출 대상)
│   │   ├── render.ts        # ScreenRenderer 인터페이스
│   │   └── storage.ts       # StoragePort (기존 OnboardingStorage/ProgressStorage 통합)
│   ├── state/  combat/  dungeon/  ...
└── renderer/ app/ input/ audio/ save/ main.ts    # 셸
```

**왜 물리적으로 안 옮기는가 (재정량):**

- **npm 패키지의 실질 비용은 빌드가 아니라 *소비자 수*다.** Godot 셸이 npm 패키지를 쓰려면
  코어를 **JS로 빌드해서 배포**해야 한다. 그 순간 Godot 셸은 "네이티브 셸"이 아니라
  "JS 런타임을 붙인 셸"이 되고, 강등의 목적이 사라진다. → **JSON-RPC over stdio가 정답** (§1.3).
- **테스트 284파일 재배치가 doc_claims 게이트를 깨뜨린다.** `check_doc_claims.py:273`이
  `web/tests/*.test.ts`를 하한 패턴으로 잡는다. 파일 이동은 가능하나 **수치 문언 갱신이 짝을 따라야 한다.**
- **디렉터리 구조 문서 3곳 갱신이 필요하다** (`AGENTS.md:206-244` 디렉터리 트리, `AGENTS.md:232`
  `180+ vitest 파일`, `README.md:16` `4400+ tests`). 물리 이동이 없으면 이 셋이 그대로 통과한다.

### 1.3 Godot 셸 통신 프로토콜 (D6) — 포맷 규칙

`Grid`는 `get(x,y)` **메서드**를 가진 인터페이스라 JSON 직렬화가 즉시 되지 않는다 (§D6 주의).
**셸 경계에서 평탄화하는 어댑터가 필수**다.

```
코어 → 셸 (render):
  { "type": "render",
    "grid": { "width": 80, "height": 24, "cells": [[{"char":" ","fg":"#00ff41","bg":"#000000"}, ...], ...] },
    "hud": ["HP 12/12", "ALARM 40%"],
    "hudColorFor": "line-index"   // 선택: 줄 인덱스 → 색 (함수는 JSON 불가)
  }

셸 → 코어 (input):
  { "type": "action", "action": { "type": "use_program", "programId": "strike" } }

셸 → 코어 (save):  { "type": "save", "slot": { ...SaveSlot... } }
코어 → 셸 (save):  { "type": "saveResult", "ok": true }
```

**규칙 3개:**
1. `Grid`는 **항상** `{width, height, cells[]}` 평탄 구조로 직렬화한다. `get()`은 직렬화하지 않는다.
2. `fg`/`bg`는 **hex 문자열**(`#rrggbb`)이다 — Godot `Color`로 1:1 변환 가능. CSS 토큰·rgba·named color 아님.
3. `hudColorFor`는 **함수**가 아니라 **줄 인덱스 → hex 매핑**으로 건너간다 (JSON 직렬화 불가).

### 1.4 이 결정의 오너 확인 필요 항목

| # | 질문 | 현재안 | 影响 |
|---|---|---|---|
| Q1 | Godot 셸 통신을 JSON-RPC over stdio로 확정할까? | 예 | 4.2 프로토콜이 여기서 갈라진다 |
| Q2 | 코어 물리 이동을 **언제** 하는가? | 3단계(셸 교체) 이후, "필요 시"만 | 지금 하면 게이트 비용만 늘고 이득 0 |
| Q3 | `core/contract/` 이름으로 확정할까? | 예 | §5에서 이 이름으로 1차 추출 |

---

## 2. 5개 미결 후보 우선순위 결정

| 후보 | 결정 필요 내용 | 우선순위 | 이유 |
|---|---|---|---|
| **C4 저장 매핑** | `stateToSaveSlot`/`slotToGameState` 소유권 | **1순위** | 이미 3층으로 분리돼 있고(매핑=core, 검증=save/, 전송=save/) **개입점 3곳뿐**. Godot 셸이 `SaveSlot` JSON만 주고받으면 끝. **가장 작은 변경으로 최대의 포트 완성** |
| **C2 오디오** | `playSfx` 부작용 2곳 → 큐 반환 | **2순위** | 강등의 **진짜 선행조건**. `SFX_IDS`가 audio에 남으면 Godot 셸이 Howler를 import하게 된다. §5가 선행조건을 처리 |
| **C5 HUD** | `buildHudLines` 소유권 | **3순위** | Godot 셸이 네이티브 위젯으로 HUD를 그릴지 여부가 관건. **셸 선택에 의존** — 아직 Godot 셸이 없으므로 결정 불가 |
| **C1 VFX** | `vfxInstances` 소유권 | **4순위** | (a)안(GameState에서 제거)이 가장 깨끗하나 **core 9파일 / 참조 42건** 영향. 순수성 개선 대비 diff가 크다. **표시 데이터는 규칙 상태에 두어도 무방** — 강등을 막지 않는다 |
| **C3 패키지 형태** | npm vs 폴더 | **5순위** (결정 완료) | §1에서 B안으로 확정. **구현은 6단계에서, 확정 자체는 지금** |

### 2.1 우선순위 근거 (의존성 그래프)

```
[C4 저장 매핑]  ← 독립. 다른 아무것도 안 건드림. 포트 완성도 최고.
        │
[C2 오디오 어휘] ──→ (§5 선행조건) → [C2 오디오 큐 반환]
        │
        └──→ [C5 HUD]  ← Godot 셸 선택에 의존 (차단됨)
        └──→ [C1 VFX]  ← §5와 독립. 순서 무관, diff 크므로 후순위
```

**결론: C4 → C2(어휘, §5) → C2(큐) → [C5·C1 병렬] → C3(구현)**

### 2.2 오너 검토 요청 (결정 필요)

| # | 결정 | 선택지 | 권장 |
|---|---|---|---|
| O1 | C4 저장 매핑 위치 | core 유지 / 계약 모듈로 이전 | **core 유지** — 이미 core에 있고, `SaveSlot` 타입도 core 소유. 이동 이득 0 |
| O2 | C1 VFX 소유권 | (a) GameState에서 제거 / (b) 타입만 core로 / (c) 유지 | **(c) 유지** — 강등을 막지 않음. (a)는 순수성 개선이지만 diff 42참조. 후순위 유지 |
| O3 | C5 HUD 문구 소유권 | core 셀렉터 / 셸로 이동 | **core 유지 + 셀렉터** — Godot 셸이 문자열을 그대로 받으면 됨. 네이티브 위젯 선택 시 재결정 |
| O4 | C2 오디오 큐 전달 방식 | (a) 액션 결과 동봉 / (b) AudioPort 주입 / (c) 호출자가 상태 변화에서 도출 | **(c)** — `state_helpers.ts:174,200-201` 주석이 이미 선언한 의도("Callers dispatch")와 일치. 부작용 제거 최소 diff |

---

## 3. 추출 순서·의존성·검증 방식

### 3.1 6단계 순서 (1단계 실측 반영 재작성)

| 단계 | 내용 | 의존 | 변경 규모 | 단계 게이트 |
|---|---|---|---|---|
| **1** | **SFX 어휘를 core 계약으로 이동** (`SFX_IDS`+`SoundEffectId` → `core/contract/sound.ts`) | 없음 | **최소 (5 src + 5 test import)** | 1c/1d/1e + 관련 vitest |
| **2** | **PALETTE 역방향 1건 해소** (`core/grid.ts` → `renderer/palette`) | 1과 독립 | 중 (49 `makeGrid` 호출자) | 1c/1d/1e + renderer 테스트 |
| **3** | **VFX 타입 소유권 정리** (`CombatVfxInstance`/`Kind` → core 계약, SCC-13 해소) | 1과 독립 | 중 (core 9파일) | 1c/1d/1e + vfx 테스트 |
| **4** | **reducer 오디오 부작용 2곳 제거** → 큐 반환 (O4(c)) | **1 필수** | 중 (2파일 + 호출자) | 1c/1d/1e + e2e smoke |
| **5** | **저장 포켓 5파일 통일** → 기성 포트 패턴 | 독립 | 중 (5파일 + 조합 루트) | 1c/1d/1e + 저장 테스트 |
| **6** | **플랫폼 6파일 이동** (`layout`/`responsive`/`pwa_*`/`accessibility`/`performance`) | 독립 | **대 (6파일 + 임포트처 다수)** | **`--full` 14/14** |

**셸 교체(B1/B2/B3)는 7단계** — 오너 승인 후.

### 3.2 각 단계의 검증 방식 (공통 원칙)

> **골든 규칙: balance/gear/campaign 골든은 어떤 단계에서도 재기록하지 않는다.
> 골든이 흔들리면 그 단계는 "이동 중 의미 변경"이므로 즉시 중단한다.**

| 단계 | 매 단계 필수 | 단계 완료 시 | 골든 |
|---|---|---|---|
| 1–3 | `npm run format:check` · `npm run typecheck` · `npm run lint` · 해당 모듈 vitest 부분집합 | `python3 scripts/wet_run_verify.py --tests` (13/13 + vitest 4,895개 수 불변) | **diff 0** |
| 4 | 위 + e2e smoke (`npm run smoke`) | `--tests` + smoke | **diff 0** |
| 5 | 위 + 저장 관련 vitest | `--tests` | **diff 0** |
| 6 | 위 + 이동 모듈 전체 vitest | **`--full` 14/14** (doc_claims가 경로 검사) | **diff 0** |

**vitest 파일/테스트 수 하한 규칙**: `check_doc_claims.py`가 `180+ files` / `4000+ tests` /
`4400+ tests`를 **하한**으로 잡는다. → **테스트를 지우지 말고 재배치만 한다.**

**추천 보조 게이트**: `npm run mutation:changed` — 리팩터 단계에서 앵커 회귀 확인용.

### 3.3 단계 1의 검증 (실측 재확인)

| 항목 | 결과 |
|---|---|
| vitest | **284 파일 / 4,895 테스트 PASS** (기준선, 2026-12-17 실측) |
| 게이트 | **13/13 PASS** (`--tests`, v3.5.0 메인 체크아웃 기준) |
| 골든 | `npm run balance:check` → **OK: balance matches golden (3 decks)** |
| bare Node 순수 프로브 | 13개 코어 모듈 **전부 import OK** (`document`/`window`/`localStorage` 전부 undefined) |

---

## 4. 1차 추출 — SFX 어휘 이동 (PR 착수)

### 4.1 왜 이게 "가장 안전한 모듈"인가

| 기준 | 평가 |
|---|---|
| **순수성 개선** | 코어가 `audio/manager.ts`(Howler 의존)를 **값 역방향으로 import**하는 마지막 1건이 제거됨 |
| **diff 크기** | 5 src 파일 import 1줄씩 + 신규 파일 1개 + test import 경로 변경 |
| **동작 변화** | **0** — `SFX_IDS` 값은 이동만, 문자열 값 불변 |
| **골든 영향** | **0** — combat_sfx는 골든 하네스의 import 그래프 밖 결정 로직이지만 값 불변이므로 diff 0 |
| **게이트 위험** | `8_language` (주석 언어 혼합) — 이동하는 주석을 **그대로** 옮긴다 |
| **doc_claims** | 경로 변경 없음 (신규 파일 추가만) → 영향 0 |

### 4.2 변경 내용

**신규**: `web/src/core/contract/sound.ts`
- `SFX_IDS` (25개 항목, **값 그대로**)
- `SoundEffectId` 타입

**수정**:
| 파일 | 변경 |
|---|---|
| `src/audio/manager.ts` | `SFX_IDS`/`SoundEffectId` **재-export** (`export { SFX_IDS } from "../core/contract/sound"`) — 기존 소비자 100% 호환 |
| `src/core/combat/combat_sfx.ts` | import 경로 → `../contract/sound` |
| `src/core/state/state_helpers.ts` | 인라인 타입 쿼리 2곳 → `../contract/sound` |
| `src/audio/index.ts` | 재-export 경로 유지 (manager 경유) |
| `tests/*` 5파일 | import 경로 → `src/core/contract/sound` |

### 4.3 추출 후 상태

```
core/contract/sound.ts   ← 순수 (Howler 0건, DOM 0건)
      ↑
core/combat/combat_sfx.ts  ← 순수 ✅ (값 역방향 0건)
core/state/state_helpers.ts ← 순수 ✅ (audio 참조 0건)

audio/manager.ts ──import──> core/contract/sound.ts  ← 정방향 ✅
```

**Godot 셸은 이제 `audio/manager.ts`를 import하지 않고 `core/contract/sound.ts`만으로
SFX 어휘를 얻는다** → Howler 의존 0건.

---

## 5. 미검증 / 리스크

1. ~~**e2e 게이트(14번째) 미실행**~~ — **해소됨.** Playwright 브라우저는
   `~/Library/Caches/ms-playwright/`에 정상 존재한다. §7에서 `--full` 14/14 실측 확인.
   (진단 문서 2건의 "브라우저 부재" 주장은 **틀림**.)
2. **Godot 셸 구현 비용은 범위 밖** — §1.3은 계약 명세일 뿐 구현이 아니다.
3. **`Grid` 평탄화 어댑터가 없으면 프로토콜이 깨진다** — §1.3 규칙 1이 강제.
4. **`8_language` 게이트가 새 주석을 걸 수 있다** — 이동 코드의 주석은 **그대로** 옮긴다.
5. **ADR 번호** — 본 계획은 ADR이 아니다. 실행 시 `0380-core-contract-layer.md` 신설 +
   `docs/wiki/decisions/README.md` 인덱스 갱신 필요.
6. **e2e는 배포 URL이 아니라 로컬 preview를 상대로 돌린다** — `playwright.config.ts`의
   기본 `baseURL`은 `https://seoca1.github.io/wet-run/wetrun-web/`(GitHub Pages)다.
   그 URL은 지금 **다른 사이트(Multilingual Blog)를 서빙**하고 있어, `PLAYWRIGHT_BASE_URL`
   없이 e2e를 직접 돌리면 `prologue.spec.ts`/`tutorial.spec.ts`가 **가짜 실패**한다.
   게이트 스크립트는 `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5195`를 주입하므로
   `--full`은 정상이다. **수동 e2e는 반드시 baseURL을 로컬로 지정할 것.**

---

## 6. 1단계 실행 결과 (기록)

§4의 1차 추출(SFX 어휘 이동)을 `feature/core-extraction-stage1` 브랜치에 착수했다.
결과는 §7에 기록한다.

---

## 7. 실행 결과 (1~3단계 실측)

### 7.1 단계별 커밋

| 단계 | 내용 | 커밋 | 핵심 지표 |
|---|---|---|---|
| **1** | `SFX_IDS`/`SoundEffectId` → `core/contract/sound.ts` | `a90f13cd` | vitest 285/4,901 · 게이트 **14/14** · 골든 diff 0 |
| **2** | `renderer/combat_vfx_core.ts` → `core/contract/vfx.ts` | `c4d12f68` | vitest 285/4,902 · 게이트 **14/14** · 골든 diff 0 · core→renderer **타입** 경계 2→0 |
| **3** | 리듀서의 `AudioManager.playSfx()` 2곳 → 큐 | `c4f429a2` | vitest 286/4,910 · 게이트 **14/14** · 골든 diff 0 · core→셸 경계 3→**1** |
| **4** | `core/grid.ts` → `renderer/palette` 교차 제거 | `76408ac1` | vitest 287/4,921 · 게이트 **14/14** · 골든 diff 0 · core→셸 경계 1→**0** |
| **5** | `localStorage` 직접 호출 11파일 → `CoreStorage` 포트 | `623d2f4c` + `d1d57387` | vitest 289/4,939 · 게이트 **14/14** · 골든 diff 0 · 코어 전역 0 |
| **6** | 플랫폼 6파일 `core/` → `platform/` | (this commit) | vitest 289/4,940 · 게이트 **14/14** · 골든 diff 0 · core→셸 경계 **0 유지** |

### 7.2 3단계의 설계 — 리듀서는 소리를 *결정*하고, 셸이 소리를 *낸다*

`core/combat/state_actions_programs.ts:291`과 `core/state/state_actions_phases.ts:84`가
`AudioManager.getInstance().playSfx(...)`를 직접 호출했다. 이것이 **"강등"을 막는
실제 병목**이었다 — 규칙이 스피커에 손을 뻗고 있었기 때문이다.

3단계는 리듀서를 다음처럼 바꾼다:

```
리듀서: withSfxCue(state, cue)   ← 큐에 이름을 *넣는다* (부작용 없음)
셸:     takeSfxCues(state)       ← 큐를 *읽고 비운다*, 소리를 낸다
```

**큐를 심볼 키로 단 이유** — `GameState`의 JSON은 곧 그 게임의 정체성이다.
`scripts/headless/cases.ts`의 `signatureOf`가 `JSON.stringify(state)`를 해시해
런 골든에 넣고, `save/slot_schema.ts`의 `SLOT_FIELDS`는 저장 슬롯이 가질 수 있는
필드를 허용 목록으로 고정한다. **명시 필드**로 큐를 만들면 두 곳이 동시에 깨진다.
심볼 키 프로퍼티는 `JSON.stringify`가 무시하고(심볼 키는 JSON에 안 들어간다)
허용 목록에도 없으므로, 큐는 **저장도 골든도 못 본다.**

**단, 심볼은 "enumerable"여야 한다.** 이것이 3단계에서 실제로 잡은 버그다:
리듀서는 보통 `{ ...input, ...changes }`로 상태를 합성하는데, **비열거 심볼은
spread를 통과하지 못한다.** 처음 구현은 `enumerable: false`였고, 그 결과
`useProgram`이 큐를 남겼는데 `applyCombatAction` → `finishPlayerTurn` → 스프레드에서
**큐가 조용히 사라졌다.** 규칙이 소리를 정해 놓고 잃어버리는, 가장 나쁜 종류의 버그.

해결: 심볼 키를 **열거 가능**하게 두되, `JSON.stringify`는 심볼 키를 원래 무시하므로
**골든 비용 0**으로 spread를 통과한다. 이 성질은 `web/tests/sfx_cue_queue.test.ts`가
고정한다 (열거되지만 JSON에 안 보임 / spread를 통과함).

**`takeSfxCues`는 파괴적 읽기다.** 큐가 상태를 따라 전파되므로, 비파괴적으로 읽으면
다음 액션마다 같은 소리가 다시 난다. 셸이 읽으면 **비운다**.

### 7.3 3단계 검증

- `npm run typecheck` → 통과
- `npx vitest run` → **286 파일 / 4,910 테스트 통과**
- `npm run format:check` / `npm run lint` → 통과 (경고 1건은 기존)
- `python3 scripts/wet_run_verify.py --full` → **14/14 통과**
- 골든(밸런스/기어/캠페인) → **diff 0** (재기록 안 함)

**거짓 실패 2건의 해부** — 수동 e2e를 `PLAYWRIGHT_BASE_URL` 없이 돌리면
`prologue.spec.ts`/`tutorial.spec.ts`가 실패한다. 원인은 코드가 아니라
`playwright.config.ts`의 기본 `baseURL`(GitHub Pages)이 **다른 사이트를 서빙**하고
있는 것. 로컬 preview(`:5195`)를 상대로 돌리면 **140 passed / 0 failed**.
게이트 스크립트는 baseURL을 주입하므로 `--full`은 원래부터 정상이다.
§5-6에 기록함.

### 7.4 남은 core → 셸 경계: 0개 (4단계 이후)

3단계까지 남은 1개였던 `core/grid.ts` → `renderer/palette.ts` 교차를 4단계가 제거했다.

```
core/grid.ts ──import──> renderer/palette.ts   ← 4단계에서 제거
```

**해결책**: 기본 색상 팔레트를 `core/contract/color.ts`(`CORE_PALETTE`, 동결)의
데이터로 옮기고, `renderer/palette.ts`는 **살아있는** 팔레트(`PALETTE`, 가변 — 모드가
런타임에 재지정함)와 모드 전환 machinery를 그대로 갖는다. 35개 색상값은
**바이트 단위로 동일**하게 이동했다.

**4단계에서 실제로 잡은 위험 — 접근성 모드 손실.** 처음 구현은 `core/grid.ts`가
`CORE_PALETTE`를 기본값으로 쓰게 했다. 그런데 **고대비 모드는 `FOREGROUND`를
바꾼다**(`#d0d0d0` → `#ffffff`). 즉 코어의 그리드가 플레이어의 접근성 선택을
**무시**하게 되는 회귀 — 게이트가 잡지 못하는 종류였다(테스트는 기본 모드에서만 돌았다).

해결: **코어는 색을 "결정"하지 않는다.** 코어는 "셀이가 전경/배경 색을 *가진다*"만
안다. 그래서:

- `core/grid.ts`의 `makeGrid`/`setText`는 색을 **매개변수**로 받는다
  (`GridColors`, `bg`).
- 새 모듈 `renderer/grid.ts`가 **살아있는 팔레트를 주입**한다. 렌더러 37개 파일의
  import 경로만 `core/grid` → `renderer/grid`로 바뀌고, 호출부는 그대로다.
- 코어 단독 호출(헤드리스 테스트·네이티브 셸)은 동결된 `CORE_PALETTE`를 기본값으로 쓴다.

이제 **셸은 "무엇을 그릴지"를 정하고, 코어는 "어떻게 상태가 변하는지"만 안다.**
`web/tests/grid_colors.test.ts`가 이 경계를 고정한다(고대비 모드가 셸 그리드에
닿는가 / 코어 그리드는 모드를 따르지 않는가 / 기본 모드 복원).

**남은 core→셸 경계: 0개.** `core/`는 이제 `renderer/`·`audio/`·`input/`·`save/`·`app/`
중 어느 것도 import하지 않는다.

**bare-Node 증명** — 브라우저 전역이 하나도 없는 상태에서:

```
document is undefined | window is undefined | localStorage is undefined
OK  core/grid.ts        OK  core/contract/sound.ts   OK  core/contract/color.ts
OK  core/contract/vfx.ts OK core/state/state.ts       OK  core/combat/...
```

`core/grid.ts`는 **셸 없이 단독으로** 격자를 만든다:
`{"char":" ","fg":"#d0d0d0","bg":"#000000"}`. Godot 셸이 붙을 날, 이 코드가 그대로
쓸 수 있다.

### 7.5 우선순위 역전 (C1 VFX → 2순위)

원래 §2는 C4(저장) → C2(오디오) → C5(HUD) → C1(VFX) 순이었다. 1~3단계 실측으로
**C4는 확정만 하면 된다**(이미 3층 분리, 이동 대상 없음), **C1은 2단계에서 실제로
"이동"했다** — `renderer/combat_vfx_core.ts`를 `core/contract/vfx.ts`로 옮기는 것만으로
core→renderer **타입** 경계가 2→0이 됐다. (a)안(GameState에서 `vfxInstances` 제거)은
core 9파일/참조 42건 영향이라 **후순위 유지** — 표시 데이터는 규칙 상태에 두어도
강등을 막지 않는다.

| 후보 | 원래 순위 | 현 순위 | 변경 사유 |
|---|---|---|---|
| C2 오디오 | 2 | **1 (완료)** | 3단계까지 완료 |
| C1 VFX | 4 | **2** | 2단계에서 타입 소유권 이동으로 사실상 결 |
| C4 저장 | 1 | **확인만** | 이미 분리 완료, 이동 대상 없음 |
| C5 HUD | 3 | **차단** | 셸 선택에 의존 |
| C3 패키지 | 5 | **결정 완료** | B안(내부 폴더 + contract 층) 확정, 구현은 6단계 |

### 7.6 5단계 — 저장 포트 (storage port)

4단계까지 core→셸 **import** 경계는 0개가 되었다. 그러나 **import가 0이라는 것은
"셸을 모른다"는 뜻이 아니다** — 코어가 *저장소 그 자체*를 알고 있었다.

`core/` 11개 파일이 `localStorage`를 직접 불렀다. Godot 셸(프로필은 config 파일),
헤드리스 러너(프로필 없음), 테스트(인메모리 스토어) 어느 것도 그 저장소를 쓸 수 없다.

#### 설계

`core/contract/storage.ts`를 신설했다.

```ts
export interface CoreStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;   // 읽기 전용 저장소도 정당한 저장소다
}
```

두 가지 규칙이 이 인터페이스의 전부다:

- **저장소는 편의이지 요구사항이 아니다.** 못 읽는 프로필은 *깨진* 프로필이 아니라
  *새로 시작한* 프로필이다. 모든 읽기는 기본값으로 degrade되고, 모든 쓰기는 조용히
  실패할 수 있다. 차단된/용량 초과 저장소가 부팅을 깨뜨려서는 안 된다.
- **`null`은 "저장소 없음"이다.** 헤드리스 호출자는 그것을 명시적으로 말한다.

`safeGet`/`safeSet`/`safeGetJson`/`safeSetJson`/`safeRemove` 헬퍼가 이 규칙을
**한 곳**에 둔다. 예전 중복 포트(`OnboardingStorage`, `ProgressStorage`)는
`CoreStorage`의 별칭이 되었다.

#### 리듀서 안에서 저장하는 두 규칙 — 3단계와 같은 해법

`victory.ts:219`(승리 시 prep 비축금 적립)와 `state_actions_phases.ts:267-269`
(전리 화면에서 완료 미션 기록)는 **리듀서가 직접 저장소를 호출한다.** 5단계의
블로커였고, 해법은 3단계의 사운드 큐와 **정확히 같다**:

```
core/contract/storage.ts:
  withStorage(state, port)  ← 포트를 심볼 키로 상태에 실어 나른다
  storageOf(state)          ← 리듀서가 "어떤 포트인가"를 묻는다
```

심볼 키인 이유는 3단계와 동일하다 — `JSON.stringify`가 심볼 키를 무시하므로
**런 골든 비용 0**, `save/slot_schema.ts`의 허용 목록이 *명시* 필드만 다루므로
**저장 슬롯에도 안 들어간다.** 그리고 심볼은 **열거 가능**해야 한다(3단계의 실제
버그): 리듀서는 `{ ...input, ...changes }`로 합성하므로, 비열거 심볼은 spread를
통과하지 못해 포트가 조용히 사라진다.

`applyAction(state, action, storage?)`는 세 번째 인자를 받는다. 셸은
`applyAction(state, action, browserStorage())`를 호출하고, 포트는 **리듀서가 돌기
전에** 입력 상태에 붙는다 → 리듀서의 spread를 타고 다음 상태까지 전달된다.

#### 셸 쪽

`src/app/storage.ts`를 신설했다. `typeof localStorage === "undefined" ? null :
localStorage` 가드는 **한 곳에만** 존재한다 — 규칙이 전역에 직접 손을 뻗으면
다른 저장소를 가진 셸은 그 규칙을 재사용할 수 없다.

`main.ts`의 `storagePort()` 반환 타입을 `Storage`(DOM lib) → `CoreStorage`로 바꿨고,
`graphic_novel_input.ts`의 호스트 인터페이스도 같이 맞췄다.

#### 검증

- `npm run typecheck` → 통과
- `npx vitest run` → **289 파일 / 4,939 테스트 통과** (신규 2파일: `storage_contract.test.ts`,
  `reducer_storage.test.ts`)
- `npm run format:check` / `npm run lint` → 통과 (경고 1건은 기존)
- `python3 scripts/wet_run_verify.py --full --tests` → **14/14 통과** (e2e 포함, 140 passed / 0 failed)
- 골든(밸런스/기어/캠페인) → **diff 0** (재기록 안 함)

**새 불변식** — `web/tests/core_purity.test.ts`에 추가:

> **어떤 core 모듈도 브라우저 저장소 전역을 이름으로 부르지 않는다.**

코멘트를 제거한 뒤 코드를 훑어 `localStorage`/`sessionStorage`이 나오면 실패한다.
주석은 먼저 제거한다 — 규칙은 전역을 *이유 설명*으로 언급할 수 있다
(저장소 계약 모듈이 정확히 그렇게 한다).

#### 테스트가 처음 부딪힌 것

3개의 테스트가 **소스 문자열**을 그대로 검사하고 있었다
(`host.state = applyAction(host.state, resolved);` 등). 동작은 그대로인데 호출이
`applyAction(host.state, resolved, browserStorage())`로 바뀌어 패턴이 깨졌다.
검증(assertion)을 *호출 형태*에 맞게 느슨하게 바꿨다
(`/host\.state=applyAction\(host\.state,resolved,[^)]*\)/`) — 행동을 고정하되
인자 목록 전체를 고정하지 않는다.

### 7.7 6단계 — 플랫폼 파일을 `core/` 밖으로

5단계까지 core→셸 **import** 경계는 0개, 저장소도 포트가 됐다. 남은 것은
**core/라는 디렉토리 안의 플랫폼 파일 6개**였다.

| 이전 | 이후 | 종류 |
|---|---|---|
| `core/layout.ts` | `platform/layout.ts` | 뷰포트 레이아웃 계산 (`window`/`matchMedia`) |
| `core/responsive.ts` | `platform/responsive.ts` | 장치 판정 (`window`/`navigator`) |
| `core/pwa_boot.ts` | `platform/pwa_boot.ts` | PWA 컨트롤러 부트 (`window`/`navigator`) |
| `core/pwa_manager.ts` | `platform/pwa_manager.ts` | PWA 수명주기 리스너 |
| `core/state/accessibility.ts` | `platform/accessibility.ts` | 접근성 설정 (`matchMedia`) |
| `core/state/performance.ts` | `platform/performance.ts` | FPS 카운터 (`requestAnimationFrame`) |

#### 왜 `renderer/`가 아니라 `platform/`인가

`renderer/`는 **셸의 한 종류**다. Godot 셸은 캔버스를 그리지 않는다. 이 6개를
`renderer/`로 옮기면 셸→셸 의존이 생기고, HTML 셸의 렌더러를 Godot 셸이
끌어오게 된다. 그래서 **셸에 속하지만 특정 셸에 속하지 않는** 층을 `platform/`
으로 따로 세웠다. `platform/`은 "브라우저가 하는 일"의 집합이다 — 기하 계산,
PWA, 접근성, 성능 지표. Godot 셸은 이 층을 *사용하지 않아도 된다.*

#### `core/state/`가 아니라 `platform/`으로 (flat)

`core/state/`는 **코어의 상태**가 사는 자리다. `accessibility.ts`와
`performance.ts`는 게임 상태가 아니라 **셸 상태**였다. `core/state/` 아래에
있으면 "코어 상태와 셸 상태가 같은 디렉토리에 산다"는 혼선을 부른다. flat한
`platform/` 6개 파일로 두는 게 가장 단순하다 — 6개짜리 디렉토리에 폴더를 더
만들 이유가 없다.

#### 순수 이동 — 내용 변경 0

6개 파일은 **내용을 한 줄도 바꾸지 않고** 옮겼다 (git rename 100%, diff 0줄).
가져온 것은 경로뿐이다:

- `pwa_boot.ts`의 주석이 `core/pwa_manager.ts`를 가리키고 있었음 → `platform/pwa_manager.ts`
- `tests/settings.test.ts`의 주석이 `src/core/layout.ts`를 가리키고 있었음 → `src/platform/layout.ts`

`pwa_boot.ts` → `pwa_manager.ts`의 상대 임포트 `"./pwa_manager"`는 **그대로**
살아 있다 — 두 파일이 같은 디렉토리로 함께 이동했기 때문에.

#### 임포트 27곳 재작성

| 위치 | 변경 |
|---|---|
| `src/main.ts` (3) | `./core/layout` → `./platform/layout`, `./core/pwa_boot` → `./platform/pwa_boot`, `./core/state/performance` → `./platform/performance` |
| `src/renderer/` (5) | `../core/layout` (2), `../core/pwa_manager`, `../core/state/accessibility` (2) |
| `src/app/` (3) | `../core/layout` (2), `../core/pwa_boot` |
| `tests/` (16) | `../src/core/...` → `../src/platform/...` |

#### 놓치기 쉬웠던 두 곳

**`scripts/mutation_spike.ts:48`** — 이 상수는 mutation 테스트가 표적을 잡는
파일 경로다. 옮겨놓고 안 고치면 **조용히 아무것도 안 하는(false green)** — 파일
경로가 없으면 표적을 못 찾고, 게이트는 통과한 것처럼 보인다. 함께 옮겼다.
(같은 파일의 `"src/core/dungeon/dungeon_layout.ts"`는 **다른 파일**이므로 손대지
않았다.)

**`tests/core_purity.test.ts`의 제거 대기열** — 이 테스트는 "아직 코어에 남아
있는, 셸로 갈 파일 목록"을 고정한다. 6개를 옮기면 **설계상 실패한다.** 대기열이
비었다는 사실 자체를 새 불변식으로 바꿨다:

> **제거 대기열은 비어 있다 — 셸 소유 모듈은 전부 코어를 떠났다.**
> 그리고 **어떤 core 모듈도 `platform/`를 import하지 않는다.**

두 번째 불변식이 핵심이다. `platform/`은 브라우저의 절반이다 — 레이아웃
계산, PWA 배선, 접근성 설정, FPS 카운터. 여기서 하나를 import하는 코어 규칙은
**브라우저에서만 도는 규칙**이 된다.

#### 검증

- `npm run typecheck` → 통과
- `npx vitest run` → **289 파일 / 4,940 테스트 통과** (순수 이동 + 불변식 1개 추가;
  테스트 파일은 **하나도 지우지 않았다** — 경로만 바꿨다)
- `npm run format:check` / `npm run lint` → 통과 (경고 1건은 기존 `keyboard.ts`)
- `python3 scripts/wet_run_verify.py --full --tests` → **14/14 통과** (e2e 140 passed / 0 failed)
- 골든(밸런스/기어/캠페인) → **diff 0** (재기록 안 함)
- 코어 파일 수 **117 → 111**

#### 남은 것

- `platform/responsive.ts`는 **프로덕션 소비자가 0**이다 (테스트만). 이동 전에도
  죽은 코드가었고 이동으로 달라지지 않았다. 지우면 테스트를 지워야 하므로
  6단계는 손대지 않았다 — 삭제는 별건이다.
- `platform/accessibility.ts`의 `getAriaLiveText()`도 **소비자 0**이다
  (`docs/design/ui-overhaul-triage-2026-10-31.md`가 이미 "쓰는 코드 없음"으로
  기록). 게임 이벤트 어휘를 담은 죽은 코드 — 다음 단계의 후보.
- **C3 패키지 형태**(내부 폴더 + contract 층)는 6단계에서 **구조적으로 완성**되었다:
  `core/`(규칙) + `core/contract/`(공통 어휘) + `platform/`(브라우저) + 나머지
  셸 층. 패키지 하나로 더 만들면 npm 패키지가 Godot 셸을 JS 빌드 파이프라인에
  묶어버리므로 **패키지화하지 않는다** — 이건 1.1의 B안 그대로다.

