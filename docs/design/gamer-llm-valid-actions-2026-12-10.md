# LLM 두뇌 — 유효 행동(valid actions) 투영 재측정 (2026-12-10)

**질문** (디스패치): 직전 재측정의 "다음 한 걸음" ⑴⑵⑶ — ⑴ 투영에 화면/페이즈별 **유효 행동**을 실어 LLM
이 그중에서만 고르게 하고, ⑵ 매 호출에 (직전 키, 변화 여부) **피드백**을 주고, ⑶ 위험 문장(ESCAPE=뒤로)
을 빼고 **유효하지 않은 키는 파싱에서 거부**한다. 그 뒤 같은 조건(openai/gpt-5.6-luna, 5시드×g3/g4,
value, max-steps 200, desktop/key)으로 재측정해 **직전 표(0/20 클리어)와 비교**하고, **관측 문제 가설이
맞았는지** 결론낸다.

**결론 (한 줄)**: **가설은 기각됐다(불충분).** 유효 행동을 주니 모델 **준수율은 완벽**해졌지만(폴백 0 —
모든 응답이 유효 키), **클리어는 여전히 0/10**. 모델은 *유효한 키 중에서도 "진행하는" 키*를 못 고르고
(무변화 키 반복), 유효한 ESCAPE 로 메뉴를 떠난다. "유효 행동"은 **필요조건일 뿐 충분조건이 아니다** —
모델에 필요한 것은 *허용 키의 집합*이 아니라 **어느 키가 진행시키는가**(정책의 선택)다.

## 1. 구현 (게임·밸런스·골든 불변, 게이트 아님)

- **단일 근거** (`web/scripts/gamer/brain.ts`): `actionContext(obs)` — 화면/페이즈를 하나의 문맥으로
  분류하는 **단일 분류기**. `policyKey` 와 새 `legalKeys(obs)` 가 **같은 분류기**를 읽어, 휴리스틱 정책과
  "유효 행동"이 **드리프트할 수 없다**(불변식 테스트로 고정: `policyKey(obs) ∈ legalKeys(obs)`).
  `policyKey` 는 이제 `actionContext` 로 스위치한다 — **동작 동일**(아래 §4 검증).
  - `legalKeys` 는 게임 입력 핸들러(`src/app/pre_game_input.ts`·`game_input.ts`) 근거. 예: 보드=
    {↑↓←→,ENTER,1-6}, loot={1-6,ENTER}, combat={1-6,ENTER,ESCAPE}, **보드는 ESCAPE 불포함**,
    그래픽노블={ESCAPE,→}, prep/메뉴={↑↓,ENTER,ESCAPE}.
- **프롬프트** (`llm_brain.ts`, `board` 변형): `valid here: …` 목록 + `previous: <키> → changed
  nothing|changed the screen` 피드백 + 정체 경고. **위험 문장("ESCAPE backs out") 삭제**.
- **파싱 거부**: `board` 변형에서 `parseChoice(reply, legalKeys(obs))` — 유효 집합 밖 키는 **거부 후
  휴리스틱 폴백**(폴백 카운트).
- `plain` 변형(ADR-0376)은 **불변** — 회귀 없음.

## 2. 결과 (luna, value, max-steps 200)

| 구성 | clear | death | timeout | softlock | stall | mean step | 런당 초 | 폴백 |
|---|---|---|---|---|---|---|---|---|
| 휴리스틱 g3 (대조) | **3** | 2 | 0 | 0 | 0 | 195 | 11 | — |
| **유효행동 board g3** | 0 | 0 | 2 | 2 | 1 | 85 | 73 | **0** |
| **유효행동 board g4** | 0 | 0 | 0 | 0 | 5 | 33 | 28 | **0** |
| *직전 board g3 (참고)* | *0* | *0* | *4* | *1* | *0* | *22* | *20* | *0* |
| *직전 board g4 (참고)* | *0* | *0* | *5* | *0* | *0* | *54* | *50* | *0* |

- g3 시드별: s06 timeout 4(menu), s07 softlock 82(combat/approach), s08 timeout 160(menu),
  s09 softlock 156(combat/approach), s10 stall 24(jockey_select).
- g4 시드별: **전부 stall**(s06 36·s08 35·s09 36·s10 33 = prep, s07 27 = jockey_select).
- **폴백 0**: 모델은 유효 집합을 **완벽히 준수**했다(위반 0). 즉 파싱 거부 경로는 실측에서 안 쓰였다
  (단위 테스트로만 확인). 준수율이 오르긴 했다 — 직전에도 luna 는 폴백 0 이었으므로 *키 정확도*는 이미 높았다.

