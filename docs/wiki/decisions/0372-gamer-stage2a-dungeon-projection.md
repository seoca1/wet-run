# ADR-0372: 외부 게이머 2단계 — 던전 투영 + 미션 완료 진행 (2a)

**상태**: Accepted (오너: 디스패치 *"외부 게이머 2단계"*, 2026-12-07)
**날짜**: 2026-12-07
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (검증 도구)

## 컨텍스트 (Context)

1단계(ADR-0371)는 실제 키 입력 + JSONL 로그 + 적응형 두뇌로 동작했지만 세 가지 한계가 있었다
(ADR-0371 "확인하지 못한 것"):

- **던전(crawler) 내부 상태를 투영하지 못했다** → 던전 안에서 `changed` 가 항상 false,
  입력→효과 테이블이 무의미하고 **죽은 키 지표가 거짓 신호**였다(Enter 39–50회 효과 0%).
- **미션을 하나도 완료하지 못했다** → funnel: `dungeon 5/5`, 그 뒤 `between_contract`/`ending` 0/5.
- **터치·portrait 경로가 없었다**(키보드·desktop 만). → 2b.

이 ADR 은 **2a**(던전 투영 + 미션 완료까지 진행)를 확정한다. 도구는 여전히 **게이트가 아니다**.

## 결정 (Decision)

**던전을 투영하고, "그럴듯한 플레이어" 수준으로 계약을 끝까지 진행한다. 게임 코드는 바꾸지 않는다.**

1. **던전 투영** (`web/scripts/gamer/projection.ts`): `Observation.dungeon` 추가 —
   `pos {x,y}` · `level` · `hp/maxHp/alarm/turn` · `over` · `stairsDown {x,y}|null` ·
   `walkable: string[]` ("#"=벽, "."=이동 가능). **새 getter 를 추가하지 않았다** — 크롤러의
   공개 읽기 전용 API(`getPlayerStats`/`getPlayerPosition`/`isGameOver`)와 읽기 전용 `state`
   가 이미 `window.wetrun.dungeonCrawler` 로 노출돼 있었다. `stall.ts` 의 의미 서명에 던전
   상태(위치·깊이·HP 등)를 넣어 **던전 이동이 `changed=true`** 로 잡히게 했다.
2. **두뇌 확장** (`web/scripts/gamer/brain.ts`):
   - **던전**: 투영된 `walkable` 위 BFS 로 `stairsDown` 까지 이동(계단은 밟으면 자동 강하),
     목표 깊이(`CRAWL_DEPTH_TARGET=2`)·저체력·턴 예산 도달 시 `Escape` 로 런에 복귀.
   - **미션 선택**: `mission_select` 에서 **가장 낮은 등급**의 행을 고른다(0행은 카탈로그 최고
     등급 T5 — 초보 덱이 지는 미션). `wetrun.missions`/`selectedMission` **공개 필드**를 투영해
     표시 순서의 등급을 읽는다(게임 코드 불변, getter 불필요).
   - **loot**: 게임이 "press ENTER"라고 말할 때(카드 획득·제안 비었음·이미 선택)만 Enter,
     그 외에는 첫 카드. 이전엔 빈 제안에서 "1" 을 영원히 눌러 정체했다.
   - **계약 완료**: 엔딩 화면은 그 자체로 런이 끝나지 않는다 — 다음 키에서 `between_contract`
     로 넘어간다. 러너 루프가 엔딩을 **걸어서** `between_contract` 를 관측한 뒤 끝낸다
     (이전엔 `ending` 에서 조기 종료해 `between_contract` 를 못 봤다).
3. **게임 규칙·밸런스·화면 불변**. 골든 그대로. `wet_run_verify.py` 불변.

## 결과 (Consequences)

**장점**
- **던전 죽은 키 거짓 신호 제거**: 던전 209스텝 중 207이 `changed=true`. 죽은 키 표는 이제
  정당한 항목만 남긴다(`combat Enter` 1건). 정체 구간도 0.
- **계약 완료 도달**: 5시드 전부 `ending` + `mission_intermission` + **`between_contract` 도달
  (5/5)** — 목표(≥3/5) 초과.
- **관측만으로 해결**: 새 getter 0개, 게임 코드 0줄.

**비용 / 리스크**
- **던전 두뇌는 단순하다**: 벽에 막힌 몬스터를 계속 때리며 HP 를 소모할 수 있다(BFS 가 "그 방향"
  이라 답하면 이동이 공격으로 바뀜). "그럴듯한 플레이어" 수준이며 최적화는 하지 않는다.
- **미션 선택은 휴리스틱**: 최저 등급 선택은 "초보 덱이 이길 미션"의 근사일 뿐, 실제 승률 모델은 아니다.
- **결정론은 여전히 부분적**: 시드로 `Math.random` 을 고정하지만 두뇌가 화면을 보며 고르므로
  타이밍 민감 구간에서 갈릴 수 있다. `policy_state.json` 이 세션 간 누적된다.

**검증 (실측, desktop, 시드 20261206–10)**
- `npm run gamer -- --runs 5`: 전부 `clear`, 도달 시퀀스
  `menu → jockey → gn → mission_select → briefing → prep → matrix → combat → loot → dungeon
  (vault) → … → mission_intermission → … → ending → between_contract`.
- funnel: `dungeon 5/5` · `mission_intermission 5/5`(step 43) · `ending 5/5`(step 154) ·
  **`between_contract 5/5`**(step 155) · `dead 0/5`.
- 죽은 키: `menu|combat/combat Enter`(합법) 1건 · 정체 구간 0.
- 단위 테스트: 던전 BFS·계단 정책·미션 선택·loot·투영 서명(총 48).

## 구현 상태 (2026-12-07)

**Status**: ✅ Implemented

**Evidence**:
- `web/scripts/gamer/projection.ts` — `DungeonProjection` · `MissionSelectProjection` · `Observation.dungeon/missionSelect`
- `web/scripts/gamer/brain.ts` — `stepToward`(BFS) · `dungeonKey` · `missionSelectKey`/`lowestGradeIndex` · `lootKey`
- `web/scripts/gamer/stall.ts` — 던전·미션선택 상태를 의미 서명에 포함
- `web/scripts/gamer/gamer.ts` — 계약 완료까지 진행(엔딩→`between_contract` 관측)
- `web/tests/gamer_brain.test.ts` (+던전·미션선택·loot) · `gamer_fixtures.ts`

## 확인하지 못한 것 (정직하게)

- **터치·portrait**는 이 단계 범위가 아니다(2b). 지금 수치는 desktop 키보드 기준이다.
- **던전 내부 깊이/보상의 밸런스**는 측정하지 않았다(단지 진행 가능 여부만).
- **`between_contract` 이후**(다음 계약, `menu` 복귀 확인)는 관측 범위 밖이다.
- **미션 선택 휴리스틱의 일반성**: 5 시드에서만 확인했다.

## 관련 결정

- ADR-0371 (외부 게이머 1단계 — 이 ADR 이 그 "확인하지 못한 것"을 해소)
- ADR-0358/0359/0360 (크롤 수확·인-런 데이터 금고 — 던전 투영의 대상)
- ADR-0315/0318 (계약 = 3 미션 · 다리 사이 advance — 완료 흐름)
- ADR-0369 (인터미션 던전 게이트 — 미션 사이 화면)

## 변경 이력

- 2026-12-07: Accepted (디스패치 "외부 게이머 2단계"). 2a 구현 — 던전 투영 · 미션 완료 진행 ·
  between_contract 5/5. 터치/portrait/동등성은 2b.
