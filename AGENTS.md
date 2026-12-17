# Wet Run - AI Agent Guide

이 문서는 `Game/wet_run/`(이전 명칭: `Game/wet_run/`)에서 작업하는 모든 AI 에이전트를 위한 작업 규약이다. 루트 `AGENTS.md`를 보완한다.

## 1. 프로젝트 개요

윌리엄 깁슨의 스프롤 3부작 세계관을 배경으로 한 로그라이크. 플레이어는 데커(console cowboy)가 되어 사이버스페이스에서 ICE를 뚫고 임무를 수행한다. 자세한 내용은 `README.md`와 `ROADMAP.md`를 참조.

## 2. 디렉토리별 규칙

| 디렉토리 | 에이전트의 역할 | 절대 규칙 |
| --- | --- | --- |
| `web/` | **활성 코드베이스** | TypeScript + Vite + Vitest. 모든 변경은 `web/` 에서. 명령은 `cd web && npm ...`. |
| `docs/` | 자유롭게 편집, 사용자 검토 영역 | 디자인 / ADR / 세션 요약 보관. 하위: `docs/wiki/`(ADR·lore·world) · `docs/design/`(활성 스펙·증거) · `docs/testcases/` · `docs/sessions/`(세션 요약) · `docs/dashboard/` · `docs/playtest/`(수동 플레이 기록) · `docs/architecture/`(redirect-only) · `docs/diagnostics/`(도구 진단 기록). **`docs/wiki/decisions/` 가 web/ ADR 단일 canonical 위치** (296 ADRs, 0001–0379). `docs/architecture/` 는 redirect-only (README.md만 존재). `docs/design/` 가 활성 스펙, `docs/wiki/` 가 LLM Wiki 계층, `docs/dashboard/` 가 파생 소설·콘텐츠 HTML 단일 진실 공급원. |
| `data/` | **삭제됨 (2026-10-20)** | 이전 prototype/ 잔재 (sounds_test WAVs, jockeys/deceased.json). 모든 게임 데이터는 `web/src/data/*.json` 과 `web/public/sounds/` 에 존재. |
| `scripts/` | 자유롭게 편집 | 보조 도구 (`scripts/tools/` — find_broken_links.py, import_briefings.py, README.md). |
| 루트 메타 파일 | 신중히 수정 | README, AGENTS, log, ROADMAP, CHANGELOG, MIGRATION, VALIDATION_SCENARIO, mkdocs.yml |

> **2026-10-20 정합 노트**: 본 표는 현행 트리 기준이다. 이전 버전이 나열하던 `raw/`, `wiki/`, `design/`, `testcases/`, `decisions/`, `prototype/`, `dashboard/` 행은 모두 프로토타입 시절 경로로 현재 존재하지 않는다 — `raw/` 와 `prototype/` 은 2026-09-15 Python 프로토타입 통합으로 삭제되었고, `wiki/` / `design/` / `testcases/` / `decisions/` 는 `docs/` 하위로 이관되었으며, `dashboard/` 는 `docs/dashboard/` 로 이동했다. 깁슨 분석 wiki는 Fiction 프로젝트(`../../Fiction/wiki/`)에서 별도 유지된다.

## 3. 작업 워크플로우

### 3.1 새 원본 자료 추가 (예: 소설 챕터 발췌)
1. `raw/` 에 원본 추가 (절대 수정하지 말 것)
2. `AGENTS.md` 의 "LLM Wiki Operations" 절차 수행:
   - 원문 읽기 → 핵심 추출 → 기존 위키 페이지 갱신
   - 신규 페이지 필요 시 생성
   - `index.md` 갱신
   - `log.md` 에 `[YYYY-MM-DD] ingest | 제목` 형식으로 기록
3. 위키 페이지에 원문 인용 추가 (가능하면)
4. 검증 (게이트) — 도구 지도·신뢰 등급: [`docs/design/verification-framework.md`](./docs/design/verification-framework.md)
   (ADR-0333~0336). **단일 러틴**으로 한 번에 돈다:
   `python3 scripts/wet_run_verify.py --full` (opencodework 워크스페이스 루트에서 실행 — 이 저장소에는 없음) — 게이트 14종(balance·gear·format·typecheck·lint·campaign·tests·audit·doc_claims·prose·briefings·links·lang·e2e)
   + 격리 advisory Jev, 실패 시 exit 1. `--log` 를 주면 `log.md` 에 `[YYYY-MM-DD] verify | …` 한 줄을 남긴다.
   밸런스를 움직였으면 러틴의 `balance:check` 가 잡는다 — 의도된 변경이면 `npm run balance:golden` 으로 재기록.
   Jev 는 **advisory**(로컬·미보정)이며 게이트가 아니다.
