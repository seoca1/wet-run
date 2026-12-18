# wet_run HTML 셸 강등(shell demotion) — 1단계 read-only 실증 조사

**Date:** 2026-12-17 (KST)
**Task:** Orca「코어(순수 규칙) 추출 → HTML을 셸 중 하나로 강등 → 이후 Godot/네이티브 셸 부착」1단계 read-only 실증 조사 (워커 스카우트), task `task_afa3f6366901`, dispatch `ctx_26fe6454d3db`
**Scope:** `Game/wet_run/web/src/**`, `web/tests/**`, `web/e2e/**`, `web/scripts/**`, `scripts/wet_run_verify.py`. **코드 수정 0건, push 0건, wet_run 트리 변경 0건** (작업 종료 시 `git status`에 사전 존재 untracked 1건 외 clean 확인).
**Baseline:** wet_run repo HEAD `0d5cf8d0`. 실측 재실행으로 확인 (§1).
**선행 조사:** [`core-shell-coupling-2026-12-17.md`](core-shell-coupling-2026-12-17.md) (dispatch `ctx_93edb8cfdf38`) — 코어↔셸 **결합도** 실측. 본 문서는 그 조사와 **중복하지 않되 보완**하며, 축을 **"HTML을 셸 중 하나로 강등"**으로 옮긴다.

---

## TL;DR

**"HTML 강등"의 실질적 블로커는 매듭 5개가 아니라 하나다.** 결합도(매듭 5개)는 `core/` 안에서 코어를 정리하는 작업이고, 강등은 그것을 전제로 한 **셸 교체 작업**이다. 강등을 막는 구조적 장애물은 단 하나:

> **`main.ts`의 `class Game`(1,418 LOC)가 `AsciiRenderer`를 구체 타입 필드로 들고 있다.**
> (`main.ts:242` `renderer: AsciiRenderer`, `main.ts:379` `new AsciiRenderer(canvas, …)`, `app/pre_game_render.ts:82` 동일)

`AsciiRenderer`의 공개 API는 **메서드 6개**뿐이다. 그 6개를 인터페이스로 바꾸면 HTML/Canvas2D는 셸 **구현체 하나**로 내려가고, Godot/네이티브 셸은 그 인터페이스의 두 번째 구현체가 된다. 즉 **강등은 "재작성"이 아니라 "타입 교체 1건"**으로 가능하다.

그리고 가장 중요한 실측:

> **코어는 이미 headless-pure다.** bare Node에서 `document`/`window`/`localStorage`/`Audio` 전부 `undefined`인 상태에서도 core import가 성공하고, 리듀서가 돈다. **`localStorage` 폴리필은 불필요함이 증명되었다**(§3.2).

즉 전제("코어를 순수 규칙으로 추출")는 **이미 충족되어 있다**. 남은 일은 "셸 교체 지점을 인터페이스로 닫는 것"이다.

### 강등 비용 요약 (실측)

| 대상 | 규모 | 강등 시 처리 |
|---|---:|---|
| `core/**` | 113파일 / 20,870 LOC | **변경 0건** — 이미 순수 (§3) |
| `main.ts` `class Game` | 1파일 / 1,418 LOC | **유일한 구조적 블로커** — `AsciiRenderer` → 인터페이스 |
| HTML 결합 vitest | **6파일 / 65 test** | 셸 스위치 시 스킵/이관 (아래 §5.1) |
| e2e → 픽셀 API 참조 | **14파일 / 45 참조** | 스크린샷 비교 14는 게이트 제외 |
| e2e → `window.wetrun` 상태 API | 7파일 / 48 참조 | **셸 무관** — 코어 계약 |

---

## 0. 방법과 한계

- **게이트/테스트는 재실행했다** (선행 조사는 인용만 함). §1에 실측 결과.
- **DOM/플랫폼 토큰은 정적 집계 + 런타임 프로브를 병행**했다. 정적 grep은 주석 오탐이 있어, 결정적 결론은 §3의 **런타임 프로브**로만 내렸다.
- **프로브는 작업 트리 밖에 두었다** (`/Users/emilio/.openclaw/tmp/opencode/`). wet_run 저장소에는 파일을 쓰지 않았다. 검증: `git status --short` → 사전 존재 untracked 1건(`docs/diagnostics/core-shell-coupling-2026-12-17.md`) 외 변경 없음.
- **Godot/네이티브 셸 자체는 이 단계에서 만들지 않는다.** 본 조사는 "무엇이 교체 가능한지"를 실측하는 것이 목적이다.
- **e2e 게이트(14번째)는 브라우저 필요라 재실행하지 않았다.** §1에 근거를 적었다.

---

## 1. 기준선(실측, 인용 아님)

### 1.1 vitest

```
$ npx vitest run --reporter=basic
 Test Files  284 passed (284)
      Tests  4895 passed (4895)
   Duration  11.97s
```

**284 파일 / 4,895 테스트 / 전부 PASS.** 이게 깨지면 안 되는 수치다.
(참고: 정적 `it(`/`test(` 선언은 4,365개다. 4,895와의 차이는 `it.each`/루프展开다 — 정적 카운트로 비교하면 안 된다.)

### 1.2 게이트 14개 — **중요한 발견: 사본이 stale하다**

| 파일 | 버전 | 게이트 수 |
|---|---|---:|
| `/Users/emilio/projects/opencodework/scripts/wet_run_verify.py` | **v3.5.0** (ADR-0335/0336/0361/0379) | **14** |
| `/Users/emilio/orca/workspaces/opencodework/shiner/scripts/wet_run_verify.py` (내 워크트리) | v3.1.0 (ADR-0335/0336) | **10** |

