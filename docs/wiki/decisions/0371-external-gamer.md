# ADR-0371: 외부 게이머 — 브리지 + 스텝 로그 + 적응형 두뇌 + 분석 (1단계)

**상태**: Accepted (오너: 디스패치 *"외부 게이머 1단계"*, 2026-12-06)
**날짜**: 2026-12-06
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (검증 도구)

## 컨텍스트 (Context)

지금까지의 자동 플레이는 **둘 중 하나**였다: 헤드리스 reducer 층(`balance_sim`/`play_policy`)
또는 e2e 스펙(`soak_playthrough`)의 키 입력. 전자는 게임 **바깥**에서 reducer 를 직접 부르므로
실제 입력 경로(키보드 → `KEYBOARD_MAPPING` → `handleGameAction`)를 검증하지 못하고, 후자는
사람이 읽을 수 있는 **분석 로그**를 남기지 않는다.

필요한 것은 게임 **바깥**에서, **실제 키 입력**으로 플레이하며, 나중에 집계할 수 있는 **로그**를
남기는 도구다. 목적: (a) 컨트롤이 실제로 먹는지, (b) 진행이 막히지 않는지(정체·소프트락·죽은 키),
(c) 화면×페이즈 커버리지를 데이터로 확인.

## 결정 (Decision)

**실제 빌드를 Playwright 로 구동하는 외부 게이머를 `web/scripts/gamer/` 에 만든다.
키 입력만 사용하고, reducer 를 직접 부르지 않는다. LLM 을 쓰지 않는다. 게이트가 아니다.**

1. **`bridge.ts`** — gym 모양 인터페이스. `reset(seed, viewport)` · `observe()` · `step(keys)`.
   실제 chromium 을 띄워 **실제 키 입력**을 보낸다. 프리뷰 서버는 **포트 5197**
   (`--strictPort --host 127.0.0.1`), 시작 전 점유 확인 → 점유 시 즉시 실패, 종료 시 반드시 정리.
   `reset` 은 `wetrun_*` 키를 **전부** 지워 새 프로필을 만든다(런 오토세이브 슬롯
   `wetrun_mvp_save_v1_slot_*` 포함 — 안 지우면 reload 가 이전 런을 이어받는다).
   시드 재현은 soak 과 같은 방식: 페이지의 `Math.random` 을 mulberry32 로 대체.
2. **`log.ts`** — 스텝 로그(JSONL). 스텝마다 run_id·seed·step·뷰포트·입력 키·전후 `screen`+상태
   투영·두뇌 선택/이유·`semantic_change`·지연(ms)·이상 플래그. 런 종료 시 요약 1줄
   (`clear`/`death`/`stall`/`softlock`/`timeout` + 스텝 수).
3. **`brain.ts`** — 적응형 휴리스틱(방식 A). 기본은 **`play_policy.ts` 의 그럴듯한 플레이**를
   키 수준으로 옮긴 정책, 여기에 (i) 입력→효과 테이블, (ii) 새 (screen, phase) 호기심,
   (iii) 정체 시 탐색. 학습 상태는 `test-results/gamer/policy_state.json` 에 저장·재사용.
   **LLM 없음.**
4. **`analyze.ts`** — JSONL → 보고서(markdown + csv): 런별 결과, 화면×페이즈 커버리지, 진행 퍼널,
   죽은 키(효과 없는 입력 비율, 화면별), 정체 구간(재현용 시드+스텝).
5. **`npm run gamer`** — 시나리오 "새 런 → 첫 던전 도달"을 desktop 뷰포트에서 N 시드(기본 5)
   돌리고 분석까지. 출력 전부 `web/test-results/gamer/`(gitignore).
6. **`projection.ts` / `stall.ts`** — soak 의 `snap()` 을 일반화한 투영과 구조적 변화 판정.
   메시지 문구만 바뀌는 것(유휴 TRACE 자기改写)은 변화가 아니다.

**제약**: 게임 규칙·밸런스·화면 코드는 수정하지 않는다(읽기 전용 관찰 + 입력만). `balance:check` /
`gear:check` 골든 불변. `wet_run_verify.py` 는 건드리지 않는다(게이트 아님).

## 결과 (Consequences)

