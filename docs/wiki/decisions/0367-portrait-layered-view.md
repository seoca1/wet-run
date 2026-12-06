# ADR-0367: 세로 모드 레이어드 뷰 — 장면 70% / HUD 30%

**상태**: Accepted (오너: 디스패치 *"세로 모드 레이어드 뷰 구현"*, 2026-12-06)
**날짜**: 2026-12-06
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (게임 옵션)

## 컨텍스트 (Context)

Manus 시안 C(레이어드 뷰)를 기반으로, 세로 화면에서 장면과 HUD가 **같은 화면에 공존**하도록
레이아웃을 분리한다.

현행(`core/layout.ts` + `renderer/canvas.ts`)은 뷰포트 방향과 무관하게 **항상 HUD를 장면의
오른쪽**에 그린다. 세로 화면에서는 이게 치명적이다 — 390px 폰에서 40열 장면 옆에 16열 HUD가
붙으면, 화면 폭의 약 29%가 HUD에 들어가고 장면은 40열에 머문다. 세로 화면은 폭이 부족한
화면이지 높이가 부족한 화면이 아니다.

`Layout`에는 `orientation`이 이미 있었지만, **렌더 파이프라인은 그 값을 쓰지 않았다.**
`canvas.ts`의 `drawHud`는 `orientation`을 보지 않고 항상 `(grid.width + 1) * cellWidth`에
그린다. 즉 방향 감지는 있었고, 방향에 따른 **분기**가 없었다.

## 결정 (Decision)

**뷰포트 감지 → 렌더 파이프라인 분기 → 장면/HUD 레이어 분리로 간다. 화면별 전용 연출은
던전(수직 크롭)과 캐릭터 선택(가로 스크롤)만 이번 슬라이스에 넣는다.**

### 1. 뷰포트 감지 (`core/layout.ts`)

```ts
export const LAYERED_MAX_WIDTH = 480;
export function isLayeredViewport(width: number, portrait: boolean): boolean {
  return portrait || width <= LAYERED_MAX_WIDTH;
}
```

세로 모드 조건은 디스패치 그대로 — **높이 > 너비, 또는 width ≤ 480px**. 좁은 가로 화면
(예: 480×320)도 레이어드로 간다. 이 경우에도 옆 HUD가 장면을 먹기 때문이다.

`Layout`에 `view: "side" | "layered"`, `sceneRows`, `hudRows`가 붙는다. **브레이크포인트
프리셋(cols/rows/hudCols)은 그대로다** — 레이어드 뷰는 프리셋을 다시 튜닝하지 않고, 프리셋이
정한 전체 열·행을 두 레이어에 나눠 쓴다.

### 2. 렌더 파이프라인 분기 (`canvas_geometry.ts` · `canvas.ts`)

- **side**: 기존 그대로. HUD 열을 옆에 예약한다.
- **layered**: `hudCols = 0`(모든 열이 장면으로), 행을 70/30으로 나눈다.
  `cellWidth`/`cellHeight`는 **불변** — 같은 전체 열·행이 같은 뷰포트를 채운다.
  390×844에서 장면이 40열 → **56열**이 된다.

`drawHud`가 `view`로 분기한다. layered는 장면 아래에 `═` 이음매를 긋고 그 아래 행에 HUD
줄을 그린다. 밴드를 넘는 줄은 **그리지 않는다**(캔버스 밖으로 삐져나가지 않는다).

### 3. 장면 레이어(70%) + HUD 레이어(30%)

`layeredRows(rows)` — `sceneRows = round(rows × 0.7)`, `hudRows = rows - sceneRows`.
두 레이어는 항상 1행 이상을 가진다(`rows ≥ 2`).

**모든 화면 렌더러는 `layout.rows`가 아니라 `layout.sceneRows`를 받는다.** side 뷰에서는
`sceneRows === rows`이므로 기존 동작과 같다. 이 한 가지 규칙으로 메뉴·전투·매트릭스·전리품·
엔딩·브리핑·프롤로그가 전부 자동으로 레이어드 뷰에 들어간다.

### 4. 던전: 수직 그리드 렌더 (`renderer/dungeon.ts`)

`renderDungeonMap(crawler, cols, rows, { follow })`. 맵이 창보다 크면 **카메라가 플레이어를
따라간다** — 기존 동작은 맵의 좌상단을 고정해 `@`가 화면 밖으로 걸어 나갈 수 있었다.
레이어드 뷰는 `{ follow: true }`로 이걸 켠다. **side 뷰는 기존 고정 동작을 유지한다**
(ADR-0237의 동작을 바꾸지 않는다).