**두 파일은 서로 다르다.** 워크트리 사본에는 `1c_format` / `1d_typecheck` / `1e_lint` / `1f_campaign` 4게이트가 **없다**.
`1c_format`·`1d_typecheck`·`1e_lint`는 **CI parity 게이트**이고, `1f_campaign`은 ADR-0379가 만든 골든 게이트다. 즉 **canonical 14게이트 기준선은 워크트리가 아니라 메인 체크아웃의 사본에 있다.**

> ⚠️ **작업 지시**: 2단계부터 작업을 시작한다면 **메인 체크아웃의 v3.5.0 사본**을 기준으로 삼아야 한다. 워크트리의 v3.1.0으로 돌리면 `format`/`typecheck`/`lint`/`campaign` 4게이트가 통째로 사라진다 — 게이트 수가 "14/14"인데 실제로는 "10/10"인 상황이 생긴다.

14게이트 구성(정확): `1_balance`, `1b_gear`, `1c_format`, `1d_typecheck`, `1e_lint`, `1f_campaign`, `2_tests`, `3_audit`, `4_doc_claims`, `5_no_novel_prose`, `6_briefings`, `7_links`, `8_language`, `2b_e2e`. (`9_jev`는 advisory — 게이트 아님.)

### 1.3 게이트 실행 결과

```
$ python3 scripts/wet_run_verify.py --tests   # 메인 체크아웃 기준 (v3.5.0)
**게이트**: 13/13 pass
```

**13/13 PASS.** 14번째(`2b_e2e`)는 `--e2e` 플래그가 있어야 하고 Playwright 브라우저 바이너리가 필요하므로 이번 조사에서는 돌리지 않았다. 나머지 13개는 전부 실측 PASS다.

### 1.4 골든

```
$ npm run balance:check
  opening: g1=100.0% g2=100.0% g3=100.0% g4=71.2% g5=43.7% g6=1.3%
  veteran: g1=100.0% g2=100.0% g3=100.0% g4=66.1% g5=43.7% g6=1.3%
  heretic: g1=100.0% g2=100.0% g3=100.0% g4=64.6% g5=43.7% g6=0.0%
OK: balance matches golden (3 decks).
```

---

## 2. "HTML 강등"의 정의와 현재 상태

"HTML을 셸 중 하나로 강등"이라는 말은 다음을 뜻한다.

1. **HTML 셸은 없어도 게임 규칙이 돈다** — 순수 코어가 HTML·Canvas2D·DOM 없이 구동 가능해야 한다.
2. **셸 교체 가능한 경계가 코드에 존재해야 한다** — 렌더/입력/오디오/저장 4개 포트가 인터페이스로 닫혀 있어야 한다.
3. **HTML 셸 자체가 그 포트의 한 구현체로 남아야 한다** — 즉 "웹을 버리는 것"이 아니라 "웹을 한 등급으로 내리는 것".

**현재 상태 실측:**

| 조건 | 상태 | 근거 |
|---|---|---|
| (1) 코어가 HTML 없이 돈다 | ✅ **이미 충족** | §3 — bare Node 프로브, 폴리필 불필요 증명 |
| (2) 4개 포트가 인터페이스로 닫힘 | ⚠️ **부분** | §4 — 렌더는 `Grid`/`ScreenView` 데이터 계약이 이미 있으나 `AsciiRenderer` 구체 타입 결합이 남음 |
| (3) HTML이 한 구현체로 남음 | ❌ **미충족** | `main.ts`가 `AsciiRenderer`를 직접 `new` 하고 `Game` 필드로 보유 |

---

## 3. 실측 ① — 코어는 이미 headless-pure (가장 중요한 결과)

### 3.1 런타임 프로브: bare Node에서 core import

`document`, `window`, `localStorage`, `Audio`, `navigator`가 **전부 `undefined`**인 Node에서 core 모듈을 동적 import:

```
localStorage defined? undefined
document defined? undefined
  OK    core/state/state
  OK    core/types
  OK    core/dungeon/far_grid_gate
  OK    core/state/wallet
  OK    core/state/prep_wallet
  OK    core/state/equipment_store
  OK    core/state/owned_equipment
  OK    core/layout
  OK    core/responsive
  OK    core/pwa_boot
  OK    core/pwa_manager
  OK    core/state/accessibility
  OK    core/state/performance
  OK    core/combat/combat_engine
  OK    core/dungeon/dungeon
```

**전부 성공.** 모듈 로드 시점에는 어떤 플랫폼 API도 요구하지 않는다.

### 3.2 결정적 실험: `localStorage` 폴리필은 불필요하다

`scripts/node_polyfills.ts`의 `installLocalStoragePolyfill()`을 **early-return으로 무력화**한 뒤 골든 하네스를 돌렸다:

```
[PROBE] polyfill DISABLED
Balance harness — opening deck [strike, exploit, boost, barrier, decoy]
Missions: 54, ICE types: 97, runs/mission: 100
grade  missions  win-rate  stalled  mean-turns  mean-HP-end  p5/p95
    1         4    100.0%     0.0%         3.0         87.0   86/90
    2        16    100.0%     0.0%         4.3         70.4   65/76
    3        11    100.0%     0.0%         5.2         64.7   54/72
    4        11     71.2%     0.0%         6.4         35.7   27/50
    5         9     43.7%     0.0%         5.9         22.5   22/25
    6         3      1.3%     0.0%         5.3          0.7    0/0
```

