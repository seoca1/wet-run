# wet_run 코어/셸 결합도 실측 — A안 1단계 read-only 조사

**Date:** 2026-12-17 (KST)
**Task:** Orca item 21「wet_run A안 실행: 코어/셸 분리 (1단계 결합도 실측)」, dispatch `ctx_93edb8cfdf38`, worker 스카우트
**Scope:** `Game/wet_run/web/src/**` 188개 TS 파일 + `web/tests/**` + `web/scripts/**` + `scripts/wet_run_verify.py`. 코드 수정 없음, push 없음.
**Baseline:** wet_run repo HEAD `0d5cf8d0` (docs(verification): refresh report — --full 14/14, ADR-0379). 작업 시점 wet_run 트리 clean.

## TL;DR

결합도는 이미 낮고 방향도 대체로 올바르다. 셸→코어 import가 지배적이고, 코어→셸 **값(value) 역방향 의존은 4개 구문뿐**이다.
추출을 막는 것은 양이 아니라 매듭 5개다.

| # | 매듭 | 실측 근거 |
|---|---|---|
| 1 | 코어→셸 값 역방향 4건 | `core/combat/combat_sfx.ts:20`, `core/combat/state_actions_programs.ts:23`, `core/state/state_actions_phases.ts:25`, `core/grid.ts:9` |
| 2 | 타입 전용 역방향이 만드는 SCC-13 | core→renderer 타입 14건 + core→audio 타입 3건; `core/types.ts:256`의 `vfxInstances: CombatVfxInstance[]`가 GameState 안에 렌더러 타입을 끌어옴 |
| 3 | reducer 내부 오디오 재생 부작용 2곳 | `state_actions_programs.ts:291`, `state_actions_phases.ts:84`가 `AudioManager.getInstance().playSfx()` 직접 호출 |
| 4 | 전역 `localStorage` 직접 접근 포켓 (core 5파일) | `far_grid_gate.ts`, `state/wallet.ts`, `state/prep_wallet.ts`, `state/equipment_store.ts`, `state/owned_equipment.ts` |
| 5 | core 디렉토리 안의 플랫폼 파일 6개 | `layout.ts`, `responsive.ts`, `pwa_boot.ts`, `pwa_manager.ts`, `state/accessibility.ts`, `state/performance.ts` (window/matchMedia/rAF 접근 보유) |

반면 강하게 분리된 축도 이미 있다: `core/**`에서 `document.` 직접 접근 **0건**, `export let/var` **0건**,
헤드리스 스크립트(`balance_sim`, `campaign_survival` 등 게이트 하네스)는 core만 import해 Node에서 돈다.
§4의 단계 순서는 이 매듭을 작은 순서로 풀고, 게이트 골든은 건드리지 않는 것이 원칙이다.

## 0. 방법과 한계

- import 그래프: 정규식 파싱(정적 `from`, 타입 전용 `import type`, 인라인 `import("…").T` 타입 쿼리, 런타임 `await import()`, JSON import를 구분 집계). 상대경로 808개 구문, 미해결 0.
- DOM/브라우저 토큰: 원시 어휘 횟수 + 주석 전용 라인 제외 코드 라인 재집계를 병행. 주석 속 단어(예: `ice_scaling.ts:467` "tolerance window.")가 과대계상될 수 있어 핵심 수치는 코드 라인 기준으로 정정했다.
- SCC: Tarjan 알고리즘으로 파일 단위 강한 결합 요소 추출.
- 테스트: `web/tests/**/*.test.ts` 284개 파일 재계수(지시 전제 "284 files"와 일치). 테스트 총수 4,895개와 typecheck PASS는 본 조사의 재실행이 아니라 2026-12-17 코디네이터 보고 + HEAD 커밋 문서(`--full` 14/14)를 전제로 인용한다. 본 단계는 read-only라 vitest를 재실행하지 않았다.
- 무거운 설계 판단(패키지 형태, VFX 소유권 최종안 등)은 결정하지 않고 §7 후보로 오너/키퍼 검토에 넘긴다.

## 1. 파일 경계 맵

`web/src` TS 188개 파일, 37,295 LOC(줄 수 기준, 주석/빈 줄 포함). 디렉토리별 현황:

| 영역 | 파일 | LOC | 분류 | 비고 |
|---|---:|---:|---|---|
| `core/state/` | 50 | 7,626 | 규칙(코어) | 상태·장비·지갑·캠페인 등. 플랫폼 파일 2개 혼입(accessibility, performance) |
| `core/combat/` | 25 | 5,450 | 규칙(코어) | 전투 엔진·ICE AI·스케일링. 오디오/VFX 결합 파일 포함 |
| `core/` 직하 | 16 | 3,670 | 규칙 + 혼합 | types/rng/i18n/data_loaders 등 규칙과 함께 layout·responsive·pwa_*·sound_system 혼입 |
| `core/dungeon/` | 17 | 3,275 | 규칙(코어) | 던전 생성·크롤러·matrix. `far_grid_gate` IO 포켓 포함 |
| `core/graphic_novel/` | 5 | 849 | 혼합 | 타입·텍스트·로더(콘텐츠)와 player(재생 클록) |
| `renderer/` | 56 | 10,516 | 셸(렌더링) | 캔버스 원시 + 화면별 렌더러 + VFX 렌더러 + 메뉴들 |
| `app/` | 7 | 2,028 | 셸(애플리케이션) | 화면 입력 어댑터, pre-game 렌더, run 생명주기(세이브 호출) |
| `main.ts` | 1 | 1,418 | 셸(진입·루프) | `class Game` god-controller + rAF 루프 + 부트 |
| `audio/` | 2 | 797 | 플랫폼 | Howler 래퍼 `AudioManager` 싱글턴 |
| `input/` | 3 | 652 | 셸(입력 장치) | keyboard/gamepad/touch, 생성자 주입 심 보유 |
| `save/` | 5 | 641 | 플랫폼(저장 전송) | IDB/localStorage/compress/quota/slot 스키마 검증 |
| `data/` | 1 ts + 8 json | 373 ts | 데이터 | `effects.d.ts` 타입 선언 + hand-maintained JSON 8종 |

