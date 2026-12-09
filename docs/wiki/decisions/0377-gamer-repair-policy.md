# ADR-0377: 휴리스틱 두뇌의 loot 회복(repair) 정책 + 데스크톱 loot 선택 결함 수정

**상태**: Accepted (오너: 디스패치 *"게이머 repair 정책"*, 2026-12-09)
**날짜**: 2026-12-09
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (검증 도구)

## 컨텍스트 (Context)

`docs/design/gamer-grade-deaths-2026-12-08.md` 는 g3 8/20·g4 0/20 사망을 **분산된 HP 고갈**로
요약하고, "게이머는 loot 에서 `1`(카드)/`Enter` 만 누르고 repair 슬롯(4)을 쓰지 않는다"를 레버로
지목했다(하네스 `play_policy` 의 `value` 는 회복한다 — ADR-0305).

**그런데 이번 조사에서 그 진단이 틀렸음이 드러났다.** 3a 로그의 `1`×186 은 **전투 카드**였다.
보상 행(`#wetrun-program-row`)은 **터치 오버레이 요소**라 **데스크톱에는 존재하지 않는다**
(`index.html` 에 없고 `touch.ts` 의 `mountVirtualGamepad` 가 만든다). 그래서 데스크톱에서
`ui.lootRowButtons` 은 항상 **0** 이었고, ADR-0373 정정에서 넣은 `rowButtons===0 → Enter` 규칙이
**데스크톱 loot 을 "아무것도 받지 않고 확인"으로 만들었다** — 즉 휴리스틱 게이머는 데스크톱에서
**loot 보상을 한 번도 받지 않았다**(카드도 회복도). 회복 정책은 그 위에서 의미가 없었다.

## 결정 (Decision)

**loot 선택을 입력 경로에 맞게 고치고, `play_policy` 의 value 규칙을 재사용해 회복 정책을 넣는다.
기본은 `value`.**

1. **규칙 재사용** (`web/scripts/play_policy.ts`): ADR-0305 의 교환율 규칙을
   `worthRepairing(hp, maxHp, grade)` + `CARD_HP_EQUIV_PCT` 로 **추출**하고, `playRun` 도 그 함수를
   부르게 리팩터(동작 불변). 게이머 두뇌가 **같은 함수를 import** 한다(복붙 없음).
2. **입력 경로 구분** (`brain.ts` `lootKey(st, rowButtons, lootPolicy, touch)`):
   - `taken != null` 또는 메시지에 "press ENTER" → `Enter`(진행).
   - **`touch` 이고 버튼이 0개** → 탭할 것이 없으므로 `Enter`.
   - 그 외(**키보드는 보상 행이 없어도 숫자가 먹는다**) → `value` 면 회복이 이득일 때
     `LOOT_REPAIR_SLOT`(4), 아니면 카드 `1`.
   `Brain` 이 `lootPolicy`(기본 `value`)와 `touch`(입력 종류)를 받는다.
3. **CLI** (`args.ts`): `--loot-policy card|value`(기본 `value`) — `card` 는 회복 없이 카드만(회복
   효과를 분리 측정). `touch` 는 `--input`/뷰포트에서 온다. 매트릭스 meta 에 `loot=` 를 싣는다.
4. **게임 규칙·밸런스·화면 변경 없음.** 골든 불변(추출 리팩터 포함).

## 결과 (Consequences)

**실측 (desktop/keyboard · **20시드** 20261206–25 · 등급 1–6, 동일 시드)**

| grade | card clear | **value clear** | mean steps (value) |
|---|---|---|---|
| 1 | 20/20 | 20/20 | 159 |
| 2 | 20/20 | 20/20 | 209 |
| 3 | **7/20** | **15/20** | 223 |
| 4 | **0/20** | **8/20** | 279 |
| 5 | 0/20 | 0/20 | 147 |
| 6 | 0/20 | 0/20 (stall intervals **20**, timeout 2) | 214 |

- **회복 정책의 효과: g3 +8 (40%→75%), g4 +8 (0%→40%)** — 같은 시드·같은 나머지 정책에서 **회복만**
  바꾼 차이다. HP 고갈 가설을 강하게 지지한다.
- **결정론**: `value` 를 2회 실행해 등급별 clear/death/timeout/softlock/stall **및 정체 구간 수가
  완전히 동일**했다(`mean_steps` 만 벽시계 idle alarm 으로 소폭 변동 — ADR-0374 와 같은 성질).