5. **문서 주장 검사** (2026-11-04, ADR-0267): `python3 scripts/check_doc_claims.py` — **exit 0 필수**.
   이 문서(AGENTS.md)가 가리키는 **경로가 실제로 있는지**, 적어둔 **수치가 실측과 같은지**를 대조한다. 수치에 `+` 를 붙이면 **하한**이 된다(`180+ files` = 180 이상) — 늘어나는 수치는 하한으로 두고, 줄어들면 실패한다(스위트 축소 알람).
   테스트 수까지 세려면 `--tests` (vitest 실행). ADR 번호 중복은 **경고**다 — 재번호는 Accepted ADR
   인용을 깨므로 오너 결정이지 자동 수정이 아니다.
6. **원작 문구 검사** (2026-11-04, ADR-0270): `python3 scripts/check_no_novel_prose.py` — **exit 0 필수**.
   게임의 사용자 노출 문자열과 `Fiction/wiki` 의 원작 인용을 **8단어 연속**으로 대조한다.
   용어와 톤은 쓰되 **문장은 새로 쓴다**(패러프레이즈). 걸리면 그 문장을 고치고, 일반 문구 우연 일치로
   보이면 `--ngram` 을 올려 재확인한다.
7. **서사 임포트 원장 검사** (2026-11-17, ADR-0316): `python3 scripts/tools/import_briefings.py --check` — **exit 0 필수**.
   파생 소설 → 게임 브리핑 임포트가 **무엇을 골랐고 무엇을 지나쳤는지**를 `docs/design/story/briefing-ledger.json`
   에 기록한다(중간 파일). `--check` 는 원장이 디스크의 게임 데이터와 여전히 맞는지, 그리고 **임포트를 다시
   돌리면 같은 값이 나오는지**를 본다. 낡은 원장은 없느니만 못하므로 **경고가 아니라 실패**다.
   후보가 갈리는 미션(현재 8편)과 **다른 언어 쌍둥이의 요약이 다른 미션**(현재 10편)을 함께 보고한다 —
   `watchdog_patrol` 처럼 `en` 요약이 중간 절을 잃고 `ko` 쌍둥이가 온전한 경우가 그렇게 드러났다.
   한국어 브리핑(`plot_summary` 의 `ko`)도 **같은 이야기 파일**에서 함께 가져온다 — 미션 id 하나를 여러
   이야기가 주장할 수 있으므로, 다른 파일에서 가져오면 다른 이야기의 번역이 붙는다.
   (`web/tests/adr0316_briefing_ledger.test.ts` 가 CI 에서 원장↔게임 데이터 일치와 원장 내부 정합성을 지킨다.
   원장이 가리키는 **원본 파일의 존재**는 Fiction 리포가 있어야 하므로 위 `--check` 쪽에서만 검사한다.)

### 3.2 게임 디자인 변경
1. `decisions/` 에 새 ADR 작성 또는 기존 ADR Status 변경
2. **Implementation status 결정** (ADR Accepted 시점 필수 — [ADR-0195](./docs/wiki/decisions/0195-adr-implementation-workflow.md)):
   - ✅ **Implemented**: 이미 shipped (코드 + 테스트 + 데이터 모두 확인)
   - 🟡 **Partial**: 일부만 shipped, 나머지 backlog
   - ❌ **Not started**: 미구현 (backlog 명시)
   - 🟢 **Deferred**: 의도적으로 미래로 연기
3. 영향 받는 `design/systems/*.md` 갱신
4. `testcases/` 에 회귀 테스트 추가/갱신
5. `docs/design/GDD.md` 의 본문 또는 Open Questions 갱신
6. `log.md` 에 기록

**Implementation Status 형식** (0156/0188 모델):
```markdown
## Implementation Status (YYYY-MM-DD)

**Status**: [✅ Implemented | 🟡 Partial | ❌ Not started | 🟢 Deferred]

**Evidence**:
- `path/to/file.py:LINE` — [description]

**Notes**: [caveats]
```

### 3.3 결정 요청
- `docs/wiki/decisions/template.md` 사용
- 옵션 비교표 + 추천안 + 열린 질문 포함 필수
- 사용자가 결정하면 Status를 "Accepted"로 변경하고 결과(Consequences) 섹션 채우기

## 4. Sprawl 세계관 정확성 규칙

> **2026-07-10 정책 변경 (2026-09-24 경로 정합)**: 파생 소설을 Notion에 게시하지 **않는다**. 대신 `Game/wet_run/docs/dashboard/stories/` HTML 카드를 단일 진실 공급원으로 사용 (예전 `Game/wet_run/dashboard/stories/` 경로는 2026-09 통합으로 `docs/dashboard/` 로 이동).

깁슨 원작의 톤과 용어를 정확히 살리는 것은 디자인의 일부다.

