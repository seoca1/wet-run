# ADR-0365: maas 팩션 미션 1개 추가 (소설 기반) — 'maas_neural_extract' 는 소설 부재로 보류

**상태**: Accepted (오너: 오케스트레이션 디스패치, 2026-12-06)
**날짜**: 2026-12-06
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (콘텐츠)

## 컨텍스트 (Context)

`maas` 팩션은 보드 미션 1개(`mollys_razor`)뿐이라 팩션 점수 적립 경로가 얇았다. 디스패치가
`maas_heist`·`maas_neural_extract` 두 미션 추가를 지시했다. 소설은 `Fiction` 프로젝트에
있다고 했다.

조사 결과:
- **`maas_heist`**: 소설 `Fiction/derivative/sprawl-trilogy/short-stories/en/2026-07-01_maas_heist.md`
  (en/ko 쌍) **존재**. `game_mission_id: maas_heist`, arc 3, novice POV.
- **`maas_neural_extract`**: **소설 파일이 없다.** `Fiction/.../roguelike_sprawl-missions.md` 와
  인벤토리가 이 미션을 **`maas_heist` 소설과 같은 파일에 매핑**할 뿐, 별도 스토리는 없다.

**게이트 충돌**: `import_briefings.py` 는 브리핑을 **소설의 `game_mission_id` 로만** 채우고,
`--check` 는 "게임에 있지만 임포터가 쓰지 않을 브리핑"을 **실패**로 본다. 즉 소설 없는 미션의
**수동 브리핑은 원장 게이트에서 거부**된다. 동시에 `adr0316_mission_briefing` 테스트가
**모든 스프롤 미션에 브리핑을 요구**한다 → 소설 없는 미션은 **브리핑 유무 어느 쪽으로도** 통과 불가.

오너 지시: **"소설에 없는 내용을 임의로 만들지 말 것."**

## 결정 (Decision)

1. **`maas_heist` 만 추가한다** (소설 기반, arc 3, fixer `maas`, grade 3–4, 브리핑은 소설에서 임포트).
   ID 토큰 `maas` → `getMissionFaction` 이 maas 점수 적립을 보장.
2. **`maas_neural_extract` 는 보류한다.** 소스 소설이 없어 (a) 임의 창작은 금지, (b) 수동
   브리핑은 브리핑 원장 게이트가 거부, (c) 브리핑 없는 스프롤 미션은 `adr0316` 테스트가 거부 —
   세 제약이 겹친다. **새 소설**(Fiction)이 인제스트되면 그때 추가한다.
3. **미션 수 54**(34 Sprawl + 20 Far Grid), 팩션 미션 maas = 2(`mollys_razor` + `maas_heist`).

## 결과 (Consequences)

**장점**
- maas 적립 경로가 1 → 2로 늘고, 소설 톤이 보드에 들어온다.
- "임의 창작 금지 + 브리핑은 소설에서" 원칙이 지켜진다.

**비용 / 리스크**
- **팩션 3개 목표 미달**(2개). `maas_neural_extract` 는 새 소설 대기.
- 미션 추가가 등급별 집계를 움직여 **balance/gear 골든 + `balance_sim` 기준선을 재기록**했다
  (디스패치가 예상). 실제 게임 밸런스 파라미터는 불변.

**검증**
- 팩션 규칙: `tests/mission_faction_rule.test.ts` 에 `maas_heist` 케이스.
- 카운트 테스트 53→54, 스프롤 33→34. 브리핑 원장 `--check` OK.
- 골든 재기록(balance·gear) · 러틴 11/11.

## 구현 상태 (2026-12-06)

**Status**: ✅ Implemented (maas_heist) · ⏸ Deferred (maas_neural_extract — 소설 부재)

**Evidence**:
- `web/src/data/missions.json` — +`maas_heist`
- `web/tests/mission_faction_rule.test.ts` · `missions.test.ts` · `mission_loader.test.ts` · `ko_content_missions.test.ts` · `balance_sim.test.ts`
- `docs/design/story/briefing-ledger.json` (원장)
- 골든: `scripts/balance.golden.json` · `scripts/gear.golden.json`

## 관련 결정

- ADR-0213 (Far Grid 분리 — 스프롤 카운트)
- ADR-0316 (브리핑 임포트 원장 — 이 결정의 브리핑 출처)
- ADR-0364 (메타 진행 — 이 미션이 maas 적립 경로를 넓힌다)

## 변경 이력

- 2026-12-06: Accepted (디스패치). `maas_heist` 추가, `maas_neural_extract` 보류.
