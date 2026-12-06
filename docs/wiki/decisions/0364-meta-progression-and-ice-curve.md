# ADR-0364: 런 간 메타 진행 — 팩션 누적 + ICE 난이도 커브

**상태**: Accepted (오너: 오케스트레이션 디스패치 *"오너 확정 사항"*, 2026-12-06)
**날짜**: 2026-12-06
**결정자**: 사용자 (오너 확정 + AI 구현)
**우선순위**: P2 (메타 진행)

## 컨텍스트 (Context)

런(계약) 사이에 무엇이 이어지는지가 정해지지 않았다. 실측:
- **장비는 이미 런 간 유지된다** — `equipment_store`(`readEquippedIds`/`writeEquippedIds`, ADR-0329/0346)가 장착을 프로필에 저장하고, `startRun`이 컨트롤러의 `equipmentLoadout`으로 런에 적용한다.
- **재료·소유 장비**도 유지된다(`wetrun_materials`, ADR-0323; owned equipment).
- 그러나 **팩션 평판은 매 런 `DEFAULT_FACTION_SCORES`로 리셋**되고(`makeInitialState`), **완료한 런 수를 담는 필드가 없다**. ICE 난이도는 `missionGradeOf(mission)`로만 정해져 **플레이어 성장에 반응하지 않는다**.

오너 확정: (1) 장비 전부 유지, (2) 팩션 누적, (3) 런 수에 따른 ICE 커브, (4) 런 사이 화면.

## 결정 (Decision)

**런 간 유지 데이터를 `PersistentProgress`로 한 곳에 모으고, ICE 커브를 런 수에 묶는다.**

1. **저장 위치**: `PersistentProgress{factionScores, contractsCompleted}` 를 **자체 localStorage 키**(`wetrun_progress`)에 둔다. 런 슬롯은 종료 시 폐기되므로(ADR-0252) 메타는 밖에 산다 — `wetrun_last_run`·`wetrun_materials`와 같은 패턴.
2. **장비는 중복 저장하지 않는다.** `equipment_store`가 이미 런 간 유지하므로 `PersistentProgress`에 gear 복사본을 두지 않는다(두 출처 = 드리프트). `startRun`이 이미 `equipmentLoadout`을 적용한다.
3. **팩션 누적**: `startRun`이 `factionScores`를 저장된 누적값으로 **시드**한다(리셋 X). 런은 그 위에 적립한다. 런 종료 시 `noteRunFinished`가 런의 점수를 저장한다.
4. **런 수 + ICE 커브**: `contractsCompleted` 를 런 종료마다 +1. `iceScalingBonus = min(3, floor(contractsCompleted / 3))` — **3런당 +1, 상한 +3**(무한 상승 방지). `startRun`이 `state.iceTierBonus` 로 싣고, `encounterRoster`가 **유효 등급 = `missionGradeOf + bonus`** 로 ICE HP를 계산한다. 게이트/난이도 resolver는 불변.
5. **저장 호환**: `persistentProgress`/`iceTierBonus` 는 **선택 필드**. 구 슬롯·구 상태는 기본값(팩션 0, 런 0, bonus 0)으로 복원된다.

## 결과 (Consequences)

**장점**
- 프로필이 **런을 거듭할수록 평판이 쌓이고 그리드가 조금씩 강해진다** — 로그라이크의 메타 루프.
- 골든 무영향: 하네스 상태는 `iceTierBonus=0` → 유효 등급 불변 → `balance:check`/`gear:check` byte-identical로 확인.
- 읽기/쓰기가 total(손상 → 기본값). 런 슬롯과 분리돼 종료 후에도 산다.

**비용 / 리스크**
- **ICE 커브는 밸런스 레버**다. +1/3런·상한 +3이 적정한지는 측정이 필요하다(실플레이/프로브). 하네스는 단일 미션·런0만 재므로 커브를 측정하지 않는다.
- **팩션 누적의 상한**: 점수는 -100..100으로 clamp되므로 장기적으로 포화한다. 의도된 상한.
- **장비를 슬라이스에서 제외**한 것은 오너 명세(`gear` 필드)와 다르다 — 기존 store와 중복을 피하려는 의도적 절충(이유 §결정 2).

**검증**
- `tests/persistent_progress.test.ts`(6): 기본/손상/clamp/왕복/커브 곡선/누적.
- `tests/meta_ice_curve.test.ts`(2): bonus>0이 ICE HP를 올림, bonus 없음=0 no-op(하네스 경로).
- `tests/save_slot_schema.test.ts` 갱신. 러틴 11/11 · 골든 byte-identical.

## 구현 상태 (2026-12-06)

**Status**: ✅ Implemented (슬라이스 1–4; 런 사이 화면은 후속)

**Evidence**:
- `web/src/core/state/persistent_progress.ts` (신규) — `PersistentProgress` · `read/writePersistentProgress` · `iceScalingBonus` · `noteContractCompleted`
- `web/src/core/types.ts` — `GameState.persistentProgress?` · `SaveSlot.persistentProgress?` · `GameState.iceTierBonus?`
- `web/src/core/state/state.ts` — 기본값 · 저장 왕복
- `web/src/app/run_lifecycle.ts` — `startRun` 시드(+런 슬라이스) · `noteRunFinished` 저장
- `web/src/app/game_input.ts` — 런 종료 시 팩션 포착 전달
- `web/src/core/state/encounter_verbs.ts` — `encounterRoster` 유효 등급
- `web/src/save/slot_schema.ts` — 선택 필드

**검증**: vitest **250 files / 4572+ tests** · typecheck 0 · lint 0 error · balance/gear 골든 byte-identical.

## 관련 결정

- ADR-0323 (런 수확은 hoard에 남는다 — 런 간 유지의 선례)
- ADR-0329/0346 (장비 소유/장착 유지 — 이 ADR이 중복하지 않는 이유)
- ADR-0315 (런 = 계약 — `contractsCompleted` 의 단위)
- ADR-0252 (런 슬롯은 종료 시 폐기 — 메타를 별도 키에 두는 이유)

## 변경 이력

- 2026-12-06: Accepted (오너 확정). 슬라이스 1–4 구현.