- 깁슨이 만든 용어(ICE, deck, program, construct, wetware, console cowboy 등) 사용
- 1980년대 깁슨이 상상한 미래의 톤 — 너무 깔끔하거나 유토피아적이지 않음
- "Sprawl" = 보스턴-애틀랜타 메트로폴리스의 속칭
- "Freeside" = L5 궤도 식민지
- 인종차별, 빈곤, 중독, 신체 훼손 같은 어두운 주제를 회피하지 말 것
- 21세기 인터넷 memes, Cyberpunk 2077, D&D 등 다른 작품의 용어로 대체 금지
- 사실 단언 시 원문 인용 첨부 ("깁슨에 따르면..." → 인용 필수)

### 4.0 Notion 사용 정책

**Notion은 메타 문서 (진행 보고, 가이드, 운영 문서)만 보관.**
**파생 소설·콘텐츠는 dashboard HTML이 진실 공급원.**

- ❌ Notion에 게시 금지: 파생 단편 (derivative fiction), 챕터 본문, 게임 카드 본문
- ✅ Notion 보관 가능: 진행 보고, 운영 가이드, 게임 디자인 노트
- 이유: Notion은 외부 게시 플랫폼 — 컨텐츠 중복 위험, 동기화 비용, dashboard HTML이 더 효율적 (GitHub Pages 즉시 표시, 검색 가능, 로컬 백업)

### 4.1 World Source: Fiction wiki

게임의 세계관은 **`../../Fiction/wiki/`** (깁슨 분석 wiki)를 *Primary source*로 참조한다.
(이는 `Projects/Fiction/wiki/` — Fiction 프로젝트의 위키 디렉토리)

- 게임 wiki (`Game/wet_run/docs/wiki/world/`)는 게임용 요약/적응 (예전 `Game/wet_run/wiki/world/` 경로는 2026-09 통합으로 `docs/wiki/` 로 이동)
- 깊은 분석/원문 인용/캐릭터 디테일은 Fiction wiki 참조
- **절대 경로**: `../../Fiction/wiki/...` (위치: `wiki/` 하위 MD 파일 기준 4단계 상승)
- AGENTS.md 기준 절대 경로: `../../Fiction/wiki/...`
- Fiction wiki 페이지 예시:
  - `../../Fiction/wiki/authors/william-gibson.md`
  - `../../Fiction/wiki/works/neuromancer.md` (1984)
  - `../../Fiction/wiki/works/count-zero.md` (1986)
  - `../../Fiction/wiki/works/mona-lisa-overdrive.md` (1988)
  - `../../Fiction/wiki/characters/case.md`
  - `../../Fiction/wiki/characters/molly-millions.md`
  - `../../Fiction/wiki/settings/cyberspace.md`
  - `../../Fiction/wiki/index.md`

게임 내 텍스트 작성 시:
1. Fiction wiki에서 원문 톤 확인
2. 게임 컨텍스트에 맞게 적응
3. 원문에 없는 요소를 만들지 말 것
4. 새 요소가 필요하면 Fiction wiki의 *이전 작품* (Bridge, Blue Ant, Jackpot)에서 차용 가능 — 단 명시

## 5. LLM Wiki Operations (docs/wiki)

이 프로젝트는 표준 LLM Wiki 패턴을 따른다.

> **2026-10-20 정합 노트**: 워크스페이스 표준의 3계층 (raw / wiki / schema) 가운데 `raw/` 는 Python 프로토타입 통합 (2026-09-15) 으로 retired — wet_run 트리에서 더 이상 존재하지 않는다. 게임 위키는 `docs/wiki/` (`decisions/`, `lore/`, `world/` 하위) 로 통합되었고, 디자인 스펙은 `docs/design/` 에 단일 canonical 으로 존재한다 (2026-10-20: `docs/wiki/design/` 중복 디렉토리 삭제). 깁슨 분석용 primary source 는 Fiction 프로젝트의 `../../Fiction/wiki/` 가 담당한다. 신규 ingest 시 깁슨 원문 인용은 Fiction wiki 를 우선 참조하고, 게임용 요약/적응은 `docs/wiki/` 에 둔다.

- **Ingest**: 깁슨 원문 발췌가 생기면 Fiction wiki (`../../Fiction/wiki/`) 에 먼저 인제스트 → 게임용 요약/적응을 `docs/wiki/world/` (또는 `docs/wiki/lore/`) 에 작성/갱신 → `docs/wiki/index.md` 갱신 → `log.md` 에 `[YYYY-MM-DD] ingest | 제목` 형식으로 기록
- **Query**: 사용자가 질문 → `docs/wiki/index.md` 로 관련 페이지 찾기 → Fiction wiki 인용과 함께 답변 → 가치가 있으면 결과를 새 `docs/wiki/` 페이지로 file-back
- **Lint**: 주기적으로 wiki 건강 점검
  - orphan 페이지 (인바운드 링크 없음)
  - 모순 (여러 페이지의 동일 주제 다름)
  - 인용 누락 (사실 단언인데 출처 없음)
  - 갱신 필요한 페이지 (오래된 정보)