`renderDungeonUi`는 layered에서 `PLAY LAYER` 밴드로 스택한다.

### 5. 캐릭터 선택: roster 가로 스크롤 (`renderer/jockey_select.ts`)

- `renderJockeyFocus(selected, cols, rows)` — 장면 레이어는 **선택된 1명만** 그린다.
- `rosterStrip(handles, selected, width)` — HUD 레이어의 가로 로스터. 선택 항목은 `[HANDLE]`,
  창이 넘치면 **선택 항목이 항상 보이도록** 스크롤하고 `‹`/`›`로 더 있음을 알린다.
- 입력: `jockey_select`에 `move_east`/`move_west`를 추가한다(가로 로스터). ↑↓도 그대로 동작.

**6명 확장 대응은 용량이지 콘텐츠가 아니다.** 로스터는 `JOCKEYS` 길이에 무관하게 동작하고,
6핸들(CASE SIL KAS MOLLY JOHNNY RYDELL)로 32/40/44/56열 전부에서 잘림 없이 스크롤하는
테스트가 고정한다. MOLLY/JOHNNY/RYDELL은 **추가하지 않는다** — 프롤로그·시작 덱이 없는
자키를 넣으면 `startingDeckIds`가 깨지고, 원작에 없는 사실을 무성하게 단언하게 된다.

## 결과 (Consequences)

**장점**
- 세로 화면의 장면이 40열 → 56열로 넓어진다. 옆 HUD가 먹던 폭이 장면으로 돌아간다.
- 방향 감지가 처음으로 렌더 파이프라인에 실제로 쓰인다.
- 화면별 분기가 **한 지점**(`sceneRows`)으로 모인다 — 화면마다 `if (portrait)`를 쓰지 않는다.
- 던전 카메라가 `@`를 화면에 묶는다(작은 창·큰 텍스트 배율에서 특히).

**비용 / 리스크**
- 세로 화면의 장면 레이어가 **70% 행**으로 줄어든다. 이건 실제로 한 줄을 잃는 대가를 치렀다 —
  아래 "검증"의 전리품 화면 참조.
- `Layout`에 필드 3개가 늘었다. `resizeGrid`는 6번째 인자 `view`를 받는다(기본값 `"side"`라
  기존 5인자 호출은 그대로 유효).
- 캐릭터 ASCII 아트는 **이번 슬라이스에 없다**(아래 보류).

**보류 (Deferred)**
- **그래픽 노블 캐릭터 ASCII 아트**: `web/`에 아트 데이터가 **없다**. `scenes.json`의
  `portrait_left`/`portrait_right`/`background_id`(`art:*`)와 `ice_types.json`의 `portrait`는
  전부 **아무도 읽지 않는 죽은 참조**이고, 원본 `data/art/portraits.json`(18개)·
  `backgrounds.json`(13개)은 `bbcb579e`에서 삭제됐다. 시안 C의 "상단 캐릭터 ASCII 아트"는
  아트 자산이 선행 조건이라, 아트를 새로 만드는 것은 콘텐츠 작업으로 분리한다. 현재는 장면
  레이어가 장면 텍스트를, HUD 레이어가 `STORY LAYER` + 화자 + 상태 + 키를 맡는다.
- **던전 PLAY LAYER의 ARMOR와 카드 핸드**: 크롤러에 **해당 상태가 없다**.
  `getPlayerStats()`는 `{hp, maxHp, alarm, level, turnCount}`만 준다 — armor도, trace도,
  덱/핸드도 없다. 시안의 TRACE는 크롤러의 `playerAlarm`(0–100)에 해당하므로 `ALM:`로
  표시한다(기존 라벨·`colorFor` 계약을 유지). 없는 수치를 지어내지 않는다.
- **가로 모드 전용 화면 연출**: 세로 전용으로만 구현했다. 가로는 기존 side 뷰 그대로다.

## 검증

- `tests/adr0367_portrait_layered_view.test.ts` (41): 뷰포트 감지(3조건) · 70/30 분할 ·
  portrait↔landscape 전환(`getLayout`/`watchLayout`/geometry) · 렌더 파이프라인 분기(HUD가
  장면 아래, side는 옆, 밴드 초과 줄 드롭) · 던전 카메라(맵 **모든 칸**에서 `@`가 프레임 안)
  · 로스터 스크롤(6핸들 × 32/40/44/56열, 선택 항목 항상 보임) · 스토리 2레이어 분리.
