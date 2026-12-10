# 헤드리스 reducer 학습 레이어 — P0 스파이크 결과 (2026-12-10)

**범위**: [설계안](./headless-reducer-learning-layer.md)의 **P0만**. `ReducerBrain` 인터페이스 + 기존 정책
어댑터 + 헤드리스 러너(브라우저 없이 reducer 직접 구동) 최소 구현. **P1 이상(평가기·패리티 보고서·학습)은
안 함.** 게이트 아님 · 게임·밸런스·골든 변경 없음. "버릴 각오"의 스파이크.

**결론**: **P0 성공.** 어댑터 경유 헤드리스 러너가 `play_policy.playRun` 을 **18/18 케이스에서
byte-identical** 로 재현했고, 골든/게임 파일 diff 0, 1000런이 **0.43초**다. 단, **설계안의 전제 하나가
틀렸다** — 밸런스 골든은 `playRun` 을 **지키지 않는다**(전투 레벨). 그래서 **런 레벨 골든**을 새로 만들었다.

## 1. 무엇을 만들었나 (web/scripts/headless/)

- `reducer_brain.ts` — `ReducerBrain { decide(state): { actions, skipFrozenCheck? } }` + `runReducer(state,
  brain, clockRef, maxSteps)`. `runReducer` 는 `play_policy.playRun` 의 스텝 루프를 그대로 추출한 것.
  (loop 는 `applyAction`, `clockRef.now += 50`, ending/dead 종료, 빈 결정=중단, no-op=frozen 반환.)
- `play_policy.policyBrain(opts)` — 기존 **enum 정책**(card/route/loot)을 리듀서 액션으로 표현한 어댑터.
  `playRun` 은 이제 `initialRunState(...)` 로 시작 상태를 만들고 `runReducer(state, policyBrain(...))` 로
  위임한다. **정책 로직은 한 곳(`policyBrain`)** — 복사 없음.
- `cases.ts` · `gen_golden.ts` · `bench_reducer.ts` · `tests/headless_reducer.test.ts`.
- 게임 코드(`src/`)는 **한 줄도 안 바꿨다.** `scripts/play_policy.ts` 만 리팩터(행동 동일 증명됨).

## 2. 성공 기준 (수치)

### (1) 어댑터 결과 == 기존 play_policy 하네스 — **일치 18/18**
- 케이스: 미션 6개(카탈로그 전 등급) × 시드 3개 = **18**, 정책 6종(first/best × long/short/picky/blind/
  intel × card/value/smart/repair/valuecard/valueunique).
- 리팩터 **전** `playRun` 으로 런 레벨 골든(`scripts/headless/playrun.golden.json`)을 기록 → 리팩터 **후**
  `playRun` 이 **18/18 동일**(루프 이동이 byte-identical), `runReducer(policyBrain)` 도 **18/18 동일**
  (어댑터 == 하네스). 시드는 `Math.random = mulberry32(seed)`, clock 은 `{now:+50/step}`.

### (2) 골든/게임/밸런스 파일 diff 0 — **0**
- `scripts/balance.golden.json` · `scripts/gear.golden.json` **변경 없음**(git). `balance:check`·
  `gear:check` **통과**. `src/` 무변경. 테스트 4831 통과(신규 4 포함).

### (3) 1000런 타이밍 — **429 ms**
| 지표 | 값 |
|---|---|
| 1000런 총 시간 | **429 ms** |
| 런당 | **0.43 ms/run** (2,330 runs/s) |
| 스텝당 | **0.007 ms/step** (62 steps/run) |
| 브라우저 게이머 대비 | **~115,000× 빠름**(0.8 s/step → 0.007 ms/step) |

> 같은 1000런을 브라우저 게이머로 돌리면 ~62k 스텝 × 0.8 s ≈ **14시간**. 헤드리스는 **0.43초**.

### (4) 설계안 위험 R1–R7 — P0가 확인/반증한 것