분류 코드(C=규칙, H=혼합, S=셸 렌더, A=셸 앱/입력, P=플랫폼, D=데이터, E=진입) 전체 188개 파일 인벤토리는 부록 A.

### 1.1 규칙 엔진으로 확정할 수 있는 파일들

- `core/combat/**` 25개: 전투 판정·ICE 스케일링/AI·프로그램 효과·엔딩 리졸버. 단 아래 결합 파일 5개(`combat_sfx`, `ice_combat_effects`, `state_actions_combat`, `state_actions_programs`, `victory`)는 §3의 매듭 해소가 선행조건.
- `core/state/**` 50개 중 48개: `state.ts`(팩토리+리듀서+세이브 슬롯 매핑), `state_helpers`, `state_actions_phases`, 장비/크래프팅/지갑/전적 등 순수 상태 변이. IO 포켓 5파일과 플랫폼 2파일은 §3.6 참조.
- `core/dungeon/**` 17개 중 16개: BSP 생성, 크롤러, matrix 네비게이션, 탐색. `far_grid_gate.ts`만 혼합.
- `core/` 직하 규칙: `types.ts`(573 LOC, GameState/GameAction 정의), `rng.ts`, `i18n.ts`, `dialogue.ts`, `hub.ts`, `info_market.ts`, `status.ts`, `grid.ts`(단 PALETTE 임포트 예외), `event_matrix.ts`, `missions_filter.ts`, `data_loaders.ts`(JSON 검증 경계, §3.7).

### 1.2 셸에 남아야 할 파일들

- `renderer/**` 56개 전부: `canvas.ts`의 `AsciiRenderer.render(grid, hudLines, …)`(`renderer/canvas.ts:135-152`) 원시 렌더러부터 `run_screen.ts:79`의 `renderRunScreen(state, cols, rows, …)` 같은 화면 렌더러, `combat_vfx*` 렌더러군, 메뉴·설정 화면까지 전부 표시 계층이다.
- `app/**` 7개: `game_input`, `screen_input`, `pre_game_input`, `pre_game_render`, `settings_input`, `graphic_novel_input`(입력→액션 변환), `run_lifecycle`(런 시작/세이브/로드 오케스트레이션 — 호출만 셸, 판정은 코어).
- `input/**` 3개: 장치 리스너. 이미 `KeyboardInput(documentRef = document)`(`input/keyboard.ts:51`), `GamepadInput(windowRef = window)`(`input/gamepad.ts:55`) 생성자 주입 심이 있어 교체형 셸의 모범 패턴이다.
- `audio/**` 2개, `save/**` 5개, `main.ts`(부트·rAF 루프·DOM 리스너), `index.html`/`public/` 자산, PWA 서비스워커 등록부.

### 1.3 경계에 걸린 혼합 파일 (파일 단위)

| 파일 | 규칙 부분 | 셸/IO 부분 | 근거 |
|---|---|---|---|
| `core/grid.ts` | 격자 모델·불변 연산 | 기본 셀 색상 `PALETTE` 값 임포트 | `grid.ts:9`, `:33-38` |
| `core/combat/combat_sfx.ts` | 상태→SFX id 매핑(순수) | `SFX_IDS` 어휘를 audio 모듈에서 값으로 참조 | `combat_sfx.ts:20`, 사용처 `:50-117` |
| `core/combat/state_actions_programs.ts` | 프로그램 해결 | 재생 부작용 + VFX 타입 | `:23` 임포트, `:291` `playSfx` |
| `core/state/state_actions_phases.ts` | 단계 핸들러 | 재생 부작용 + VFX 스폰 | `:25` 임포트, `:84` `playSfx` |
| `core/state/state_helpers.ts` | VFX/사운드 id 선택 헬퍼(순수 의도) | 반환 타입이 renderer/audio 타입 쿼리 | `:21-281` 인라인 `import(...)` 타입 9건 |
| `core/types.ts` | GameState/GameAction 스키마 | `vfxInstances` 필드가 renderer 타입 참조 | `:256` |
| `core/dungeon/far_grid_gate.ts` | 게이트 판정(순수 헬퍼 `:135`) | localStorage 읽기/쓰기 소유 | `:23-25` 선언, 코드 라인 15건 |
| `core/state/wallet.ts` | 재화 스택 연산 | `localStorage` 직접 IO | `:141-162` |
| `core/state/prep_wallet.ts` | 준비 지갑 규칙 | `localStorage` 직접 IO | `:46-74` |
| `core/state/equipment_store.ts` | 장착 id 집합 | `localStorage` 직접 IO | `:30-56` |
| `core/state/owned_equipment.ts` | 소유 장비 집합 | `localStorage` 직접 IO | `:31-53` |
| `core/sound_system.ts` | 트랙 카탈로그·상황 선택(데이터) | 재생 어휘 정의 | 전체 261 LOC, DOM 접근 없음 |
| `core/graphic_novel/graphic_novel_player.ts` | 씬 진행 상태머신 | `Date.now()`/`Math.random()` 재생 클록 | `:38`, `:41` |
| `core/layout.ts` | — (순수 규칙 없음) | `window`/`matchMedia` 뷰포트 레이아웃 | 원시 토큰 13건 |
| `core/responsive.ts` | — | `window`/`navigator` 장치 판정 | 원시 토큰 6건 |
| `core/pwa_boot.ts` | — | `window`/`navigator`/`addEventListener` | 원시 토큰 7건 |
| `core/pwa_manager.ts` | — | PWA 수명주기 리스너 | 원시 토큰 8건 |
| `core/state/accessibility.ts` | 접근성 설정 상태 | `matchMedia`로 초기값 읽기 | 원시 토큰 10건 |
| `core/state/performance.ts` | FPS 지표 | `requestAnimationFrame` | 원시 토큰 1건 |

