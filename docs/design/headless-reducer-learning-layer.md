# 헤드리스 reducer 학습 레이어 — 설계 제안서 (초안)

**상태**: 🟡 **초안 (제안)** · 작성 2026-12-09 · 요청: 디스패치 "reducer 설계안"(B)
**P0 결과 (2026-12-10)**: ✅ 완료 — `headless-reducer-p0-spike-2026-12-10.md`. 어댑터가 `playRun` 을
**18/18 byte-identical** 재현, 골든 diff 0, **1000런 0.43초**(~115,000×/스텝). **설계 수정점**: R1의
"골든이 playRun 을 지킨다"는 **틀렸다**(밸런스 골든은 전투 레벨) → **런 레벨 골든**을 신설했다. P1+ 미구현.
**P1 결과 (2026-12-10)**: ✅ 완료 — `headless-reducer-p1-2026-12-10.md`. 평가기+CLI(게이머 `log/stall/analyze`
재사용), **3000런 3.7초**(1.23 ms/run). 게이머 패리티(20시드): g1–g3 clear Δ0, **g4 +5·g6 +4**. 갈라짐 1차
원인=**표면 차이**(게이머는 프리런+Data Vault 크롤, 헤드리스는 안 걷는다). **P2 전 위험**: 정책 **전이** 우려.

**관련**: [P0 스파이크 결과](./headless-reducer-p0-spike-2026-12-10.md) · [P1 평가기 결과](./headless-reducer-p1-2026-12-10.md) ·
[ADR-0371](../wiki/decisions/0371-external-gamer.md) §2단계 · [ADR-0374](../wiki/decisions/0374-gamer-grade-matrix.md) ·
[ADR-0376](../wiki/decisions/0376-gamer-llm-brain.md) · [ADR-0377](../wiki/decisions/0377-gamer-repair-policy.md) ·
`docs/design/softlock-watch.md`

> 이 문서는 **설계만**이다. 코드·게임 규칙·밸런스·골든을 바꾸지 않는다. 구현은 별도 승인 후.

## 1. 범위 (Scope)

### 무엇을 만드나

게임 **바깥에서 reducer 를 직접 부르는** 두뇌(`PlayBrain`)와 러너를 만든다. 목표는 **정책 반복을 싸게**
만드는 것 — 브라우저(e2e·게이머) 없이 **수천 시드를 초 단위**로 돌려 정책을 측정·학습한다.

구성 요소(제안):

1. **리듀서 레벨 두뇌 인터페이스** — `GameState`(+ 문맥) → 행동(입력/선택). 기존 `web/scripts/gamer/brain.ts` 의
   `PlayBrain` 은 DOM 투영(`Observation`)을 받으므로 **그대로는 재사용 불가**하나, **개념·정책 함수
   (`policyKey`/`lootKey`/`worthRepairing`)는 공유**한다.
2. **헤드리스 러너** — `playRun` 류의 루프를 두뇌로 구동, 시드 고정, 스텝 상한(step budget) 사용.
3. **평가기** — N시드 × 등급별 **clear/death/timeout/`stall_intervals`** 집계. 기존
   `docs/design/gamer-baseline-2026-12-10.json` 스키마와 **같은 지표**를 내도록 맞춘다.
4. **(Phase 2+) 파라미터화된 두뇌 + 탐색 루프** — 임계값·가중치를 JSON "정책"으로 두고, 시드 집합에
   대한 점수(클리어율)로 탐색(그리드/랜덤/국소). **LLM/네트워크 없음.**

### 무엇을 하지 않나 (명시)

- **게이트가 아니다.** `wet_run_verify.py` 는 이 층을 돌리지 않는다(ADR-0371 §5, ADR-0374).
- **게임 규칙·밸런스·골든 변경 없음.** `balance:check`/`gear:check` 골든은 **byte-identical** 유지.
- **브라우저 게이머를 대체하지 않는다.** UI/DOM/터치/애니메이션/beat card 같은 **실제 화면 경로**는
  브라우저 게이머만 검증한다. 헤드리스는 **정책 공간 탐색**용이고, "화면 진실"의 근거가 아니다.
- **LLM 없음**(비용·결정론). LLM 두뇌(ADR-0376)를 **빠르게 재측정하는 발판**으로만 쓴다.

### ⚠ 미션 전용 한정 (2026-12-10, P1 실측)

**헤드리스는 미션(런 시작→종료)만 재는 도구다.**
- **프리런 화면**(jockey_select → 프롤로그 → mission_select → briefing → prep)을 걷지 않는다 — 런 시작
  상태에서 시작한다.
