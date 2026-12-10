# reducer 트랙 — 상태 요약 (2026-12-10)

> 세션 리셋 대비 상태 스냅샷. reducer(헤드리스 학습/평가) 트랙이 지금 어디까지 왔고, 무엇이 머지됐고,
> 무엇이 in-flight 인지. 게임 트랙(`Game/wet_run`)의 다른 작업과 독립.

## 머지된 것 (main `466237e3` 이후)

| 단계 | 내용 | 커밋/머지 |
|---|---|---|
| **P0 스파이크** | `ReducerBrain`+`runReducer`, `play_policy.policyBrain` 어댑터, 런 레벨 골든(`playrun.golden.json`). `playRun` 이 러너로 위임. 어댑터 18/18 byte-identical, 1000런 0.43초 | `2662708a` 계열 |
| **P1 평가기** | `observe.ts`(reducer→게이머 `Observation`)·`evaluate.ts`·`evaluate_cli.ts`(`npm run headless`). 게이머 `log/stall/analyze` 재사용. 3000런 3.7초. 게이머 패리티(20시드) g1–g3 Δ0, g4 +5·g6 +4 | `23233819` 계열 |
| **전이 검증** | `--no-crawl`/`--no-dive` 게이머 플래그. 크롤 제거해도 클리어 불변 → **크롤 가설 기각**. headless = **미션 전용**(프리런·크롤 없음, 전이 검증 필수) 문서 명시 | `8143c0e7` 계열 (`1f92f358`) |
| ICE 게이트 힌트 | `encounterGateMessage` 에 성장 힌트 1문장 (ADR-0323) | `466237e3` 계열 (`035f781f`) |

## 핵심 문서
- 설계안 `docs/design/headless-reducer-learning-layer.md` (§1 "⚠ 미션 전용 한정" 포함)
- `docs/design/headless-reducer-p0-spike-2026-12-10.md` · `headless-reducer-p1-2026-12-10.md` · `headless-reducer-mission-only-2026-12-10.md`
- 코드: `web/scripts/headless/`(`reducer_brain`·`observe`·`evaluate`·`evaluate_cli`·`cases`·`gen_golden`·`bench_reducer`), `web/scripts/play_policy.ts`(`initialRunState`·`policyBrain`·`playRun`)

## In-flight (2026-12-10 세션)
- **P3 정책 표현 통일**: 스파이크 완료(97.1% 일치, 조건부 예) → **P3.1 완료**(`policy_context.ts` 로
  `actionContext`+`PolicyOptions` 추출, 동작 불변·agreement byte-identical). 다음: **P3.2**(보드 타깃·loot
  터미널 규칙 reconciliation, 게이머 매트릭스 재측정), **P3.3**(`policyKey` 를 canonical 키 뷰로).
  브랜치: 스파이크 `wetrun/reducer-p3-spike`(머지됨), P3.1 `wetrun/reducer-p3-1`.
- **P2(파라미터 두뇌 + 탐색/학습)** — 미착수.
