# ADR-0376: 외부 게이머 LLM 두뇌 플러그인

**상태**: Accepted (오너: 디스패치 *"게이머 LLM 두뇌"*, 2026-12-09)
**날짜**: 2026-12-09
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (검증 도구)

## 컨텍스트 (Context)

외부 게이머(ADR-0371~0374)의 두뇌는 적응형 **휴리스틱**이다. 등급 3~4 분석
(`docs/design/gamer-grade-deaths-2026-12-08.md`)은 그 한계를 보였다 — 사망이 분산되고,
loot 회복(repair) 같은 명백한 선택을 쓰지 않는다. 휴리스틱의 **상한을 넘는 플레이어**로 무엇이
가능한지 재려면, 실제 빌드를 상대로 판단하는 두뇌가 필요하다. 밸런스 하니스는 리듀서만 돌리므로
이 역할을 못 한다.

## 결정 (Decision)

**휴리스틱 두뇌를 대체하지 않고, LLM 두뇌를 플러그인으로 추가한다. 기본값은 휴리스틱 그대로다.**

1. **인터페이스 재사용** (`web/scripts/gamer/brain.ts`): `PlayBrain { choose(obs, stall); record(...) }`.
   `choose` 는 `Decision | Promise<Decision>` 을 돌려줄 수 있다(러너가 `await`). `Brain`(휴리스틱)은
   그대로 두고 `LlmBrain` 이 같은 인터페이스를 구현한다.
2. **선택** (`web/scripts/gamer/args.ts`): `--brain heuristic|llm`(기본 `heuristic`),
   `--llm-model <id>`(기본 `openrouter/deepseek/deepseek-v4.1-flash`),
   `--llm-max-calls <n>`(기본 200), `--llm-replay <log>`.
3. **입력 = 의미 투영 텍스트만** (`projection.ts`). **스크린샷 금지.** 프롬프트는 현재 관측의
   화면/페이즈·HP/COST·핸드·보드 노드·던전 스냅샷·미션 목록 + **허용 입력 enum** 을 담는다.
   **출력 = 유효 입력 하나** — `GAMER_KEYS` 로 검증하고, 아니면 **휴리스틱 폴백**(폴백 카운트).
4. **안전/비용**:
   - 키는 **환경변수 `OPENROUTER_API_KEY`** 에서만 읽는다. **로그·리포트·ADR·커밋 어디에도 남기지
     않는다** — 프롬프트/응답 로그에도 키가 들어가지 않는다.
   - `--brain llm` 인데 키가 없으면 **명확한 에러로 거부**한다(조용히 폴백 금지).
   - 런당 호출 상한 `--llm-max-calls`(기본 200). 초과 시 폴백.
   - **429/에러/타임아웃 → 지수 백오프 후 휴리스틱 폴백.** 폴백·호출 수를 리포트에 기록.
5. **결정론/재현**: `temperature 0`. 각 호출의 **(프롬프트 해시, 응답)** 을 JSONL 로 기록하고,
   `--llm-replay <log>` 는 네트워크 없이 그 응답을 재생한다. 단위 테스트는 **네트워크 없이** 가짜
   클라이언트로 한다(유효/무효 응답 · 폴백 · 상한 · 키 없음 · replay).
6. **게이트 아님**. 골든·`wet_run_verify.py` 불변. 게임 규칙/밸런스/화면 변경 없음.

## 결과 (Consequences)

**장점**
- 휴리스틱 상한을 넘는 플레이어로 **무엇이 개선 가능한지** 신호를 얻는다(회복 사용, 라우팅 등).
- 기본값이 휴리스틱이라 **기존 기준선·동등성 결과가 그대로 유효**하다.
- 키를 어디에도 남기지 않고, 프롬프트가 투영 텍스트라 **숨은 상태가 없다**(관측 가능한 것만 본다).

**비용 / 리스크**
- **LLM 은 느리고 비싸다** — 스텝마다 호출하면 런이 분 단위로 늘고 토큰을 쓴다. 상한·리플레이로 완화.
- **공급자 결정론이 완전하지 않다** — temperature 0 이어도 모델/버전에 따라 응답이 달라질 수 있다.
  그래서 **(프롬프트 해시, 응답) 로그 + replay** 가 재현의 근거다.
