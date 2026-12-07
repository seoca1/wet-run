# ADR-0373: 외부 게이머 2단계 — 터치 입력 + portrait + 입력 동등성 (2b)

**상태**: Accepted (오너: 디스패치 *"외부 게이머 2단계"*, 2026-12-07)
**날짜**: 2026-12-07
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (검증 도구)

## 컨텍스트 (Context)

ADR-0371/0372(1단계·2a)는 **키보드 + desktop** 경로만 측정했다. 2b 는 같은 시나리오를
**터치 + portrait**로 돌려 (a) 터치 컨트롤이 실제 키 입력과 동등하게 먹는지, (b) portrait 에서도
진행이 같은지 데이터로 본다.

## 결정 (Decision)

**브리지에 터치 입력을 추가하고, 키보드/터치 두 세션을 같은 시나리오·같은 시드로 돌려
화면별 입력 동등성을 보고한다. 게임 코드는 바꾸지 않는다(발견만 기록).**

1. **터치 입력** (`web/scripts/gamer/bridge.ts`): `step(keys, kind)` — `kind:"touch"` 면
   `src/input/touch.ts` 가 마운트한 온스크린 버튼을 **실제 `locator.tap()`** 으로 누른다.
   키→버튼 매핑: `↑↓←→`(이동) · `A`=confirm · `B`=jack_out · 숫자=`#wetrun-program-row
   button[data-hand-index=N]`(그 행이 보일 때만). **같은 버튼은 `TOUCH_TAP_GAP_MS=260` 간격**을
   지킨다 — 오버레이가 같은 버튼의 250ms 내 재탭을 합성 중복으로 보고 버리기 때문(`touch.ts`).
   이 간격을 안 지키면 탭의 절반이 조용히 사라진다(실측).
2. **로그 스키마** (`web/scripts/gamer/log.ts`): 스텝 `input` 에 `kind: "key"|"touch"`.
3. **동등성 보고** (`web/scripts/gamer/analyze.ts`): 두 세션의 `(screen|phase, key)` 별
   변화율을 비교한다. 양쪽 모두 `≥3`회 시도했고 **변화율 격차 ≥0.3** 이면 불일치로 표시.
   (`ever moved` 만 보면 5%짜리 터치 입력이 60%짜리 키보드와 "같다"고 잘못 보고된다.)
4. **실행**: `npm run gamer -- --equivalence` — desktop/키보드와 portrait/터치를 같은 시드로
   돌려 `report.md`(키보드 분석 + 터치 분석 + 동등성 섹션)를 쓴다. `--input touch|key` 로 단독
   실행도 가능.

## 결과 (Consequences)

**장점**
- **동등성 41입력 중 불일치 1건** — 이동(↑↓←→) · confirm(A) · 전투 카드(1..6)는 **키보드와
  동일한 변화율**(전부 agree). 터치 경로는 이들에 대해 정상이다.
- **터치 결함을 데이터로 특정**: `menu|loot/victory` 의 `1` — 키보드 6/15(40%), 터치 3/75(4%).
- **D-pad 오버레이 겹침은 입력을 막지 않는다**: 이동·확인·전투 카드 탭이 모두 정상이므로,
  하단 HUD 와의 겹침은 (통합 점검에서 판정한 대로) 의도된 오버레이이며 입력 차단의 원인이 아니다.

**발견 (게임 결함 — 수정하지 않음, 보고만)**
- **터치로는 loot 보상을 고를 수 없다.** 온스크린 프로그램 버튼은 `handleProgramButton(idx)` →
  `resolveProgramSelection(state, select_program)` 을 거치는데, 그 함수는 **`runPhase==="combat"`
  일 때만** 해석한다(ADR-0259: "a digit means play the program only in combat"). loot 화면에서
  키보드 `1` 은 `handleGameAction → applyAction` 으로 가므로 동작하지만, **터치는 그 경로를
  타지 않아 no-op** 이다.
- 결과: **터치 세션은 loot 에서 진행이 멈춘다**(softlock, `menu|loot/victory`). funnel —
  터치 `mission_intermission 3/3` 이지만 **`between_contract 0/3`**, 반면 키보드 `5/5`(2a)·`3/3`(2b).
- **이번 범위에서는 고치지 않는다**(디스패치: 게임 규칙·화면 변경 금지). 별도 결정이 필요하다.
  후보: (a) `handleProgramButton` 이 loot 에서 reward 슬롯을 라우팅하도록 확장(게임 수정),
  (b) 터치 loot 화면에 별도 탭 영역 추가(화면 수정).