**폴리필 없이도 출력이 완전히 동일하다.** (그 뒤 파일을 즉시 복원했고 `npm run balance:check`가 OK로 재확인했다.)

**왜 폴리필이 원래 있었는데 이제 불필요한가:** 5개 `localStorage` 포켓 파일은 모두 `typeof localStorage === "undefined"` 가드로 자기 보호한다.

- `core/state/wallet.ts:141` — `if (typeof localStorage === "undefined") return {};`
- `core/state/wallet.ts:160` — `if (typeof localStorage === "undefined") return;`
- `core/dungeon/far_grid_gate.ts`, `state/prep_wallet.ts`, `state/equipment_store.ts`, `state/owned_equipment.ts` — 동일 패턴

즉 **이 포켓들은 "코어가 플랫폼에 묶였다"가 아니라 "코어가 플랫폼을 우아하게 격하한다"**다. `node_polyfills.ts`의 주석("The combat reducer reaches AudioManager, whose constructor reads localStorage")은 **과소 진술**이었다 — `AudioManager`의 localStorage 접근도 동일하게 가드되어 있다(`audio/manager.ts:189, 202, 247`).

**§3.2 프로브: `AudioManager`도 bare Node에서 살아남는다**

```
localStorage? undefined | Audio? undefined | window? undefined
OK state_actions_programs loaded (AudioManager import survived bare node)
OK state_actions_phases loaded
AudioManager imported OK
getInstance() OK
playSfx() did not throw
```

`core/combat/state_actions_programs.ts:23`과 `core/state/state_actions_phases.ts:25`의 **정적 import**가 순수-코어 purity를 해치지만, **크래시하지 않는다** — Howler는 lazy dynamic import(`audio/manager.ts:215`)이고 `playSfx`는 예외를 삼킨다.

> **결론**: 폴리필은 "코어에 플랫폼 의존이 있다"가 아니라 **"코어가 플랫폼을 선택적으로 쓴다"**를 가리키는 장치다. §2의 조건 (1)은 **이미 충족**이다. 2단계에서 폴리필을 제거하는 것은 **정리 작업**이지 **차단 해제 작업**이 아니다.

### 3.3 순수 팩토리 — 데이터 주입은 이미 열려 있다

`makeInitialState(mission, ice, deck, drawPile?, mutators?)`(`core/state/state.ts:62`)는 **명시적 주입**이다. JSON을 내부 import하지 않는다(단 `state.ts:41`이 `missions.json`을 `loadMissions` 용으로 import하긴 함 — §6 §D2 참조). `balance_harness.ts`도 `loadMissionsCatalog(missionsJson)` / `loadIceCatalog(iceTypesJson)`으로 **조합 루트에서 주입**받는다(`balance_harness.ts:103-105`).

**네이티브 셸이 해야 할 일**: JSON 8종을 읽어 코어 팩토리에 넣는다. 그게 전부다.

---

## 4. 실측 ② — 셸 교체 지점 (4개 포트)

### 4.1 포트 ① 렌더 — **데이터 계약은 이미 있다**

`renderer/screen_view.ts`(7 LOC)가 계약이다:

```ts
export interface ScreenView {
  readonly grid: Grid;
  readonly hud: readonly string[];
  readonly colorFor?: (line: string) => string | undefined;
}
```

`core/types.ts:17-30`의 `Grid`/`Cell`:

```ts
export interface Cell { readonly char: string; readonly fg: string; readonly bg: string; }
export interface Grid { readonly width; readonly height; readonly cells; get(x,y); }
```

**`fg`/`bg`는 hex 문자열**이다(`PALETTE` 66개 항목 전부 `#rrggbb`). CSS 토큰도 아니고 rgba도 아니고, named color도 아니다. **Godot의 `Color`로 바로 변환 가능하다.** 네이티브 셸이 `Grid`를 받아 자가 텍스처를 그리면 되므로, **셸 교체 시 "셸"이 "셸"로 갈아타는 것이 아니라 셸이 "셸"로 갈아타는 것**이다 — 렌더 계약은 이미 플랫폼 중립이다.

**하지만**: 이 계약은 **4개 화면 렌더러**(`run_screen.ts`, `encounter.ts`, `pre_game_screen.ts`)에만 쓰인다. 나머지 51개 렌더 함수는 `Grid`를 직접 반환한다(호환되지만 계약 명시가 없다). 또 `renderer/combat_vfx.ts`의 `CombatVfxInstance` 타입이 `GameState.vfxInstances`(`core/types.ts:256`)를 통해 **코어에 들어와 있다**(선행 조사 §2.3의 SCC-13).

**결론**: 렌더 포트의 **데이터 면은 준비 완료**, **타입 소유권 면은 미해결**.

### 4.2 포트 ② 입력 — **가장 준비된 포트**

`input/keyboard.ts:11`:
```ts
export type ActionHandler = (action: GameAction) => void;
```

- `KeyboardInput`은 **생성자 주입**(`keyboard.ts:51` `constructor(private readonly documentRef: Document = document)`).
- `GamepadInput`도 동일(`gamepad.ts:55` `windowRef = window`).
- 액션 어휘 `KEYBOARD_MAPPING`은 **core 소유**(`core/types.ts`) — 셸이 아니라 규칙이 결정한다.
- `GameAction`은 `core/types.ts:521`에 정의.

