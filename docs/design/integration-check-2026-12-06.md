# 화면 통합 점검 — 병합된 5개 화면 (2026-12-06)

**성격**: 읽기 전용 점검. 코드/규칙/밸런스 **수정 없음**, 보고서 1개 + 스크린샷.
**대상**: `Game/wet_run` `7cf58c7f` (ADR-0366/0367/0368/0369/0370 머지 완료, push 전).
**방법**: 코드로 렌더 경로 표 작성 → `npm run build` + `vite preview --port 5196` → Playwright 두 프로젝트
(`desktop-chromium` 1280×720, `mobile-portrait-chromium` 393×851)로 실제 키 입력 구동 + 캔버스 스크린샷.
임시 스펙은 `/tmp`·`web/e2e/` 에만 두고 **커밋하지 않음**.

---

## (a) 렌더 경로 표 — 어느 파일이 어느 조건에서 그리는가

ADR-0367 이후 **모든 화면 렌더러는 `layout.sceneRows`를 받는다** (side 뷰에선 `sceneRows === rows`).
portrait(393×851)은 `view="layered"` → `cols=56`, `rows=60`, `sceneRows=42`, `hudRows=18`,
`hudCols=0`. 이 값은 라이브 앱의 `wetrun.layout`에서 확인했다(아래 §b 증거).

| 화면 | 렌더러 | 호출 지점 | portrait에서 받는 행 | 판정 |
|---|---|---|---|---|
| 메뉴(타이틀) | `renderMainMenu` | `renderer/pre_game_screen.ts` | `sceneRows` 42 | ✅ |
| 콜드오프닝 | `renderColdOpen` | `pre_game_screen.ts` | `sceneRows` | ✅ |
| **허브(스프롤 맵)** | `renderSprawlMap` | `pre_game_screen.ts:164` | `cols=56, rows=sceneRows=42` | ⚠ **아래 F2·F3** |
| between_contract | `renderBetweenContract` | `pre_game_screen.ts:116` | `sceneRows` | ✅ |
| 미션 선택 | `renderMissionList` | `pre_game_screen.ts:126` | `sceneRows` | ✅ |
| 자키 선택 | `renderJockeyFocus`+`jockeyRosterLines` (layered) | `app/pre_game_render.ts:206-217` | `sceneRows` | ✅ |
| 브리핑/프렙 | `main.ts` (drawBriefing/drawPrep 경로) | `main.ts:718-733` | `sceneRows` | ✅ |
| **인터미션** | `renderMissionIntermission` | `main.ts:767-778` | **`rows` 60 (❌)** | ⚠ **F1** |
| 던전 | `renderDungeonMap`+`renderDungeonUi` (`follow=layered`) | `pre_game_screen.ts:206-225` | `sceneRows` | ✅ |
| 런 인트로/비트 카드 | `renderRunIntro`/`renderBeatCard` | `main.ts:708-737` | `sceneRows` | ✅ (입력 소유) |
| 런 화면(matrix/loot/ending) | `renderRunScreen` | `main.ts:811-833` | `sceneRows` | ✅ |
| 그래픽 노블 | `renderGraphicNovelScreen` | `main.ts:511` | `sceneRows` | ✅ |

**핵심**: 인터미션만 `layout.rows`를 받는다. 나머지는 전부 `sceneRows`. 스프롤 맵은 `sceneRows`를 받지만,
그 안에서 **orientation을 `cols > rows`로 다시 계산**한다 — 그 결과 portrait에서도 landscape로 판정된다.

---

## (b) 점검 결과 표 (화면 × 뷰포트)

| 화면 | desktop 1280×720 (side) | mobile 393×851 (layered) |
|---|---|---|
| 허브(스프롤 맵) | ✅ 정상 (연결선 대각, 4구역+잠긴 █) | ❌ **F2**(landscape 스타일) + **F3**(MAAS 라벨 덮임) |
| 인터미션 | ✅ 정상 (side) | ❌ **F1**(패널이 장면 레이어 초과) |
| 던전 진입 | ✅ side 뷰 정상 | ✅ `PLAY LAYER`+`DEF/HAND` 정상 |
| 자키 선택 | ✅ | ✅ roster 세로 스크롤 정상 |
| 화면 전환(회전) | ✅ (전환 후 side) | ✅ layered→side 재레이아웃, 무오류 (부록) |

