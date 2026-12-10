# reducer P3.2 사전 조사 — 불일치 2.9% 원인 분해 (2026-12-10)

**질문** (디스패치): 직전 P3 스파이크에서 원인만 짚고 "확인하지 못함"으로 남긴 두 가지를 실측으로 분해한다.
⑴ **보드 불일치(400/7802)**: 두 정책이 *같은 노드를 향하는데 이동만 다른가*, *다른 노드를 향하는가*?
⑵ **전리품 불일치(365/2211)**: 게이머가 터미널 노드에서 누르는 슬롯(1/4)이 **no-op 인가**, 효과가 있는가?
**측정만 — 동작 변경 없음.**

**결론**:
- **⑴ 보드: 전부 "같은 목표 노드, 다른 첫 홉"**(400/400, 100%). 타깃 선택이 아니라 **최단경로 첫 걸음의
  동점 처리** 차이다(`nextStep` vs `firstHop`). 진행/클리어 영향은 사실상 없다(둘 다 같은 노드로 한 걸음).
- **⑵ 전리품: 게이머의 슬롯 입력은 no-op 이 아니다**(터미널 365/365, 비터미널 1846/1846 모두 상태 변화
  100%). 터미널(보스/막다른 길, ADR-0279)에서 게이머는 **마지막 보상을 챙기고**, headless 는 confirm 으로
  **건너뛴다** — 클리어는 같고 **최종 상태(deck/HP)**만 다르다.

## 방법

`web/scripts/headless/disagreement_probe.ts`(+`_cli`) — 읽기 전용. 헤드리스 `policyBrain` 으로 런을 돌리며
매 스텝 게이머처럼 투영(`observeHeadless`)→`policyKey` 키→게임 `KEYBOARD_MAPPING` 으로 액션화해 비교(P3
스파이크와 동일). 불일치 스텝에서:
- board: 두 정책의 **목표 노드**를 뽑는다 — 게이머 `nearestVault ?? nearestEncounter`, headless
  `objective(state, "long", ice, iceLimit)`(P3.2 관찰용으로 `objective` 를 `export` 만 함; 동작 불변).
  같은/다른 + 노드 종류(vault/boss/ice/plain)로 분류.
- loot: 게이머가 슬롯을 누르는 스텝에서 `applyAction(state, gamerAction)` 이 상태를 바꾸는지 계산, 터미널
  여부(`isTerminalNode`)로 나눔. (`applyAction` 결과는 비교만; 원본 불변 → 관찰 전용.)

**실행** `npx tsx scripts/headless/disagreement_probe_cli.ts 100`:

```
BOARD: 7802 steps · agree 7402 · disagree 400
  same target (movement differs): 400 (100.0%)
  different target:               0 (0.0%)
  pairs: headless=ice · gamer=ice (same node)   400

LOOT (gamer slot presses): 2211
  non-terminal: 1846 presses · changed 1846 (100.0%)
  terminal:      365 presses · changed 365 (100.0%)
  (disagreement headless=confirm vs gamer=slot: 365, of which terminal 365)
```

## 해석

### ⑴ 보드 — 같은 목표, 다른 첫 홉 → **정정 (P3.2a): 원인은 홉이 아니라 금고 다이빙**

> **정정 (2026-12-10, P3.2a)**: 아래 ⑴ 의 "**첫 홉이 다르다**"는 **틀렸다**. P3.2a 진단에서 불일치 400건은
> **전부** "지금 서 있는 **미다이브 금고**를 게이머가 `Enter` 로 **다이빙**"(brain.ts 의 `here.vault →
> Enter` 분기, headless `policyBrain` 에는 없음)이었다. 그리고 `nextStep` 와 `firstHop` 은 **400/400
> 동일**했다 — 즉 "같은 목표, **같은 홉**"인데 **한쪽만 금고 분기를 갖는다**. 아래 불릿의 "서로 다른
> 이웃"은 **오진**이다. 상세·수정: [`reducer-p3-2a-rule-unification-2026-12-10.md`](./reducer-p3-2a-rule-unification-2026-12-10.md).
- 불일치 400건 **전부** 두 정책의 목표 노드가 **같다**(ice 노드). 즉 "다른 노드를 향한다"가 아니다.
- 차이는 **첫 걸음**: headless 는 `nextStep(cur, goal)`(play_policy), 게이머는 `firstHop(cur, target)`
  (brain.ts)로 첫 홉을 정하는데, **같은 목표에 대해 서로 다른 이웃**을 고른다(최단경로 동점). 그 결과
  게이머는 이미 하이라이트가 자기 홉이라 `confirm`, headless 는 하이라이트를 다른 홉으로 옮기려
  `move_south`. **두 홉 모두 목표로 한 걸음**이라 진행/클리어에 미치는 영향은 없다(둘 다 같은 노드 도달).