- **Data Vault 크롤을 하지 않는다**(`play_policy` 에 crawl/vault 코드가 없다).
- 따라서 **결과는 브라우저로 전이 검증이 필수**다. P1 패리티에서 headless 가 g4/g6 에서 브라우저보다
  **+5/+4 앞섰고** mean steps 가 **~4× 짧았다**. **전이 검증(2026-12-10)**: 그 격차의 원인으로 의심한
  **Data Vault 크롤은 기각**됐다 — 크롤을 제거해도 클리어율이 변하지 않았다(g4 8→8, g6 0→0). 남는 원인은
  **정책 표현 차이 + RNG 순서**다(`headless-reducer-mission-only-2026-12-10.md`). 헤드리스 수치를
  "게임 성능"으로 일반화하지 않는다.
- 근거: [P1 결과 §3](./headless-reducer-p1-2026-12-10.md).

### 기존 자산 (재사용)

| 자산 | 현재 역할 | 재사용 방식 |
|---|---|---|
| `web/scripts/play_policy.ts` `playRun(...)` | 정책 enum(CardPolicy/RoutePolicy/LootPolicy)으로 완주 1회 시뮬 | **두뇌 주입형으로 확장**하되 기존 enum = 명명된 두뇌로 유지 |
| `web/scripts/balance_sim.ts` `runSuite`/`simulateCombat`/`deckForGrade` | 전투·스위트 통계 | 시드 생성·등급별 덱 재사용 |
| `web/scripts/balance_harness.ts` · `balance_baseline.ts` | CLI `npm run balance` · 골든 `--check` | CLI 패턴·골든 경계 답습 |
| `web/scripts/gamer/log.ts` · `stall.ts` · `analyze.ts` | JSONL 스키마·정체 판정·보고서 | **동일 스키마/판정기**로 헤드리스 로그 산출 → 같은 `analyze` |
| `web/scripts/gamer/brain.ts` `worthRepairing`/`policyKey` | 휴리스틱 정책 | 리듀서 두뇌가 **같은 정책 함수**를 호출(단일 진실) |

## 2. 단계 (Phases)

각 단계는 **독립 커밋**이며, 앞 단계는 뒤 단계 없이도 유효하다.

### Phase 0 — 스파이크: 인터페이스 + 골든 불변 증명 (규모 **S**)

- `ReducerBrain` 인터페이스(예: `decide(state, ctx) → Action`, `record(...)`)를 추가한다.
- 기존 `play_policy` 의 enum 정책을 `ReducerBrain` **어댑터**로 감싼다(동작 동일). `playRun` 시그니처와
  골든 경로는 **건드리지 않는다**.
- 증명: 고정 시드 1개에서 **헤드리스 러너 결과 == 기존 `playRun` 결과**(상태 해시·행동 열 일치).
- 측정: `--runs 1000` 1등급 실행 시간(목표: 수 초~수십 초, e2e 대비 100배 이상).

**첫 한 걸음은 여기다** (§5).

### Phase 1 — 러너 + 평가기 + 게이머 패리티 (규모 **M**)

- CLI: `npm run headless -- --grade-matrix --runs N --seeds <range> --brain <name>` → 등급 매트릭스 +
  JSONL. 지표는 **게이머 기준선과 동일**(clear/death/timeout/`stall_intervals`, `mean_steps`).
- `analyze.ts` 재사용으로 md/csv 보고서 생성.
- **패리티 하네스**: 고정 시드 집합에서 헤드리스 두뇌의 결정 열 vs 브라우저 게이머의 결정 열을 비교하여
  **분기 보고서**(어디서·왜 갈리는지)를 낸다. 이게 "헤드리스가 게임을 정직하게 대표하는가"의 증거다.

### Phase 2 — 파라미터화된 두뇌 + 탐색(학습) (규모 **M–L**)

- 정책 임계값(예: repair 기준 HP%, 유니크 픽 처리, 경로 규칙)을 **JSON 파라미터**로 분리.
- 목적함수: 등급별 클리어율(+정체 0 제약). **held-out 시드 구간**으로 과적합 방지.
- 탐색: 그리드/랜덤/국소(no LLM, no network). 결과는 "정책 JSON" + 점수표로 커밋(선택).

### Phase 3 — 되먹임 (규모 **S–M**)

- 학습 임계값을 `web/scripts/gamer/brain.ts` 로 **수출**(단일 진실) — 게이머와 헤드리스가 같은 숫자를 쓴다.
- 빠른 러너로 **LLM 두뇌(ADR-0376) 프롬프트/모델 재측정**의 비용을 낮춘다(오프라인 배치).

### Phase 4 (선택) — 리듀서 스냅샷 심화 (규모 **M**)

- 크롤러(던전) 내부 상태를 리듀서 두뇌 문맥에 포함(ADR-0371 §확인하지 못한 것의 "던전 미투영" 해소).
- 이건 **정책 학습의 표현력**을 넓히는 것이지, 화면 검증을 대체하는 것이 아니다.

