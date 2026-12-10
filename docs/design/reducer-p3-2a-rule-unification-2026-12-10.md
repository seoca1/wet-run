# reducer P3.2a — 규칙 통일 (전리품 완료 · 보드 정정) (2026-12-10)

**작업** (사용자 승인 결정): ⑴ **보드** canonical = play_policy `objective`+`nextStep` — 게이머 `firstHop`
이 같은 목표에 대해 같은 이웃을 고르게. 동작 변화 0 목표. ⑵ **전리품 터미널** canonical = **게이머 규칙**
(터미널에서도 슬롯 1/4 로 마지막 보상 취득 후 confirm) — headless `policyBrain` 을 이에 맞춤.

**결과**:
- **⑵ 전리품: 완료.** loot 불일치 **365 → 0**, loot 일치율 83.5% → **100%**. 클리어/도달 **불변**
  (골든 케이스 runPhase/ending 동일).
- **⑴ 보드: 실행 불가 — 원인이 홉이 아니라 금고 다이빙이었다(정정).** board 불일치 400건은 **전부**
  "미다이브 금고에서 게이머가 Enter 로 다이빙"이고, `nextStep` vs `firstHop` 은 **400/400 동일**했다.
  → `firstHop` 을 통일해도 400→0 이 **되지 않는다**(400→400). 상세 §1.
- 전체 일치율 **97.1% → 98.5%**(25309→25674 / 26074).

## 1. 보드 정정 — 원인은 홉이 아니라 금고 다이빙

P3.2 프로브는 목표 노드만 비교해 "같은 목표"로 분류했지만, **게이머의 실제 첫 액션**은 목표 로직이
아니라 **`policyKey` 의 금고 분기**였다:

```
// brain.ts policyKey (board)
if (here?.vault && !st.divedVaults.includes(st.cur)) return "Enter";   // ← 게이머: 다이빙
// play_policy.policyBrain (board) 에는 이 분기가 없다 → 목표로 이동
```

임시 진단(100시드) 결과:

```
board disagreements: 400
  400  gamer dives undived vault (Enter) — headless has no vault branch
same-target hop agreement: 400/400        ← nextStep === firstHop (전부)
```

- 즉 두 정책의 **목표도 같고 첫 홉도 같다.** 차이는 **게이머가 서 있는 금고를 다이빙하는 분기**뿐이다.
- **통일 불가(동작 변화 0 조건)**: 금고 다이빙은 **Data Vault 크롤**로 이어진다(크롤은 브라우저 표면,
  `play_policy` 에 없음 — P1 mission-only). 동작 불변을 지키며 400→0 을 만들려면 ⑴ 게이머가 다이빙을
  멈춰야 하는데 P1 실측에서 `--no-dive` 가 보드 주행을 깼고(14/20 정체), ⑵ headless 에 크롤을 넣어야
  하는데 이는 mission-only 범위 밖이다. → **P3.2a 에서 보드 규칙은 바꾸지 않았다**(바꾸면 동작이 변함).
- **권고**: 보드 불일치는 **"표면(크롤)" 차이**로 재분류한다(P1 문서와 일치). `firstHop`↔`nextStep` 통일은
  **이미 동일**하므로 할 일이 없다. 게이머가 금고 다이빙을 하는 한(= 크롤을 하는 한) 보드 불일치는 남고,
  이는 P3.1/스파이크가 말한 "정책 표현"이 아니라 **P1 의 표면 차이**다.

## 2. 전리품 터미널 — 게이머 규칙 채택 (완료)

`policyBrain` 의 loot 분기에서 `isTerminalNode` 게이트 두 곳을 제거:
```
- const lootUniques = isTerminalNode(state) ? [] : uniqueChoicesFor(state);
- } else if (!isTerminalNode(state)) {
+ const lootUniques = uniqueChoicesFor(state);
+ } else {
```
→ 터미널에서도 비터미널과 **같은 loot 정책**(value: 저체력이면 repair 슬롯 4, 아니면 첫 카드 1)으로
보상을 취하고 confirm. **비터미널 동작은 불변.** (게임 규칙·화면·`src/` 변경 없음; `isTerminalNode` import 만 제거.)

**측정** (`agreement_cli 100` / `disagreement_probe_cli 100`, 전/후):

| 지표 | 전 | 후 |
|---|---|---|
| 전체 일치율 | 97.1% (25309/26074) | **98.5% (25674/26074)** |
| board 일치 | 7402/7802 (94.9%) | 7402/7802 (94.9%) — 불변(§1) |
| **loot 일치** | 1846/2211 (83.5%) | **2211/2211 (100%)** |
| loot 터미널 불일치(headless confirm vs 게이머 슬롯) | **365** | **0** |

## 3. 런 레벨 골든 재기록 (정당성 확인 후)

- **변경 이유가 전리품 터미널 처리뿐인지 확인**: 골든 18케이스 중 **9케이스 해시 변화**, 그 9케이스는
  **전부 도달이 `ending`(보스 클리어)** — 즉 터미널 loot 에서 이제 마지막 보상을 취함. **runPhase·도달
  노드(`node`)·엔딩(`ending`) 은 전/후 완전 동일**(dump diff = IDENTICAL). → **클리어/미션 도달 불변**,
  바뀐 것은 end-state(덱/HP)뿐. 따라서 `playrun.golden.json` 을 **재기록**했다(안전 조건 충족).
- 재기록 diff: 9/18 케이스 해시 변경(위 9개), 나머지 9개 동일.

## 4. P1 패리티 · 골든 (재측정)

- `npm run headless -- --runs 20 --loot value --compare gamer-baseline-2026-12-10.json`: **clear Δ 불변**
  (g1 20·g2 20·g3 15·g4 13·g5 0·g6 4 — P1 표와 동일). loot 터미널 변경이 **클리어/도달에 영향 없음** 확인.
- `balance:check`·`gear:check` 골든 유지(게임 규칙 변경 없음 — 이 변경은 `scripts/` 정책 도구에만).

## 확인하지 못한 것 (정직하게)

- **보드 규칙은 통일하지 않았다**(동작 변화 0 조건에서 불가). 400 불일치는 **남아 있다** — 남은 유일한 원인은
  게이머의 금고 다이빙(= 크롤 표면)이고, 이건 P1 mission-only 표면 결정 문제다. 오너가 "게이머가 안 다이빙"
  또는 "headless 에 크롤 추가"를 택하면 그때 동작이 바뀐다(각각 P1 실측/범위 확장 필요).
- **P3.2 프로브의 "다른 첫 홉" 결론은 오진이었다**(위 §1). 그 오진을 이 문서 + P3.2 문서 정정으로 남긴다.
- **end-state 의 점수적 우열**(터미널 보상이 점수/성장에 주는 이득)은 여전히 미측정 — 이번엔 "클리어/도달 불변"
  만 확인했다.
- route/loot 조합은 `long`/`value` 만 측정.

## 관련 문서
- [`reducer-policy-unification-2026-12-10.md`](./reducer-policy-unification-2026-12-10.md) · [`reducer-p3-2-disagreement-decomposition-2026-12-10.md`](./reducer-p3-2-disagreement-decomposition-2026-12-10.md)(정정) · [`headless-reducer-mission-only-2026-12-10.md`](./headless-reducer-mission-only-2026-12-10.md)(크롤 표면)
- 코드: `web/scripts/play_policy.ts`(`policyBrain` loot 분기) · `web/scripts/gamer/brain.ts`(금고 분기 — 불변) · `web/scripts/headless/playrun.golden.json`(재기록)