## 6. 코딩 규칙 (Accepted 결정 반영)

> **2026-09 통합 노트**: `prototype/` 디렉토리의 Python 코드는 **2026-09-15 통합으로 `web/` TypeScript로 이관 완료** (커밋 `1b3cff4 chore: prototype/ 정리 및 web/ 검증 완료`). 활성 코드베이스는 `web/` (Node.js + TypeScript + Vite + Vitest). 모든 변경은 `web/` 에서.

### 언어 및 의존성 (현재 — `web/`)

- **언어**: TypeScript 5.5
- **빌드**: Vite 5.4
- **테스트**: Vitest (설정은 `web/vite.config.ts` 에 inline; tests/ 하위)
- **린트 / 포맷**: ESLint + Prettier
- **타입 체크**: tsc --noEmit (strict mode in tsconfig.json)
- **의존성 관리**: package.json + npm (또는 pnpm/yarn)
- **렌더링**: HTML5 Canvas 2D (Web tier). Python tcod 포트의 데이터 export 파이프라인은 2026-09-15 통합으로 retired — `web/src/data/*.json` 은 hand-maintained.

### 테스트 / 린트 / 타입체크 실행 경로 (canonical)

**반드시 `web/` 디렉토리에서 실행** — 절대 경로 (`/.../web/node_modules/.bin/vitest`)는 다른 인터프리터를 사용해 9+ false-positive 실패를 보임. `cd web &&` 후 상대 npm 스크립트 사용.

```bash
cd web
npm install            # 1회 (또는 의존성 변경 시)
npm test               # vitest run — 180+ files, 4000+ tests, 0 failures
npm run test:watch     # watch 모드
npm run typecheck      # tsc --noEmit (strict)
npm run lint           # eslint src scripts
npm run format         # prettier --write
npm run build          # tsc + vite build → dist/
npm run dev            # vite dev server (HMR)
npm run e2e            # playwright e2e (separated tests, requires browsers)
npm run smoke          # e2e/smoke.spec.ts only
npm run gear           # 장비 착용 곡선 (encounter/mission × 5세트)
npm run gear:check     # gear 골든 대조 — 드리프트면 실패 (ADR-0336)
npm run gear:golden    # gear 골든 재기록
npm run balance        # 밸런스 하네스 — 시드 고정 전투 시뮬레이션 (grade별 승률/턴/HP)
npm run balance:check  # 골든 대조 — 드리프트면 실패 (ADR-0333)
npm run balance:golden # 골든 재기록 (의도된 밸런스 변경 시)
npm run mutation       # mutation spike — 테스트가 상수 변이를 잡는지 (진단)
npm run mutation:changed  # 변경된 파일의 anchor만 — 리팩터용 반쪽 게이트

cd ../..               # 워크스페이스 루트에서 — 단일 검증 러틴
python3 scripts/wet_run_verify.py --full   # (opencodework 루트에서) 게이트 14종 + advisory Jev, 실패 시 exit 1 (ADR-0335/0336)
```

> **사전 알림 (2026-09-15 감사, 2026-09-19 해소)**: `tsc --noEmit`이 pristine HEAD에서 79개 strict-type 에러를 보고했음. 2026-09-19 세션에서 모두 해소 — 정확한 seed/grade 필드명 사용 (state.ts), 미커밋된 매트릭스 테스트 fallback 타입 좁히기 (matrix_ice_bug.test.ts), 그리고 데이터 경계의 런타임 검증 추가 (data_loaders.ts). 0개 에러.

### Git 훅 (버전 관리 · 옵트인 — ADR-0375)

포맷 안 된 파일이 커밋돼 검증기 `1c_format` 이 빨개진 적이 있다. 버전 관리되는 훅이
`scripts/githooks/pre-commit` 에 있고 **옵트인**으로 설치한다 (설치 여부는 사용자 결정):

```bash
scripts/githooks/install.sh          # core.hooksPath → scripts/githooks
scripts/githooks/install.sh --unset  # 되돌리기
```

훅은 ⑴ 빌드 산출물(`dist`/`build`/`site`, `*.map` 등) 차단 ⑵ staged 된
`web/src/**/*.{ts,tsx}` 에 `prettier --check` (CI `1c_format` 범위와 동일) ⑶ `WETRUN_HOOK_TSC=1`
일 때만 `tsc --noEmit` 을 한다. 한 번 우회는 `git commit --no-verify`.

### 디렉토리 구조 (현재 — `web/` 기반)