## 3. 위험 (Risks) 과 완화

| # | 위험 | 완화 |
|---|---|---|
| R1 | **골든 오염** — `playRun` 리팩터가 `balance:check` 경로를 흔든다 | 어댑터로 **동일 코드 경로** 유지, `playRun` 시그니처 불변, 골든 byte-identical 을 커밋 게이트로 |
| R2 | **대표성 격차** — 리듀서 ≠ 실제 UI(RNG 순서·beat card·터치·알람) | Phase 1 패리티 하네스로 **분기를 수치화**; "화면 진실은 브라우저" 원칙 고정 |
| R3 | **결정론** — 긴 런의 벽시계 idle alarm 이 death↔timeout 을 ±1 흔듦(기준선 관찰) | **step budget** 사용, 벽시계 의존 제거; 시드 고정 재실행 비교 |
| R4 | **과적합** — 20시드에 맞춘 정책 | held-out 시드 구간 + 등급별 분리 평가 |
| R5 | **범위 침식** — "학습"이 게임 밸런스 변경으로 번짐 | 게임 코드/골든 변경 금지 명문화; 정책은 게이머 두뇌에만 |
| R6 | **드리프트** — 두 두뇌(헤드리스/게이머)가 다른 규칙을 갖게 됨 | Phase 3 에서 `brain.ts` 정책 함수를 **공유**(단일 진실) |
| R7 | **비용/재현** — CLI·로그 스키마 중복 | `log.ts`/`analyze.ts` **재사용**, 새 스키마 금지 |

## 4. 예상 규모 (Estimate)

| 단계 | 규모 | 핵심 산출 |
|---|---|---|
| P0 스파이크 | **S** (~0.5–1일) | `ReducerBrain` + 어댑터 + 골든 불변 증명 + 타이밍 |
| P1 러너/평가/패리티 | **M** (~2–3일) | `npm run headless` + 패리티 분기 보고서 |
| P2 학습 | **M–L** (~3–5일) | 파라미터 두뇌 + 탐색 + held-out 점수표 |
| P3 되먹임 | **S–M** (~1–2일) | 정책 공유 + LLM 오프라인 재측정 배선 |
| P4 (선택) | **M** (~2일) | 크롤러 문맥 투영 |

전체 **L**. P0–P1 만으로도 "정책을 싸게 재는" 목적의 **대부분**을 얻는다(P2–P4 는 증분).

## 5. 첫 한 걸음 (First step — 구체적, 최소)

**Phase 0 스파이크, 커밋 1개, 게임·골든 불변:**

1. `web/scripts/headless/` (가칭) 에 `ReducerBrain` 인터페이스 추가.
2. 기존 `play_policy` 의 정책 선택을 `ReducerBrain` **어댑터**로 감싼다(동작 동일). `playRun`·골든 경로 불변.
3. 테스트: 고정 시드 1개에서 **헤드리스 러너 결과 == 기존 `playRun` 결과**(행동/상태 일치) 단언.
4. 측정: `--runs 1000`(g1) 실행 시간 기록(목표: 수 초~수십 초).
5. 회귀: `balance:check`·`gear:check` **byte-identical**, `npm test` 통과, `--full` 13/13.

> 이 스파이크는 **버릴 각오로** 만든다. 어댑터가 기존 경로와 동일함을 증명하지 못하면, 설계를
> "별도 리듀서 러너(패리티 하네스부터 시작)"로 뒤집는다.

## 6. 오너 결정 거리 (Open questions)

- **P2 학습 결과를 어디까지 반영하나** — 게이머 두뇌 임계값 자동 반영까지 갈지, 점수표만 남길지.
- **P4(크롤러 문맥)**를 P4 로 미룰지, P1 에 당길지(던전 정책 품질에 직결).
- 헤드리스 러너의 **출력 위치**(기준선 JSON 과 같은 폴더? 별도?)와 **커밋 여부**(정책 JSON 을 버전관리할지).

## 관련 문서

- [ADR-0371](../wiki/decisions/0371-external-gamer.md) — 게이머 1단계, "헤드리스는 2단계"
- [ADR-0374](../wiki/decisions/0374-gamer-grade-matrix.md) · [ADR-0376](../wiki/decisions/0376-gamer-llm-brain.md) · [ADR-0377](../wiki/decisions/0377-gamer-repair-policy.md)
- `docs/design/softlock-watch.md` — 정체 0 watch(헤드리스 러너가 재사용할 판정기; 별도 브랜치)
- `web/scripts/play_policy.ts` · `web/scripts/balance_sim.ts` · `web/scripts/gamer/{brain,log,stall,analyze}.ts`
