# 모바일 HUD 첫 줄 ↔ D-pad 겹침 수정 (2026-12-13)

> **요약**: portrait 터치에서 캔버스 하단 HUD 밴드의 첫 줄(`hud[0]`, 예 `DEFEAT`)이 좌하단 가상 D-pad 버튼
> **위에 그려지던** 기존 이슈를 고쳤다. 두 안을 시도해 **더 작고 안전한 (b) layered HUD 좌측 인셋**을 택했다.
> 게임 규칙·정산·장면 렌더 불변, landscape/데스크톱 **픽셀 동일**.

## 증상 · 원인
- **증상**: portrait(레이어드 뷰)에서 하단 HUD 밴드 첫 줄이 좌하단 D-pad 의 ← 버튼과 겹친다(모든 화면 공통, 디브리프만 아님).
- **원인**:
  - 레이아웃: `portrait || width ≤ 480` 이면 뷰가 `layered` 이고, `core/layout.ts` 의 `SCENE_LAYER_RATIO = 0.7` 로
    캔버스를 **상단 장면 70% + 하단 HUD 밴드 30%(전체 폭)** 로 나눈다.
  - `renderer/canvas.ts drawLayeredHud()` 는 밴드 첫 줄을 **밴드 좌상단 셀(x = 1 cell)** 에 그렸다.
  - `input/touch.ts LAYOUTS.portrait` 의 D-pad 는 **`position: fixed` 오버레이**(중앙 18vw/75vh, 버튼 14vw)라
    좌하단이 곧 밴드 좌상단과 같은 구역 → 겹침.
- **부수 발견**: `core/layout.ts getLayoutVars()` 의 `--gamepad-area-top/bottom` CSS 변수는 **어디에서도 소비되지
  않는 dead code** 다. D-pad 위치는 `touch.ts` 의 JS 상수로만 정해진다 → "그 변수를 올려라"는 (a)안은 **no-op**.

## 시도한 두 안
| 안 | 방법 | 결과 |
|---|---|---|
| **(a) D-pad 이동** | `touch.ts` portrait `dpadCenterY` 75→88 | 라벨은 비켰으나 D-pad 의 **up 버튼과 라벨 간격이 ~2vh(≈17px)뿐** → 뷰포트에 따라 재겹침 위험. 게다가 **모든 portrait 터치 컨트롤을 13vh 아래로 이동**(down 버튼이 화면 하단 근처, 전투 program row 와 충돌 위험) — 문제의 원인이 '텍스트를 어디에 그리는가'인데 **터치 인체공학 전체를 바꾼다**. |
| **(b) HUD 좌측 인셋** ✅ | `canvas.ts drawLayeredHud()` 가 **portrait 에서만** 밴드 텍스트를 `LAYERED_HUD_INSET(=0.34)` × grid 폭만큼 오른쪽에서 시작 | 라벨이 **D-pad(→버튼 우측 ≈33vw)와 AB 버튼(≈58vw) 사이** 빈 구역에 놓인다. **터치 컨트롤·장면·DOM 무변경**. |
- **장면 렌더 여부**: 두 안 모두 장면(상단 70%)을 가리거나 줄이지 **않았다**(금지 조건 미해당). (a)는 터치 버튼만 이동.
- **채택: (b)** — 텍스트 배치만 바꾸므로 **터치 타깃(44px)·조작 코드·장면이 전부 불변**. (a)는 인체공학적 파급이 크고 여유가 작다.

## 전 / 후 (portrait 터치)
[`overlap-before-after.png`](overlap-before-after.png) — 5행 합성(각 행 `before | after`):
**menu** · **crafting** · **board** · **encounter** · **debrief**(3단: `before | after(a) | after(b)`).
- `before`: 종전 — 밴드 첫 줄이 좌하단 ← 버튼에 가림.
- `after(a)`: D-pad 를 13vh 아래로 이동 — 라벨은 비키나 터치 컨트롤 전체를 옮기고 여유가 작다.
- `after(b)` ✅: 채택 — 밴드 텍스트를 D-pad 우측 빈 구역으로 인셋(터치 컨트롤 불변).

## landscape / 데스크톱 불변 (증거)
- (b)는 `drawLayeredHud`(=레이어드 뷰, portrait 또는 폭 ≤480)에서만, 그리고 `orientation === "portrait"` 일 때만 적용된다.
  데스크톱/landscape 는 **side 뷰**(`drawHud`, 우측 레일)라 이 코드를 타지 않는다.
- **픽셀 동일**: 데스크톱 스크린샷 before vs after-b 가 **3/3 byte-identical**
  (`desktop-chromium-{menu,board,encounter}.png` — `cmp` 로 확인).
- **단위 테스트 고정**: `tests/adr0367_portrait_layered_view.test.ts` 가 side 뷰의 HUD x(우측 레일 첫 칸)와,
  layered landscape 의 HUD x(인셋 없음 = 1칸)를 고정한다.
- **터치 타깃**: `input/touch.ts` 는 전혀 건드리지 않았다 → `MIN_TOUCH_TARGET_PX`(44px) 유지. `e2e/touch_input.spec.ts` 불변 통과.

## 영향 화면
레이어드 뷰 + 터치에서 **HUD 를 그리는 모든 화면**(menu / mission_select / briefing / prep / crafting / equipment /
defeat_debrief / encounter / 보드 / 전투 / 인터미션 등). 이번 수정으로 그 화면들의 밴드 첫 줄이 D-pad 를 피한다.

## 한계 (정직하게)
- **좁은 폭**(예: 40칸 이하)에서 밴드 텍스트가 길면 AB 버튼 쪽으로 더 갈 수 있다. 다만 밴드 첫 줄은 대부분 짧은
  라벨이라 실제 portrait(56칸)에서는 D-pad·AB 사이에 들어간다.
- 인셋 값(`0.34`)은 `touch.ts` 의 portrait D-pad 기하(중앙 18vw·크기 14vw·오프셋 7vw → 우측 ≈32vw)에서 왔다.
  D-pad 기하가 바뀌면 함께 조정해야 한다(주석으로 연결 표시).
- 캡처 스펙 `e2e/hud_overlap_shots.spec.ts` 는 `HUD_SHOTS=1` 일 때만 실행(일반 스위트 무영향).