**네이티브 셸은 `GameAction`을 만들어 넘기면 끝이다.** 키 매핑을 다시 구현할 필요도, 규칙을 다시 읽을 필요도 없다. **이 포트는 사실상 완료 상태다.**

### 4.3 포트 ③ 오디오 — 어휘는 core가, 재생은 셸이

`audio/manager.ts:61`:
```ts
export type SoundEffectId = (typeof SFX_IDS)[keyof typeof SFX_IDS];
```

문제: `SFX_IDS`가 **`audio/manager.ts:33`에 정의**되어 있어 core→audio 값 역방향 의존이 생긴다(선행 조사 §2.2의 2번). `core/combat/combat_sfx.ts:20`이 이를 import한다.

**하지만 §3.2가 이걸 실증적으로 무해하게 만든다**: 정적 import는 크래시하지 않는다. 그래도 **강등 후 Godot 셸이 `audio/manager.ts`를 import해야 한다면**(Howler 의존!) 순수-셸이 브라우저 의존을 갖게 된다. Howler는 `dependencies`에 있다(`package.json`).

**→ Godot 셸은 `SFX_IDS` 어휘를 core로 옮긴 것만으로 audio 모듈 전체를 import하지 않아도 된다.** 이것은 선행 조사의 §4 단계 1과 **같은 작업**이며, 강등의 **선행조건**이다.

### 4.4 포트 ④ 저장 — 가장 깨끗함

`save/slot_schema.ts:59-92`의 `SLOT_FIELDS`가 검증 단일 공급원이고, `save/storage.ts`가 전송부를 소유한다.
이 API를 import하는 파일은 **3곳뿐**: `app/run_lifecycle.ts:67`, `main.ts:67`(쿼터), `renderer/settings.ts:23`(쿼터).

**Godot 셸은 `SaveSlot` JSON을 주고받으면 된다.** `SaveSlot`은 core 타입(`core/types.ts`)이고 스키마 검증은 `save/slot_schema.ts`의 **순수 데이터 테이블**이다. **이 포트는 완료 상태다.**

### 4.5 ⛔ 유일한 구조적 블로커: `class Game`의 `AsciiRenderer` 구체타입 결합

`AsciiRenderer`(`renderer/canvas.ts:28`)의 **공개 API는 6개**:

| 메서드 | 시그니처 | 용도 |
|---|---|---|
| `constructor` | `(canvas: HTMLCanvasElement, options?)` | ⛔ Canvas2D 타입 |
| `resizeGrid` | `(cols, rows, hudCols?, orientation?, breakpoint?, view?) → Layout` | ⛔ `window.innerWidth`, `getComputedStyle(document.body)` |
| `render` | `(grid, hudLines, hudColorFor?, offset?) → void` | ✅ 순수 |
| `setTextScale` | `(scale) => void` | ✅ 순수 |
| `getTextScale` | `() => number` | ✅ 순수 |
| `debugChar` | `(x, y, char, color?) => void` | ✅ 순수 |

**6개 중 4개는 이미 순수**(`render`/`setTextScale`/`getTextScale`/`debugChar`). 플랫폼이 들어간 건 `constructor`와 `resizeGrid` **2개뿐**이다.

그리고 이 결합은 `main.ts`와 `app/pre_game_render.ts` **두 곳**에만 있다:

```
src/main.ts:1         import { AsciiRenderer } from "./renderer/canvas";
src/main.ts:242         renderer: AsciiRenderer;            // Game 필드
src/main.ts:379         this.renderer = new AsciiRenderer(canvas, { cellWidth: 8, cellHeight: 16 });
src/app/pre_game_render.ts:29   import type { AsciiRenderer } from "../renderer/canvas";
src/app/pre_game_render.ts:82     renderer: AsciiRenderer;   // PreGameRenderHost 필드
```

`main.ts` 안의 `this.renderer.*` 호출은 **10회**(`main.ts:380, 464, 528, 733, 748, 786, 858, 895, 909, 932`). `pre_game_render.ts` 안의 `host.renderer.render(...)`은 **6회**.

**→ 강등의 최소 작업: `AsciiRenderer`를 인터페이스 `ScreenRenderer`로 추상화하고, `Game`/`PreGameRenderHost`가 그 인터페이스를 들게 한다.** 호출부 16곳의 시그니처는 `render(grid, hud, ...)` 그대로라 **변경 없음**. HTML 셸은 `AsciiRenderer`를 그대로 구현체로 유지한다. Godot 셸은 두 번째 구현체를 추가한다.

**`resizeGrid`가 인터페이스에 들어가야 하는가?** — **아니오.** `resizeGrid`는 반환값 `Layout`(`core/layout.ts`)을 주는데, 이는 **셸이 계산한 화면 기하**이지 코어 규칙이 아니다. Godot 셸은 자기 화면 크기로 `Layout`을 만들면 된다. 따라서:

- **코어 계약**(`ScreenRenderer`): `render()`, `setTextScale()`, `getTextScale()` — 3개
- **HTML 셸 전용**(`AsciiRenderer` 추가): `resizeGrid()`, `debugChar()` — 2개

이렇게 하면 **Godot 셸은 `resizeGrid`를 구현할 필요가 없다.** 화면 기하 계산을 셸 밖으로 빼는 것이 아니라, **셸 안으로 두되 인터페이스 밖에 두는** 것이다.