```
Game/wet_run/
├── web/                     # ← 활성 코드베이스 (TypeScript + Vite + Vitest)
│   ├── package.json
│   ├── tsconfig.json        # strict 모드
│   ├── vite.config.ts       # Vitest 설정은 inline (별도 vitest.config.ts 없음)
│   ├── vitest.setup.ts      # jsdom polyfill 등 setup
│   ├── index.html
│   ├── public/              # 정적 자산
│   ├── src/
│   │   ├── main.ts          # 엔트리 포인트 (canvas + renderer + game loop)
│   │   ├── audio/           # Howler.js BGM + SFX
│   │   ├── core/            # 게임 로직 (combat, state, dungeon, save 등)
│   │   │   ├── combat_engine.ts / combat_models.ts / boss*.ts / ice_ai.ts
│   │   │   ├── state.ts / state_actions.ts / state_helpers.ts / types.ts
│   │   │   ├── matrix.ts / dungeon*.ts / hub.ts
│   │   │   ├── achievements*.ts / faction_reputation.ts / death_cycle.ts
│   │   │   ├── graphic_novel*.ts / sound_system.ts / i18n.ts
│   │   │   ├── save_progress.ts / accessibility.ts / pwa_manager.ts
│   │   │   └── starter_deck.ts  # STARTER_DECK constant (Tier 1 MVP)
│   │   ├── input/           # KeyboardInput / GamepadInput / Touch
│   │   ├── renderer/        # Canvas2D ASCII renderer (palette.ts, canvas.ts 등)
│   │   ├── data/            # 정적 JSON (hand-maintained; export 파이프라인 retired)
│   │   └── save/            # compress.ts / storage.ts / storage_idb.ts / storage_quota.ts
│   ├── tests/              # 180+ vitest 파일 (4000+ tests, 0 failures)
│   ├── e2e/                # Playwright e2e specs (web/src/e2e/ 아님)
│   └── scripts/            # balance_harness.ts / balance_sim.ts 등 보조 스크립트
├── docs/                   # 디자인 / ADR / 세션 요약
├── data/                   # 정적 데이터 (이전 prototype/ 잔재; hand-maintained JSON으로 통합됨)
├── scripts/                # tools/ (find_broken_links.py, import_briefings.py, README.md)
├── log.md                  # 워크스페이스 활동 로그
├── README.md               # 최상위 개요
└── ROADMAP.md              # 단계별 계획
```

> **통합 ADR**: `1b3cff4 chore: prototype/ 정리 및 web/ 검증 완료` — Python 프로토타입 비활성화, `web/` Tier 1 MVP 활성. 후속 ADRs (ADR-0199 등)는 web/ 단계별로 갱신.

### 스타일 (현재 — `web/` TypeScript)

- TypeScript strict, ESLint + Prettier 기본
- 모든 public 함수 / 컴포넌트에 타입 명시
- 2-space indent
- 한 줄 100자 (Prettier 기본)
- 함수형 컴포넌트 우선, hooks 활용
- `Object.freeze(...)` / `Readonly<...>` 광범위 사용 (불변 상태 모델)
- 모듈 / 클래스 / 함수 모두 docstring 권장

### 모듈 사이즈 정책 (ADR-0110 이월)

1000+ LOC 정책은 이전 Python 코드를 기준으로 작성됨. `web/` TypeScript는 **모듈당 평균 100-300 LOC**으로 더 작은 단위를 권장 (Vite tree-shaking 효율). 1000+ LOC 신규 모듈은 PR 리뷰에서 분할 계획 또는 정당화 필수.

### 명령 (npm scripts 직접 — Makefile 없음)

```bash
cd web
npm test               # vitest run
npm run typecheck      # tsc --noEmit
npm run lint           # eslint src --ext .ts,.tsx
npm run format         # prettier --write
npm run build          # tsc -b && vite build
npm run dev            # vite (HMR)
```

### 빠른 데모 (web/ 기준)

```bash
cd web
npm run dev            # http://localhost:5173

# 타입 체크
npm run typecheck

# 빌드 미리보기
npm run build && npm run preview
```

### 코드 변경 시 워크플로우 (web/)

1. 관련 `docs/design/*.md` (이전 `design/systems/*.md` 위계) 와 `testcases/` 확인
2. 자동 테스트 추가 (vitest 단위/통합)
3. `npm run format && npm run lint && npm run typecheck && npm test`
4. `log.md` 에 `[YYYY-MM-DD] 작업종류 | 제목` 형식으로 기록
5. 영향 받는 ADR / 결정이 있으면 ADR 갱신 (단, `decisions/` 디렉토리는 이전 prototype 잔재; 신규 web ADR은 `docs/wiki/decisions/` 권장 — canonical 위치)

### i18n (번역) 가이드라인 (ADR-0010 이월)

