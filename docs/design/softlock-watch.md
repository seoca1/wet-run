# 소프트락 회귀 watch (게이트 아님)

**목적**: 게이머 두뇌/정책이 진행을 막는 상태(정체·소프트락)로 **조용히 되돌아가는 것**을 잡는다.
두 번 실제로 그런 일이 있었다 — beat card 가 첫 입력을 삼킨 경우([ADR-0373 정정](./touch-loot-verdict-2026-12-07.md))
와 free unique pick 에서 repair 슬롯을 반복한 경우([ADR-0378](../wiki/decisions/0378-gamer-unique-pick-stall.md)).
둘 다 **게임 로그가 아니라 게이머 로그에서만** 보였다.

**이것은 게이트가 아니다.** `wet_run_verify.py` 는 게이머를 돌리지 않는다(ADR-0371 §결정 5, ADR-0374).
빨간 watch 는 "빌드가 깨졌다"가 아니라 "**조사하라**"는 신호다.

## 신호 (무엇을 보는가)

등급 매트릭스의 **`stall_intervals` 열**이다. 정체 구간 = **의미 변화가 없는 연속 스텝 ≥3**
(`stall.ts` `findStallIntervals`). 게이머는 상태가 실제로 움직였는지(투영 서명)로 판정하므로, 리드로우·
메시지 변화는 정체로 세지 않는다.

**기대값** (기준선 `docs/design/gamer-baseline-2026-12-10.json`, value·20시드):

| grade | clear | death | timeout | **stall_intervals** |
|---|---|---|---|---|
| 1 | 20 | 0 | 0 | **0** |
| 2 | 20 | 0 | 0 | **0** |
| 3 | 15 | 5 | 0 | **0** |
| 4 | 8 | 12 | 0 | **0** |
| 5 | 0 | 20 | 0 | **0** |
| 6 | 0 | 18±1 | 2∓1 | **0** |

- **`stall_intervals` 는 모든 등급에서 0 이어야 한다.**
- `clear` 는 기준선과 **정확히 같아야** 한다(g1–g5). g6 의 `death/timeout` 은 **±1 흔들린다**
  (긴 런의 벽시계 idle alarm — ADR-0374/0377 노트). g6 `clear` 는 0 으로 고정.
- `mean_steps` 는 참고값(±수십 흔들림, 게이트 아님).

## 절차 (가볍게)

```bash
# 워크트리 web/ 에서 — 한 번의 매트릭스 + 기준선 비교
npm run gamer -- --grade-matrix --runs 20 --loot-policy value \
  --out test-results/watch --compare docs/design/gamer-baseline-2026-12-10.json
```

그리고 `web/test-results/watch/grade_matrix.md` 를 읽는다:

1. **`stall_intervals` 열이 전부 0** 인가? → 0 이 아니면 "신호" 절로.
2. **`Clear` 열이 기준선과 같은가**(g1–g5 정확히, g6=0)? `--compare` 의 **clear Δ=0** 이면 통과.
3. `death/timeout`/`mean_steps` 의 작은 차이는 **정상**(±1 / ±수십).

> 실행 비용: 20시드 × 6등급 ≈ 15–20분(desktop/keyboard). 더 가벼운 스모크로는
> `--grades 6 --runs 20` (가장 위험한 등급만) 또는 `--runs 5`.
> **주의**: 이 실행은 `web/test-results/`(gitignored)만 쓴다 — 커밋할 것이 없다.

## 언제 돌리는가

- **두뇌·정책(loot/경로/전투/미션 선택) 코드를 바꿨을 때** — 특히 `brain.ts`.
- **기준선을 새로 만들 때**(§기준선 갱신).
- 주기적으로(릴리스 전 등) 한 번.

## 0 이 아닐 때 — 판정 3분류

정체 구간의 **JSONL**(`test-results/watch/grade_matrix.jsonl`)에서 그 스텝 구간을 본다:
컨텍스트(`screen|runPhase/phase`), 반복 입력, 상태(HP·선택·loot 행·메시지) 변화 유무.

```bash
# 정체 구간이 있는 런과 스텝 범위
python3 - <<'PY'
import json
steps={}
for l in open('web/test-results/watch/grade_matrix.jsonl'):
    r=json.loads(l)
    if r['kind']=='step': steps.setdefault(r['run_id'],[]).append(r)
for rid,ss in sorted(steps.items()):
    ch=[s['semantic_change'] for s in ss]; i=0
    while i<len(ch):
        if not ch[i]:
            j=i
            while j<len(ch) and not ch[j]: j+=1
            if j-i>=3:
                seg=ss[i:j]
                print(rid, i, j-1, j-i, {c: sum(1 for s in seg if f"{s['before']['screen']}"==c) for c in {s['before']['screen'] for s in seg}})
            i=j
        else: i+=1
PY
```

| 분류 | 징후 | 조치 |
|---|---|---|
| **(a) 정책 루프** | 게이머가 **무효 입력을 반복**(예: 유니크 픽 중 repair 슬롯, 선택 없는 Enter), 상태 불변 | 두뇌 최소 수정 + **시드 고정 회귀 테스트**. 기준선이 바뀌면 새 기준선은 **오너 결정**(§기준선 갱신) |
| **(b) 게임 소프트락** | **유효한 입력도** 진행 불가(사람도 같은 상태) | 게임 결함 후보로 **보고만**(재현 시드·스텝·최소 입력 열). 게임은 임의로 고치지 않는다 |
| **(c) 오탐** | 정상 대기(애니메이션·알람)처럼 보임 | `stall.ts` 판정 정확도 문제 → 서명/임계 조정 후보로 기록 |

**알려진 (a) 두 사례**(회귀 시 이 절차로 다시 잡힌다):
- **beat card**(ADR-0373 정정): 첫 승리 카드가 첫 입력을 소비 → 같은 키 재입력이 필요. (게임 의도, 도구가 적응)
- **unique pick**(ADR-0378): 픽이 열린 loot 에서 repair 슬롯(4)이 무효인데 반복 → `uniqueDone` 투영 + `lootKey` 분기로 수정.

## 기준선 갱신 (참고)

두뇌/정책이 바뀌어 **기대값 자체가 달라지면** 새 기준선을 만든다(예: `2026-12-09` → `2026-12-10`).
절차: 같은 옵션·시드로 `--write-baseline docs/design/gamer-baseline-<날짜>.json` → 옛 파일은 **삭제하지
않고** `--compare` 용으로 유지 → ADR 변경 이력에 "현행 기준선" 포인터 한 줄. **오너 결정**이며,
게이머가 조용히 갱신하지 않는다.

## 실행 기록

- **2026-12-09** (main `13d3bc3f`): `stall_intervals` **전 등급 0**, `--compare` **clear Δ 0** (g6 death/timeout
  19/1 — 기준선 18/2 대비 ±1, 정상). **통과.**

## 관련 문서

- `docs/design/gamer-baseline-2026-12-10.json` (현행 기준선) · `2026-12-08`·`2026-12-09` (비교용)
- `docs/design/gamer-grade-deaths-2026-12-08.md` · `docs/design/gamer-g6-stall-2026-12-09.md` (정체 조사 선례)
- `docs/design/touch-loot-verdict-2026-12-07.md` · `docs/design/softlock-verdict-2026-12-06.md`
- ADR-0371 (게이머 · 게이트 아님) · ADR-0374 (매트릭스·기준선) · ADR-0377/0378 (최근 정체 수정)