- `tests/adr0300_no_text_is_cut_off.test.ts` (+54): **레이어드 장면 크기(44×35, 56×42, 70×56)**
  를 기존 가드에 추가. 이 가드가 실제 버그를 하나 잡았다 —
  **전리품 화면이 35행에서 "ENTER: take nothing"을 잃었다**(오퍼 10줄일 때
  `healRow = rows/2 + 5 + 13`이 그리드 밖). `renderLootScreen`의 수직 앵커를
  `min(rows/2, rows - 8 - reserved)`로 당겨 블록과 푸터가 그리드 안에 남게 했다.
  40×60·80×50 배치는 불변.
- 기존 테스트 3개의 소스 배선 가드(`onboarding` · `matrix_affordance` · `run_intro`)가
  `this.layout.rows` → `this.layout.sceneRows`로 갱신됐다(의도된 변경).
- `canvas_geometry.test.ts`: 레이어드 뷰의 열 재분배를 명시적으로 고정(전체 열이 장면으로,
  `hudCols = 0`, side 뷰는 프리셋과 동일).
- **vitest 256 files / 4666 tests, 0 fail** (기준선 255 / 4581) · typecheck 0 ·
  lint 0 error(기존 warning 1) · build 통과.
- `scripts/check_doc_claims.py` · `check_no_novel_prose.py`는 **이 워크트리에서 기준선부터
  실패한다**(exit 1 / 2) — 형제 `Fiction/` 리포와 `Game/wet_run/` 부모 경로가 없다.
  변경 전 stash 상태에서 동일하게 실패함을 확인했다. 본 변경과 무관.

## 구현 상태 (2026-12-06)

**Status**: ✅ Implemented (뷰포트 감지 · 파이프라인 분기 · 레이어 분리 · 던전 수직 크롭 ·
roster 가로 스크롤) · 🟢 Deferred (캐릭터 ASCII 아트 · 던전 ARMOR/카드 핸드)

**Evidence**:
- `web/src/core/layout.ts` — `isLayeredViewport` · `layeredRows` · `LAYERED_MAX_WIDTH` ·
  `SCENE_LAYER_RATIO` · `Layout.view/sceneRows/hudRows` · `LayoutPreset`/`LayoutBase`
- `web/src/renderer/canvas_geometry.ts` — layered는 `hudCols = 0` + 70/30 행 분할
- `web/src/renderer/canvas.ts` — `drawLayeredHud`(이음매 + 밴드 행), `resizeGrid(…, view)`
- `web/src/renderer/dungeon.ts` — `cameraAxis` · `DungeonRenderOptions.follow` ·
  `renderDungeonUi`의 `PLAY LAYER`
- `web/src/renderer/jockey_select.ts` — `renderJockeyFocus` · `rosterStrip` · `jockeyRosterLines`
- `web/src/renderer/graphic_novel_screen.ts` — `graphicNovelLayerLines` ·
  `renderGraphicNovelScreen(…, { footer })`
- `web/src/renderer/pre_game_screen.ts` — `PreGameRenderOptions.layered`(던전 분기)
- `web/src/renderer/ending.ts` — `renderLootScreen` 수직 앵커(35행에서 푸터 유실 수정)
- `web/src/app/pre_game_render.ts` · `pre_game_input.ts` — `sceneRows` 배선 · jockey ←→ 입력
- `web/tests/adr0367_portrait_layered_view.test.ts` (신규)

**Notes**: `getLayoutVars`는 여전히 죽은 코드다(`touch.ts`가 자체 `LAYOUTS`를 쓴다) —
이번 슬라이스 범위 밖이라 손대지 않았다.

## 관련 결정

- ADR-0237 (Green Grid 패널 · 뷰포트 우선 geometry — side 뷰의 기준)
- ADR-0300 (잘림 가드 — 레이어드 크기로 확장되어 전리품 버그를 잡았다)
- ADR-0274 / ADR-0315 (자키 선택 · 로스터가 말해야 하는 것)
- ADR-0299 (전리품 좁은 패널 — 수직 앵커 변경의 대상)
- ADR-0195 (Implementation status 워크플로우)

## 변경 이력

- 2026-12-06: Accepted (디스패치 "세로 모드 레이어드 뷰"). 5개 구현 범위 완료,
  ASCII 아트·던전 ARMOR/카드 핸드는 보류.