## 2. 결합 실측

### 2.1 import 방향 (값 vs 타입 구분)

내부 import 구문 808개 중 외부 패키지는 `howler` 2건 + `lz-string` 1건뿐(나머지 1건은 문자열 오탐). 카테고리 쌍 집계에서 **값 import** 기준 핵심 흐름:

| 방향 | 값 | 타입 전용 | 해석 |
|---|---:|---:|---|
| 셸(renderer+app+input+main) → CORE | 88+66+2+28 = 184 | 61+30+3+11 = 105 | 정상 방향. 셸이 코어를 소비 |
| CORE → CORE | 187 | 90 | 코어 내부 밀도. 하위 SCC는 별도 존재(§2.3) |
| CORE → RENDERER | **1** (`grid.ts:9` PALETTE) | 14 | 값 역방향은 1건, 나머지는 VFX 타입 |
| CORE → AUDIO | **3** | 3 | 값 3건 중 2건은 reducer 재생 부작용, 1건은 `SFX_IDS` 어휘 |
| CORE → DATA(JSON) | 8 | — | 정적 JSON 직접 임포트 8곳 (§3.7) |
| AUDIO → CORE | 0 (런타임 동적 1) | 3 | `audio/manager.ts:225`가 `core/sound_system`을 동적 임포트 |
| SAVE → CORE | 0 | 2 | `save/slot_schema.ts:19` 타입 전용 1 + 전송부 1. 깨끗함 |

런타임 동적 import는 셸에만 있다(`audio/manager.ts:215` howler, `:225` sound_system; `main.ts:142-167` lazy 로더). **core 내부 런타임 동적 import는 0건** — core의 `import("…")`는 전부 타입 쿼리다.

### 2.2 코어→셸 값 역방향 4건 (전수)

1. `core/grid.ts:9` — `import { PALETTE } from "../renderer/palette"`; `makeGrid` 기본 배경/전경색(`grid.ts:33-38`).
2. `core/combat/combat_sfx.ts:20` — `import { SFX_IDS } from "../../audio/manager"`; id 목록 `:50-117`에서 소비. 매핑 로직 자체는 순수 함수군.
3. `core/combat/state_actions_programs.ts:23` — `AudioManager` 임포트; `:291`에서 `AudioManager.getInstance().playSfx(pickProgramSfxId(...))` 직접 재생.
4. `core/state/state_actions_phases.ts:25` — 동일; `:84` 이동 사운드 직접 재생.

이 4건이 `scripts/node_polyfills.ts:4-6`의 존재 이유다: "The combat reducer reaches AudioManager, whose constructor reads localStorage" — 헤드리스 하네스와 vitest(node 환경, `web/vite.config.ts:21-25`)가 `localStorage` 폴리필(`web/vitest.setup.ts:1-4`) 없이는 돌지 않는다.

### 2.3 타입 전용 역방향과 SCC

- CORE→RENDERER 타입 14건: 전부 `renderer/combat_vfx.ts`의 `CombatVfxInstance`/`CombatVfxKind` 타입. 핵심은 `core/types.ts:256` — `GameState.vfxInstances` 필드 타입이 렌더러 모듈을 참조한다. `state_helpers.ts`의 스폰 헬퍼 5종(`:21-281`)과 `state_actions_combat.ts:14`, `state_actions_programs.ts:13,356`, `ice_combat_effects.ts:90`도 같은 타입을 참조.
- 이로 인해 파일 그래프 SCC 13개가 형성된다: `core/combat/{ice_combat_effects, ice_scaling, ice_skills, program_effects}`, `core/{data_loaders, grid, types}`, `core/state/{campaign, encounter_verbs, state_helpers}`, `renderer/{combat_vfx, combat_vfx_render_combat, combat_vfx_render_scene}`. 타입 임포트는 런타임에 지워지므로 실행 사이클은 아니지만, 모듈 분리 시 타입 경계가 패키지 경계를 가로지른다.
- SCC-13 외 내부 사이클: 장비 클러스터 4개(`equipment`, `equipment_catalog`, `loadout`, `set_bonus`), 던전 레이아웃 3개(`dungeon`, `dungeon_bsp`, `dungeon_layout`), `ice_ai`↔`idle_alarm`, `achievement_definitions`↔`achievements`, 렌더러 내부 2개(`menu_profile`↔`menu_registry`, `matrix_board`↔`matrix_nodes`). 총 SCC>1 = 7개, 전체 167 SCC 중 160개는 단일 파일.

### 2.4 DOM / window 접근

원시 어휘 기준 CORE의 강한 브라우저 토큰: `document.` **0**, `HTMLElement`/`HTMLCanvasElement`/`CanvasRenderingContext2D` **0**, `window.` 23건(주석 오탐 1 제외 시 22), `localStorage` 57건, `matchMedia` 8건, `navigator.` 7건, `addEventListener` 7건, `requestAnimationFrame` 1건. 코드 라인 정제 후 실제 소유 파일은 3군이다:

- 플랫폼 파일 6개(§1.3 표): core에 있으면 안 될 파일들이 core 토큰의 전부. 이 6개를 셸로 옮기면 core의 window/matchMedia/navigator/rAF 접근은 0이 된다.
- 저장 포켓 5파일: 전역 `localStorage` 코드 라인 — `far_grid_gate` 15, `prep_wallet` 6, `equipment_store` 4, `owned_equipment` 4, `wallet` 4. 전부 `typeof localStorage === "undefined"` 방어 가드 패턴(`far_grid_gate.ts:82` 등)으로 Node에서도 눌려 있다.
- 나머지 core 파일(`onboarding.ts:32-33`, `persistent_progress.ts:39-43`, `story_flags.ts:28`, `ice_intros`)는 이미 **주입형 스토리지 포트**(`getItem/setItem` 인터페이스)를 쓴다. 해법 패턴이 코드베이스 안에 기성품으로 있다.
- 약한 런타임 토큰: `Date.now()` 코드 8파일 — `state.ts:202`(리듀서 클록), `dungeon_crawler_entities.ts:113,155,167`(ID 접미사), `dungeon_crawler_core.ts:279`·`dungeon_crawler_generation.ts:93`(시드 폴백), `death_cycle.ts:57,62`, `graphic_novel_player.ts:41`. RNG는 `status.ts:239`, `loot.ts:30`, `death_cycle.ts:38`처럼 주입 가능한 기본값 매개변수로 이미 열려 있고, 밸런스 하네스는 `Math.random` 전역 시드로 결정성을 유지한다(관련 주석 `state_actions_combat.ts:452-511`).

### 2.5 전역 상태 공유

- `export let/var` **0건**. 모듈 레벨 `let` 선언은 전체 11건(audio 3, core 4, renderer 3, save 1)뿐. 상태는 `Readonly`/`Object.freeze` 불변 모델 + 새 객체 반환 리듀서 패턴이 지배적이다(`core/state/state.ts:199-200` "Pure reducer" 선언, `applyAction` `:200`).
- 전역 노출은 `main.ts:1361` `(window as …).wetrun = game` 1곳(e2e/디버그 훅). `globalThis` 사용 0건.
- 공유의 중심은 `GameState` 인터페이스 1개(`core/types.ts:181`, 필드 ~70개)다. 리듀서는 이 객체를 입력받아 새 객체를 돌려주므로 셸 교체 시 상태 계약은 단일 타입으로 수렴한다. 단 예외가 2개:
  - `vfxInstances`가 GameState 위에 있어(`types.ts:256`) 표시 애니메이션 상태가 규칙 상태에 실려 있고, 셸 루프가 리듀서를 거치지 않고 `{...state, vfxInstances: after}`로 교체한다(`main.ts:1086`).
  - `buildHudLines`(`core/state/state.ts:267`)가 표시 문자열(HUD 텍스트)을 core 모듈에서 조립한다. 셸 교체 시 HUD 문구 소유권이 겹친다.

### 2.6 이벤트 플로우

```
장치(input/**, app/*_input) → GameAction(core/types.ts:521) → applyAction(state.ts:200)
  → 단계별 핸들러(state_actions_phases/combat/programs, dungeon_crawler_actions 등)
  → 새 GameState → main.draw() → renderer 화면 함수(run_screen.ts:79 등) → ScreenView{grid,hud}
  → AsciiRenderer.render(grid, hudLines)(canvas.ts:135) → Canvas 2D
```

- 입력 어댑터는 이미 교체 가능하게 열려 있다: `ActionHandler = (action: GameAction) => void`(`input/keyboard.ts:12` 부근), 장치별 생성자 주입(document/window), `KEYBOARD_MAPPING`은 core/types에서 값으로 가져온다.
- 컨트롤러 상태와 규칙 상태의 분리는 부분적으로 의도돼 있다: `main.ts:213` `class Game`의 필드 중 `matrixTravel`·`lootCommit`·`beatCard` 등은 주석으로 "never on GameState, so it cannot reach a save or the balance harness"(`main.ts:293-320`)라고 명시돼 있고, 화면 함수에 프레임 인자로 주입된다(`run_screen.ts:79-89`). 반대로 화면 커서·선택 상태 상당수는 `class Game` 필드에 직접 산다(`main.ts:214-332`).
- 비순수 지점: `applyAction`의 `idle_tick` 분기 `Date.now()`(`state.ts:202`), 핸들러 내부 오디오 재생 2곳(§2.2), `victory.ts:218` 주석이 밝히듯 "reducer already owns that localStorage write" —_far grid 해제 기록이 승리 리졸브 경로에서 직접 쓰인다.
- 루프는 셸 소유: rAF(`main.ts:972,979`), `document.hidden` 게이트(`:994`), VFX 전진·hit-stop 클록(`:1063-1088`), idle alarm 틱(`:996-1002`). 코어는 매 프레임 `applyAction` 호출만 받으면 자기완결된다.

### 2.7 저장 / 직렬화 경계

경계는 3층으로 이미 나뉘어 있고 각각 단일 소유처가 있다:

1. **매핑(코어)**: `stateToSaveSlot`/`slotToGameState`가 `core/state/state.ts`에 있고, `app/run_lifecycle.ts:50`이 임포트해 `:210`에서 복원한다.
2. **스키마 검증(셸의 save/)**: `save/slot_schema.ts:59-92`의 `SLOT_FIELDS` 테이블이 검증 단일 공급원이고, `keyof SaveSlot` 타이는 `tests/save_slot_schema.test.ts`가 가드한다(`slot_schema.ts:9-13` 주석). `SaveSlot` 타입 임포트는 타입 전용(`slot_schema.ts:19`).
3. **전송(셸의 save/)**: `save/storage.ts`의 `save/load/clear/listSlots`(`:32-216`), IDB(`storage_idb.ts`), 압축(`compress.ts`, lz-string), 쿼터(`storage_quota.ts`). 이 API를 임포트하는 외부 파일은 **3곳뿐**: `app/run_lifecycle.ts:67`, `main.ts:67`(quota), `renderer/settings.ts:23`(quota).