- **1차**: 영어 (en) — 깁슨 원문 톤 직접 보존
- **보조**: 한글 (ko) — 번역/자막 추가
- **고유명사**: 영어 원문 그대로 사용 가능 (Case, Tessier-Ashpool, Ono-Sendai, ICE, construct 등)
- **일반 명사/서술/대사**: 한국어 의역
- **표시 모드**: Off (영어만) / Subtitle (영어+한글) / Replace (한글만)

### 알려진 한계 (web/ 활성 상태)

- **`tsc --noEmit`**: 2026-09-19에 0개 에러로 청소 완료 (이전 79개). 신규 PR에서 strict-type 에러가 발생하지 않도록 주의.
- **e2e specs (`web/e2e/*.spec.ts`)**: Playwright 브라우저 의존성. 단위 검증이 부족한 통합 경로 검증용.
- **PWA (`web/src/platform/pwa_manager.ts`)**: half-implemented (consumer only). beforeinstallprompt / controllerchange / online-offline 리스너 미연결 — 후속 작업.

### CI / CD
- GitHub Actions: macOS + Windows 매트릭스
- PR마다 lint + format + build 자동 실행
- Vitest 단위 테스트는 CI에서 강제 / e2e는 명시 트리거

### ECS-lite 사용 규칙 (ADR-0194, Accepted 2026-08-26) — 이전 prototype/ 잔재

> **2026-09 노트**: ECS 결정은 prototype/ Python 코드에 적용됨. web/ TypeScript 마이그레이션에서는 상태가 `web/src/core/state/state.ts` 의 reducer 패턴 + `GameState` 인터페이스로 통합되어, 별도 ECS 레이어가 없음. 신규 web 컴포넌트는 **순수 OOP + `interface` 타입** 권장.

**기본 (신규 시스템 추가 시)**: OOP / `@dataclass` 사용.

**ECS-lite 선택 허용 도메인** (Python 잔재 — `prototype/` 디렉토리에서만):
- `matrix/` (노드 그래프 — 방 → Entity 매핑)
- `engine/dungeon_view.py` (dungeon/room 시각화)

**ECS-lite 비권장 도메인**:
- `engine/state.py` (AppState), `combat/*`, `missions/*`, `equipment/*`,
  `programs/*`, `portraits/*`, `i18n/*`, `story/` — 모두 OOP / `@dataclass`

**World naming collision**: ECS 사용 시 `from wet_run.ecs import World as EcsWorld` 별칭 도입 (Python). web/ TypeScript에는 해당 없음.

**참조**: [`docs/wiki/decisions/0194-ecs-role-clarification.md`](./docs/wiki/decisions/0194-ecs-role-clarification.md)

## 7. CJK 혼용 방지 가이드

**목적**: 한국어/영어 문장 속에 한자(漢字)나 일본어가 깨진 듯 끼어드는 혼용(mixed-script contamination)을 방지한다.

**MiniMax 특성**: 중국 기반 모델이다. 한국어·영어 출력 시에도 한자·중국어·일본어가 자연스럽게 섞여 나올 수 있으므로, 의식적으로script를 분리해야 한다.

### 허용 vs. 금지

| 구분 | 예시 | 허용? |
|---|---|---|
| 한국어 문장에 한자가 1~2자 섞임 | `matrix(행렬) 연결된` | ❌ |
| 한국어 문장에 가타카나가 끼어듦 | `Jack-Out(잭아웃) 후` | ❌ |
| 한국어 문장인데 일본어 kana가散在 | `그래서  그래서` | ❌ |
| 한국어 문장인데 영어 단어가 괄호 속에 삽입 | `잭아웃(jack-out) 후` | ❌ |
| 한국어 문장 전체가 중국어/일본어 | `矩阵 连接 虚拟化` | ❌ |
| 영어 문장 속 괄호 한글 번역 | `matrix (매트릭스) connection` | ❌ |
| 한국어 문장의 일부를 영어 term으로 | `matrix와 가상화 연결` | ✅ |
| **고유명사 (캐릭터/지명/기술명)** | 케이스, 몰리, ICE, Ono-Sendai | ✅ |

### MiniMaxscript混合되기 쉬いパターン（意识的に分離）

```
❌ " matrix(矩阵) 连接 虚拟化"         → 한국어 문서에서 한자 섞임
❌ "잭아웃 후 (jack-out) 30초"         → 괄호 속 영어 섞임
❌ "그래서(so) 그것은"                 → 괄호 속 영어 섞임
❌ "matrix — 행렬, virtualization"      → 혼합 표기
✅ "matrix와 가상화 연결"               → 한국어만
✅ "Jack-Out, 30 seconds later"        → 영어만
✅ "matrix와 가상화"                   → 기술 용어는 영어 그대로 허용
```

### 올바른 작성 예시

