# 패배 디브리프 화면 (C2 최소판) — 2026-12-11 · 다듬기 2026-12-12

> **상태: 구현 완료(인게임 연결 + 다듬기 포함).** 화면 + 순수 빌더 + i18n + 테스트 + 인게임 연결 + e2e +
> **브라우저 PNG 스크린샷**. 2026-12-12: 재료를 **표시 이름**으로, 긴 목록은 **총 개수(` +N`)** 를 보존.
> 게임 규칙·정산·밸런스 변경 없음(Pillar 3: 죽음은 런을 끝내고, 재료 이월은 현행 그대로).

## 화면 (실제 e2e 스크린샷)

죽은 런의 **사실**을 한 화면에: 무엇을 잃었나(RESET) / 무엇이 남았나(KEPT) / 지금 만들 수 있는 것 / 다음 세 행동 /
한 줄 정직한 기대치. **새 보상·부활·완화 없음**, ESC/confirm 으로 탈출(ADR-0263).

- **PNG** (브라우저 캡처, 실제 e2e):
  - **빈 상태** (갓 시작한 런을 JACK OUT): [`debrief-desktop-chromium-en.png`](debrief-desktop-chromium-en.png) ·
    [`-ko`](debrief-desktop-chromium-ko.png) · [`mobile-en`](debrief-mobile-portrait-chromium-en.png) ·
    [`-ko`](debrief-mobile-portrait-chromium-ko.png).
  - **채워진 상태** (재료·회수 장비·제작 칸이 참): [`debrief-filled-desktop-chromium-en.png`](debrief-filled-desktop-chromium-en.png) ·
    [`-ko`](debrief-filled-desktop-chromium-ko.png) · [`mobile-en`](debrief-filled-mobile-portrait-chromium-en.png) ·
    [`-ko`](debrief-filled-mobile-portrait-chromium-ko.png) *(80×50=desktop 1280×720, 40×60=mobile 393×851)*.
  - **긴 KEPT 목록** (모바일 좁은 패널에서 `+N` 총 개수): [`debrief-filled-long-mobile-portrait-chromium-en.png`](debrief-filled-long-mobile-portrait-chromium-en.png).
  - 텍스트 격자 캡처도 유지: [`debrief-{80x50,40x60}-{en,ko}.txt`](.).

### 빈 vs 채워진 (KEPT / 제작 칸)
| | 빈 상태 (fresh JACK OUT) | 채워진 상태 (재료·장비 이월) |
|---|---|---|
| KEPT 재료 | `—` (없음) | `ICE Shard 12 · Loose Data 3` (제작 화면과 같은 표시 이름) |
| 회수 장비 | `—` (없음) | `Chrome Surgical Gloves · Militech Eagle Eye` (id→이름 해석) |
| 제작 가능 | `아직 제작 가능한 것 없음` | `2 · T1` (실제 `recipes.json` 대조) |

채워진 상태는 e2e 에서 런 상태에 재료·회수 장비·크레딧을 주입(`injectKept`)하고 JACK OUT 해 얻은 **실제 화면**이다.
포맷·레이아웃을 확인하는 용도이며 게임 규칙을 바꾸지 않는다.

## 표시 규칙 (2026-12-12 다듬기)

1. **재료는 표시 이름으로** (내부 id 아님): `materials.json`의 `name`(예: `ice_shard` → `ICE Shard`)을 쓴다. 이것은
   **제작 화면이 읽는 것과 같은 소스**(`MaterialDef.name`)라 두 화면이 같은 이름을 쓴다. (제작 화면의 인벤토리 목록
   자체는 아직 id 를 쓰지만, 재료의 *이름* 은 legend·시장에서 `MaterialDef.name` 으로 노출된다 — 디브리프는 그 이름을 쓴다.)
   이름 해석 실패 시 id 로 폴백. **KO 재료 이름 번역 경로는 없다**(`materials.json`에 `name_ko` 0건) → **영어 이름 유지**.
2. **긴 목록은 총 개수를 잃지 않는다**: `fitList()` 가 한 줄에 다 안 들어가면 **뒤 항목을 숨기고 ` +N`** 을 붙인다
   (예: `Chrome Surgical Gloves +5`). 재료·장비 동일. **총 개수는 항상 표시**되므로 정보가 조용히 사라지지 않는다.
   - **줄바꿈 대신 `+N` 을 고른 이유**: 둘 다 정보를 보존하지만 `+N` 은 **항상 1줄**이라 세로 공간을 덜 쓴다
     (모바일 40×60 에서 KEPT 아래 제작·행동 안내 행이 밀리지 않음). 잘려도 개수는 보이고, 이름이 정말 필요하면
     전체 목록은 제작/장비 화면에서 본다.
   - 단일 항목이 너무 길면 그 항목만 `…` 로 자른다(개수 1은 자명).

