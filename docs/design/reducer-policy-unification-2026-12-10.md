# reducer P3 — 정책 표현 통일 스파이크 (2026-12-10)

**질문**: 헤드리스 reducer(학습/평가)와 실제 게이머(`play_policy.ts`, `gamer/brain.ts`)가 **서로 다른
형태의 정책/결정 표현**을 쓰는 지점을 찾아, 하나의 표현으로 통일할 **타당성**을 측정한다. **구현 전환이 아니다.**

**결론**: **조건부 예.** 두 표현은 **같은 상태에서 97.1% 같은 행동**을 고른다(100시드·26,074스텝) — 즉
**의미는 거의 같고 표현만 둘**이다. 남은 2.9%는 **두 개의 잘 정의된 규칙 차이**(보드 타깃 선택, loot
터미널 처리)다. 통일은 가치가 있으나 **순수 이름 바꾸기가 아니라 "행동 reconciliation" 리팩터**다 →
런 레벨·밸런스·기어 골든으로 보호하며 단계적으로.

> **P3.1 완료 (2026-12-10)**: 1단계를 실행했다 — `actionContext`/`ActionContext` 와 `PolicyOptions` 를
> 새 공유 모듈 **`web/scripts/policy_context.ts`** 로 추출(동작 불변). `gamer/brain.ts` 는 그 모듈을
> import·재export 하고 `Brain` 의 옵션 타입이 `PolicyOptions` 가 됐다; 헤드리스 `agreement.ts` 도 같은
> 모듈에서 `actionContext` 를 읽는다. **리팩터 전후 동일성 실측**: `agreement_cli 100` = **97.1%
> (25309/26074, 불일치 분류 동일)** 로 **byte-identical**, 런 레벨 골든(`headless_reducer.test.ts`)·`npm test`
> 4844·`balance:check`·`gear:check` 통과. §4 의 P3.2(규칙 2개 reconciliation)·P3.3(키 뷰) 는 그대로 남는다.

## 0. 시작 정리 (디스패치 0)

- **미커밋 `docs/design/verification-report.md`**: `git diff` 결과 **검증기 `--full` 실행 산출물**이다
  (시간 12-06→12-10, 버전 3.3.0→3.4.0, 게이트 11/11→13/13, `1d_typecheck`/`1e_lint` 섹션 추가). 코드/설계
  변경이 아니라 검증 실행 부산물 → **임의 커밋/폐기하지 않고 사용자에게 보고만**(지시 준수).
- **상태 요약**: [`reducer-track-state-2026-12-10.md`](./reducer-track-state-2026-12-10.md) (세션 리셋 대비).

## 1. 현재 정책 표현 목록화

| 소비자 | 입력 | 행동 집합 | 선택 이유 로그 | 옵션 표현 |
|---|---|---|---|---|
| `play_policy.policyBrain` (러너용 어댑터) | `GameState` | **`GameAction[]`**(한 스텝에 여러 개; 예: matrix 이동×k + confirm) | **없음**(이유 미기록) | `card/route/loot` enum + `iceLimit`/`grade` |
| `gamer/brain.ts policyKey`/`Brain` | **`Observation`**(DOM 투영: screen·state·ui·dungeon·missionSelect) | **`GamerKey` 하나**(키보드 키) | `Decision{keys, reason:"policy {ctx} → {key}", source}` | `targetGrade`/`lootPolicy`/`touch`/`noDive`/`noCrawl` |
| `headless`(`evaluate.ts`+`reducer_brain.ts`) | `GameState` | `GameAction[]`(policyBrain 재사용) | **게이머 `log.ts` 스키마**(`reason:"policy"`, `source:"policy"`) | 위 enum(policyBrain 것) |

- **공통 근거**: 셋 다 "그럴듯한 플레이어" 하나를 표현한다(ADR-0371). `actionContext`(brain.ts)가 화면/페이즈를
  한 문맥으로 분류하고 `policyKey`가 그 위에서 키를 고른다; `policyBrain`은 같은 의도를 **리듀서 액션**으로
  표현한다; `headless`는 `policyBrain`을 감싸 **게이머 로그 스키마**로 기록한다.