```
# 한국어 문서 (language: ko)
❌ " matrix(행렬) 연결된 virtualization"
✅ "matrix와 가상화 연결"
✅ "matrix - 가상화 연결"

❌ "Jack-Out(잭아웃) 후 30초"
✅ "잭아웃 후 30초"

# 영어 문서 (language: en)
❌ "잭아웃 후 30초"
✅ "Jack-Out, 30 seconds later"
```

### 파일별 기준

- **`language: en`** → 본문은 영어. 한글·한자 섞기 금지.
- **`language: ko`** → 본문은 한국어. 한자·가타카나·히라가나 섞기 금지.
- **코드 주석** → 해당 코드의 `language`/frontmatter 기준.
- **EN/KO 쌍 파일** → 각 파일이 개별 언어 기준. 상호 참조는 wikilink (`[[...]]`).

### 자동 검사 패턴

작성 후 다음이 발견되면 제거 또는 교체:
- 한국어 문장에서 1~2글자 단독으로 떨어진 한자 (주변이 한글인 경우)
- 한국어 문장 속 가타카나/히라가나 문자
- 영어 문장 속 한글

### 허용되는 hybrid 사례

굳이 번역하면 의미가 흐리는 용어는 원문 그대로:
- **기술 용어**: ICE, deck, wetware, construct, jack-in, jack-out
- **캐릭터명**: 케이스(Case), 몰리(Molly), 쿠미코(Kumiko)
- **지명**: 시바 시티, 프리스타운, 사이버스페이스
- **작품명**: Neuromancer, Count Zero (제목은 원문 유지)

---

## 8. 절대 하지 말 것

- `raw/` 수정
- 결정된 사항(`decisions/`의 Accepted 상태) 임의 변경
- 한 세션에 너무 많은 문서/파일 변경 (사용자 검토 부담)
- 원작에 없는 사실의 무성한 단언
- 다른 사이버펑크 작품의 톤/용어 차용 (Cyberpunk 2077, Shadowrun, D&D 등)
- Fiction wiki (`../../Fiction/wiki/`) 수정 — 깁슨 분석은 Fiction 프로젝트 영역

## 8. 작업 시작 체크리스트

- [ ] `docs/sessions/` — 최근 세션 요약 (가장 먼저)
- [ ] `ROADMAP.md` 의 "Current Phase" 확인
- [ ] **GitHub Projects 보드** — https://github.com/users/seoca1/projects (이슈 카드 확인)
- [ ] `decisions/README.md` 에서 미해결 결정 확인
- [ ] `../../Fiction/wiki/characters/` — 캐릭터 비교
- [ ] `index.md` 에서 관련 위키 페이지 찾기
- [ ] 작업 완료 후 `log.md` 갱신

### 8.1 GitHub Projects 보드 (ADR-0030 §9)

**보드 URL**: https://github.com/users/seoca1/projects (생성 필요)

Web UI에서 보드 생성:
1. https://github.com/users/seoca1/projects → "New classic project"
2. Name: "Wet Run Development"
3. Columns: Backlog / Ready / In Progress / Review / Done

상세 가이드: docs/GITHUB_PROJECTS_SETUP.md

## 9. 작업 종료 체크리스트

- [ ] `index.md` 가 새 페이지를 모두 가리키는가
- [ ] `log.md` 에 이번 세션 작업이 기록되었는가
- [ ] 영향 받는 `docs/design/`/`docs/testcases/`/`docs/wiki/decisions/`가 동기화되었는가
- [ ] raw에서 읽은 자료는 모두 인용되었는가
- [ ] 세션 종료 시 `docs/sessions/` 에 세션 요약 추가 (해당 시)

## 10. 그래픽 노블 모드 (ADR-0032) — **2026-11-17: 메뉴 항목 제거됨**

> **2026-11-17 현행 (ADR-0317 4단계)**: 그래픽 노블은 이제 **런의 프롤로그**다. 메인메뉴의
> `GRAPHIC NOVEL` 항목과 그 화면 진입은 **삭제**됐다 — 스토리는 `NEW RUN → 자키 선택 → 그 자키의
> 프롤로그 → 미션 목록` 으로만 들어간다(ESC 는 이야기만 건너뛴다). 아래는 prototype/ Python 시절
> 명세의 **역사 기록**이며, 현행 코드 위치는 `web/src/core/graphic_novel/`,
> `web/src/renderer/graphic_novel_screen.ts`, `web/src/main.ts`(자키 confirm → `initGraphicNovel`).

### ~~메인메뉴 옵션 (7) — ADR-0032 + ADR-0040 + Phase 7~~ (역사 기록)
1. **NEW RUN** — 자키 선택부터 일반 게임플레이
2. ~~**GRAPHIC NOVEL** — 스토리 자동재생 (그래픽 노블 모드 진입)~~ → **삭제(ADR-0317 4단계)**
3. **CONTINUE** — 마지막 세이브 로드 (없으면 비활성)
4. **SETTINGS**
5. **CREDITS**
6. **HALL OF DEAD** — 자키 아카이브 (사망한 자키 목록, ADR-0040)
7. **HELP** — 조작법/컨셉 도움말 (Phase 7 온보딩)