**검증 (실측, 3시드 × 2경로, 시드 20261206–08)**
- desktop/키보드: `between_contract` 3/3(clear) · portrait/터치: softlock 3/3(loot).
- 동등성: 41입력 · **불일치 1**(loot `1`) · 나머지 40 agree.
- 단위 테스트: `compareSessions`/`renderEquivalence`(4) · `--input`/`--equivalence` 파싱 ·
  로그 `input.kind`.

## 구현 상태 (2026-12-07)

**Status**: ✅ Implemented (터치 입력 · 동등성 보고) · 🟢 Reported, not fixed (터치 loot 결함)

**Evidence**:
- `web/scripts/gamer/bridge.ts` — `step(keys, kind)` · `tapButton` · `TOUCH_LABELS` · 탭 간격
- `web/scripts/gamer/log.ts` — `InputKind` · `input.kind`
- `web/scripts/gamer/analyze.ts` — `compareSessions` · `renderEquivalence`
- `web/scripts/gamer/args.ts` — `--input` · `--equivalence` · 뷰포트별 기본
- `web/scripts/gamer/gamer.ts` — 동등성 모드(두 세션 + 보고)
- `web/tests/gamer_equivalence.test.ts` · `gamer_viewer.test.ts`

## 확인하지 못한 것 (정직하게)

- **터치 loot 결함의 최소 수정안**은 검증하지 않았다(게임 수정 필요 → 범위 밖).
- **portrait 레이아웃 자체의 완주**는 확인하지 못했다: 터치가 loot 에서 막혀 그 이후(계약 완료)를
  보지 못했다. 레이아웃 문제인지 입력 문제인지는 **입력 문제로 특정**됐다(동등성 표).
- **2단계 이후**(헤드리스 reducer 층 · LLM 두뇌)는 범위 밖이다.

## 관련 결정

- ADR-0371 (1단계 — `input.kind` 가 그 로그 스키마를 확장) · ADR-0372 (2a — 던전 투영·완주)
- ADR-0259 (전투에서만 숫자 키가 프로그램 재생 — 이번 터치 결함의 근원)
- ADR-0367 (portrait 레이어드 뷰) · ADR-0369 (인터미션 세로)
- 통합 점검 `docs/design/integration-check-2026-12-06.md` (D-pad 오버레이 = 의도된 것)

## 변경 이력

- 2026-12-07: Accepted (디스패치 "외부 게이머 2단계" 2b). 터치 입력·동등성 보고 구현.
  터치 loot 결함은 게임측으로 **보고만**.
- 2026-12-07: **§발견 정정 — 게임 결함이 아니라 게이머 한계.** 브라우저 프로브(393×851·hasTouch·
  시드 20261206)에서 loot 보상 행 버튼을 실제 탭해 **카드를 얻었다**(`taken=ward`) — loot 행은
  `main.ts` 의 `updateProgramRow(rewardAffordances, (i) => this.handleRewardButton(i))` 로 배선되며,
  `handleRewardButton` 이 `select_program` 을 디스패치한다(터치에도 ADR-0259 의 loot 규칙이 구현돼 있음).
  §발견의 "handleProgramButton → resolveProgramSelection(combat 전용)" 은 **전투용 경로**를 본 것이었다.
  게이머가 멈춘 진짜 이유: **오퍼가 빈 loot 에서는 보상 행 버튼이 0개**라 터치 `1` 이 탭할 대상이 없어
  no-op → (키보드였다면 뜨는) "press ENTER" 메시지가 안 생겨 두뇌가 `1` 을 반복. 수정은 **게이머 측**:
  `UiProjection.lootRowButtons`(보상 행 버튼 수) + `lootKey`(행이 0이면 확인). 근거·프로브 표:
  `docs/design/touch-loot-verdict-2026-12-07.md`. 실측 portrait-touch `between_contract` **0/3 → 3/3**.
  게임 코드는 여전히 불변(이 정정에서도 바뀌지 않음).
- 2026-12-07: **A 단발 탭 실패 항목 종료(결함 아님).** 프로브(393×851·hasTouch)에서 첫 loot 의 A 탭이
  무효였던 것은 **ADR-0317 3b 의 첫 승리 비트 카드**가 첫 입력을 소비한 것이었다 —
  `getBeatCard()` 가 `true` 인 프레임에서 **키보드 `Enter` 도 동일하게 소비**되고, 두 번째 입력부터
  진행한다(터치 특이 아님). 의도된 가드이므로 수정 없음. 근거·실패율 표:
  `docs/design/touch-loot-verdict-2026-12-07.md` §부록.
