# in-run 메시지 i18n 감사 + 첫 슬라이스 (2026-12-10)

**목표**: 런 도중(보드·전투·전리품·조우·인터미션) 플레이어에게 보이는 메시지 중 **KO 가 없는 것**을 찾아
채운다. UI 전체 개편이 아니라 **누락 감사 + 가장 눈에 띄는 슬라이스 1개**.

**요약**: 사전은 **EN/KO 완전 대응(각 150키, 갭 0)** 이지만, **in-run 렌더러에는 `language` 파라미터가
없고 문자열이 영어로 하드코딩**되어 있다. `t()` 는 **프리게임 화면**(menu·settings·between_contract 등)에서만
쓰인다. 감사 결과 **in-run 사용자 노출 문자열 ≈ 78개 / 10개 파일**, 전부 분류 (c) 하드코딩. 첫 슬라이스로
**조우(ICE 게이트) 화면**의 정적 라벨 19개를 KO 로 채웠다(EN 불변).

## 1. 방법

- `src/core/i18n.ts` 파싱: EN/KO 키 집합 비교.
- in-run 표면 파일 15개 스캔(딥 셸 + 사용자 노출 문자열 추출): `run_screen`·`encounter`·`combat_grid`·
  `combat_hints`·`beat_card`·`matrix_board*`·`matrix_nodes`·`matrix_travel`·`run_intro`·`combat_overlay`·`prep`·
  `encounter_verbs`·`state_actions_phases`.
- `t("` 호출 위치 grep. **숫자는 실제 실행/카운트 결과만.**

## 2. 사전 상태

| 항목 | 값 |
|---|---|
| EN 키 | **150** |
| KO 키 | **150** |
| EN 대비 KO 누락 | **0** |
| in-run 렌더러의 `t()` 사용(이 슬라이스 전) | **~0** (프리게임에서만 134 호출) |
| in-run 렌더러의 `language` 파라미터 | **없음** (run_screen/encounter/combat_grid 모두 — `main.ts` 는 `settingsState.language` 를 갖고 있으나 in-run 렌더로 넘기지 않음) |

→ 분류 (a) 키 없음 = 0, (b) 키 있으나 KO 비어 있음 = 0. **문제는 전부 (c) 하드코딩.**

## 3. 감사 표 — in-run 사용자 노출 문자열 (분류 (c) 하드코딩)

| 화면/소스 | 파일 | 하드코딩 수(추정) | 예시 |
|---|---|---|---|
| 런 상태 메시지(HUD) | `core/state/state_actions_phases.ts` | **42** `message:` | `"No ICE here — move to a node with an encounter."`, `` `Core sealed — ${n} more ICE…` `` |
| 조우(ICE 게이트) | `core/state/encounter_verbs.ts` | **9** | `"BYPASS: COST too high"`, `"Threat revealed — choose BYPASS or BREACH."` |
| 조우 화면 라벨 | `renderer/encounter.ts` | **13** | `"ICE blocks travel until resolved"`, `"EXITS: …"`, `"…: choose · ENTER/SPACE: act"` |
| 런 인트로 | `renderer/run_intro.ts` | **12** | `"FIRST JACK"`, `"The deck is cold in your hands."` |
| 보드 경로 라벨 | `renderer/matrix_board.ts` | **9** | `"[E | W]: "`, `"[S | E]: "` |
| 보드 HUD/기타 | `renderer/run_screen.ts` | **4** | `"MATRIX"`, `"LOOT"`, `"ARC ?"` |
| 노드 이벤트 라벨 | `renderer/matrix_nodes.ts` | ~2 | `EVENT_LABELS`, `CARD_GLYPHS` |
| 비트 카드 | `renderer/beat_card.ts` | **1** | `"PRESS ANY KEY"` |
| 전투 힌트 | `renderer/combat_hints.ts` | **1** | `"COST capped: ENTER pass · ESC quit"` |
| **합계(추정)** | **10 파일** | **≈78** | — |

분류 (d) **의도적 영어** (번역 대상 아님, 근거):
- **조작 키**: `ENTER`, `ESC`, `SPACE`, `↑↓/←→` — 기존 KO 사전도 키는 영어 유지(`menu.footer`).
- **게임/프로그램 용어**: `ICE`, `PROBE`/`BYPASS`/`BREACH`/`JACK OUT`/`SCAN`(동사), `HP`·`COST`·`TRACE`(스탯 라벨),
  `deck`/`run` 은 KO 사전이 이미 일부 영어 병기.