증거 (스크린샷, `docs/design/integration-check-2026-12-06/`):
`sprawl_map_mobile-portrait-chromium.png` · `intermission_mobile-portrait-chromium.png` ·
`dungeon_mobile-portrait-chromium.png` · `sprawl_map_desktop-chromium.png` ·
`dungeon_desktop-chromium.png` · `jockey_mobile-portrait-chromium.png` ·
`intermission_desktop-chromium.png` · `jockey_desktop-chromium.png`

라이브 레이아웃(두 프로젝트에서 `wetrun.layout` 덤프):
- desktop: `{"cols":100,"rows":60,"sceneRows":60,"hudRows":0,"view":"side"}`
- mobile: `{"cols":56,"rows":60,"sceneRows":42,"hudRows":18,"view":"layered","breakpoint":"small"}`

---

## (c) 발견된 문제

### F1 — 인터미션이 세로 레이어드 뷰에서 장면 레이어를 넘는다 (중간)
- **재현**: 393×851 → 런 시작 → 계약 다리 사이 진입(advance) → 인터미션. 1280×720과 비교.
- **원인**: `web/src/main.ts:777` 이 `this.layout.sceneRows`(42) 대신 `this.layout.rows`(60)를 넘긴다.
  다른 모든 화면은 `sceneRows`를 넘긴다.
- **증거**:
  - 결정적 프로브(임시, 미커밋): `renderMissionIntermission(view, 56, 60)` → 푸터 `[ENTER] pick`가
    **row 57**. 장면 레이어는 42행 → 57 ≥ 42 이므로 **HUD 밴드 영역에 그려진다**.
    `(56, 42)`로 부르면 푸터가 row 39(장면 안).
  - `intermission_mobile-portrait-chromium.png`: 패널 테두리가 캔버스 전체 높이를 채우고,
    HUD 밴드의 `INTERMISSION` 라벨이 패널 위에 겹쳐 그려지며, 패널 자체 푸터가 HUD 밴드
    아래(y≈1520px)에 위치한다.
- **심각도**: 중간 — 내용이 잘리진 않으나 레이아웃이 깨지고 HUD 라벨과 충돌한다.
  세로 화면(주 사용)에서만 발생.

### F2 — 스프롤 맵이 세로에서 landscape 경로로 그려진다 (중간) — **가설 확인**
- **재현**: 393×851 → 메뉴 → SPRAWL MAP.
- **원인**: `web/src/renderer/pre_game_screen.ts:171` 이
  `orientation: cols > rows ? "landscape" : "portrait"` 로 **장면 치수**에서 방향을 도출한다.
  레이어드 세로에서 `cols=56 > sceneRows=42` → **"landscape"**. 스프롤 맵 자체의 세로 대응
  (구역 세로 스택 / 수직 연결선)이 **발동하지 않는다**.
- **증거**:
  - 결정적 프로브: `56×42` → 수직 연결선(`│`) **0개**, 대각(`·`) **94개** (= landscape 경로).
    같은 데이터로 `40×80`(= 프리셋 portrait) → 수직 **18개**, 대각 0.
  - `sprawl_map_mobile-portrait-chromium.png`: 연결선이 **가로/대각 점선**이고, 세로 스택이 아니다.
- **심각도**: 중간 — ADR-0368이 만든 세로 대응이 실제 세로 화면에서는 죽어 있다.

### F3 — 스프롤 맵 하단 패널이 아래쪽 구역을 덮는다 (중간)
- **재현**: 위와 동일 (393×851 SPRAWL MAP).
- **원인**: 상세 패널이 `panelY = rows - panelHeight - 1 = 42-9 = 33`행부터 그려지는데,
  MAAS BIOZONE은 `y=32`(라벨 `y=33`)에 있어 **패널 배경이 라벨을 덮는다**.