경계를 우회하는 지점: 전역 `localStorage` 코드 라인은 core 33건(5파일, §2.4) 외에 app 18건·renderer 41건·audio 8건·main 6건에도 흩어져 있다. 특히 설정류(`renderer/accessibility_modes.ts:163-237`, `renderer/settings.ts` 8건, `app/settings_input.ts` 5건)는 프로필성 키를 각 층이 직접 읽고 쓴다. `JSON.stringify/parse`는 core 11/8건(9/8파일)에 분포 — 포켓 파일들의 직렬화가 그 안에 있다. 프로필 메타(`persistent_progress`, `onboarding`)는 포트 주입형이라 경계 모델이 이미 검증된 상태다.

데이터(JSON) 경계: `src/data/*.json`을 core가 8곳에서 직접 임포트(`victory.ts:25`, `far_grid_gate.ts:36`, `state.ts:41`, `encounter_verbs.ts:2-3`, `card_reward.ts:16`, `event_beats.ts:15`, `graphic_novel_loaders.ts:13`)하고 `main.ts:169-173`이 같은 파일들을 다시 임포트해 카탈로그를 조합 루트에서 주입받는다. 검증은 `core/data_loaders.ts`가 모듈 로드 시 수행(스키마 검증+레거시 키 정규화, 헤더 `:9-17`). 소유권이 이중이라 추출 시 "로더만 남기고 JSON은 주입"으로 단일화할 후보가 된다.

### 2.8 테스트 결합

- `web/tests` 284개 중 core를 임포트하는 파일 241개, renderer 88개, data 66개, save 8개, audio 5개, app 4개, input 3개(파일당 중복 계수). 즉 테스트 대부분은 이미 코어 단위 테스트이고, 렌더러 테스트 88개는 셸과 함께 가야 한다.
- vitest 환경은 `environment: "node"`(`vite.config.ts:21-25`) + `vitest.setup.ts`의 localStorage 폴리필. jsdom 의존성은 devDep에 있으나 런타임 환경으로는 쓰지 않는다 — 코어가 DOM 없이 도는 실증이다.
- 헤드리스 도구(`web/scripts/balance_sim.ts`, `campaign_survival.ts`, `headless/*`, `gamer`)는 전부 core만 임포트하고 `applyAction`/`makeInitialState`를 직접 구동한다. 게이트 1·1b·1f(balance·gear·campaign)가 셸 없이 코어만으로 도는 이유다.

## 3. 셸에 남아야 할 것 (추출 후 잔류 목록)

- 렌더링 전부: `renderer/**`(캔버스 원시·화면·VFX·팔레트·메뉴·설정 화면), `app/pre_game_render.ts`.
- 입력 장치: `input/**`, `app/*_input.ts`의 장치 리스닝 부분. 액션 변환표(`KEYBOARD_MAPPING`)는 core/types 소유로 유지.
- 오디오 재생: `audio/**` Howler 래퍼, `public/sounds/` 자산, `core/sound_system.ts`의 재생 어휘→실제 트랙 해소 과정 중 재생기 부분.
- 저장 전송: `save/**` 전부(IDB, 압축, 쿼터, 슬롯 검증 테이블), 프로필 키의 실제 `localStorage` 어댑터 주입부(조합 루트에서 포트 구현체 제공).
- 루프·부트·플랫폼: `main.ts`의 부트(`:1334`), rAF 루프, `document` 리스너, `window.wetrun` 훅, PWA 등록, `index.html`/`public/`.
- §1.3 플랫폼 파일 6개(layout/responsive/pwa_*/accessibility/performance)는 추출 단계에서 core/ 밖 셸 디렉토리로 이동한다.

## 4. 코어 추출 후보와 순서

원칙: 동작 불변의 이동/분리만 각 단계에 넣고, 골든(밸런스·장비·캠페인)은 어떤 단계에서도 재기록하지 않는다. 골든이 흔들리면 그 단계는 중단 신호다.

| 단계 | 내용 | 건드리는 파일 | 깨질 수 있는 것 |
|---|---|---|---|
| 0. 기준선 고정 | HEAD `0d5cf8d0`에서 `--full` 14/14 + vitest 4,895개 재확인 결과를 단계별 비교 기준으로 박제 | 없음(읽기 전용) | — |
| 1. 표시 어휘·타입 분리 | `SFX_IDS` 어휘를 audio에서 분리해 core 계약으로 이동; `CombatVfxInstance/Kind` 타입 소유권을 core로 이전(또는 §7 C1의 (a)안 채택 시 vfxInstances를 GameState 밖으로); `PALETTE` 기본색을 `grid.ts`에서 제거해 중립 기본값/주입으로 교체 | `combat_sfx.ts`, `state_helpers.ts`, `types.ts`, `grid.ts`, combat_vfx 타입군 | SCC-13 해소. 타입 이동만이면 diff 최소 |
| 2. 오디오 부작용 제거 | 핸들러 내 `playSfx` 2곳을 "재생 큐 id 반환"으로 전환(§7 C2 후보 중 택1안). `node_polyfills`의 AudioManager 우회 사유 소멸 확인 | `state_actions_programs.ts:291`, `state_actions_phases.ts:84`, `audio/manager.ts` | 사운드 재생 타이밍. e2e smoke로 확인 |
| 3. 저장 포트 통일 | 전역 localStorage 포켓 5파일을 기성 포트 패턴(`onboarding.ts:32`, `persistent_progress.ts:39`)으로 전환: 키·직렬화·검증은 core 소유, transport는 조합 루트 주입. `victory` 경로의 해제 기록도 호출자 쓰기로 | 5파일 + 조합 루트 | 프로필 키 호환. 기존 키 문자열 불변 유지가 안전판 |
| 4. 플랫폼 파일 이동 | `layout/responsive/pwa_boot/pwa_manager/accessibility/performance`를 core/ 밖으로 이동(import 경로만 갱신) | 6파일 + 임포트처 | import 경로. doc_claims 경로 검사 연동 |
| 5. 데이터 단일화 | JSON 직접 임포트 8(core)+5(main) → `data_loaders` 경유 단일 진입, 카탈로그 조합 루트 주입 | 임포트처 13곳, `data_loaders.ts` | 로드 시점 검증이 그대로 도는지 |
| 6. 코어 패키지 추출 | §2.8의 내부 SCC(장비 4·던전 3·쌍 3) 해소 또는 클러스터 단위 이전 후, `core/**`를 패키지 경계로 확정. 셸은 포트(Renderer/Input/Audio/Storage) 뒤에 남고 `main.ts` Game 컨트롤러는 셸 컨트롤러로 격하 | core 전역, `main.ts`, 테스트 재배치 | 가장 큰 단계. 패키지 형태는 §7 C3 |
| 7. (오너 승인 후) 새 셸 부착 | Godot/네이티브 셸이 같은 포트 구현. 코어 무변경이 완료 조건 | 신규 셸 | e2e + 수동 플레이(VALIDATION_SCENARIO) |