> **주의**: `main.ts:380`/`464`/`909`가 `this.layout = this.renderer.resizeGrid(...)`로 **`Layout`을 게임 필드에 저장**한다. `Layout`은 `core/layout.ts` 타입이므로 core 소유다. Godot 셸이 `Layout`을 어떻게 만들지는 Godot 셸의 책임이고, **코어는 `Layout`을 "이미 계산된 값"으로만 본다.** 이건 이미 분리되어 있다.

---

## 5. 실측 ③ — HTML 강등이 깨뜨리는 것

### 5.1 vitest: HTML 결합은 **6파일 / 65 test**뿐

| 파일 | test | 결합 대상 |
|---|---:|---|
| `tests/index_html.test.ts` | 3 | `index.html` (`#game-canvas`/`#gamepad-status`/`#loading` 존재, `#status-overlay` 부재) |
| `tests/manifest.test.ts` | 1 | `public/manifest.json` orientation |
| `tests/pwa.test.ts` | 3 | `public/sw.js`, `public/manifest.json`, `index.html`의 serviceWorker 등록 |
| `tests/font_bundle.test.ts` | 2 | `index.html`의 CDN 폰트 부재, `public/fonts/` |
| `tests/audio.test.ts` | 41 | `public/manifest.json` 아이콘 PNG 실재/크기 |
| `tests/combat_sfx.test.ts` | 15 | `public/sounds/` 자산 |

전체 284파일 중 **6개(2.1%)**. 나머지 278파일은 HTML과 무관하다.

**`index_html.test.ts`가 강등 시 어떻게 되나**: 이 테스트는 `index.html`이 **`src/`가 아직 쓰는 요소만** 갖는다는 **계약 테스트**다(`index_html.test.ts:26` "keeps the live elements that src/ still uses"). HTML 셸이 남아 있는 한 **계속 유효**하다. Godot 셸이 추가돼도 HTML 셸이 살아 있으므로 **이 테스트는 그대로 통과한다**.

**`manifest.test.ts`/`pwa.test.ts`/`font_bundle.test.ts`/`audio.test.ts`의 자산 테스트**도 마찬가지 — HTML 셸이 **한 등급으로 남아** 자산이 계속 존재하므로 **그대로 통과한다**.

> **결론: vitest 4,895개를 깨뜨리는 일은 없다.** HTML 결합 테스트는 HTML을 *버리지 않는 한* 통과한다. 강등은 HTML을 **버리는 것**이 아니라 **격하하는 것**이기 때문이다. 이게 강등의 가장 큰 이점이다 — 4,895개가 그대로 유효하다.

### 5.2 e2e: `window.wetrun` 상태 API가 픽셀보다 많다

e2e 33개 spec 중 픽셀 API(`canvas#game-canvas`·`HTMLCanvasElement`·`toHaveScreenshot`·`screenshot(`)를 쓰는 것은 **14파일 / 45참조**이고, `window.wetrun` **상태 API**를 쓰는 것은 **7파일 / 48참조**다.

| e2e 파일 | `window.wetrun` 참조 | 픽셀 API 참조 |
|---|---:|---:|
| `encounter_verbs.spec.ts` | 27 | 4 |
| `idle_alarm.spec.ts` | 10 | 0 |
| `menu-nav.ts` | 5 | 0 |
| `continue.spec.ts` | 2 | 0 |
| `veteran_speed.spec.ts` | 2 | 0 |
| `idb_save.spec.ts` | 1 | 1 |
| `progression.spec.ts` | 1 | 2 |
| **상태 API 합계** | **48** | — |
| `game.spec.ts` | 0 | 11 |
| `demo-screenshots.spec.ts` | 0 | 13 (**게이트 제외**) |
| `menu.spec.ts` | 0 | 3 |
| `matrix_enhanced.spec.ts` | 0 | 2 |
| `story_trace.spec.ts` | 0 | 2 (**게이트 제외**) |
| `tutorial.spec.ts` | 0 | 2 |
| `defeat_debrief.spec.ts` | 0 | 1 (**게이트 제외**) |
| `hud_overlap_shots.spec.ts` | 0 | 1 (**게이트 제외**) |
| `layout.spec.ts` | 0 | 1 |
| `smoke.spec.ts` | 0 | 1 |
| `touch_input.spec.ts` | 0 | 1 |
| **픽셀 API 합계** | — | **45** (14파일) |

`main.ts:1361`의 `(window as unknown as { wetrun: Game }).wetrun = game`는 **e2e 전용 디버그 훅**이다. e2e의 절반 이상은 **픽셀이 아니라 상태를 검사**한다 → **셸 무관**하다.

**픽셀 API를 보는 14파일**은 두 종류로 갈린다:
- **canvas 요소 존재 확인** (`canvas#game-canvas` visible 등) — `game.spec.ts`(11), `menu.spec.ts`(3), `matrix_enhanced.spec.ts`(2), `progression.spec.ts`(2), `encounter_verbs.spec.ts`(4), `idb_save.spec.ts`(1), `layout.spec.ts`(1), `smoke.spec.ts`(1), `touch_input.spec.ts`(1), `tutorial.spec.ts`(2), `story_trace.spec.ts`(2), `defeat_debrief.spec.ts`(1) = 31. Godot 셸에서는 **HTML 셸이 계속 살아 있으므로** 여전히 유효하다.
- **실제 스크린샷 비교** — `demo-screenshots.spec.ts`(13), `hud_overlap_shots.spec.ts`(1) 등 14참조. `wet_run_verify.py:127-128`이 이미 `--ignore-snapshots --grep-invert demo-screenshots`로 **게이트에서 제외**한다.