**장점**
- **실제 입력 경로**를 처음으로 바깥에서 검증·기록한다. e2e 가 "화면이 바뀌었다"까지만 보는 것을,
  이 도구는 "어떤 키가 어떤 화면에서 먹었나"까지 데이터로 남긴다.
- **재현 가능**: 시드 고정 + 스텝 로그 → 정체 구간을 시드+스텝으로 다시 돌릴 수 있다.
- **게이트 무영향**: `test-results/` 는 gitignore, 검증기 미포함, 골든 불변.
- 소프트락을 실제로 잡았다(아래).

**비용 / 리스크**
- **느리다**: 브라우저 + 실제 키 + 대기. 5 시드 × ~250스텝 = ~60초(빌드 별도).
- **crawler 상태는 투영에 없다**(아래 보류). 던전 안은 맹목 탐색이다.
- **결정론은 완전하지 않다**: 두뇌가 화면을 보며 키를 고르므로 시드가 같아도 타이밍에 따라
  갈릴 수 있다. 입력→효과 테이블이 세션 간 누적되어 다음 실행에 영향을 준다(의도).

**검증 (실측)**
- `npm run gamer -- --runs 5` (desktop, 시드 20261206–10): **런 5 · 던전 도달 5/5(100%)** ·
  combat 100% · loot 100% · dead 3/5. 결과 분포 death 3 / timeout 2.
- 커버리지 16개 (screen|phase) · 죽은 키 표(던전 컨텍스트가 크롤러 미투영으로 전부 "죽음") ·
  정체 구간 다수(시드+스텝).
- 단위 테스트 30개(로그 스키마·정체·두뇌·분석) · typecheck 0 · lint 0 error ·
  `balance:check`/`gear:check` 골든 그대로.

## 구현 상태 (2026-12-06)

**Status**: ✅ Implemented

**Evidence**:
- `web/scripts/gamer/bridge.ts` — Playwright 구동 · 5197 서버 관리 · 시드
- `web/scripts/gamer/log.ts` · `projection.ts` · `stall.ts` — JSONL 스키마 · 투영 · 변화 판정
- `web/scripts/gamer/brain.ts` — 정책 · 입력→효과 · 호기심 · 정체 탐색
- `web/scripts/gamer/analyze.ts` — 보고서(md + 5 csv)
- `web/scripts/gamer/gamer.ts` · `package.json` 의 `gamer` 스크립트
- `web/tests/gamer_{log,stall,brain,analyze}.test.ts` (30) · `web/tests/gamer_fixtures.ts`

## 확인하지 못한 것 (정직하게)

- **던전(crawler) 내부 상태를 투영하지 못한다.** `projection.ts` 는 **런** 상태(`window.wetrun.state`)만
  읽는다. ADR-0359 의 다이브 동안 그 런 상태는 고정이므로, 던전 안에서는 `changed` 가 항상 false 이고
  두뇌는 **맹목**으로 움직인다(입력→효과 테이블이 던전 컨텍스트에서 무의미). 2단계에서 크롤러
  스냅샷(`getPlayerStats` 등)을 투영에 추가해야 한다.
- **메뉴 선택 인덱스를 투영하지 않는다.** 새 프로필의 부팅이 ADR-0315 로 `jockey_select` 라 메뉴를
  거치지 않아 문제되지 않았지만, 타이틀에서 특정 항목으로 이동하는 시나리오는 못 한다.
- **터치 입력은 없다**(키보드만). 2단계.
- **헤드리스 reducer 층·LLM 두뇌는 없다**(각각 2단계).
- **결정론이 부분적**이다(위 비용/리스크).
- 일부 런은 **소프트락**으로 끝났다: `screen=menu` 인데 런 상태가 살아있고 모든 키가 무시됨
  (Escape 로만 해제). 이 도구가 잡아낸 실측이며, **게임 결함인지 이 도구의 아티팩트인지는
  아직 단정하지 않는다**(재현: 시드 20261207 · 스텝 66–72).

## 관련 결정

- ADR-0280 (soak 의 시드 고정 — 이 도구가 재사용하는 패턴)
- ADR-0315/0317 (새 프로필 부팅 · 프롤로그 흐름 — 브리지의 전제)
- ADR-0359 (인-런 데이터 금고 — 던전, 아직 미투영)
- ADR-0058 (검증 프레임워크 — 이 도구는 **게이트가 아니다**)