- 부수 관찰: 불일치는 전부 "ice 노드" 목표에서 났다 — 즉 양쪽 다 다음 전투 노드를 향한다.

### ⑵ 전리품 — 터미널에서 게이머는 마지막 보상을 챙긴다(no-op 아님)
- 게이머의 슬롯 입력은 **터미널·비터미널 모두 100% 상태를 바꿨다** → **no-op 이 아니다**.
- 터미널(`isTerminalNode`: 보스/막다른 길/무-매트릭스, ADR-0279)에서: 게이머는 슬롯 1(첫 카드)/4(repair)를
  눌러 **마지막 보상을 챙기고** 나서 confirm; headless(`policyBrain`)는 `isTerminalNode` 면 아무것도 안 집고
  **바로 confirm**(런 종료). 비터미널에서는 둘 다 슬롯을 누른다(불일치 없음).
- 그래서 loot 불일치 365건은 **전부 터미널**이고, 차이는 **최종 상태(deck +1, 또는 HP repair)**다 —
  **클리어는 같다**(둘 다 보스에서 완료). P1 패리티의 g4/g6 clear 차이는 이 규칙이 아니다.

## P3.2 canonical 선택 권고

| 항목 | 사실 | 권고 canonical | 예상 동작 변화 |
|---|---|---|---|
| 보드 타깃+홉 | 타깃 동일(100%), 첫 홉만 다름 | **play_policy `objective` + `nextStep`**(미션 정책) 하나로 통일 | **없음**(타깃 동일, 홉은 최단경로 동점) |
| loot 터미널 | 게이머=마지막 보상 취함(실효 100%), headless=confirm(skip) | **게이머 규칙**(터미널에서도 보상 취함) | headless 가 터미널 카드/repair 를 챙김 → **end-state 만 변화**(deck +1 등), 클리어 불변 |

- **보드**: 두 홉이 동등하므로 통일은 순수 정리 — 위험이 가장 낮다. 한 함수(`objective`+`nextStep`)를
  canonical 로 두고 게이머가 그걸 쓰게 하면 P3.3 의 키 뷰도 깔끔해진다.
- **loot**: 게이머의 입력이 **실효**(무료 마지막 보상)이므로 게이머 규칙을 canonical 로 권고. 단 **가치
  판단**이 섞인다(마지막 보상의 가치 vs "끝났으니 단순히 종료"의 단순성) → **오너 결정**. 반대로 headless
  를 canonical 로 택하면 게이머가 마지막 보상을 **포기**하게 되고, 학습/평가 정책은 지금보다 **약간 낮은
  성장**을 재게 된다.
- 채택 시 가드: 런 레벨 골든(`playrun.golden.json` — 정책 경로가 바뀌면 재기록 필요), `balance:check`/
  `gear:check`(게임 밸런스 무관이므로 유지), P1 패리티 표(재측정).

## 확인하지 못한 것 (정직하게)

- **"어느 쪽이 런 진행/클리어에 유리한가"는 보드에서 무의미**하다 — 타깃이 같아 둘 다 같은 노드에 도달한다
  (그래서 "같은 목표"로 분류). loot 터미널은 **클리어 불변**이고 **end-state 값의 우열(덱/HP가 점수에 주는
  이득)은 측정하지 않았다** — 권고는 "실효 입력을 버리지 말자"는 논거지, 점수 우위 실측이 아니다.
- **`nextStep` vs `firstHop` 이 왜 다른 홉을 고르는지**(동점 규칙 차이)는 코드 대조만 했고 격리 재현·정규화
  하진 않았다.
- **route/loot 정책 조합**은 `long`/`value` 만 측정 — 다른 enum 조합에서 불일치 구조가 같은지는 안 봄.
- 진행/클리어 비교는 P1 패리티(별도 문서) 인용이며, 이 조사에서 새로 돌리진 않았다(동작 변경 금지).

## 관련 문서
- [`reducer-policy-unification-2026-12-10.md`](./reducer-policy-unification-2026-12-10.md)(P3 스파이크) · [`reducer-track-state-2026-12-10.md`](./reducer-track-state-2026-12-10.md)
- 코드: `web/scripts/headless/disagreement_probe.ts`, `web/scripts/play_policy.ts`(`objective` export)