- **고유명**: `WET RUN`, `FAR GRID`, 존 이름(`SURFACE`/`MID`/`CORE`), 프로그램 이름.

## 4. 첫 슬라이스 — 조우(ICE 게이트) 화면

가장 자주 보이는 in-run 화면 중 하나(모든 ICE 노드마다). **정적 라벨만** KO 로(동적 부분은 그대로 조립).

- 사전 키 **19개 추가**(`encounter.*`, EN/KO 양쪽, **추가 전용** — 기존 EN 키/호출부 불변).
- `renderer/encounter.ts`: `language: Language = "en"` 파라미터 추가, 정적 라벨을 `t()` 로.
- `renderer/run_screen.ts`: `renderRunScreen(..., language)` 파라미터 추가 → `renderEncounterDecision` 에 전달.
- `main.ts`: `settingsState.language` 를 `renderRunScreen` 에 전달(2개 호출부).
- **EN 동작 불변**(기본 `language="en"` → 기존 문자열 그대로). KO 는 설정 언어가 `ko` 일 때 표시.

| EN | KO |
|---|---|
| ENCOUNTER | 조우 |
| ICE blocks travel until resolved | ICE가 이동을 막습니다 — 해결해야 통과 |
| Reward: | 보상: |
| EXITS: | 출구: |
| Threat hidden — PROBE or SCAN | 위협 숨김 — PROBE 또는 SCAN |
| Nothing selected — press ↓ to pick | 선택 없음 — ↓로 고르세요 |
| ↑↓/←→: choose · ENTER/SPACE: act | ↑↓/←→: 선택 · ENTER/SPACE: 실행 |
| ESC: jack out (abandon run) | ESC: 잭아웃 (런 포기) |
| Reveal ICE identity and HP | ICE 정체와 HP를 드러낸다 |
| No fight / no loot / no heal | 싸움 없음 / 전리품 없음 / 회복 없음 |
| Fight for the full reward | 싸워서 보상을 전부 받는다 |
| Abandon the run (unchanged) | 런을 포기한다 (그대로) |
| Requires utility program in hand | 유틸리티 프로그램이 필요하다 |
| REVEALED / BLOCKED / NO UTILITY IN HAND | 드러남 / 차단됨 / 유틸리티 없음 |

**의도적으로 남긴 것**: 조작 키(ENTER/ESC/SPACE/화살표), 동사 고유명(PROBE/BYPASS/BREACH/JACK OUT/SCAN),
스탯 라벨(HP/COST/TRACE), 존 이름, 프로그램 이름, `PROGRAM`/`INFO`/`EXIT` 마커, `Discard {name} (T{n})`.

**레이아웃**: KO 도 `write()` 가 `inner.width-2` 로 청크하고 HUD 는 `wrapWords(…,15)` 로 감싼다 — 한글은
문자 1개=1셀이라 EN 과 동일하게 줄바꿈. 테스트 2종으로 확인: 40×60 HUD 각 줄 ≤15, EN 문구 미누출·KO 문구 표시.
(KO 는 EN 보다 짧거나 비슷하나, 임의 폭 스크린샷 대조는 하지 않음 — 아래 미확인.)

## 5. 오너 확인 필요 용어

- `ENCOUNTER` → **"조우"** (대안: "전투"/"교전" — 화면 성격상 "조우" 선택).
- `COST`/`HP`/`TRACE` — **영어 유지**로 두었음(스탯 라벨). 한국어("비용"/"체력") 원하면 변경.
- 동사(`PROBE`/`BYPASS`/`BREACH`/`JACK OUT`/`SCAN`) — **영어 유지**. KO 동사어를 원하면 별도 논의.
- `jack out` → **"잭아웃"** (대안: "접속 종료").
- `Reward`→"보상", `loot`→"전리품" (문맥상).
- 존 이름(`SURFACE`/`MID`/`CORE`) — 영어 유지.

## 확인하지 못한 것 (정직하게)

- **감사 수치는 하드코딩 문자열의 근사 카운트**다(주석/템플릿 조각 제외 휴리스틱). 정확한 사용자 노출 단위는
  렌더 경로별 수동 확인이 필요.
- **임의 폭 스크린샷 대조는 하지 않았다** — 기존 렌더 테스트(40×60/80×50) 범위에서만 확인. e2e 스냅샷 범위는
  미확인.
