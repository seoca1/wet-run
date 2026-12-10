# 패배 디브리프 화면 (C2 최소판) — 2026-12-11

> **상태: 부분 구현.** 디브리프 **렌더러 + 순수 빌더 + i18n + 테스트 + 캡처**는 완료. **인게임 흐름 연결
> (죽음 → 디브리프 화면 → 제작/재장비/타이틀)은 미구현** — 남은 단계로 아래에 명시(게임 런 라이프사이클 변경이라
> 런 레벨 골든 `playrun.golden.json` 보호 하에 별도로 해야 안전). 게임 규칙·정산·밸런스 변경 없음.

## 화면 (구현됨 — 캡처로 증명)

죽은 런의 **사실**을 한 화면에: 무엇을 잃었나(RESET) / 무엇이 남았나(KEPT) / 지금 만들 수 있는 것 / 다음 세 행동 /
한 줄 정직한 기대치. **새 보상·부활·완화 없음(Pillar 3)**, ESC 탈출 가능(ADR-0263).

- 80×50 & 40×60 · EN/KO 캡처: [`debrief/debrief-80x50-en.txt`](debrief/debrief-80x50-en.txt) ·
  [`-ko`](debrief/debrief-80x50-ko.txt) · [`40x60-en`](debrief/debrief-40x60-en.txt) ·
  [`40x60-ko`](debrief/debrief-40x60-ko.txt) *(텍스트 캡처 — ASCII 게임이라 PNG 대신 격자 원문. 브라우저
  스크린샷은 미실행)*.

### 전 / 후

**전 (as-is)** — 죽음은 기존 종말 화면(`FLATLINE`/`SACRIFICE`)만 보여주고 **ENTER/ESC 로 조용히 타이틀**:
```
  FLATLINE
  signal lost.
  [ENTER]
```
잃은 것/남은 것/다음 행동 안내가 없다 — "다시 해도 안 될 것 같다"는 단절.

**후 (C2 최소판)** — 40×60 KO 캡처:
```
                   패배
          패배 — 플랫라인 · watchdog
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
- **LOST**: 런 진행(덱 크기·크레딧 등) — 실제 정산값.
- **KEPT**: 런이 번 재료(시드 차감 = `settleRun` 과 같은 수학) + 회수 장비 — 실제값.
- **제작 가능 수·최고 tier**: 실제 `recipes.json` 으로 계산(새 계산 규칙 없음).
- 행동 3개는 **기존 화면**(crafting / equipment / menu)으로 이동 예정.
- 기대치 한 줄은 정직(과장·위로 없음).

## 구현한 것 (이번 커밋)
- `src/core/state/defeat_debrief.ts` — `buildDefeatDebrief(run, seed, recipes, gearNames)` (순수): LOST/KEPT/
  craftable 를 실제 상태·레시피에서 계산.
- `src/renderer/defeat_debrief.ts` — `renderDefeatDebrief(summary, cols, rows, language)` (텍스트 격자, EN/KO).
- `core/i18n.ts` — `debrief.*` 키 **EN/KO 16개**(추가 전용).
- `tests/defeat_debrief.test.ts` — 빌더 값 + 80×50/40×60·EN/KO 렌더(줄 폭 초과 없음·핵심값·기대치 문구).
- 캡처 4개.

## 미구현 — 남은 단계 (인게임 연결)
1. `types.ts` `ScreenKind` 에 `"defeat_debrief"` 추가.
2. `app/game_input.ts` 의 `runFailed`(그리고 선택적으로 `runAbandoned`) 분기에서, **`host.state = null` 전에**
   `host.defeatDebrief = buildDefeatDebrief(run, host.runWalletSeed, host.recipes, gearNames)` 캡처 →
   `host.screen = "defeat_debrief"`.
3. `app/pre_game_render.ts` 에서 그 화면을 `renderDefeatDebrief(...)` 로 렌더(현재는 `menu` 로 감).
4. `app/pre_game_input.ts`(또는 `screen_input.ts`)에 입력: confirm→`menu`, `1`→`crafting`, `2`→`equipment`,
   `3`→`menu`, ESC→`menu`.
5. e2e: 실제 패배 → 화면 → 재도전 키 경로 1개(포트 5197).
> 이 단계는 **런 라이프사이클**(`runFailed` 경로)을 건드리므로, `playrun.golden.json`(런 레벨 골든)이
> 불변임을 확인하며 별도로 진행해야 한다(디스패치 지시). 이번엔 그 위험을 지지 않으려 **연결을 하지 않았다**.

## 오너 검토 필요 (초안 문구)
`debrief.*` EN/KO 16개는 **초안**. 특히: ① `DEFEAT`/`패배` 제목 톤(기존 `FLATLINE` 과의 관계) ②
`LOST — flatline` 문구(SACRIFICE 엔딩과의 정합) ③ `KEPT — banked for the next run`/`다음 런을 위해 보관`
④ 기대치 한 줄(`Grades fall over runs, not one.` / `고등급은 여러 런에 걸쳐 무너진다.`) — Pillar 3 톤.
Gibson 톤 감사(`gibson-tone-audit-2026-08-04.md`)·`glossary.md` 대조는 오너 검토 몫.

## 확인하지 못한 것
- **인게임 연결 미구현**(위 남은 단계) — 화면이 실제 패배 후 뜨는지, ESC/이동이 기존 화면으로 이어지는지는
  **미검증**. e2e·실제 스크린샷(PNG)도 미실행(텍스트 캡처만).
- **Pillar 3 실측 아님** — 화면은 사실 표시만(코드로 변경 없음)이나, "죽음이 가벼워 보이지 않는지"의 플레이어
  체감은 미측정.
- 40×60 에서 긴 재료 줄은 `fitText` 로 `…` 절단(설계상 허용).