## 3. 왜 클리어가 안 나오나 (JSONL 근거)

- **g4 — prep 에서 무변화 키 반복**: 모델이 `prep` 화면에 도달한 뒤 **ArrowUp/ArrowDown 을 교대로** 28회
  눌렀다(둘 다 `changed nothing` — prep 커서는 **투영에 없다**). 유효 키에 ENTER 가 있고 ENTER 는 **런을
  시작**하는데도, 모델은 화살표 사이를 오갔다. 피드백("choose a DIFFERENT key")이 Up↔Down 전환만 유발했고
  **ENTER 로 가지 않았다**.
- **g3 s06 — 유효한 ESCAPE 로 이탈**: `jockey_select`(유효={↑↓,ENTER,ESCAPE})에서 **ESCAPE** → menu →
  거기서 ↑↓ 무변화 반복. ESCAPE 를 "유효"에 넣은 것이 여전히 탈출구가 됐다(보드에선 막았지만 메뉴에선 열려 있음).
- **하니스 피드백의 맹점**: 메뉴/prep 커서는 프로젝션에 없어 화살표가 **"무변화"로 오검출**된다. 모델이 보는
  신호가 틀렸다 — "changed nothing"인데 실제로는 커서가 움직였다.

## 4. 검증

- **정책 동작 보존**: `policyKey` 를 `actionContext` 로 재작성했으나 휴리스틱 g3 5시드가 **동일 결과**
  (s06 death·s07 clear·s08 clear·s09 death·s10 clear = 3 clear/2 death) — 기준선(2026-12-10)의 부분집합과 일치.
- 단위 테스트: `gamer_brain.test.ts` 32(문맥·유효집합·**불변식** 3개 추가) · `gamer_llm_brain.test.ts` 19
  (유효 목록·위험문장 제거·피드백·**거부→폴백**). typecheck 0 · lint 0 error · format clean ·
  balance/gear 골든 유지 · `--full` 13/13.

## 5. 결론 — 관측 가설은 **불충분**

| 가설 | 증거 | 판정 |
|---|---|---|
| "모델이 유효 키를 몰라서 막힌다" | 유효 집합을 줘도 **0/10**; 폴백 0(100% 준수) | ❌ **기각** |
| "유효 키만으로 충분" | g4 전부 prep 정체, g3 ESCAPE 이탈 | ❌ **불충분** |
| "**어느 키가 진행시키는지**(정책)가 필요" | 모델이 유효 키 중 비진행 키를 반복(ENTER 안 누름); 정책(휴리스틱)은 같은 화면을 통과 | ✅ **유력** |

- **유효 행동 ≠ 진행 행동.** 모델에 필요한 것은 "허용 키의 집합"이 아니라 **스크린별로 무엇이 진행하는가**
  — 곧 `policyKey` 가 계산하는 것이다. 따라서 다음은 *유효 집합을 주되, 그 안에서 **정책의 선호 키를
  랭킹으로** 제시*(또는 유효 집합을 "투영상 진행을 바꾸는 키"로 축소)해야 한다.
- **피드백을 신뢰할 수 없다**: 메뉴/prep 커서가 투영에 없어 화살표를 "무변화"로 오검출한다. 이 신호를
  제대로 주려면 **커서·메뉴 상태를 투영**해야 한다(이건 `project()` 가 페이지에 직렬화되므로 페이지 쪽
  상태 노출이 선행).
- **ESCAPE 문제는 완전 해결 안 됨**: 보드에선 막았지만 메뉴/jockey_select 에선 유효 → 이탈구로 남았다.
  "유효"에 이탈 키를 넣는 한 모델은 쓴다.

## 확인하지 못한 것 (정직하게)

- **5시드**이고 공급자 비결정성으로 재실행 시 달라진다(직전 문서와 동일 한계).
- **"정책 선호 키 랭킹" 또는 "진행 키로 축소"** 는 구현하지 않았다 — 이 문서는 그 필요를 측정으로
  뒷받침한다(다음 한 걸음).
- **폴백 0** 이라 파싱 거부 경로는 단위 테스트로만 검증됐다(실측 위반 0).
- 터치/portrait 미측정.

## 관련 문서

- [ADR-0376](../wiki/decisions/0376-gamer-llm-brain.md) (LLM 두뇌) · `docs/design/gamer-llm-remeasure-2026-12-09.md` (직전 재측정)
- [ADR-0371](../wiki/decisions/0371-external-gamer.md) · [ADR-0374](../wiki/decisions/0374-gamer-grade-matrix.md)
- 코드: `web/scripts/gamer/{brain,llm_brain,args,gamer}.ts` · `web/tests/gamer_{brain,llm_brain}.test.ts`