- **증거**(결정적 프로브): `MAAS BIOZONE` 라벨이 `56×42`에서 **없음**, `100×60`·`40×80`에서 **있음**.
  `sprawl_map_mobile-portrait-chromium.png`에서도 MAAS BIOZONE이 보이지 않는다.
- **부수(F3b, 낮음)**: FREESIDE는 잠김 구역이라 라벨을 안 그리지만(정상), 노드가 `x=70`이라
  56열 격자 밖으로 **클립**되어 잠김 표시(█)조차 안 그려진다. `setText`의 범위 밖 드롭 경로다.
- **심각도**: 중간 — 세로 화면 스프롤 맵에서 5구역 중 2구역(MAAS, FREESIDE)이 보이지 않는다.

### 비-문제 (오해 주의)
- **던전 세로 레이어**: `LIVE MAP` + `PLAY LAYER`(HP/ALM/LVL/TRN/**DEF·HAND**) 정상. ADR-0367/0370 OK.
- **데스크톱 던전 HUD에 DEF/HAND 없음**: ADR-0370이 "레이어드 분기에서만 한 줄 더 그린다"로
  **의도한** 동작(ADR-0370 Option 3). 버그 아님.
- **런 인트로(ADR-0272)**: 런 시작 직후 키 입력 전까지 화면을 소유한다("PRESS ANY KEY").
  코드상 정상이나, e2e 드라이버는 이를 닫아야 한다(`enterForRunPhase`가 그 일을 한다 —
  `e2e/menu-nav.ts:190`). 이걸 놓치면 이후 캡처가 인트로에 멈춘 것처럼 보인다(이번 점검에서 실제로 겪음).
- **잠김 구역(FREESIDE)의 라벨 부재**: 잠김은 `█`만 그리므로 라벨이 없는 게 정상.

---

## (d) 가설 판정

> 가설: "스프롤 맵의 세로 대응(ADR-0368)과 ADR-0367의 세로 레이어가 서로 다른 경로로 구현돼
> 겹치거나 어긋난다."

**판정: 맞다 (확인됨).** 두 경로는 **충돌이 아니라 단절**이다 — 스프롤 맵은 자체 세로 대응을
가지고 있으나, ADR-0367이 도입한 **레이어드 장면 치수**를 방향 판정의 입력으로 삼으면서
(`pre_game_screen.ts:171`) 세로에서 landscape로 오판한다. 그 결과:
(1) 세로 연결선 대신 대각선, (2) sceneRows가 42로 짧아져 하단 패널이 구역을 덮음,
(3) 좁아진 열(56)에서 `x=70` 구역이 클립.

그리고 이와 별개로, **인터미션(ADR-0366)은 ADR-0367의 `sceneRows` 규약을 따르지 않은 화면**이다
(F1). 즉 "세로 처리의 단일 지점"이라는 ADR-0367의 설계 규칙에서 두 화면(허브·인터미션)이 빠져 있다.

---

## (e) 테스트 공백

1. **렌더 레벨 단언이 없다.** 이 화면들의 e2e(`mission_intermission.spec.ts` 등)는
   `getScreen()`/상태만 확인하고 **캔버스 내용(그리드)은 보지 않는다**. F1·F2·F3이 스위트를
   통과한 이유다. 특히 인터미션은 두 뷰포트에서 모두 실행되지만(프로젝트 2개) 세로에서 깨지는지
   단언이 없다.
2. **잘림 가드(`tests/adr0300_no_text_is_cut_off.test.ts`)가 이 화면들을 빠뜨린다.**
   레이어드 크기(44×35·56×42·70×56)를 도는 가드 대상은 메뉴·미션 선택·프렙·브리핑·런 인트로·
   비트 카드·엔딩·스토리 씬·자키·전투 핸드다. **허브·인터미션·between_contract·던전은 없다.**
   (스프롤에서 `56×42`를 이 가드에 넣었다면 F3/F3b의 클립이 잡혔을 것이다.)
3. **스프롤 단위 테스트가 레이어드 세로를 안 돈다.** `tests/sprawl_map.test.ts`의 세로 케이스는
   `40×80`(프리셋 portrait)뿐이고, FREESIDE 검사는 `cols=100`이다. **`56×42`(레이어드) 미검증** →
   F2(orientation)와 F3(패널 겹침)를 못 잡는다.
4. **뷰포트별 프로젝트 매핑**: `playwright.config.ts`는 desktop(1280×720) + mobile(393×851) 두
   프로젝트로 **모든 스펙을 양쪽에서** 돈다(스펙 내 `test.use({viewport})` 오버라이드 없음).
   즉 커버리지 자체는 대칭이다.
5. **skip 6개**: `smoke.spec.ts`(배포 전용, 로컬/프리뷰에서는 skip) 1 · `soak_playthrough.spec.ts`
   (`SOAK=1` 전용) 1 · `touch_input.spec.ts`(desktop에서 `isDesktop` → skip, 4개) 4. 모바일
   프로젝트에서는 touch 4개가 **실행**된다.
6. **회전(portrait↔landscape) 전환 도중 상태**: 어떤 스펙도 리사이즈/회전 중 화면을 검증하지
   않는다. 수동 회전(390×844↔1280×800)은 이번 점검에서 확인했다(부록) — 자동 스펙 공백은 여전하다.
7. **인터미션 푸터 행을 `sceneRows`에 묶는 단언이 없다** — F1은 순수하게 이것 하나다.

---

## 확인하지 못한 것 (정직하게)

- **뷰포트 회전 도중 상태 유지**: 수동 회전(390×844→1280×800→390×844)에서 스프롤·던전 모두
  `layered`↔`side`로 재레이아웃되고 콘솔/페이지 오류가 없었다(부록). 자동 스펙은 여전히 없다.
- **between_contract의 실제 스크린샷**: 코드상 `sceneRows`를 받아 정상일 것으로 보이나
  별도 캡처는 하지 않았다(시간 제약).
- **캔버스 캡처 방법의 한계**: 그래픽노블/런 인트로를 건너뛰는 정확한 키 시퀀스를 처음에 놓쳐
  캡처가 런 인트로에 고정되는 현상을 겪었다(§c "비-문제" 참조). 최종 캡처는 기존 헬퍼
  (`openMissionSelect`+`launchRun`)로 인트로를 닫은 뒤 찍은 것이며, md5가 모두 달라 서로 다른
  프레임임을 확인했다.
- **F3b(FREESIDE 클립)의 시각 확인**: 코드(`setText` 범위 밖 드롭)로 도출했고, 스크린샷에서
  잠김 노이즈가 안 보이는 것으로 확인했으나, 클립 기록(`recordClippedText`)을 직접 떠서
  단언하지는 않았다.

## 참고 파일
- `web/src/main.ts:777` (F1) · `web/src/renderer/pre_game_screen.ts:171` (F2)
- `web/src/renderer/sprawl_map.ts:342` (F3 패널 start) · `:212` (F3b 구역 x)
- `web/src/core/layout.ts` (ADR-0367 sceneRows) · `web/src/renderer/between_contract.ts` (intermission)
- `web/tests/adr0300_no_text_is_cut_off.test.ts:43` (레이어드 크기 목록) · `web/tests/sprawl_map.test.ts:99`

---

## 부록 — 수동 회전 점검 (390×844 ↔ 1280×800, 2026-12-06)

§e-6 / "확인하지 못한 것"의 회전 공백을 닫는 수동 점검. e2e 프로젝트(1280×720 · 393×851)와
별도로, 요구된 두 뷰포트 **390×844**(폰 세로)와 **1280×800**(데스크톱 가로)에서 `window.wetrun`
디버그 훅으로 화면을 구동하고 `wetrun.layout`을 덤프했다.

| 단계 | `cols` | `rows` | `sceneRows` | `hudRows` | `view` | `orientation` |
|---|---|---|---|---|---|---|
| 스프롤, 390×844 | 56 | 60 | 42 | 18 | `layered` | `portrait` |
| → 리사이즈 1280×800 | 100 | 60 | 60 | 0 | `side` | `landscape` |
| 던전, 1280×800 | 100 | 60 | 60 | 0 | `side` | `landscape` |
| → 390×844 복귀 | 56 | 60 | 42 | 18 | `layered` | `portrait` |

- 스프롤·던전 모두 `layered`↔`side`로 재레이아웃되며 **콘솔/페이지 오류 0**.
- 폰 던전 HUD(레이어드) 실측:
  `["PLAY LAYER","HP: 100/100","ALM: 0%","LVL: 00  TRN: 0000","DEF: 0  HAND: 5","> DN","←↑↓→: move | ENTER: confirm | ESC: back"]`
  — ADR-0370의 `DEF`/`HAND` 한 줄이 실제로 그려진다.
- 게이트 미충족(계약 2, 팩션 최고점 0): ENTER 두 번 후 화면은 `prep`, `prep` — 인터미션이
  뜨지 않는다(ADR-0369).
- 회전 자체는 안전하다. 다만 회전 **직후 상태 보존/입력 연속성**을 단언하는 자동 스펙은 없다(§e-6).

---

## 부록 — 수정 반영 (F1~F3) + D-pad 오버레이 판정 (2026-12-06, 브랜치 `wetrun/portrait-fixes`)

이 보고서의 F1~F3을 최소 수정했다. 게임 밸런스/규칙은 불변(골든 그대로).

| # | 수정 | 파일 |
|---|---|---|
| F1 | 인터미션이 `layout.sceneRows`를 받도록(다른 화면과 동일) | `web/src/main.ts` (`renderMissionIntermission` 호출) |
| F2 | 스프롤 맵 방향을 **뷰포트**에서 받도록(`cols>rows` 폐기) | `web/src/renderer/pre_game_screen.ts`(`PreGameRenderOptions.orientation`) · `web/src/app/pre_game_render.ts` |
| F3 | 저작 좌표를 실제 그리드에 맞게 클램프(넓은 화면 불변) | `web/src/renderer/sprawl_map.ts`(`placeDistricts`) |

- **회귀 테스트**: `web/tests/portrait_integration_fixes.test.ts`(9) — 보고서의 결정적 프로브를 단위 테스트로:
  인터미션 푸터가 42행 안, 좌/우에 따른 수직(`│`)·대각(`·`) 연결선, F2 컨트롤러 배선(`orientation:
  host.layout.orientation`), F1 컨트롤러 배선(`this.layout.sceneRows`), `placeDistricts` 클램프·데스크톱 불변,
  MAAS BIOZONE 라벨·FREESIDE `█` 표시.
- **(e) 테스트 공백 보강**: `web/tests/adr0300_no_text_is_cut_off.test.ts`의 레이어드 잘림 가드에
  **허브(스프롤 맵)** 와 **인터미션**을 추가(44×35·56×42·70×56). 이 두 화면이 빠져 있어 F1~F3이
  스위트를 통과했다.

### D-pad 오버레이 겹침 — 판정: **의도된 오버레이(수정 안 함)**
- `#wetrun-gamepad-root`(`web/index.html` CSS + `web/src/input/touch.ts:242`)는
  `position: fixed; inset: 0; pointer-events: none; z-index: 5`, 버튼만 `pointer-events: auto`.
- `main.ts:443`이 `isTouchDevice()`일 때만 마운트한다 → **터치 전용 온스크린 컨트롤**이지 렌더 결함이 아니다.
- 다만 D-pad가 캔버스 **좌하단**을 덮으므로, 터치 세로에서 스프롤 맵 하단 패널의 좌측 텍스트와
  시각적으로 겹친다. 이는 "컨트롤 vs 정보"의 설계 긴장이며, 이번 범위(게임 코드 수정 금지)에서는
  **수정하지 않고 보고만** 한다.