### 그래픽 노블 모드 옵션 (5)
1. **PROLOGUE** — 3명 캐릭터 × 4 씬 = 12 씬 자동재생 (랜덤 셔플)
2. **케이 (K) — Novice** — 4 씬
3. **실 (Sil) — Veteran** — 4 씬
4. **카스 (Kas) — Heretic** — 4 씬
5. **BACK** — 메인메뉴

### 화면 흐름
```
MENU → GRAPHIC_NOVEL_MENU → GRAPHIC_NOVEL → SAVED_PROGRESS → MENU
```

### 주요 명령

> **HISTORICAL (2026-09-15 prototype retired)**: 아래 명령은 Python 프로토타입 시절의 예시이며 현재 실행되지 않음. 활성 빌드는 `web/` (TypeScript + Vite) 이고 그래픽 노블은 `web/src/core/graphic_novel*.ts` 로 포팅됨.

```bash
# 데모
uv run python scripts/graphic_novel.py --mode prologue --seed 42
uv run python scripts/graphic_novel.py --mode veteran --lang ko
uv run python scripts/play.py --gn-mode novice
uv run python scripts/demo.py --gn-mode prologue
uv run python scripts/demo.py --menu-option 2 --duration 30   # Mode 2: Graphic Novel 자동 재생

# 데이터
data/scenes/{case,sil,kas}/      # 12 씬 JSON (3 캐릭터 × 4 씬)
data/art/portraits/portraits.json  # 15 ASCII 포트레잇 (10×14)
data/art/backgrounds/backgrounds.json  # 12 ASCII 배경 (40×16)

# 디자인
design/scenario/graphic-novel.md  # 전체 명세
decisions/0032-graphic-novel-mode.md  # 결정 문서

# 테스트
tests/unit/test_graphic_novel_view.py  # 40 tests
tests/unit/test_save_progress.py        # 16 tests
tests/unit/test_menu_extended.py        # 31 tests
```

### 키 매핑 (재생 중)
| 키 | 동작 |
| --- | --- |
| (자동) | duration_ms 후 다음 대사/씬 |
| `Space` / `→` | 현재 대사 즉시 완료 |
| `S` | 현재 씬 스킵 |
| `P` | 일시정지/재개 |
| `Esc` / `Q` | 그래픽 노블 종료 → SAVED_PROGRESS |

## 11. 외부 에이전트 위임 — Manus

실제 사용 기록(2026-10~11)에서 도출한 기준. 위임 전 이 표를 먼저 확인할 것.

### 써야 할 때

| 조건 | 예시 |
|------|------|
| 화면·연출 방향이 2개 이상 떠오를 때 | UI A/B/C 시안, 성장 연출 4안 발산 → 오너 선택 |
| OpenCode 작업 전 독립 리뷰가 필요할 때 | ADR 제2 의견, 밸런스 결정 검증 — 맥락을 공유하지 않은 외부 시각 |
| 선택지 3개 이상이고 우선순위 불명확할 때 | 레버 N개 중 "무엇을 먼저 실험할지" 랭킹 요청 |

### 쓰지 말아야 할 때

| 조건 | 이유 |
|------|------|
| 저장소 실제 값이 필요한 작업 (ID, 가격, 그리드 크기 등) | 저장소를 직접 읽지 않아 오류 발생 — OpenCode로 먼저 확인 후 브리프에 명시할 것 |
| 코드·JSON 직접 생성 의뢰 | 검증 비용 높음 — 설계("무엇을 어떻게")까지만 맡길 것 |

### 티어 선택
- 시안 발산 → **max**
- 리뷰·랭킹 → **lite** (무료 계정은 standard 요청해도 lite로 다운그레이드됨 — 프롬프트에 기록)

### 위임 경로 — 작업 성격에 따라 선택

| 경로 | 방법 | 적합 |
|------|------|------|
| **Aside 웹 UI** | `aside exec "ego-browser ..."` → Slack 비동기 보고 | ASCII 목업·UI 시안·복잡한 산출물 파일 |
| **Manus API 직접** | `MANUS_API_KEY` + `curl api.manus.ai/v2` | 수치 분석·ADR 독립 리뷰·랭킹 (레퍼런스: `../../scripts/manus_heal_compare.sh`) |

### 권장 파이프라인
```
방향 불명확  →  Manus(Aside 웹, 시안 발산)  →  오너 선택  →  OpenCode(구현 + 수치)
ADR 작성    →  OpenCode                    →  Manus(API 직접, 독립 리뷰)  →  보완 후 확정
수치 판단    →  Manus(API 직접, 랭킹)       →  OpenCode(구현)
```