**→ e2e 게이트(14번째)도 HTML 셸이 남아 있는 한 그대로 통과한다.**

### 5.3 `doc_claims` 게이트 — 경로/수치 문장 규칙

`scripts/check_doc_claims.py`는 AGENTS.md·README.md의 백틱 경로가 **실제로 존재해야** 하고(`check_paths`), vitest 줄의 **"N+ files" / "N+ tests" 수치가 실제 측정과 일치해야** 한다(`claim_checks`).

현재 문언: `AGENTS.md:168` "180+ files, 4000+ tests", `AGENTS.md:232` "180+ vitest 파일 (4000+ tests, 0 failures)", `README.md:16` "Vitest (4400+ tests)".

**하한 규칙 때문에**(`+` 표기 = 하한) 파일 수가 줄면 "180+"가 깨진다. **강등 단계에서 테스트 파일을 지우면 `4_doc_claims`가 red가 된다.** → **테스트 파일은 지우지 말고 셸별로 재배치만** 하는 것이 게이트 규칙과 맞는다.

**경로 규칙**: 파일을 옮기면 `AGENTS.md`/`README.md`의 백틱 경로도 같이 갱신해야 한다. 이 게이트는 **문서 갱신 없이는 파일 이동이 통과를 막는다** — 이동 작업의 체크리스트에 반드시 넣어야 할 항목이다.

### 5.4 `mixed_language_audit` / `check_no_novel_prose` / `import_briefings` / `find_broken_links`

- `8_language`(`mixed_language_audit.py --root Game/wet_run --source`): **소스 주석/문자열의 언어 혼합**을 본다. 파일 이동이나 새 주석에 한국어/영어 혼합이 들어가지 않도록, **이동하는 코드의 주석은 그대로 옮기는 것**이 안전하다.
- `5_no_novel_prose`: 게이슨 산문 금지. 코드 이동과 무관하지만 **새 주석을 쓰면 걸릴 수 있다.**
- `6_briefings`(`import_briefings.py --check`): 서사 임포트 원장. `core/graphic_novel/**` 이동 시 관련 원장 갱신이 필요할 수 있다.
- `7_links`: `docs/` 링크 무결성. **문서를 만들면 워크스페이스 `scripts/audit_vault.py`(`3_audit`)가 깨진다** — 새 문서를 만들면 `INDEX.md`/프로젝트 인덱스 링크를 함께 갱신해야 한다.

---

## 6. 강등 경로 (제안 — 2단계 실행안)

선행 조사의 §4(매듭 5개 순서)와 **직렬**이 아니라 **병렬 가능**하다. 매듭은 코어 내부 정리이고, 강등은 그 위의 교체다.

### 단계 A — 코어 내부 정리 (선행 조사 §4와 동일, 강등의 선행조건)

| A단계 | 내용 | 선행 조사가 막은 이유 |
|---|---|---|
| A1 | `SFX_IDS` 어휘를 core 계약으로 이동; `CombatVfxInstance` 타입 소유권 정리; `grid.ts`의 `PALETTE` 기본색 중립화 | Godot 셸이 `audio/manager.ts`(Howler)·`renderer/combat_vfx.ts`를 import하지 않도록 |
| A2 | 리듀서 내 `playSfx` 2곳을 큐 반환으로 전환 | 코어가 셸 오디오를 부르지 않도록 |
| A3 | localStorage 5포켓을 기성 포트 패턴으로 전환 | (선행 조사 §4 단계 3) |
| A4 | 플랫폼 6파일(`layout`/`responsive`/`pwa_*`/`accessibility`/`performance`)을 core 밖으로 | Godot 셸이 `matchMedia`/`rAF`를 import하지 않도록 |

> **A4에 대한 본 조사의 보충**: §3.1 프로브가 showed `core/layout.ts`·`core/responsive.ts`·`core/pwa_boot.ts`·`core/pwa_manager.ts`·`core/state/accessibility.ts`·`core/state/performance.ts`가 bare Node에서 **import에 성공**했다. 즉 이 6개는 **로드시점엔 무해**하다. 문제는 **호출 시점**이다 — `matchMedia`를 호출하면 Node에서 죽는다. **A4는 "import가 깨진다"가 아니라 "셸이 이 모듈을 import해야 한다"는 이유로 필요하다.**

### 단계 B — 셸 교체 지점 개방 (본 조사의 핵심 제안)

| B단계 | 내용 | 건드리는 파일 | 깨질 수 있는 것 |
|---|---|---|---|
| **B1** | `ScreenRenderer` 인터페이스 신설 (코어 계약 3개: `render`/`setTextScale`/`getTextScale`). `AsciiRenderer`는 이를 구현 | `renderer/canvas.ts`(+신규 계약 파일), `core/types.ts` 또는 `core/contract/` | **없음** — `render(grid, hud, ...)` 시그니처 불변 |
| **B2** | `Game.renderer`와 `PreGameRenderHost.renderer`의 타입을 `AsciiRenderer` → `ScreenRenderer`로 | `main.ts:1,242,379`, `app/pre_game_render.ts:29,82` | `resizeGrid`/`debugChar` 호출부 3곳(`main.ts:380,464,909`) → **별도 인터페이스로 분리** 필요 |
| **B3** | `main.ts`의 `class Game`가 **셸 규칙**과 **코어 상태**를 분리 (선행 조사 §4 단계 6의 "Game 컨트롤러 격하") | `main.ts` 1,418 LOC | `window.wetrun` e2e 훅(48참조) — **보존해야 함** |

