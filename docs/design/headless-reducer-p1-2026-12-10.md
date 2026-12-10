# 헤드리스 reducer — P1 (평가기 + 게이머 패리티) 결과 (2026-12-10)

**범위**: [설계안](./headless-reducer-learning-layer.md) P1 (+ P0 노트의 수정점 반영). (1) 러너+평가기 —
시드×등급 대규모 스윕 CLI, **게이머의 `log.ts`/`stall.ts`/`analyze.ts` 재사용**(새 스키마 없음). (2) 게이머
패리티 — 같은 시드에서 headless 를 브라우저 게이머 기준선(`gamer-baseline-2026-12-10.json`)과 비교,
갈라짐 원인 가설. (3) 런 레벨 골든을 평가기 회귀 가드로 확장. **하지 않음**: P2/P3/LLM, 게임·밸런스·골든
변경, 게이트화, `src/` 변경. 게이트 아님.

**결론**: 평가기·CLI 동작. **3000런 3.7초**(1.23 ms/run). 같은 20시드에서 clear 는 **g1–g3 Δ0, g4 +5,
g6 +4**(headless 우세). 갈라짐의 1차 원인은 **표면 차이** — 게이머는 프리런 화면 + **Data Vault 크롤**을
걷고, 헤드리스 enum 정책은 **둘 다 하지 않는다**.

> ⚠ **미션 전용 도구 (한정)**: headless 는 **런 시작→종료만** 잰다 — **프리런 화면**(jockey_select →
> 프롤로그 → mission_select → briefing → prep)도 **Data Vault 크롤**도 걷지 않는다. 결과를 **브라우저로
> 전이 검증하기 전에는 일반화하지 않는다**(§3 갈라짐, 전이 검증: `headless-reducer-mission-only-2026-12-10.md`).

## 1. 만든 것 (web/scripts/headless/)

- `observe.ts` — `observeHeadless(GameState)` → 게이머의 `Observation`(같은 스키마, DOM 대신 reducer).
  `HEADLESS_SCREEN="run"`, `actionLabel`(리듀서 액션 → 스키마의 `input.keys`).
- `evaluate.ts` — `runMission`(러너, 게이머 스키마로 로깅) · `sweep`(시드×등급) · `closestMission`(게이머
  `pickGradeIndex` 와 같은 행 선택) · `sprawlMissions`.
- `evaluate_cli.ts` — `npm run headless -- --runs N --loot value --out … --compare <baseline>`
  → `grade_matrix.{md,csv,jsonl}` (게이머 `analyze` 로 생성).
- `reducer_brain.runReducer` 에 **선택적 per-step hook** 추가(같은 루프, 로깅만). P0 동작 불변.
- 게임 코드(`src/`) 무변경. 기존 골든 무변경.

## 2. 성공 기준 (수치)

### (1) 스윕 소요 시간
| 스윕 | 런 | 시간 | 런당 | 스텝 | 스텝당 |
|---|---|---|---|---|---|
| 20시드×6등급 | 120 | 193 ms | 1.61 ms | — | — |
| **500시드×6등급** | **3000** | **3698 ms** | **1.23 ms** | **129,638**(43.2/런) | **0.0285 ms** |

- 로깅 포함(JSONL 129,638 스텝). P0(로깅 없음)의 0.007 ms/step 대비 로깅 비용이 대부분.
- 브라우저 게이머 ~0.8 s/step 대비 **~28,000×/스텝**(로깅 포함). **정체 구간(stall intervals) 전 등급 0** —
  enum 정책은 정체하지 않는다.

### (2) 게이머 패리티 표 (같은 20시드 20261206–25, `loot=value`, 게이머 `policyKey` vs enum `policyBrain`)
| grade | headless clear/death | 게이머 base clear/death | Δclear | headless mean steps | base mean steps |
|---|---|---|---|---|---|
| 1 | 20 / 0 | 20 / 0 | **0** | 14 | 163 |
| 2 | 20 / 0 | 20 / 0 | **0** | 22 | 202 |
| 3 | 15 / 5 | 15 / 5 | **0** | 49 | 224 |
| 4 | 13 / 7 | 8 / 12 | **+5** | 54 | 287 |
| 5 | 0 / 20 | 0 / 20 | **0** | 70 | 152 |
| 6 | 4 / 16 | 0 / 18(+2 timeout) | **+4** | 54 | 227 |

- 넓은 표본(headless 500시드): g1 500/500, g2 500/500, g3 318/500, g4 298/500, g5 23/500, g6 156/500.
  (게이머 기준선은 20시드뿐이라 위 20시드 표가 같은 시드 비교다.)