| # | 설계안 위험 | P0 결과 |
|---|---|---|
| R1 | **골든 오염** (playRun 리팩터가 `balance:check` 를 흔든다) | ⚠ **전제 오류로 반증** — `balance:check` 는 **전투 레벨**(`simulateCombat`)이라 **`playRun` 을 아예 안 돈다**. playRun 리팩터는 밸런스 골든으로 **지켜지지 않는다**. → **수정: 런 레벨 골든 신설**(이 스파이크가 만들었다). 그래도 이번 리팩터는 diff 0. |
| R2 | **대표성 격차** (리듀서 ≠ 실제 UI/DOM/터치/beat card) | ✅ 확인(추상) — 이 층은 DOM·터치를 전혀 안 탄다. "화면 진실은 브라우저" 원칙 유지. |
| R3 | **결정론** (긴 런의 벽시계 idle alarm 이 ±1 흔듦) | ✅ 반증(범위 한정) — 리듀서는 시드 `Math.random` + `clockRef`(스텝당 +50)로 **결정적**(골든 18/18 일치). ±1 흔들림은 **브라우저 월클락** 문제이지 이 층 문제가 아니다. → 수정: R3 는 헤드리스에 해당 없음. |
| R4 | **과적합**(20시드) | ⏸ N/A — P0는 학습을 안 한다. P2의 held-out 시드 완화는 그대로. (케이스는 3시드×6미션뿐.) |
| R5 | **범위 침식**(게임 밸런스로 번짐) | ✅ 완화 — `src/`·골든 diff 0. 스파이크는 `scripts/`만. |
| R6 | **두 두뇌 드리프트**(헤드리스 vs 게이머) | ✅ 확인 — 어댑터는 정책을 **공유해야** 한다. `policyBrain` 이 단일 정책 소스. 단 **`brain.ts policyKey` 가 세 번째 정책 표현**이라 3중 드리프트 위험. → P3에서 `policyBrain`↔`policyKey` 통일 필요. |
| R7 | **스키마/CLI 중복** | ✅ 부분 완화 — `runReducer` 재사용, 새 로그 스키마 없음. 러너 CLI/리포트는 P1. |

## 3. 설계안에 반영할 수정점

1. **R1 재작성**: "골든 byte-identical"은 `balance:check`(전투 레벨)로는 **성립하지 않는다**. `playRun` 을
   바꾸면 **런 레벨 골든**(`playrun.golden.json` + `headless_reducer.test.ts`)으로 지켜야 한다. 설계안 §3
   R1 과 §2 P0 성공 기준을 이렇게 고친다.
2. **R3 범위 좁힘**: 벽시계 ±1은 브라우저 경로 문제. 리듀서는 이미 결정적.
3. **어댑터의 정체**: 리듀서 레벨 어댑터는 `play_policy` 의 **enum 정책**(액션형)을 감싼다. `brain.ts
   policyKey`(키형)는 브라우저 게이머용 별도 표현 — **세 표현이 같은 정책**임을 P3에서 한 곳으로 모은다.
4. **`initialRunState` 분리**: 시작 상태(덱/캐리/prep/보너스/장비)를 루프에서 떼어내야 러너가 재사용
   가능(이번에 했다).
5. **P1 범위 유지**: 평가기·패리티 보고서·CLI 는 여전히 P1. 이번엔 러너+어댑터+골든+타이밍까지만.

## 확인하지 못한 것 (정직하게)

- **케이스가 작다**(18: 시드 3 × 미션 6 × 정책 6). 전 시드/미션 스윕은 P1의 평가기 몫이다(여기서는
  "byte-identical" 을 보이는 최소 증거).
- **62 steps/run** 은 약한 opening 덱 + 여러 정책의 혼합이라 짧다(많이 조기 사망). 런당 시간은 정책/덱에
  따라 달라진다.
- **P1+ (평가기·학습·CLI·리포트)**는 구현하지 않았다(스파이크 범위).
- `bench_reducer.ts` 는 단일 프로세스 워밍업 없는 측정이다(절대값보다 자릿수가 요점).

## 관련 문서

- [설계안](./headless-reducer-learning-layer.md) (P0 = 이 문서) · [ADR-0371](../wiki/decisions/0371-external-gamer.md) §2단계
- `web/scripts/headless/{reducer_brain,cases,gen_golden,bench_reducer}.ts` · `web/scripts/headless/playrun.golden.json`
- `web/scripts/play_policy.ts` (`initialRunState` · `policyBrain` · `playRun`) · `web/tests/headless_reducer.test.ts`
