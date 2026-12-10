# 세션 상태 — 2026-12-11 (barrier-growth: LLM 무료검증 + 장벽→성장→재도전 검증)

> 컨텍스트 대비 스냅샷. wet_run(`Game/wet_run`) 트랙. main = `b6db701a`.

## 완료(머지됨)
- reducer 트랙 P0~P3.2a: 헤드리스 러너·평가기, 미션 전용(크롤 가설 기각), 정책 표현 통일 스파이크(97.1%→98.5%, 전리품 터미널=게이머 규칙; 보드는 금고 다이빙이라 동작불변 통일 불가로 정정).
- in-run i18n 감사+첫 슬라이스: 조우(ICE 게이트) 화면 KO 19키(EN 불변), language 스레딩. `docs/design/inrun-i18n-audit-2026-12-10.md`.
- ICE 게이트에 성장 힌트 문장(ADR-0323) 머지. 방어/재료 이월은 `settleRun`.

## In-flight (이 세션, 미머지)
- **브랜치 `wetrun/barrier-growth`**, worktree `~/orca/workspaces/opencodework/wr-barrier-growth`.
  - **A. LLM 플레이어 경로 무료 검증**: `--brain llm` 전체 러너 경로를 네트워크 없이 1회 완주. 산출물 `llm-calls.jsonl`·폴백 카운트·리포트 생성 + 키없음 거부/호출상한/무효응답 폴백이 실제 러너 경로에서 동작함을 확인. **실제 API/실키 금지**(더미/가짜 클라이언트). 도구: `web/scripts/gamer/"`.
  - **B. 장벽→성장→재도전→클리어 검증**: 성장 수단/이월 규칙 조사 → 같은 시드로 1회차 막힘→성장→2회차 재도전 러너(도구 범위 최소 구현) → 대조군(성장 없이 재시도) 비교 측정 → 게임 측 갭 목록. 산출: `docs/design/barrier-growth-verification-2026-12-11.md`. LLM 두뇌 사용 금지(휴리스틱만).
  - 변경 파일 15개 초과 시 멈춤. 포트 5197만.

## 핵심 사실(이어받기용)
- 헤드리스: `web/scripts/headless/`(`reducer_brain`·`observe`·`evaluate`·`agreement`·`disagreement_probe`·`cases`·`playrun.golden.json`), `play_policy.ts`(`initialRunState`·`policyBrain`·`playRun`).
- 게이머: `web/scripts/gamer/`(`brain`·`llm_brain`·`args`·`gamer`·`projection`·`stall`·`analyze`·`bridge`). `makeBrain` 가 LLM 두뇌 생성; 키 없으면 `main()` 이 거부; `--llm-replay` 로 네트워크 없이 재생.
- in-run 메시지는 여전히 대부분 영어(`state.message` 등) — i18n 후속은 `docs/design/inrun-i18n-audit-2026-12-10.md` 참조.

## 다음 후보
- barrier-growth 후속, in-run i18n 후속 슬라이스(전투 로그/보드 HUD), reducer P2(파라미터 두뇌·학습).