### (3) 갈라짐 원인 (가설, 근거 포함)

> **정정 (2026-12-10)**: 아래 ①(표면)·②(크롤) 중 **② 크롤은 격리 측정에서 기각**됐다 — 크롤 순효과를
> 제거해도 클리어율이 **변하지 않았다**(g4 8→8, g6 0→0). 남는 원인은 **정책 표현 차이 + RNG 순서**다.
> 근거: [`headless-reducer-mission-only-2026-12-10.md`](./headless-reducer-mission-only-2026-12-10.md).
1. **표면 차이 — 가장 큰 원인(mean steps ~4× 차)**: 게이머 스텝에는 ① 프리런 화면(jockey_select → 프롤로그
   → mission_select → briefing → prep)과 ② **Data Vault 크롤**(던전, 최대 90턴)이 포함된다. 헤드리스는
   런 시작 상태부터 시작하고(프리런 없음) `play_policy` 에 **crawl/vault 코드가 없다**(grep: play_policy 에
   `nearestVault`/`dungeon` 없음) → 크롤을 **하지 않는다**. 그래서 mean steps 가 14 vs 163 처럼 벌어진다.
2. **Crawl 이 생존을 깎는다(가설)**: 게이머의 `brain.ts policyKey` 는 `nearestVault(st) ?? nearestEncounter(st)`
   로 **금고를 먼저 다이빙**한다(초기 프로필은 항상 다이브). 크롤은 HP 를 소모하므로 **g4·g6 클리어가 낮을**
   수 있다 — headless(크롤 없음)가 g4 +5, g6 +4 우세인 것과 일치. (직접 격리 측정은 안 함 — 가설.)
3. **RNG 순서**: 게이머의 추가 스텝(크롤·프리런)이 서로 다른 난수를 소비 → **같은 시드라도 전투 순서가 다르다**.
   g4/g6 의 차이는 이 순서 차이 + 크롤 HP 비용의 합성일 수 있다.
4. **핵심 결정은 대체로 일치**: loot(`value`=저체력 시 repair, `worthRepairing` 공유), 전투(강한 카드),
   보드 목표(최근접 encounter)는 같은 규칙. 따라서 1차 갈라짐은 **정책 결정이 아니라 표면(크롤·프리런)** 이다.

## 3. 설계안 P2 착수 전 확인할 위험 (갱신)

- **R-전이(신규)**: 헤드리스 정책은 **크롤·프리런을 안 걷는다**. 헤드리스에서 학습/측정한 정책이 브라우저
  게이머로 **전이되지 않을 수 있다**(g4/g6 clear 가 이미 +5/+4 다름). P2 는 (a) 크롤·프리런을 헤드리스
  표면에 넣거나, (b) 헤드리스를 "미션만" 재는 도구로 **명시**하고 전이를 별도 확인해야 한다.
- **R1(골든) 갱신**: 런 레벨 골든(`playrun.golden.json`)이 이제 **평가기 회귀 가드**로 확장됐다(테스트가
  `runMission` 을 골든과 대조). P2 의 두뇌 변경은 이 골든을 **깨면 안 된다**(기존 정책 경로).
- **R6(드리프트) 유지**: `policyKey`(게이머) ↔ `policyBrain`(헤드리스) 는 여전히 **두 표현**. P3 통일 전까지
  P2 는 `policyBrain` 만 만진다.
- **샘플 크기**: 게이머 기준선은 20시드뿐 — 패리티 표의 Δ 는 점추정. 넓은 비교가 필요하면 게이머 스윕을
  다시 돌려야 한다(비쌈). 헤드리스는 수천 시드가 싸다.

## 확인하지 못한 것 (정직하게)

- **크롤이 생존을 깎는다는 것은 가설**이다(헤드리스가 크롤을 안 하므로 직접 격리 측정 불가). 정황: play_policy
  무-crawl, g4/g6 우세.
- 패리티는 **20시드**(게이머 기준선의 표본) — Δ 는 점추정.
- **프리런 포함** 여부를 수치로 분해하지 않았다(게이머 로그를 다시 뜨지 않음).
- P2/P3/LLM 미구현.

## 관련 문서

- [설계안](./headless-reducer-learning-layer.md) · [P0 스파이크](./headless-reducer-p0-spike-2026-12-10.md) · [ADR-0371](../wiki/decisions/0371-external-gamer.md) §2단계
- `web/scripts/headless/{observe,evaluate,evaluate_cli,reducer_brain}.ts` · `web/tests/headless_evaluate.test.ts`
- `docs/design/gamer-baseline-2026-12-10.json` (게이머 기준선)