- **차이 3축**: ⑴ **입력 타입**(`GameState` vs `Observation` — `observeHeadless`로 상호 변환 가능),
  ⑵ **행동 타입**(리듀서 `GameAction` vs 키보드 `GamerKey` — 게임의 `KEYBOARD_MAPPING`이 다리),
  ⑶ **선택 로그/이유**(play_policy는 없음, 게이머는 이유 문자열, headless는 게이머 스키마 재사용).

## 2. 통일 후보 (스케치)

### 안 A — 공통 `Policy` 인터페이스 (canonical = **action-level**, `GameState`)
`interface Policy { decide(state: GameState): { actions: GameAction[]; reason: string; source: DecisionSource } }`.
`policyBrain` 이 canonical 구현이 되고, 게이머는 **(a)** `observeHeadless` 로 상태를 투영해 같은 `Policy` 를
부르고 **(b)** 그 결과 액션을 **역방향 키 맵**(`GameAction → GamerKey`, 예: confirm→"Enter", move_south→
"ArrowDown", select_program{n}→"n")으로 바꿔 브라우저에 주입한다.
- 변경 파일(추정): `play_policy.ts`(canonical 노출), `brain.ts`(`policyKey` 를 canonical 의 **키 뷰**로 격하),
  `gamer.ts`(액션→키 주입), `args.ts`/tests. **5~7 파일, + 테스트 다수.**
- 위험: **중간~높음** — 역방향 키 맵(1:1 아님), **보드 배칭**(policyBrain 은 한 스텝에 이동×k+confirm; 게이머는
  키 하나씩), 그리고 §3 의 **행동 차이 2개를 한쪽으로 확정**해야 함(그 경로의 동작이 바뀜).
- 테스트 영향: `gamer_brain.test.ts`(29+) 재작성 가능성, 게이머 등급 매트릭스·기준선 재측정 필요.

### 안 B — 최소 통일 (컨텍스트 + 옵션 타입만 공유)
`actionContext`(이미 brain.ts 에 있고 `policyKey`·`legalKeys` 가 공유) + **공통 옵션 타입**(`PolicyOptions`)을
한 모듈로 빼고, `policyKey`(키 뷰)와 `policyBrain`(액션 뷰)을 그 위의 **얇은 두 뷰**로 유지.
- 변경 파일(추정): `brain.ts`(분류기 이동/재노출), `play_policy.ts`(옵션 타입 import). **2~3 파일.**
- 위험: **낮음** — 동작 불변(골든이 증명). 단 **두 결정 구현은 그대로 남는다**(완전 통일 아님).
- 테스트 영향: 거의 없음(순수 이동).

## 3. 측정 — 동일 상태 행동 일치율

`web/scripts/headless/agreement.ts`(+`_cli`) — 읽기 전용 관찰. 헤드리스 `policyBrain` 으로 런을 돌리며
**매 스텝의 상태**에서 게이머처럼 투영(`observeHeadless`)해 `policyKey` 가 누를 키를 구하고, 게임의
**`KEYBOARD_MAPPING`** 으로 액션화한 뒤, 그 스텝 헤드리스의 **첫 액션**과 정규화해 비교한다
(`use_program{id}`·`select_program{slot}` → `program:<slot>` 로 동일 토큰화).

**실행** (`npx tsx scripts/headless/agreement_cli.ts 100`):
```
agreement: 100 seeds x 6 grades (loot=value)
  steps compared: 26074
  same first action: 25309 (97.1%)
  gamer had no opinion (null): 0

by context:
  combat     13715/13715  (100.0%)
  unknown     2346/2346   (100.0%)
  board       7402/7802   ( 94.9%)
  loot        1846/2211   ( 83.5%)

top disagreements:
  board   move_south      vs confirm     400
  loot    confirm         vs program:4   270
  loot    confirm         vs program:1    95
```