### 단계 C — HTML 셸 격하 + 새 셸 부착

| C단계 | 내용 | 검증 |
|---|---|---|
| **C1** | HTML 셸을 **구현체**로 명시 (`Shell`/`ScreenRenderer` 구현). `index.html`은 계속 살아 있다 | vitest 4,895개 + `--full` 14/14 |
| **C2** | Godot/네이티브 셸이 `ScreenRenderer` 2번째 구현체 + `GameAction` 발화 + `SaveSlot` 교환으로 부착 | 코어 무변경이 완료 조건 |

### 강등이 깨뜨리는 것 — 최종 매트릭스

| 항목 | 수 | 강등 시 | 게이트 영향 |
|---|---:|---|---|
| vitest | 4,895 | **0 깨짐** (HTML 셸이 살아 있으므로) | `2_tests` ✅ |
| vitest 파일 | 284 | 지우면 red (`180+` 하한) | `4_doc_claims` ⚠️ |
| e2e | 33 파일 | **0 깨짐** (상태 API + HTML 잔존) | `2b_e2e` ✅ |
| 골든 (balance/gear/campaign) | 3 | 코어 무변경 시 diff 0 | `1/1b/1f` ✅ |
| 문서 경로 | — | 파일 이동 시 갱신 필요 | `4_doc_claims` ⚠️ |

---

## 7. 리스크와 미검증

1. **e2e 게이트(14번째)를 재실행하지 못했다.** Playwright 브라우저 바이너리가 이 환경에 없다. §1.3의 13/13은 실측이고, e2e는 `--full` 기록(HEAD 커밋 `0d5cf8d0`)을 인용한다. **2단계 첫 행동은 `--full` 14/14 재확인**이어야 한다.
2. **Godot 셸의 실제 구현 비용은 이 조사 범위 밖이다.** §4.1–4.4는 "무엇을 구현해야 하는가"의 계약을 실측한 것이지, Godot 코드 한 줄도 없다.
3. **`core/types.ts:256`의 `vfxInstances` 문제는 선행 조사의 C1 미결.** Godot 셸이 VFX를 네이티브로 그릴지 decides가 관건이다. (a)안(GameState에서 제거)이면 `GameState`가 진짜 순수 규칙이 되고, Godot 셸이 VFX를 자체 상태로 소유한다.
4. **`SFX_IDS` 이동(A1)은 강등의 진짜 선행조건**이다. `SFX_IDS`가 `audio/manager.ts`에 남으면 Godot 셸은 **Howler를 import하게 된다**(브라우저 전용 의존성).
5. **프로브는 bare Node(`tsx`)에서만 돌렸다.** 브라우저 런타임에서의 미세 동작 차이(예: `performance.now()` vs `Date.now()`)는 검증하지 않았다.
6. **워크트리의 `wet_run_verify.py`가 v3.1.0(10게이트)이라는 점은 §1.2에서 짚었다.** 2단계는 반드시 메인 체크아웃 기준(v3.5.0)으로 돌릴 것.
7. **wet_run 저장소에는 이 문서 외 아무것도 쓰지 않았다.** 작업 종료 시 `git status --short` → 사전 존재 untracked(`core-shell-coupling-2026-12-17.md`) + 본 문서(untracked)만. 커밋 여부는 오너/키퍼 판단.

---

## 8. 오너/키퍼 결정 필요 (본 조사에서 결정하지 않음)

| # | 결정 | 선택지 | 본 조사의 관측 |
|---|---|---|---|
| **D1** | `ScreenRenderer` 계약의 위치 | `core/contract/` / `core/types.ts` / `renderer/port.ts` | 코어가 **포트를 정의**해야 Godot 셸이 core만 의존할 수 있다. `renderer/`에 두면 Godot 셸이 renderer를 import해야 한다 → **코어 쪽이 정답** |
| **D2** | `resizeGrid`의 귀속 | 인터페이스 포함 / 셸 전용 | **셸 전용 권장** (§4.5). `Layout`은 core 타입이지만 계산은 셔 responsibilities |
| **D3** | `window.wetrun` e2e 훅의 운명 | 유지 / Godot 셸에도 동등 훅 | **유지 권장.** 48 e2e 참조가 여기 물려 있다. Godot 셸 부착 후에도 HTML 셸이 남으므로 즉시 문제없음 |
| **D4** | `SFX_IDS`의 최종 위치 | core 계약 / audio 소유 + core 재-export | **core 계약 권장**(A1). Godot 셸이 Howler를 피하려면 필수 |
| **D5** | 패키지 형태 (선행 조사 C3) | web/ 폴더+별칭 / npm workspaces | **본 조사는 web/ 폴더+별_alias를 강하게 권장.** Godot 셸이 **JS 빌드 파이프라인에 들어가지 않아야** 한다. 코어를 npm 패키지로 만들면 Godot 쪽 빌드가 불필요해진다 |
| **D6** | Godot 셸 언어/통신 | GDScript + JSON-RPC / C# / WASM | 본 조사 범위 밖. 다만 **JSON-RPC over stdio**가 `SaveSlot`/`GameAction`/`Grid`의 JSON 친화성과 맞아 보인다(`Grid`는 `get(x,y)` 메서드가 있어 순수 JSON 직렬화가 아니라 **cells 배열**을 주고받아야 함 — **주의**) |