- **새 정체(보고만, 수정 안 함)**: g6 에서 `value` 일 때 **정체 구간 20개**(card 는 0)와 timeout 2 —
  회복이 런을 길게 만들어 최고 난도에서 입력이 반복되는 구간이 생긴다. 시드 예: `g6-s20261215`
  no-change 30스텝. **고치지 않는다**(범위 밖).
- **하니스와의 격차**: 하니스 g4 ~65–70%(리듀서 직접 구동, 다른 정책) vs 게이머 `value` **40%**.
  **회복만으로는 설명되지 않는다** — 남은 후보(목록만): ⑴ loot **카드 선택 품질**(게이머는 항상 첫
  카드, 하니스는 `best` 점수) ⑵ **전투 중 방어/회복 입력**(게이머는 가장 강한 카드만, SCAN/방어 카드
  활용 없음) ⑶ 경로 선택(게이머는 최근접 조우/금고, 하니스는 정책별 라우팅).

**부수적으로 바로잡은 사실**: 3a 의 "loot 에서 `1`/`Enter` 만" 진단은 **오진**이었다(`1` 은 전투였다).
데스크톱 loot 은 **아무것도 받지 않았다**. 이 ADR 이 그 결함을 함께 고친다.

**기준선**: 새 `docs/design/gamer-baseline-2026-12-09.json`(value, 20시드)을 커밋한다.
`docs/design/gamer-baseline-2026-12-08.json`(card/무선택, 5시드)은 **삭제하지 않는다** —
`--compare` 로 차이를 볼 수 있다(단, 아래 한계 참조).

## 구현 상태 (2026-12-09)

**Status**: ✅ Implemented (회복 규칙 재사용 · 입력 경로 수정 · 매트릭스 재측정 · 기준선)

**Evidence**:
- `web/scripts/play_policy.ts` — `worthRepairing` · `CARD_HP_EQUIV_PCT`(추출, `playRun` 이 재사용)
- `web/scripts/gamer/brain.ts` — `lootKey(st, rowButtons, lootPolicy, touch)` · `GamerLootPolicy` ·
  `Brain({ lootPolicy, touch })`
- `web/scripts/gamer/args.ts` — `--loot-policy` · 매트릭스 meta `loot=`
- `web/scripts/gamer/gamer.ts` — `touch: inputKind === "touch"` 배선
- `web/tests/gamer_brain.test.ts` · `gamer_viewer.test.ts` (회복·입력경로·파싱)
- `docs/design/gamer-baseline-2026-12-09.json` (신규)

## 확인하지 못한 것 (정직하게)

- **2026-12-08 기준선과의 직접 비교는 오염됐다** — 그 기준선은 **데스크톱 loot 무선택 결함** 위에서
  측정됐다. `--compare` 는 (입력경로 수정 + 회복)의 **합**을 보여줄 뿐, 회복만의 효과는 위
  **card vs value 표**(같은 코드 위)가 답이다.
- **하니스(리듀서)와 같은 조건이 아니다** — 카드 선택 정책·라우팅·전투 입력이 다르다. 그래서 "회복만으로
  설명되지 않는다"까지만 말하고, 남은 후보는 **목록으로만** 제시한다.
- **portrait/터치 경로**는 이번에 측정하지 않았다(터치는 보상 행이 있어 `card`/`value` 모두 탭으로
  선택 가능하지만, **repair 슬롯은 보상 행에 없어 터치로는 여전히 회복 불가** — 별도 결함 후보).
- **g6 정체 구간(20)**의 원인은 파고들지 않았다(보고만).

## 관련 결정

- ADR-0305 (repair 가 카드보다 낫다는 실측 — 이 ADR 이 그 규칙을 도구로 가져온다)
- ADR-0374 (등급 매트릭스 · 기준선 — **이 ADR 이 그 기준선을 supersede 한다**: `2026-12-09` 가 현행)
- ADR-0373 정정 (터치 loot · `lootRowButtons` — **이 ADR 이 그 규칙의 데스크톱 오적용을 고친다**)
- `docs/design/gamer-grade-deaths-2026-12-08.md` (3a 진단 — 이 ADR 이 오진을 정정한다)

## 변경 이력

- 2026-12-09: Accepted (디스패치 "게이머 repair 정책"). `worthRepairing` 재사용 · 입력 경로 수정 ·
  card vs value 재측정 · 기준선 `2026-12-09` 커밋. 3a 의 loot 진단 오진 정정.

- 2026-12-09: **현행 기준선 포인터** — 기준선은 이제 `docs/design/gamer-baseline-2026-12-10.json`(value, 20시드, ADR-0378 반영)이 **현행**이다. `2026-12-08`·`2026-12-09` 기준선은 비교용으로 유지(본문 불변, 상태 주석).
