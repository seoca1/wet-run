# 세션 상태 — 2026-12-11 (후속 3건: worktree 정리 / i18n 2차 / 디브리프 보강)

> 컨텍스트 84% 대비 스냅샷 → **3건 모두 완료**. wet_run. 브랜치 `wetrun/followup-i18n2-debrief-polish`, worktree `~/orca/workspaces/opencodework/wr-followup`.
> 완료 요약: ① worktree 15개 정리 ② in-run i18n 슬라이스 2(런 인트로·보드 범례·조우 우회 사유, 22키 추가, EN 바이트 불변)
> ③ 디브리프 (a) HP0 flatline e2e 결정적 증명 + (b) 빈/채워진 PNG 8장 + 긴 목록 오버플로 단위 테스트. 전체 e2e 130 passed.

## 완료: 1. worktree 정리
`wr-*` 15개(전부 merged·clean) → `git worktree remove` + `git branch -d`. stray merged 브랜치 `wetrun/reducer-p3-1`·`fix/ci-pin-actions-sha` 삭제. 남은 것: main + 이 작업 worktree. (미병합 `backup/asset-dedup-2026-11-02` 는 보존.)

## In-flight

### 2. in-run i18n 2차 (파서 무의존만)
- 감사: `docs/design/inrun-i18n-audit-2026-12-10.md`. 대상: `src/core/state/encounter_verbs.ts`(동사 메시지 ~9), `src/renderer/run_intro.ts`(~12), `src/renderer/matrix_board.ts`(경로 라벨 ~9).
- 패턴(직전 슬라이스 `encounter.ts` 참조): 렌더러에 `language: Language = "en"` 파라미터, `t(key, language)`; **사전 키 추가 전용**; EN 출력 **바이트 동일**(테스트로 고정). 조작 키·동사 고유명(PROBE/BYPASS/BREACH/JACK OUT/SCAN)·스탯(HP/COST/TRACE)·존 이름은 영어 유지. 용어 일관(ENCOUNTER→조우). 애매어는 문서 "오너 확인" 목록. `state.message`(loot 정규식) 제외.
- 문구: `t()` 사용 위치·렌더러 시그니처는 main 의 `src/renderer/encounter.ts`(직전 슬라이스) 참고.

### 3. 디브리프 보강
- (a) **HP0 flatline e2e**: `window.wetrun` 는 Game 인스턴스(e2eMethods: getScreen/getPhase/setSettingsState/handleProgramButton/redraw/start/stop). 결정적 사망 경로 없으면 "불가 — 이유" 보고.
- (b) **채워진 재료/장비 상태 PNG**: KEPT/제작 칸이 채워진 화면 PNG(80×50/40×60, EN/KO) + README "빈 vs 채워진"; 긴 목록 줄폭/세로 넘침을 단위 렌더 테스트로 확인.
- 디브리프 코드: `src/core/state/defeat_debrief.ts`(`buildDefeatDebrief(run,seed,recipes,gearNames,cause)`, cause=flatline|jackout|abandon|unknown), `src/renderer/defeat_debrief.ts`, `core/i18n.ts`(`debrief.*`), `app/game_input.ts`(`runFailed`→flatline, `runAbandoned`→jackout; state null 전 캡처), `app/pre_game_render.ts`+`renderer/pre_game_screen.ts`(case "defeat_debrief"), `app/pre_game_input.ts`, `main.ts`/`app/run_lifecycle.ts`(`defeatDebrief`).

## 검증 방법(중요)
- **전체 e2e**: `npx playwright test` 를 **로컬 프리뷰로**: `(npm run preview -- --port 5197 --strictPort &)` + `PLAYWRIGHT_BASE_URL=http://localhost:5197 npx playwright test`. (baseURL 기본값은 라이브 GitHub Pages — 반드시 로컬로.) 종료 후 5197 정리. **직전에 디브리프 변경이 기존 `e2e/encounter_verbs.spec.ts` 를 깨뜨렸고 새 스펙만 돌려 놓쳤음 — 전체 스위트 필수.**
- web/ gates: typecheck·lint·format:check·npm test·balance:check·gear:check·`python3 -I scripts/check_doc_claims.py`.
- 골든 불변: `playrun.golden.json`/balance/gear. Pillar 3: 부활/재개 affordance 금지.

## 다음
- i18n 2차 → 디브리프 (a)(b) → 전체 e2e(+기존 스펙 수정) → gates → 커밋 → status. 변경 ≤20파일, 포트 5197만.