단계 1~5는 전부 "이동·분리"라서 각 단계의 검증은 §5의 부분 게이트로 충분하고, 단계 6부터는 패키지/경로 변경이 커지므로 단계마다 `--full`을 요구한다.

## 5. 게이트 14개와 vitest 유지 방법

단일 러틴: 워크스페이스 루트에서 `python3 scripts/wet_run_verify.py --full`(정의: `scripts/wet_run_verify.py:15-28`, 실행 매핑 `:296-311`). 14개 = `1_balance, 1b_gear, 1c_format, 1d_typecheck, 1e_lint, 1f_campaign, 2_tests(조건부), 3_audit, 4_doc_claims, 5_no_novel_prose, 6_briefings, 7_links, 8_language, 2b_e2e(조건부)`. `--full`이면 tests+e2e+Jev(advisory, 게이트 아님) 포함.

| 단계 | 매 단계 필수 | 단계 완료 시 | 골든 규칙 |
|---|---|---|---|
| 1~3 (타입·부작용·포트) | 1d typecheck, 1e lint, 1c format, 관련 vitest 부분집합 (`npm test`에서 해당 파일), doc_claims | `--full` 1회: 2_tests 4,895개 수·파일 수 불변 확인 | balance/gear/campaign 골든 **diff 0** 유지. 흔들리면 이동 중 의미 변경으로 간주하고 중단 |
| 4~5 (파일 이동·데이터) | 위 + 경로를 옮긴 모듈의 테스트 전체, `mutation:changed` 권장 | `--full` 1회 (4_doc_claims가 경로 변경을 검사) | 동일 |
| 6 (패키지 추출) | 모듈별 임포트처 typecheck + 해당 테스트 파일군(core 241 / renderer 88 분리 확인) | 단계마다 `--full`. 테스트 파일 이동 시에도 총 284파일/4,895개 보존, 감소는 `check_doc_claims --tests` 하한 알람(AGENTS §3.1-5) | 동일. 패키지 이동으로 테스트를 지우거나 스킵하면 실패로 취급 |
| 7 (셸 교체) | 2b_e2e 필수(`main.ts`는 밸런스 하네스 임포트 그래프 밖이라 e2e가 유일한 배선 게이트 — `wet_run_verify.py:158-160`), `VALIDATION_SCENARIO` Phase 0~4 수동 체크리스트 | `--full` + 수동 플레이 | 밸런스 골든은 코어 무변경의 증거로 유지 |

보조 게이트: `npm run mutation:changed`(§6 코드 변경 워크플로우의 반쪽 게이트)는 리팩터 단계에서 앵커 회귀 확인용으로 권장. 포맷은 `1c_format`이 CI와 동일 범위(`web/src/**`)를 검사하므로 이동한 파일도 같은 규칙이 적용된다.

## 6. 오너/키퍼 검토 후보 (본 조사에서 결정하지 않음)

- **C1. VFX 소유권**: (a) `vfxInstances`를 GameState에서 빼고 리듀서가 스폰 이벤트만 반환(가장 깨끗함 — 슬롯 스키마 `save/slot_schema.ts:59-92`에 vfx 필드가 없어 세이브 호환 영향 없음. 영향 파일: core 9개/참조 42건 + `main.ts:1086` 교체 지점). (b) `CombatVfxInstance` 타입 정의를 core로 옮기기만(최소 diff, 표시 데이터는 규칙 상태에 잔류). (c) 현행 유지 + 타입만 계약 모듈로 분리.
- **C2. 오디오 큐 전달 방식**: (a) 액션 결과에 `sfxCues: SoundEffectId[]` 동봉, (b) 스토리지 포트처럼 `AudioPort` 주입(핸들러 시그니처 변경), (c) `combat_sfx.ts`의 순수 매핑 패턴을 전 핸들러로 확장해 호출자가 상태 변화로부터 큐를 도출. (c)는 이미 `state_helpers.ts:174,200-201` 주석이 선언한 의도("Callers dispatch")와 일치한다.
- **C3. 코어 패키지 형태**: web/ 안 폴더+별칭 유지 vs npm workspaces 패키지 분리. vite/vitest 설정, 테스트 284개 재배치, doc_claims 경로 검사가 연동되므로 별도 결정 필요.
- **C4. 세이브 매핑 소유권**: `stateToSaveSlot`/`slotToGameState`는 현재 core에 있고 검증 테이블은 save/에 있다. 매핑을 계약 모듈로 묶을지 현행 유지할지.
- **C5. HUD 문구 소유권**: `buildHudLines`(`state.ts:267`)를 셸로 옮길지, 코어 셀렉터로 남겨 Godot 셸이 문자열을 그대로 받을지. 새 셸이 HUD를 네이티브 위젯으로 그릴 경우 문구 조립 위치가 중요해진다.