### 전 / 후

**전 (as-is)** — 죽음 뒤 기존 종말 화면(`FLATLINE`/`SACRIFICE`)만 보고 **조용히 타이틀**로. 잃은 것/남은 것/
다음 행동 안내 없음.

**후 (C2 최소판)** — 40×60 KO (예시; JACK OUT·채워진 상태):
```
                   패배
          패배 — 잭아웃 · watchdog
   RESET — 런과 함께 사라짐
     덱 5 · 크레딧 420
   KEPT — 다음 런을 위해 보관
     재료  ICE Shard 12 · Loose Data 3
     회수 장비  Chrome Surgical Gloves · Militech Eagle Eye
   지금 제작 가능
     2 · T1
   [1] 제작
   [2] 재장비
   [3] 재도전
   ESC: 타이틀
   고등급은 여러 런에 걸쳐 무너진다.
```
- **부제는 종료 원인별**: flatline(HP0) → `LOST — flatline` / `패배 — 플랫라인`; JACK OUT/포기 →
  `LOST — jacked out` / `패배 — 잭아웃`; 원인 불명이면 중립 `LOST` / `패배`. (`runFailed`→flatline,
  `runAbandoned`→jackout 를 호출부에서 넘긴다.)
- **LOST**: 런 진행(덱 크기·크레딧) — 실제 정산값. **KEPT**: 런이 번 재료(시드 차감, `settleRun` 과 같은 수학) + 회수 장비. **제작 가능 수·최고 tier**: 실제 `recipes.json`.

## 구현
- `src/core/state/defeat_debrief.ts` — `buildDefeatDebrief(run, seed, recipes, gearNames, cause, materialNames)` (순수).
  `kept.materials` 는 `{id, name, qty}[]` (name = 제작 화면과 같은 `materials.json` 이름).
- `src/renderer/defeat_debrief.ts` — `renderDefeatDebrief(summary, cols, rows, language)` — 텍스트 격자, EN/KO.
  `fitList()` 가 긴 목록의 총 개수(` +N`)를 보존한다.
- `core/i18n.ts` — `debrief.*` EN/KO 16키(추가 전용, 초안).
- **인게임 연결**: `ScreenKind` `"defeat_debrief"` + `SCREENS_WITH_INPUT`; `game_input.ts` 의 `runFailed`
  (HP0 flatline) 와 `runAbandoned` (JACK OUT/장벽 포기)에서 **state null 전에** 요약 캡처 → 화면 전환;
  `pre_game_render.ts` 가 `renderDefeatDebrief` 로 렌더; `pre_game_input.ts` 입력(confirm/ESC→타이틀,
  `1`→crafting, `2`→equipment, `3`→타이틀). `main.ts`/`run_lifecycle.ts` 에 `defeatDebrief` 필드.
- `e2e/defeat_debrief.spec.ts` — **HP0 flatline**(전투에서 결정적 사망)과 **JACK OUT** 모두 화면이 뜨고
  원인별 부제를 단언; 키만으로 craft/equipment/타이틀로 이동, ESC 탈출, 빈/채워진 EN/KO 스크린샷.

## 검증
- **디브리프 e2e 9/9**(desktop+mobile, 긴 목록 1건은 desktop skip): ① HP0 flatline → 디브리프(`cause=flatline`) → ESC→menu,
  ② JACK OUT → 디브리프(`cause=jackout`) → `1`→crafting→ESC→menu, `2`→equipment→ESC→menu,
  ③④ 빈/채워진 EN/KO 스크린샷, ⑤ 긴 KEPT 목록(모바일) 스크린샷. **전체 e2e 스위트 131 passed · 7 skipped · 0 failed**
  (로컬 프리뷰 5197, 정리 완료).
- **골든 불변**: 런 레벨 골든 `playrun.golden.json` 무변화(헤드리스 리듀서 경로 — `runFailed` 는 호스트/UI 계층),
  `balance:check`/`gear:check` 유지.
- 단위 테스트 `tests/defeat_debrief.test.ts`(빌더 값 + **재료 이름 = 제작 화면과 동일** + 이름 폴백 + 원인별 부제 +
  80×50/40×60·EN/KO 렌더 + **긴 목록 `+N` 총 개수, 무손실**).
- typecheck 0 · lint 0 error · format clean · npm test · doc_claims 0 drift.

## Pillar 3 (죽음의 무게)
- 화면은 **사실 표시만**; `settleRun`(KEPT)과 **save-retire(ADR-0264 death-retires-run) 로직을 바꾸지 않았다**.
- 디브리프의 출구는 **기존 타이틀/제작/장비 화면**뿐 — **부활/재개 affordance 없음**(e2e 로 ESC→타이틀 확인).
- 죽음 후 CONTINUE 부활 경로가 생기지 않음: 변경은 **요약 캡처 + 화면 전환**만 추가했고 retire 로직은 그대로
  (기존 `continue.spec.ts`·`run_end_save.spec.ts` 가 이를 커버).

