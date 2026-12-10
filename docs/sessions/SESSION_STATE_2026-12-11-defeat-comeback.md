# 세션 상태 — 2026-12-11 (defeat-comeback 설계 개선안)

> 컨텍스트 대비 스냅샷. wet_run 트랙. main = `5962e54d`.

## 완료(머지됨)
- reducer 트랙 P0~P3.2a, in-run i18n 첫 슬라이스(조우 화면 KO), ICE 게이트 성장 힌트.
- **barrier-growth 검증**: `docs/design/barrier-growth-verification-2026-12-11.md` — 장벽→성장→재도전 경로 존재·작동, 1회차 Δ0~5pp, 5회 누적 g5 +25pp·g6 +20pp. 헤드리스 러너 `web/scripts/headless/barrier_growth.ts`. LLM 경로 무료검증 `--llm-fake`.

## In-flight (이 세션, 미머지)
- **브랜치 `wetrun/defeat-comeback-design`**, worktree `~/orca/workspaces/opencodework/wr-defeat-comeback`.
- 작업: **"ICE 패배 → 회복/성장 → 재도전" 설계 개선안 + 청사진 대비 수치·시각 비교** (설계·측정·시각만; 게임 코드 변경 없음).
  - Pillar 3(The Flatline) 게이트: `docs/design/pillars.md` §Pillar 3, ADR-0264(죽음=런 종료), ADR-0263. 리스폰/무한부활 금지·죽음 페널티 경량화 금지·죽음=긍정 금지. 위반 안은 탈락.
  - 산출: `docs/design/defeat-comeback/README.md`·`compare.html`·`manus-raw.md`·`manus-structured.json`(Manus ≤2콜). 시뮬은 `web/scripts/headless/defeat_comeback.ts`(파라미터 모델, 게임 소스 불변). 안 A(성장 반복 미션)·B(플랫라인 후 던전 크롤 활용)·C(패배 ICE 기억 리매치)·D(하이브리드).
  - Manus: `scripts/manus_heal_compare.sh` 패턴(`MANUS_API_KEY` env). Jev: `scripts/jev-call.sh noul|choice|score`.
  - 변경 파일 15개 초과 시 멈춤. 포트 5197만.

## 핵심 사실
- 헤드리스 도구: `web/scripts/headless/`(`barrier_growth`·`evaluate`·`cases`·`reducer_brain`·`observe` …), `play_policy.ts`(`playRun`·`initialRunState`·`policyBrain`). 성장 모델: 재료 → `craftBestAffordable`(recipes.json) → `loadoutFrom`(equipOn).
- Pillar 3 원문: 죽음 진짜 무게, 리스폰·무한부활 X, 페널티 경량 X, 죽음=긍정 X.
- 성장 이월: `settleRun`(재료·회수장비 KEPT), wallet→prep 고등급 0(`PREP_WALLET_SHARE=0`).

## 다음
- defeat-comeback 산출 완성 → 검증 → 커밋 → 중간/최종 status. 이후 in-run i18n 후속, reducer P2.