- **97.1% 일치** (20시드 5245스텝에서도 동일 97.1% — 안정적). combat·기타 화면은 **100%**.
- **불일치 상위 2사유** (코드 대조로 원인):
  1. **board — headless `move_south` vs gamer `confirm` (400)**: 두 정책의 **보드 타깃 선택이 다르다**.
     게이머는 `nearestVault ?? nearestEncounter`(brain.ts)로 목표를 정하고, headless 는 `objective(state,
     routePolicy, …)`(play_policy)로 정한다. 타깃이 다르면 headless 는 하이라이트를 옮기려 `move_south` 를,
     게이머는 이미 목표에 하이라이트가 있어 `confirm` 을 낸다. → **정책 규칙 차이(단순 배칭 아님).**
  2. **loot — headless `confirm` vs gamer `program:4`(repair)/`program:1` (365)**: **loot 터미널 처리 차이**.
     headless(`policyBrain`)는 `isTerminalNode` 면 아무것도 안 집고 `confirm` 한다; 게이머(`lootKey`)는
     터미널 여부를 **보지 않고** `worthRepairing` 이면 슬롯 4(repair), 아니면 1(첫 카드)을 누른다. →
     **정책 규칙 차이.**

## 4. 결론 — 조건부 예

- **통일 가치: 있다(조건부).** 97.1% 일치 = 두 표현이 **사실상 같은 정책**이다. 통일은 의미 변경이 아니라
  **표현 정리**이므로, 게임 규칙을 안 건드리고 할 수 있는 범위가 크다.
- **단, 순수 리네임이 아니다.** 남은 2.9%가 **두 규칙 차이**(보드 타깃, loot 터미널)라, 통일하려면 **어느 쪽을
  canonical 로 확정**해야 하고 그 경로의 동작이 바뀐다 → **행동 reconciliation 리팩터**.
- **단계 계획**:
  - **P3.1 (낮은 위험)**: 안 B — `actionContext` + `PolicyOptions` 를 공유 모듈로. **동작 불변**(골든이 증명).
  - **P3.2 (중간)**: 차이 2개를 **canonical 로 확정**한다. 권장 canonical = headless `policyBrain`(미션 정책:
    `objective` 타깃, `isTerminalNode` loot). 확정 후 **게이머 등급 매트릭스 재측정** + 기준선 diff 보고(오너 결정).
  - **P3.3 (중간)**: `policyKey` 를 canonical 의 **키 뷰**로 격하; `gamer.ts` 는 액션→키 역맵으로 주입.
- **롤백**: 브랜치 revert. 가드 = 런 레벨 골든(`playrun.golden.json` — P0/P1 평가기 회귀 가드), `balance.golden.json`/
  `gear.golden.json`, 그리고 P1 패리티 표. 각 단계는 **독립 커밋**이라 하나씩 되돌릴 수 있다.
- **전이 주의(P1/mission-only)**: canonical 을 headless 로 잡으면 게이머가 **크롤·프리런 표면**을 어떻게
  다룰지 함께 정해야 한다(headless 는 미션 전용). 통일은 *결정 규칙*만이지 *표면*까지는 아니다.

## 확인하지 못한 것 (정직하게)

- **`policyKey` vs `policyBrain` 의 "의도된" 관계**는 코드 주석(ADR-0371 "같은 정책의 두 표현")에 근거했고,
  두 함수가 원래 **한 곳에서 파생**됐다는 문서적 증거는 못 찾았다(각각 독립 구현으로 보임).
- **board 불일치의 구체 타깃 노드**는 세어보지 않았다(`objective` 가 비공개 함수라 직접 호출 불가; 불일치
  표 + 코드 대조로 원인을 추정). "같은 노드를 향해 이동 방식만 다름"인지 "다른 노드를 향함"인지는 미분해.
- **loot 터미널에서 게이머의 `1`/`4` 가 게임상 no-op 인지**는 확인하지 않았다(터미널 loot 에서 select 가
  의미 있는지 미검증). 원인(규칙 차이)만 확정.
- 통일 **구현은 하지 않았다**(스파이크). 변경 파일 수·위험은 코드 대조 기반 **추정**이다.

## 관련 문서
- [`reducer-track-state-2026-12-10.md`](./reducer-track-state-2026-12-10.md) · [설계안](./headless-reducer-learning-layer.md) · [P1](./headless-reducer-p1-2026-12-10.md) · [전이 검증](./headless-reducer-mission-only-2026-12-10.md)
- 코드: `web/scripts/headless/agreement.ts`, `web/scripts/play_policy.ts`, `web/scripts/gamer/brain.ts`
