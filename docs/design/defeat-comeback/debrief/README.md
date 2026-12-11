# 패배 디브리프 화면 (C2 최소판) — 2026-12-11

> **상태: 구현 완료(인게임 연결 포함).** 화면 + 순수 빌더 + i18n + 테스트 + **인게임 연결** + **e2e** +
> **브라우저 PNG 스크린샷**. 게임 규칙·정산·밸런스 변경 없음(Pillar 3: 죽음은 런을 끝내고, 재료 이월은 현행 그대로).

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
  - 텍스트 격자 캡처도 유지: [`debrief-{80x50,40x60}-{en,ko}.txt`](.).

### 빈 vs 채워진 (KEPT / 제작 칸)
| | 빈 상태 (fresh JACK OUT) | 채워진 상태 (재료·장비 이월) |
|---|---|---|
| KEPT 재료 | `—` (없음) | `ice_shard 12 · data_fragment 3` |
| 회수 장비 | `—` (없음) | `Chrome Surgical Gloves · Militech Eagle Eye` (id→이름 해석) |
| 제작 가능 | `아직 제작 가능한 것 없음` | `2 · T1` (실제 `recipes.json` 대조) |

채워진 상태는 e2e 에서 런 상태에 재료·회수 장비·크레딧을 주입(`injectFilled`)하고 JACK OUT 해 얻은 **실제 화면**이다.
포맷·레이아웃을 확인하는 용도이며 게임 규칙을 바꾸지 않는다.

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
     재료  ice_shard 12 · data_fragment 3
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

## 구현 (이 커밋)
- `src/core/state/defeat_debrief.ts` — `buildDefeatDebrief(run, seed, recipes, gearNames, cause)` (순수).
- `src/renderer/defeat_debrief.ts` — `renderDefeatDebrief(summary, cols, rows, language)` — 텍스트 격자, EN/KO.
- `core/i18n.ts` — `debrief.*` EN/KO 16키(추가 전용, 초안).
- **인게임 연결**: `ScreenKind` `"defeat_debrief"` + `SCREENS_WITH_INPUT`; `game_input.ts` 의 `runFailed`
  (HP0 flatline) 와 `runAbandoned` (JACK OUT/장벽 포기)에서 **state null 전에** 요약 캡처 → 화면 전환;
  `pre_game_render.ts` 가 `renderDefeatDebrief` 로 렌더; `pre_game_input.ts` 입력(confirm/ESC→타이틀,
  `1`→crafting, `2`→equipment, `3`→타이틀). `main.ts`/`run_lifecycle.ts` 에 `defeatDebrief` 필드.
- `e2e/defeat_debrief.spec.ts` — **HP0 flatline**(전투에서 결정적 사망)과 **JACK OUT** 모두 화면이 뜨고
  원인별 부제를 단언; 키만으로 craft/equipment/타이틀로 이동, ESC 탈출, 빈/채워진 EN/KO 스크린샷.

## 검증
- **e2e 8/8 통과**(desktop+mobile): ① HP0 flatline → 디브리프(`cause=flatline`) → ESC→menu,
  ② JACK OUT → 디브리프(`cause=jackout`) → `1`→crafting→ESC→menu, `2`→equipment→ESC→menu,
  ③④ 빈/채워진 EN/KO 스크린샷. **전체 e2e 스위트 130 passed · 6 skipped · 0 failed**(포트 5197 로컬 프리뷰, 정리 완료).
- **골든 불변**: 런 레벨 골든 `playrun.golden.json` 무변화(헤드리스 리듀서 경로 — `runFailed` 는 호스트/UI 계층),
  `balance:check`/`gear:check` 유지.
- 단위 테스트 `tests/defeat_debrief.test.ts`(빌더 값 + 원인별 부제 + 80×50/40×60·EN/KO 렌더 + **긴 재료/장비 목록**).
- typecheck 0 · lint 0 error · format clean · npm test 4869 · doc_claims 0 drift · 링크 0 broken.

## Pillar 3 (죽음의 무게)
- 화면은 **사실 표시만**; `settleRun`(KEPT)과 **save-retire(ADR-0264 death-retires-run) 로직을 바꾸지 않았다**.
- 디브리프의 출구는 **기존 타이틀/제작/장비 화면**뿐 — **부활/재개 affordance 없음**(e2e 로 ESC→타이틀 확인).
- 죽음 후 CONTINUE 부활 경로가 생기지 않음: 변경은 **요약 캡처 + 화면 전환**만 추가했고 retire 로직은 그대로
  (기존 `continue.spec.ts`·`run_end_save.spec.ts` 가 이를 커버).

## 오너 검토 필요 (초안 문구)
`debrief.*` EN/KO 16키: ① `DEFEAT`/`패배` 제목 톤(기존 `FLATLINE` 관계) ② `LOST — flatline`(SACRIFICE 엔딩 정합)
③ `KEPT — banked for the next run`/`다음 런을 위해 보관` ④ 기대치 한 줄 — Gibson 톤·glossary 대조는 오너.

## 확인하지 못한 것
- **HP0 flatline 는 이제 e2e 로 증명됐다** — `e2e/defeat_debrief.spec.ts` 의 첫 테스트가 전투에 들어가 HP를 1로
  낮추고 ICE의 일격으로 `runPhase:"dead"` 를 만든 뒤(결정적), 평랫라인 beat 를 넘기고 ENTER 로 디브리프를 띄워
  `cause === "flatline"` · `hasSaveCache === false` · ESC→타이틀을 단언한다. (이전 슬라이스에서 불안정해 제거했던
  것을 state 주입 방식 — 기존 `run_end_save.spec.ts`/`vault_dive.spec.ts` 가 쓰던 방법 — 으로 안정화했다.)
- **긴 재료/장비 목록은 패널 폭에서 `…` 로 잘린다**(넘치지 않음). 단위 테스트로 각 행이 정확히 `cols` 폭임을 확인.
  목록이 더 길어지면 정보가 잘리므로 **줄바꿈(wrap)** 으로 바꾸는 것은 오너 검토 대상(현재는 잘림).
- Pillar 3 "죽음이 가벼워 보이지 않는지"의 **플레이어 체감**은 미측정.

## HUD 라벨(`DEFEAT`) 겹침 — **기존 동작(a), 변경 아님**
디브리프 화면은 다른 pre-game 화면과 **같은 패턴**으로 HUD 라벨 `DEFEAT` 를 그린다(각 화면의 `hud[0]`).
비교 증거: [`compare-crafting-desktop-chromium.png`](compare-crafting-desktop-chromium.png) ·
[`compare-crafting-mobile-portrait-chromium.png`](compare-crafting-mobile-portrait-chromium.png) — 크래프팅 화면의
HUD 라벨(`CRAFTING`)이 **같은 위치**에 있다. 즉 모바일에서 라벨이 하단 터치 영역과 겹쳐 보이는 것은 **이 화면
고유가 아니라 모든 pre-game 화면의 기존 HUD 배치**다 → **고치지 않았다**(기존 동작).

## 회수 장비 표시
`droppedEquipment` 는 id 문자열이지만, 호출부에서 `DEFAULT_REGISTRY.get(id)?.name ?? id` 로 **이름을 해석**해
표시한다(예: `Ono-Sendai 11`). 해석 실패 시 id 로 폴백.
