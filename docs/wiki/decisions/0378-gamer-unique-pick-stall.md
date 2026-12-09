# ADR-0378: g6 정체 원인 — 유니크 픽 동안의 loot 슬롯 오인 (두뇌 수정)

**상태**: Accepted (오너: 디스패치 *"g6 정체 조사"*, 2026-12-09)
**날짜**: 2026-12-09
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (검증 도구)

## 컨텍스트 (Context)

ADR-0377 의 새 기준선(`2026-12-09`, value)에서 **g6 만** 정체 구간 20건·timeout 2건이 생겼다
(card 기준선엔 없음). 게이머는 이를 "소프트락 가능성"으로 표시한다. 조사 결과
(`docs/design/gamer-g6-stall-2026-12-09.md`): **20개 런 전부가 정확히 하나의 정체**를 가지고,
그 정체는 **전부 `menu|loot/victory` 의 free unique pick(ADR-0311) 프레임**이었다. 그 동안 loot 의
슬롯 1..N 은 **유니크**이고 repair 슬롯(4)은 **유효하지 않은데** 두뇌는 `worthRepairing` 이 참이라
**repair 를 11번 반복**했다(무변화) → 12스텝 뒤 스톨 탈출이 숫자를 눌러 유니크를 집고 나서야 풀렸다.
원인은 **투영에 유니크 픽 상태가 없었던 것** — 게임은 정상이었다.

## 결정 (Decision)

**투영에 유니크 픽 상태를 넣고, 픽이 열려 있으면 repair 대신 유니크를 집는다. 게임 코드는 바꾸지 않는다.**

1. **투영** (`web/scripts/gamer/projection.ts`): `StateProjection.uniqueDone` 추가 —
   `state.uniquePickDone`(읽기 전용). `false` 면 free unique pick 이 열려 있다.
2. **두뇌** (`web/scripts/gamer/brain.ts` `lootKey`): `taken`/메시지 "press ENTER" 다음에
   **`!uniqueDone` → `1`**(픽이 열려 있으면 첫 유니크를 집는다 — 하니스의 `value` 도 `cardIdx=1` 로
   같은 선택). **repair 규칙(ADR-0377)은 픽이 끝난 뒤에만** 적용한다.
3. **정체 판정기** (`web/scripts/gamer/stall.ts`): 의미 서명에 **`uniqueDone` 포함** — 유니크 획득도
   진행이다(이전엔 서명에 없어 "유니크를 집어도 무변화"로 보였다).
4. **회귀 테스트**: `gamer_brain.test.ts` — `uniqueDone:false` → `1`; `uniqueDone:true` + 저체력 → `4`.
5. 게임 규칙·밸런스·화면·골든 변경 없음.

## 결과 (Consequences)

- **g6 정체 구간 20 → 0.** g6 실패 분포가 한 런 이동(death 18→17, timeout 2→3), mean steps 334 → 229
  (낭비 스텝 제거). **clear 0/20 은 그대로**(g6 는 여전히 가장 어렵다 — 이 수정은 진행이 아니라
  낭비를 없앤다).
- **g1–g5 는 완전히 동일** — 유니크 픽이 있는 loot 에서만 작동한다.
- **기준선 영향(보고만)**: 바뀐 것은 **g6 한 줄**뿐이다. **새 기준선이 필요하다** — 그러나 디스패치
  지시대로 **기준선 파일은 재생성하지 않았다**(오너 결정). 권장: 차기 날짜의 새 기준선 + `2026-12-09`
  는 비교용 유지.

## 구현 상태 (2026-12-09)

**Status**: ✅ Implemented (두뇌·투영·판정기 수정 · 회귀 테스트 · 재측정)

**Evidence**:
- `web/scripts/gamer/projection.ts` — `uniqueDone`
- `web/scripts/gamer/brain.ts` — `lootKey` 의 유니크 분기
- `web/scripts/gamer/stall.ts` — 서명에 `uniqueDone`
- `web/tests/gamer_brain.test.ts` · `gamer_fixtures.ts`
- 조사·재측정: `docs/design/gamer-g6-stall-2026-12-09.md`

## 확인하지 못한 것 (정직하게)

- **g6 클리어율은 오르지 않았다**(0 → 0). 이 수정은 "막힘"이 아니라 "낭비"를 없앤 것이며, g6 의
  난이도 자체는 손대지 않았다.
- **portrait/터치 재측정은 하지 않았다** — 같은 `lootKey` 를 쓰므로 같은 수정이 적용되지만 실측은 안 했다.
- **기준선 재생성은 오너 결정**이다(여기서는 영향만 보고).

## 관련 결정

- ADR-0377 (repair 정책·기준선 `2026-12-09` — 이 ADR 이 그 기준선의 g6 를 바꾼다)
- ADR-0311 (free unique pick — 이 정체의 화면)
- ADR-0374 (등급 매트릭스·정체 판정 — 서명에 `uniqueDone` 추가)
- `docs/design/gamer-g6-stall-2026-12-09.md` (조사 전문)

## 변경 이력

- 2026-12-09: Accepted (디스패치 "g6 정체 조사"). 판정 (a) 정책 루프 → 최소 수정, g6 정체 0.

- 2026-12-09: **현행 기준선 포인터** — 기준선은 이제 `docs/design/gamer-baseline-2026-12-10.json`(value, 20시드, ADR-0378 반영)이 **현행**이다. `2026-12-08`·`2026-12-09` 기준선은 비교용으로 유지(본문 불변, 상태 주석).
