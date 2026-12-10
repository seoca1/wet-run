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
- **P3 정책 표현 통일 스파이크** (브랜치 `wetrun/reducer-p3-spike`): 세 소비자(`play_policy`, `gamer/brain.ts`,
  `headless`)의 정책/결정 표현 차이를 목록화하고, 동일 상태에서 결정 일치율을 측정, 통일 타당성을 판정한다.
  산출물: `docs/design/reducer-policy-unification-2026-12-10.md`, `web/scripts/headless/agreement.ts`. **구현 전환 아님**(스파이크).

## 열린 이슈 / 사용자 보고 필요
- `Game/wet_run` 워크스페이스에 미커밋 `docs/design/verification-report.md` 변경이 있다 — **검증기 `--full`
  실행 산출물**(타임스탬프 12-06→12-10, 버전 3.3.0→3.4.0, 게이트 11/11→13/13 + 1d/1e 섹션 추가). 임의
  폐기/커밋하지 않고 **사용자 판단 대기**(디스패치 지시).

## 다음 후보
- P3 결론이 "조건부/예"면: 정책 표현 통일 단계 계획(공통 `Policy` 인터페이스 + 어댑터, 롤백=골든/런 골든).
- P2(파라미터 두뇌 + 탐색/학습) — 미착수.