## 변경 이력

- 2026-12-06: Accepted (디스패치 "외부 게이머 1단계"). bridge/log/brain/analyze + `npm run gamer` 구현.
  던전·터치·헤드리스·LLM 은 2단계로 보류.
- 2026-12-06: §확인하지 못한 것의 "소프트락" 항목 **판정 완료 — 게이머 아티팩트**(게임 결함 아님).
  근거·재현: `docs/design/softlock-verdict-2026-12-06.md`. 수정: 투영에 `divedVaults` 추가 + 두뇌가
  이미 다이브한 vault 에서 Enter 를 반복하지 않도록 게이팅(회귀 테스트 포함). 게임 코드 불변.
- 2026-12-06: **관전 기능 1단계**. `--delay <ms>`(headed 미지정 시 기본 300ms) · `--headed` 관전
  오버레이(`viewer.ts` — canvas 위 `pointer-events:none` DOM 층에 seed/step/키/screen/phase/stall 표시,
  던전에서는 screen/키/step 만) · 옵션 파싱을 `args.ts` 로 분리(단위 테스트). **부수 수정**: `addInitScript`
  에 함수를 넘기면 tsx 의 `keepNames`가 주입한 `__name(...)`이 페이지에 없어 init 이 조용히 실패했다
  — 시드 `Math.random` 이 실제로는 적용되지 않아 실행이 결정론적이지 않았다. 문자열 소스로 바꿔 회복
  (같은 시드 2회 → 동일 스텝 시퀀스 실측). 게임 코드 불변.
- 2026-12-10: **reducer P0 스파이크** (2단계 헤드리스 층의 첫 조각). `ReducerBrain`+`runReducer`
  (`web/scripts/headless/reducer_brain.ts`) + `play_policy.policyBrain` 어댑터 + `initialRunState` 분리.
  어댑터가 `playRun` 을 **18/18 byte-identical** 재현, 런 레벨 골든 신설(`playrun.golden.json`), 골든/게임
  diff 0, **1000런 0.43초**(~115,000×/스텝). 발견: 밸런스 골든은 **전투 레벨**이라 `playRun` 을 지키지
  않는다(설계 R1 수정). 근거: `docs/design/headless-reducer-p0-spike-2026-12-10.md`. P1+ 미구현.
- 2026-12-10: **reducer P1 (평가기 + 패리티)**. `observe.ts`(reducer→게이머 `Observation`)·`evaluate.ts`+
  `evaluate_cli.ts`(`npm run headless`)로 시드×등급 스윕, **게이머 `log/stall/analyze` 재사용**(새 스키마 없음),
  `runReducer` 에 per-step hook. **3000런 3.7초**(1.23 ms/run, 129,638 스텝, 정체 0). 게이머 패리티(20시드,
  loot=value): g1–g3 clear Δ0, **g4 +5·g6 +4**. 갈라짐 1차 원인=**표면 차이**(게이머는 프리런+Data Vault
  크롤, play_policy 는 크롤 없음). 런 레벨 골든을 평가기 회귀 가드로 확장. **P2 전 위험**: 헤드리스 정책의
  브라우저 **전이** 우려. 근거: `docs/design/headless-reducer-p1-2026-12-10.md`. P2/P3/LLM 미구현.
- 2026-12-10: **전이 검증(미션 전용 + 크롤 가설 기각)**. 게이머에 `--no-crawl`(금고 다이빙 후 크롤 즉시
  이탈)·`--no-dive`(금고 제외) 실험 플래그(기본 불변) 추가. 같은 20시드 g4/g6: 크롤 스텝 59.5→2.5(g4)로
  제거했으나 **클리어 불변**(g4 8→8, g6 0→0) → **크롤 가설 기각**. `--no-dive` 는 보드 주행을 깨(14/20
  정체) 교란. 남는 원인=정책 표현 차이+RNG 순서. headless 는 **미션 전용 도구**(프리런·크롤 없음, 전이
  검증 필수)로 문서 명시. 근거: `docs/design/headless-reducer-mission-only-2026-12-10.md`. P2 미구현.