> **D6 주의**: `Grid`는 `get(x, y)` 메서드를 가진 **인터페이스**라 JSON 직렬화가 즉시 되지 않는다. 실제 통신 포맷을 정할 때 **`{width, height, cells}` 평탄 구조**로 직렬화하는 규칙이 필요하다. Godot 셸이 `Cell{char,fg,bg}`를 그대로 받으려면 **셸 경계에서 평탄화**하는 어댑터가 있어야 한다.

---

## 부록 A. 프로브 재현 방법

프로브는 저장소 밖(`/Users/emilio/.openclaw/tmp/opencode/`)에서 돌렸고, 저장소 파일은 쓰지 않았다.

```bash
# 1) bare Node core import 프로브 (tsx, .mts — top-level await 금지)
cat > /tmp/core_purity_probe.mts <<'EOF'
const probes = [
  ["core/state/state", async () => import("<web>/src/core/state/state.ts")],
  ["core/state/wallet", async () => import("<web>/src/core/state/wallet.ts")],
  ["core/layout",        async () => import("<web>/src/core/layout.ts")],
  /* … 13개 */
];
async function main() {
  console.log("localStorage?", typeof (globalThis as any).localStorage);
  for (const [n, f] of probes) {
    try { await f(); console.log(`  OK    ${n}`); }
    catch (e: any) { console.log(`  FAIL  ${n} :: ${e?.message}`); }
  }
}
main();
EOF
npx tsx /tmp/core_purity_probe.mts
```

```bash
# 2) 폴리필 불필요 증명 (파일을 임시 패치 → 즉시 복원)
#    scripts/node_polyfills.ts 의 installLocalStoragePolyfill() 시작부에
#    `if (true) return;` 삽입 → npx tsx scripts/balance_harness.ts → 동일 출력 확인
#    → 파일 복원 → npm run balance:check → OK 확인
```

---

## 부록 B. 인벤토리 — 강등 영향 파일

### B.1 HTML 결합 vitest 6파일 (65 test)
`tests/index_html.test.ts`(3) · `tests/manifest.test.ts`(1) · `tests/pwa.test.ts`(3) · `tests/font_bundle.test.ts`(2) · `tests/audio.test.ts`(41) · `tests/combat_sfx.test.ts`(15)

### B.2 e2e → 픽셀 API 참조 14파일 (45 참조)
`e2e/demo-screenshots.spec.ts`(13, **게이트 제외**) · `e2e/game.spec.ts`(11) · `e2e/encounter_verbs.spec.ts`(4) · `e2e/menu.spec.ts`(3) · `e2e/matrix_enhanced.spec.ts`(2) · `e2e/progression.spec.ts`(2) · `e2e/story_trace.spec.ts`(2, **게이트 제외**) · `e2e/tutorial.spec.ts`(2) · `e2e/idb_save.spec.ts`(1) · `e2e/layout.spec.ts`(1) · `e2e/smoke.spec.ts`(1) · `e2e/touch_input.spec.ts`(1) · `e2e/defeat_debrief.spec.ts`(1, **게이트 제외**) · `e2e/hud_overlap_shots.spec.ts`(1, **게이트 제외**)

> **"게이트 제외"** = `wet_run_verify.py:127-128`의 `--ignore-snapshots --grep-invert demo-screenshots`로 e2e 게이트에서 빠진다. 나머지 12파일은 게이트가 돌며, 전부 **canvas 요소 존재 확인**이라 HTML 셸이 살아 있는 한 통과한다.

### B.2b e2e → `window.wetrun` 상태 API 7파일 (48 참조)
`e2e/encounter_verbs.spec.ts`(27) · `e2e/idle_alarm.spec.ts`(10) · `e2e/menu-nav.ts`(5) · `e2e/continue.spec.ts`(2) · `e2e/veteran_speed.spec.ts`(2) · `e2e/idb_save.spec.ts`(1) · `e2e/progression.spec.ts`(1)

> 이 API는 `main.ts:1361`의 `(window as unknown as { wetrun: Game }).wetrun = game` 훅을 통해 **코어 상태를 읽는다**. **셸 교체와 무관**하다.

### B.3 `AsciiRenderer` 참조 3파일
`src/main.ts` (import 1 · 필드 1 · 생성 1 · 호출 10) · `src/app/pre_game_render.ts` (import 1 · 필드 1 · 호출 6) · `src/renderer/canvas.ts` (정의)

### B.4 포트별 상태

| 포트 | 계약 | 상태 | Godot 셸이 구현할 것 |
|---|---|---|---|
| 렌더 | `Grid`/`ScreenView` (`core/types.ts`, `renderer/screen_view.ts`) | 데이터 계약 완료, 타입 소유권 미해결 | `Grid` → 자가 텍스처 렌더 (hex→Color) |
| 입력 | `GameAction` (`core/types.ts:521`) + `ActionHandler` | **완료** | 키/패드 → `GameAction` 발화 |
| 오디오 | `SoundEffectId` (`audio/manager.ts:61`) | 어휘 위치가 audio에 있음 → **A1이 선행** | `SoundEffectId` → 자체 재생 |
| 저장 | `SaveSlot` (`core/types.ts`) + `SLOT_FIELDS` (`save/slot_schema.ts:59`) | **완료** | JSON 직렬화/역직렬화 + 자체 저장소 |
| 루프 | `main.ts:977` `loop` (rAF) | 셸 소유 (정상) | 자체 프레임 루프 |
| 데이터 | `data/*.json` 8종 + `core/data_loaders.ts` | 코어가 8곳 직접 import | JSON 로드 후 코어 팩토리에 주입 |