## 오너 검토 필요 (초안 문구)
`debrief.*` EN/KO 16키: ① `DEFEAT`/`패배` 제목 톤(기존 `FLATLINE` 관계) ② `LOST — flatline`(SACRIFICE 엔딩 정합)
③ `KEPT — banked for the next run`/`다음 런을 위해 보관` ④ 기대치 한 줄 — Gibson 톤·glossary 대조는 오너.
- **KO 재료 이름**: `materials.json` 에 `name_ko` 가 없다 → 디브리프는 재료를 **영어 이름**으로 표시한다(`ICE Shard`).
  제작 화면도 같다. KO 재료명을 원하면 **materials.json 에 번역을 추가**해야 한다(새 i18n 키를 임의로 만들지 않음).
- ` +N` 표기(긴 목록 총 개수) 문구/기호 확인 — 숫자라 언어중립으로 두었다.

## 확인하지 못한 것
- **긴 목록의 개별 이름**: 넘치면 뒤 항목은 숨기고 ` +N` 만 보인다(총 개수는 보존, 개별 이름은 제작/장비 화면에서 확인).
  정보 손실은 없으나 "이름 전부 보기"는 아니다 — 오너가 원하면 wrap 으로 전환 가능(세로 공간 소모 증가).
- Pillar 3 "죽음이 가벼워 보이지 않는지"의 **플레이어 체감**은 미측정.
- **KO 재료 이름 번역 부재**(위) — 영어 유지.

## 알려진 기존 이슈 — 모바일 HUD 라벨과 D-pad 겹침 (조사만, 고치지 않음)
디브리프뿐 아니라 **모든 화면**에서 보인다. 디브리프 고유가 아니다.
- **증상**: 모바일(portrait)에서 캔버스 하단 HUD 밴드의 첫 줄(`hud[0]`, 디브리프는 `DEFEAT`)이 좌하단 **D-pad 의
  왼쪽 화살표 버튼 위에 겹쳐** 보인다. 증거: [`debrief-filled-long-mobile-portrait-chromium-en.png`](debrief-filled-long-mobile-portrait-chromium-en.png)
  (좌하단), 데스크톱은 겹치지 않는다([`debrief-filled-desktop-chromium-en.png`](debrief-filled-desktop-chromium-en.png) — 상단 우측).
- **원인**: 뷰가 `layered`(`portrait || width ≤ 480`)일 때 `core/layout.ts` 의 `SCENE_LAYER_RATIO = 0.7` 로 캔버스를
  장면(상단 70%) + **HUD 밴드(하단 30%, 전체 폭)** 로 나눈다. HUD 줄은 `renderer/canvas.ts drawLayeredHud()` 가
  밴드 첫 행 좌측 셀부터 그린다. 한편 터치 D-pad 는 `input/touch.ts` 의 **`position: fixed` HTML 오버레이**(portrait:
  중앙 18vw/75vh, 버튼 14vw)이며 `core/layout.ts getLayoutVars()` 의 `--gamepad-area-top: 60vh` 영역에 놓인다
  → 하단 좌측 HUD 밴드와 D-pad 영역이 **같은 화면 구역**을 차지한다.
- **영향 화면**: layered 뷰 + 터치 기기에서 **`hud` 를 그리는 모든 화면** — menu/mission_select/briefing/prep/crafting/
  equipment/defeat_debrief/encounter/보드/전투 등(전부 `hud[0]` 라벨을 가짐). 디브리프만의 문제가 아니다.
- **가장 작은 수정안(미적용)**: `core/layout.ts` `getLayoutVars` 에서 `--gamepad-area-top` 을 HUD 밴드 아래로
  올리거나(예: 60→70vh), `renderer/canvas.ts` 의 layered HUD 첫 줄을 좌측 인셋(≈D-pad 폭)만큼 들여쓰기.
  - **위험**: 두 안 모두 **모든 portrait 터치 화면**의 HUD/게임패드 위치를 바꾼다 — `e2e/touch_input.spec.ts`(버튼
    가시성·조작)와 `e2e/layout.spec.ts`, `MIN_TOUCH_TARGET_PX`(44px) 최소 터치 영역에 영향. 별도 슬라이스에서
    스크린샷 대조와 함께 다루는 것이 안전하다. **이번 작업에서는 조사만** 하고 고치지 않았다(지시 준수).

## 회수 장비 표시
`droppedEquipment` 는 id 문자열이지만, 호출부에서 `DEFAULT_REGISTRY.get(id)?.name ?? id` 로 **이름을 해석**해
표시한다(예: `Chrome Surgical Gloves`). 해석 실패 시 id 로 폴백.