## 7. 리스크와 미검증

- 본 조사는 정적 실측이다. 재생 타이밍(§4 단계 2)·프로필 키 호환(단계 3)은 런타임 검증이 필요하며, e2e/수동 플레이로 확인해야 한다.
- 원시 토큰 집계는 주석을 포함해 과대계상될 수 있다. §2.4의 정제 수치는 코드 라인 기준이나, 문자열 리터럴 내부의 토큰까지는 제외하지 못했다.
- 테스트 총수 4,895개·typecheck PASS·`--full` 14/14는 재실행 없이 인용했다(파일 수 284개만 독립 재계수). 단계 0에서 기준선 재확인을 권장한다.
- `web/scripts/headless/`, `gamer` 등 진단 도구의 코어 의존은 확인했으나, 각 도구의 장기 유지 여부는 본 범위 밖이다.

## 부록 A. 파일 인벤토리 (188개)

분류: C=규칙(코어) · H=혼합(§1.3) · S=셸 렌더링 · A=셸 앱/입력 · P=플랫폼 · D=데이터 · E=진입점. LOC는 줄 수(주석/빈 줄 포함).

| 분류 | 파일 | LOC |
|---|---|---:|
| A | app/game_input.ts | 550 |
| A | app/graphic_novel_input.ts | 85 |
| A | app/pre_game_input.ts | 296 |
| S | app/pre_game_render.ts | 308 |
| A | app/run_lifecycle.ts | 322 |
| A | app/screen_input.ts | 219 |
| A | app/settings_input.ts | 248 |
| P | audio/index.ts | 98 |
| P | audio/manager.ts | 699 |
| C | core/combat/attack_resolution.ts | 143 |
| C | core/combat/boss.ts | 48 |
| C | core/combat/boss_phases.ts | 215 |
| C | core/combat/combat_engine.ts | 239 |
| C | core/combat/combat_entry_vfx.ts | 31 |
| C | core/combat/combat_models.ts | 276 |
| C | core/combat/combat_quit.ts | 36 |
| H | core/combat/combat_sfx.ts | 129 |
| C | core/combat/damage_preview.ts | 130 |
| C | core/combat/ending_resolver.ts | 457 |
| C | core/combat/hand.ts | 35 |
| C | core/combat/ice_ai.ts | 370 |
| C | core/combat/ice_combat_effect_apply.ts | 198 |
| H | core/combat/ice_combat_effects.ts | 227 |
| C | core/combat/ice_crit.ts | 97 |
| C | core/combat/ice_scaling.ts | 562 |
| C | core/combat/ice_skills.ts | 205 |
| C | core/combat/idle_alarm.ts | 68 |
| C | core/combat/player_mitigation.ts | 120 |
| C | core/combat/program_affordance.ts | 267 |
| C | core/combat/program_effects.ts | 165 |
| C | core/combat/roster.ts | 30 |
| H | core/combat/state_actions_combat.ts | 708 |
| H | core/combat/state_actions_programs.ts | 429 |
| H | core/combat/victory.ts | 265 |
| C | core/data_loaders.ts | 361 |
| C | core/dialogue.ts | 339 |
| C | core/dungeon/crawl_yield.ts | 73 |
| C | core/dungeon/dungeon.ts | 318 |
| C | core/dungeon/dungeon_bsp.ts | 143 |
| C | core/dungeon/dungeon_crawler.ts | 21 |
| C | core/dungeon/dungeon_crawler_actions.ts | 333 |
| C | core/dungeon/dungeon_crawler_core.ts | 281 |
| C | core/dungeon/dungeon_crawler_entities.ts | 276 |
| C | core/dungeon/dungeon_crawler_generation.ts | 272 |
| C | core/dungeon/dungeon_crawler_types.ts | 107 |
| C | core/dungeon/dungeon_layout.ts | 453 |
| C | core/dungeon/dungeon_run_stats.ts | 23 |
| C | core/dungeon/exploration.ts | 200 |
| H | core/dungeon/far_grid_gate.ts | 277 |
| C | core/dungeon/intermission_gate.ts | 47 |
| C | core/dungeon/matrix.ts | 128 |
| C | core/dungeon/matrix_navigation.ts | 136 |
| C | core/dungeon/route_preview.ts | 187 |
| C | core/event_matrix.ts | 151 |
| C | core/graphic_novel/graphic_novel.ts | 77 |
| H | core/graphic_novel/graphic_novel_loaders.ts | 165 |
| H | core/graphic_novel/graphic_novel_player.ts | 354 |
| C | core/graphic_novel/graphic_novel_text.ts | 150 |
| C | core/graphic_novel/graphic_novel_types.ts | 103 |
| H | core/grid.ts | 133 |
| C | core/hub.ts | 212 |
| C | core/i18n.ts | 562 |
| C | core/info_market.ts | 183 |
| P | core/layout.ts | 155 |
| C | core/missions_filter.ts | 8 |
| P | core/pwa_boot.ts | 235 |
| P | core/pwa_manager.ts | 70 |
| P | core/responsive.ts | 86 |
| C | core/rng.ts | 39 |
| H | core/sound_system.ts | 261 |
| P | core/state/accessibility.ts | 132 |
| C | core/state/achievement_definitions.ts | 413 |
| C | core/state/achievements.ts | 455 |
| C | core/state/campaign.ts | 83 |
| C | core/state/card_reward.ts | 178 |
| C | core/state/consumables.ts | 42 |
| C | core/state/crafting.ts | 47 |
| C | core/state/crafting_flow.ts | 173 |
| C | core/state/crawl_vault.ts | 74 |
| C | core/state/death_cycle.ts | 90 |
| C | core/state/defeat_debrief.ts | 82 |
| C | core/state/encounter_verbs.ts | 273 |
| C | core/state/equip_slots.ts | 28 |
| C | core/state/equip_stats.ts | 72 |
| C | core/state/equipment.ts | 217 |
| C | core/state/equipment_catalog.ts | 344 |
| C | core/state/equipment_drops.ts | 62 |
| C | core/state/equipment_sets.ts | 95 |
| C | core/state/equipment_stats.ts | 55 |
| H | core/state/equipment_store.ts | 81 |
| C | core/state/event_beats.ts | 195 |
| C | core/state/extra_effects.ts | 59 |
| C | core/state/faction_reputation.ts | 105 |
| C | core/state/ice_intros.ts | 45 |
| C | core/state/jockey.ts | 54 |
| C | core/state/last_run.ts | 78 |
| C | core/state/loadout.ts | 131 |
| C | core/state/loot.ts | 53 |
| C | core/state/loot_choice.ts | 247 |
| C | core/state/material_market.ts | 55 |
| C | core/state/mission_ice.ts | 46 |
| C | core/state/onboarding.ts | 190 |
| H | core/state/owned_equipment.ts | 91 |
| P | core/state/performance.ts | 111 |
| C | core/state/persistent_progress.ts | 118 |
| C | core/state/prep.ts | 147 |
| H | core/state/prep_wallet.ts | 89 |
| C | core/state/prologue_seen.ts | 46 |
| C | core/state/run_end.ts | 79 |
| C | core/state/run_mutators.ts | 208 |
| C | core/state/set_bonus.ts | 122 |
| C | core/state/starting_deck.ts | 97 |
| H | core/state/state.ts | 567 |
| C | core/state/state_actions.ts | 19 |
| H | core/state/state_actions_phases.ts | 776 |
| H | core/state/state_helpers.ts | 341 |
| C | core/state/story_flags.ts | 56 |
| C | core/state/touch_feedback.ts | 92 |
| H | core/state/wallet.ts | 166 |
| C | core/state/wetware.ts | 247 |
| C | core/status.ts | 302 |
| H | core/types.ts | 573 |
| D | data/effects.d.ts | 373 |
| A | input/gamepad.ts | 209 |
| A | input/keyboard.ts | 97 |
| A | input/touch.ts | 346 |
| E | main.ts | 1418 |
| S | renderer/accessibility_modes.ts | 238 |
| S | renderer/beat_card.ts | 46 |
| S | renderer/between_contract.ts | 159 |
| S | renderer/canvas.ts | 240 |
| S | renderer/canvas_geometry.ts | 72 |
| S | renderer/combat_grid.ts | 270 |
| S | renderer/combat_hints.ts | 48 |
| S | renderer/combat_overlay.ts | 159 |
| S | renderer/combat_vfx.ts | 102 |
| S | renderer/combat_vfx_core.ts | 187 |
| S | renderer/combat_vfx_render_combat.ts | 274 |
| S | renderer/combat_vfx_render_scene.ts | 198 |
| S | renderer/crafting_screen.ts | 133 |
| S | renderer/defeat_debrief.ts | 129 |
| S | renderer/dungeon.ts | 418 |
| S | renderer/encounter.ts | 158 |
| S | renderer/ending.ts | 305 |
| S | renderer/equipment_screen.ts | 79 |
| S | renderer/far_grid_hub.ts | 150 |
| S | renderer/floating_damage.ts | 184 |
| S | renderer/graphic_novel_screen.ts | 129 |
| S | renderer/growth_reveal.ts | 201 |
| S | renderer/jockey_select.ts | 157 |
| S | renderer/matrix.ts | 219 |
| S | renderer/matrix_board.ts | 177 |
| S | renderer/matrix_board_layout.ts | 175 |
| S | renderer/matrix_board_routes.ts | 243 |
| S | renderer/matrix_nodes.ts | 151 |
| S | renderer/matrix_travel.ts | 169 |
| S | renderer/menu.ts | 17 |
| S | renderer/menu_cold_open.ts | 194 |
| S | renderer/menu_dialogue.ts | 417 |
| S | renderer/menu_endings.ts | 147 |
| S | renderer/menu_fixer.ts | 43 |
| S | renderer/menu_main.ts | 374 |
| S | renderer/menu_profile.ts | 98 |
| S | renderer/menu_registry.ts | 201 |
| S | renderer/menu_stages.ts | 302 |
| S | renderer/min_heap.ts | 43 |
| S | renderer/mission_select.ts | 164 |
| S | renderer/nav_index.ts | 10 |
| S | renderer/palette.ts | 254 |
| S | renderer/panel.ts | 213 |
| S | renderer/pre_game_screen.ts | 270 |
| S | renderer/prep.ts | 78 |
| S | renderer/quit_confirm.ts | 58 |
| S | renderer/run_intro.ts | 149 |
| S | renderer/run_screen.ts | 443 |
| S | renderer/screen_shake.ts | 294 |
| S | renderer/screen_view.ts | 7 |
| S | renderer/settings.ts | 543 |
| S | renderer/sprawl_map.ts | 584 |
| S | renderer/status.ts | 8 |
| S | renderer/status_hud.ts | 117 |
| S | renderer/tutorial.ts | 215 |
| S | renderer/vfx.ts | 103 |
| P | save/compress.ts | 106 |
| P | save/slot_schema.ts | 118 |
| P | save/storage.ts | 216 |
| P | save/storage_idb.ts | 117 |
| P | save/storage_quota.ts | 84 |
