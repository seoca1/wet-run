# ADR-0374: 외부 게이머 3a — 등급 매트릭스로 밸런스 신호 만들기

**상태**: Accepted (오너: 디스패치 *"게이머 3a 등급 매트릭스"*, 2026-12-08)
**날짜**: 2026-12-08
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (검증 도구)

## 컨텍스트 (Context)

외부 게이머 2a/2b 는 두뇌가 **항상 최저 등급 미션**을 골라 5/5 클리어한다 — 진행 검증에는 충분하지만
난이도 변화를 볼 수 없다. 같은 도구로 등급을 고정해 클리어율/사망률을 재면 "그럴듯한 플레이어" 기준의
회귀 신호가 된다. 밸런스 골든은 시드 고정 전투 시뮬레이션이라 크롤·상위 화면을 보지 못한다.

## 결정 (Decision)

**두뇌의 미션 선택 등급을 고정할 수 있게 하고, 등급 × 시드 매트릭스를 돌려 기준선과 비교한다.
게이트는 아니다.**

1. **`--grade <low|mid|high|N>`** (`web/scripts/gamer/args.ts`, `brain.ts`): 두뇌가 고르는 미션 행을
   지정 등급에 **가장 가까운** 행으로 고정한다(`pickGradeIndex` — 동점은 앞 행). `N` 은 절대 등급,
   `low|mid|high` 는 카탈로그에 존재하는 등급 밴드의 min/중간/max. **기본값은 미지정 = 최저 등급**
   (2a/2b 동작 그대로).
2. **`--grade-matrix`** (`gamer.ts`): 카탈로그의 스프롤 등급 × 시드로 돌리고 `grade_matrix.md/csv`
   를 만든다 — 등급별 clear/death/timeout/softlock/stall, 평균 스텝, **어디서 끝났나**(final context),
   정체 구간 수. 시드는 등급마다 **동일**하므로 차이는 등급에서 온다.
3. **`--write-baseline <path>`** / **`--compare <path>`**: 측정값을 기준선 JSON 으로 쓰고(커밋:
   `docs/design/gamer-baseline-2026-12-08.json`), 이후 실행을 기준선과 표로 비교한다.
4. **해석 규칙**: **등급이 높아 클리어율이 낮은 것은 결함이 아니다.** 비정상 신호만 "발견"이다 —
   정체/소프트락, 등급이 올라가도 비정상적으로 100%, 특정 화면에서만 사망 집중. **게임은 고치지 않는다.**
5. `wet_run_verify.py` 불변. 골든 불변.

## 결과 (Consequences)

**실측 매트릭스** (desktop/keyboard · 5시드 20261206–10 · 등급 1–6):

| grade | runs | clear | death | mean steps | stall intervals |
|---|---|---|---|---|---|
| 1 | 5 | 5 | 0 | 167 | 0 |
| 2 | 5 | 5 | 0 | 196 | 0 |
| 3 | 5 | 3 | 2 | 200 | 0 |
| 4 | 5 | 0 | 5 | 123 | 0 |
| 5 | 5 | 0 | 5 | 132 | 0 |
| 6 | 5 | 0 | 5 | 141 | 0 |

- **단조 난이도** — 1–3 클리어, 4–6 전멸. "그럴듯한 플레이어" 기준으로 합리적이며 **결함 신호 없음**.
- **정체 0 · 소프트락 0** (모든 등급). 사망은 모두 `menu|dead/defeat`(전투 패배)로, 특정 화면에
  몰리지 않는다.
- **결정론**: 같은 입력 2회에서 **결과 분포가 동일**했다(5/5/3/0/0/0). 다만 **`mean_steps` 는 ±~10
  흔들린다** — 런의 COST/알람이 **벽시계**로 오르는 idle alarm 때문이며(시드로 고정 불가), 이는
  soak 이 이미 문서화한 성질이다. 그래서 기준선의 강한 신호는 **결과 분포**이고 `mean_steps` 는 참고값이다.

**장점**
- 등급별 회귀 신호를 얻었다 — 골든이 못 보는 계약/상위 화면 진행을 "그럴듯한 플레이어" 기준으로 잰다.
- 도구·게임 모두 변경 최소(게임 0줄). 기준선이 커밋되어 이후 실행을 표로 비교한다.

**비용 / 리스크**
- **최적 플레이 지표가 아니다** — 휴리스틱 두뇌의 성적이며, 사람/최적 플레이와 다르다. ADR·문서에 명시.
- `mean_steps` 는 결정론적이지 않다(위). 비교는 결과 분포 중심으로 읽어야 한다.
- 등급 N 은 카탈로그에 없어도 "가장 가까운" 행으로 매핑되므로, 존재하지 않는 등급을 재면 이웃 등급을 잰다.

## 구현 상태 (2026-12-08)

**Status**: ✅ Implemented

**Evidence**:
- `web/scripts/gamer/args.ts` — `parseGradeSpec` · `--grade` · `--grade-matrix` · `--write-baseline` · `--compare`
- `web/scripts/gamer/brain.ts` — `pickGradeIndex` · `missionSelectKey(ms, target)` · `Brain({targetGrade})`
- `web/scripts/gamer/log.ts` — `StartRecord.grade`
- `web/scripts/gamer/analyze.ts` — `gradeMatrix` · `renderGradeMatrix` · `gradeMatrixCsv` · `baselineDoc` · `compareBaseline` · `renderComparison`
- `web/scripts/gamer/gamer.ts` — `sprawlGrades` · `resolveGradeSpec` · 런 목록(`SessionRun`) · 등급 매트릭스 모드
- `web/tests/gamer_grade_matrix.test.ts` · `gamer_viewer.test.ts` (파싱)
- 기준선: `docs/design/gamer-baseline-2026-12-08.json`

## 확인하지 못한 것 (정직하게)

- **portrait/터치 경로의 등급 매트릭스**는 돌리지 않았다(desktop/keyboard 만). 도구는 `--viewport` 를
  그대로 받으므로 가능하지만, 시간·불필요로 생략.
- **`mean_steps` 의 벽시계 변동**은 없애지 못했다(게임의 idle alarm — 게임 수정 금지).
- **등급 4–6 전멸의 "적정성"**은 판단하지 않는다 — 설계 의도 대비는 밸런스 결정이며 이 도구의 범위 밖.

## 관련 결정

- ADR-0371/0372/0373 (외부 게이머 1·2a·2b — 이 ADR 이 그 도구 위에 등급 축을 더한다)
- ADR-0333/0336 (밸런스/기어 골든 — 등급 매트릭스가 못 보는 것을 이 도구가 본다, 게이트는 아님)

## 변경 이력

- 2026-12-08: Accepted (디스패치 "게이머 3a"). `--grade`·`--grade-matrix`·기준선 비교 구현.
- 2026-12-09: **기준선 대체 표시** — `docs/design/gamer-baseline-2026-12-08.json`(card, 5시드)과
  이후 `docs/design/gamer-baseline-2026-12-09.json`(value, 20시드)은
  [ADR-0377](./0377-gamer-repair-policy.md)을 거쳐 **`docs/design/gamer-baseline-2026-12-10.json`**
  (value, 20시드, ADR-0378 반영)이 **현행 기준선**이다. 옛 파일들은 삭제하지 않고 유지한다(비교용).
  §결정·§구현 상태는 불변.