- **최적 플레이가 아니다** — LLM 도 한 정책일 뿐이며, 결과를 "게임 난이도"로 일반화하지 않는다.

## 구현 상태 (2026-12-09)

**Status**: ✅ Implemented (플러그인 · 폴백 · 상한 · replay · 단위 테스트) · ⏸ **LLM 실측은 "휴리스틱을
넘지 못함"으로 결론**(아래)

**Evidence**:
- `web/scripts/gamer/llm_brain.ts` — `LlmBrain` · `buildPrompt` · `parseChoice` · `hashPrompt` ·
  `replayFrom` · `openRouterAsk`(모델 id 정규화 · reasoning off · 백오프)
- `web/scripts/gamer/brain.ts` — `PlayBrain` 인터페이스 · `Decision.source` 에 `"llm"`
- `web/scripts/gamer/args.ts` — `--brain` · `--llm-model` · `--llm-max-calls` · `--llm-replay`
- `web/scripts/gamer/gamer.ts` — 키 없으면 거부(시작 시) · `llm-calls.jsonl` · 리포트에 calls/fallbacks
- `web/tests/gamer_llm_brain.test.ts` (14) — 네트워크 없이

**실측 (1시드 × 등급 3, `--max-steps 200`, desktop/keyboard)** — 같은 시드 heuristic 대조:

| brain | seed 20261206 | 20261207 | 20261208 |
|---|---|---|---|
| heuristic | death 102 | timeout 201 | timeout 201 |
| llm (이 모델) | **softlock 51** | **softlock 51** | **softlock 51** |

- LLM 은 **100% 모델 결정**(`source=llm`, 폴백 0)이지만 **정확히 51스텝에서 보드 정체** —
  `prep|matrix/approach` 에서 `Enter` 를 23회 반복(선택 없이 Enter 는 무효). 세 시드가 동일하다.
- **reasoning 을 끄지 않으면** 리치 프롬프트에서 이 모델이 예산을 다 쓰고 `content=null` 을 돌려준다
  → 실측 폴백 **44%(135/174)**, 런당 ~16분. `reasoning.max_tokens` 는 공급자가 무시했다(4096에서도
  추론만 4096). `reasoning:{enabled:false}` 로 끄면 1–2토큰에 답한다(30콜 25초).
- 즉 **이 기본 모델은 휴리스틱을 넘지 못한다**(오히려 정체). 프롬프트에 보드 조작 힌트를 넣어봤지만
  프롤로그 정체로 옮겨갔다(되돌림). **더 강한 모델/더 나은 프롬프트는 후속**이며 도구는 이를 그대로
  지원한다(`--llm-model`).

## 확인하지 못한 것 (정직하게)

- **5시드·g4 로는 돌리지 못했다** — 이 모델은 정체가 시드에 무관하게 동일(3시드 모두 51스텝)해서
  표본을 늘리는 의미가 적었고, reasoning 을 켠 첫 시도는 런당 ~16분이 걸렸다. **1시드×3 의 heuristic
  대조**만 보고한다.
- **더 강한 모델에서의 성적은 모른다** — `--llm-model` 로 바꿀 수 있으나 측정하지 않았다. 이 기본
  모델은 **휴리스틱을 넘지 못했다**(오히려 보드에서 정체).
- **프롬프트 품질**은 설계 선택이다(투영 텍스트 + 허용 enum). 보드 조작 힌트를 한 번 시도했고
  정체 지점만 옮겼다(되돌림). 더 나은 프롬프트/체인은 후속.
- **비용 상한의 적정값**은 기본 200 이 잠정값이다(실측에서 상한 도달은 없었다).

## 관련 결정

- ADR-0371/0372/0373/0374 (외부 게이머 1·2a·2b·3a — 이 ADR 이 두뇌 자리에 플러그인을 더한다)
- ADR-0305 (repair 가 카드보다 낫다는 실측 — 휴리스틱의 약점, LLM 이 넘을 수 있는 지점)

## 변경 이력

- 2026-12-09: Accepted (디스패치 "게이머 LLM 두뇌"). 설계 확정; 구현·테스트 추가.
