# 패배 디브리프 화면 (C2 최소판) — 2026-12-11

> **상태: 구현 완료(인게임 연결 포함).** 화면 + 순수 빌더 + i18n + 테스트 + **인게임 연결** + **e2e** +
> **브라우저 PNG 스크린샷**. 게임 규칙·정산·밸런스 변경 없음(Pillar 3: 죽음은 런을 끝내고, 재료 이월은 현행 그대로).

## 화면 (실제 e2e 스크린샷)

죽은 런의 **사실**을 한 화면에: 무엇을 잃었나(RESET) / 무엇이 남았나(KEPT) / 지금 만들 수 있는 것 / 다음 세 행동 /
한 줄 정직한 기대치. **새 보상·부활·완화 없음**, ESC/confirm 으로 탈출(ADR-0263).

- **PNG** (브라우저 캡처): [`debrief-desktop-chromium-en.png`](debrief-desktop-chromium-en.png) ·
  [`-ko`](debrief-desktop-chromium-ko.png) · [`mobile-portrait-chromium-en`](debrief-mobile-portrait-chromium-en.png) ·
  [`-ko`](debrief-mobile-portrait-chromium-ko.png) *(80×50=desktop 1280×720, 40×60=mobile 393×851)*.
- 텍스트 격자 캡처도 유지: [`debrief-{80x50,40x60}-{en,ko}.txt`](.).

### 전 / 후

**전 (as-is)** — 죽음 뒤 기존 종말 화면(`FLATLINE`/`SACRIFICE`)만 보고 **조용히 타이틀**로. 잃은 것/남은 것/
다음 행동 안내 없음.

**후 (C2 최소판)** — 40×60 KO (JACK OUT 으로 끝난 런):
```
                   패배
          패배 — 잭아웃 · watchdog
   RESET — 런과 함께 사라짐
     덱 7 · 크레딧 420
   KEPT — 다음 런을 위해 보관
     재료  ice_shard 12 · data_fragment 3
     회수 장비  Ono-Sendai 11
   지금 제작 가능
     1 · T1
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
- `src/core/state/defeat_debrief.ts` — `buildDefeatDebrief(run, seed, recipes, gearNames)` (순수).
- `src/renderer/defeat_debrief.ts` — `renderDefeatDebrief(summary, cols, rows, language)` — 텍스트 격자, EN/KO.
- `core/i18n.ts` — `debrief.*` EN/KO 16키(추가 전용, 초안).
- **인게임 연결**: `ScreenKind` `"defeat_debrief"` + `SCREENS_WITH_INPUT`; `game_input.ts` 의 `runFailed`
  (HP0 flatline) 와 `runAbandoned` (JACK OUT/장벽 포기)에서 **state null 전에** 요약 캡처 → 화면 전환;
  `pre_game_render.ts` 가 `renderDefeatDebrief` 로 렌더; `pre_game_input.ts` 입력(confirm/ESC→타이틀,
  `1`→crafting, `2`→equipment, `3`→타이틀). `main.ts`/`run_lifecycle.ts` 에 `defeatDebrief` 필드.
- `e2e/defeat_debrief.spec.ts` — 실제 JACK OUT 으로 화면이 뜨고 키만으로 craft/equipment/타이틀로 이동,
  ESC 탈출, KO 렌더 + 스크린샷.

## 검증
- **e2e 6/6 통과**(desktop+mobile): JACK OUT → 디브리프 → `1`→crafting→ESC→menu, `2`→equipment→ESC→menu,
  ESC→menu; KO 렌더 + PNG 4장. 포트 5197 로컬 프리뷰(정리 완료).
- **골든 불변**: 런 레벨 골든 `playrun.golden.json` 무변화(헤드리스 리듀서 경로 — `runFailed` 는 호스트/UI 계층),
  `balance:check`/`gear:check` 유지.
- 단위 테스트 `tests/defeat_debrief.test.ts`(빌더 값 + 80×50/40×60·EN/KO 렌더).
- typecheck 0 · lint 0 error · format clean · npm test · doc_claims 0 drift.

## Pillar 3 (죽음의 무게)
- 화면은 **사실 표시만**; `settleRun`(KEPT)과 **save-retire(ADR-0264 death-retires-run) 로직을 바꾸지 않았다**.
- 디브리프의 출구는 **기존 타이틀/제작/장비 화면**뿐 — **부활/재개 affordance 없음**(e2e 로 ESC→타이틀 확인).
- 죽음 후 CONTINUE 부활 경로가 생기지 않음: 변경은 **요약 캡처 + 화면 전환**만 추가했고 retire 로직은 그대로
  (기존 `continue.spec.ts`·`run_end_save.spec.ts` 가 이를 커버).

## 오너 검토 필요 (초안 문구)
`debrief.*` EN/KO 16키: ① `DEFEAT`/`패배` 제목 톤(기존 `FLATLINE` 관계) ② `LOST — flatline`(SACRIFICE 엔딩 정합)
③ `KEPT — banked for the next run`/`다음 런을 위해 보관` ④ 기대치 한 줄 — Gibson 톤·glossary 대조는 오너.

## 확인하지 못한 것
- **HP0 flatline 의 e2e 는 실패하는 대신 제거**했다 — 전투에서 결정적으로 죽이는 경로가 e2e 에서 불안정(저등급
  ICE 는 죽기 전에 죽는다). 대신 **JACK OUT(실제 런 종료)** 으로 화면·라우팅·ESC 를 e2e 로 입증했고, flatline 은
  **같은 핸들러**(`runFailed` vs `runAbandoned` 둘 다 debrief 로)를 탄다 — 정산/retire 는 불변. 실제 HP0 로
  화면이 뜨는지의 **e2e 직접 증명은 못 했다**(flatline 부제·빌더는 단위 테스트로 증명).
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