- **`state.message`(게이트 문장 포함)는 이번 슬라이스에서 제외**했다 — state 저장 문자열이고 loot 파서가
  정규식(`+N credits`, `Loot:`, `Acquired `)으로 파싱하므로 렌더 시점 키 기반으로 바꾸려면 파서 재작업이
  필요(P1 후속). 그래서 감사 표의 42개 런 상태 메시지 대부분은 **아직 영어**다.
- **프리게임 i18n 은 이미 완료**로 가정(사전 150/150) — 프리게임 문구 품질 재검토는 안 함.
- **KO 번역 품질**(조사·어투)은 오너 확인 목록으로 넘김 — 확정 아님.

## 6. 슬라이스 2 (2026-12-11) — 런 인트로 · 보드 범례 · 조우 우회 사유

파서 의존이 **없는** 하드코딩만 채웠다. 사전 **22키 추가**(EN/KO, **추가 전용**).

| 화면/소스 | 파일 | 실제 대상 | 처리 |
|---|---|---|---|
| 런 인트로 카드 | `renderer/run_intro.ts` | 아크별 제목+본문 15 + `JACKS IN` + `PRESS ANY KEY` | `renderRunIntro(..., language)` 추가, `runIntroLines()` 가 언어별 텍스트 반환. EN 은 기존 `RUN_INTRO` 리터럴 그대로 |
| 보드 범례 | `renderer/matrix_board.ts` | `BOARD_LEGEND` 2줄(you/boss/target/ICE, NEW/SEEN/CLEAR/route/link) | `boardLegend(language)` 추가, `renderMatrix(..., language)`·`run_screen` 이 전달 |
| 조우 우회 사유 | `core/state/encounter_verbs.ts` | `bypassBlockReason` 3종(No encounter / Must BREACH) | `bypassBlockReason(state, language)` 추가. **렌더러**(`encounter.ts`)만 언어 전달 |

- **감사 수치 정정**: 감사 표의 `matrix_board.ts` "9"는 실제로는 **박스드로잉 글리프 조회 키**(`[E | W]: "┄"` 등)이며
  사용자 노출 영어가 아니다. 실제 노출 문자열은 `BOARD_LEGEND` 2줄(≈9 단어)이다.
- **`encounter_verbs.ts` "9"**: 사유 3개만 렌더러가 소비한다. 나머지 6(`encounterGateMessage`·`exitsHint`·`applyEncounterDecision`
  의 메시지)은 **`state.message` 로만** 플레이어에게 도달하므로 정책대로 **제외**(아래 한계).
- **EN 출력 바이트 불변**: `"en"` 경로는 동결 리터럴(`RUN_INTRO`/`BOARD_LEGEND`/`bypassBlockReason` 의 EN 문자열)로
  해석된다 — `tests/i18n_slice2.test.ts` 가 아크별·범례·사유별로 **동일성**을 고정한다.
- **폭 테스트**: `run_intro`·`boardLegend` KO 를 80×50·40×60 에서 렌더해 줄 폭 초과 없음.

### 오너 확인 필요 (슬라이스 2 추가)
- 아크 제목 톤: `FIRST JACK`→`첫 잭인`, `THE SPRAWL`→`스프롤`, `THE AIS`→`AI들` — 고유명/톤 대안(영어 유지 포함).
- `JACKS IN`→`잭인` (대안: `JACKS IN` 유지 / "접속한다").
- 보드 범례: `you/boss/target/route/link`→`나/보스/목표/경로/연결` 로 번역, `NEW/SEEN/CLEAR`·`ICE` 는 **토큰**으로 영어 유지
  (감사 (d) 준수). 토큰도 한글화할지 여부는 오너.
- `bypassBlockReason` KO(`우회할 조우가 없습니다.` / `런을 완료하려면 BREACH 필요.` / `BREACH 필요: 인접 경로 없음.`) — 어투.

### 한계 (슬라이스 2)
- **`state.message` 는 여전히 영어**(정책): 위 사유 6개 + 상태 메시지 다수가 여기 남는다. 렌더 시점 키 기반화는 loot
  정규식 파서 재작업이 필요(P1 후속).
- KO 번역 품질(조사·어투)은 **오너 확인 목록**으로 넘김 — 확정 아님.

## 관련
- 상태: `docs/sessions/SESSION_STATE_2026-12-10.md` · 코드: `src/core/i18n.ts`, `src/renderer/encounter.ts`, `src/renderer/run_screen.ts`, `src/main.ts`
