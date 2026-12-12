# `state.message` 한국어화 감사 + 설계 (2026-12-13)

> **목적**: 런 중 HUD 메시지(`state.message`, 조우 게이트 문장 포함)를 KO 로 보여주기 위한 **전제 조사**와
> **설계 비교**. **동작 변경 없음** — 이 문서는 구현 계획/근거만 담는다(첫 슬라이스는 미구현).
> 배경: 직전 감사([`inrun-i18n-audit-2026-12-10.md`](inrun-i18n-audit-2026-12-10.md))에서 `state.message` 는
> **상태에 영어로 저장**되고 일부가 **정규식으로 재파싱**되어 렌더 시점 번역이 어렵다고 판단, 슬라이스에서 제외했다.

## 0. 한 줄 요약
`state.message` 는 **런 골든이 전체 상태 JSON 을 해시**하므로 문자열/형태를 바꾸면 `playrun.golden.json` 이 깨진다 →
**저장 포맷을 바꾸는 안은 제약 위반**. 따라서 **표시 계층 패턴 매핑(안 ②)** 이 유일한 저위험·제약-안전 경로다.

## 1. 소비자 전수 조사

### 1.1 쓰는 곳 (생산자, `state.message` 할당) — **≈83곳 / 11개 코어 파일**
| 파일 | 대략 수 | 비고 |
|---|---|---|
| `core/state/state_actions_phases.ts` | 42 | 런 상태 메시지 대부분 |
| `core/state/encounter_verbs.ts` | 12 | 조우 게이트/사유(사유 3개는 렌더러가 직접 소비) |
| `core/combat/ice_combat_effect_apply.ts` | 10 | 전투 효과 |
| `core/combat/state_actions_combat.ts` | 6 | 전투 턴 |
| `core/state/state.ts` | 3 | 초기화/전이 |
| `core/combat/state_actions_programs.ts` | 3 | 프로그램 사용 |
| `core/combat/combat_engine.ts` | 3 | 엔진 로그 |
| `core/state/crawl_vault.ts`·`combat/victory.ts`·`combat/idle_alarm.ts`·`ice_combat_effects.ts` | 각 1 | |
- 표시용 `message:` 필드(뷰 객체)는 별개: `renderer/pre_game_screen.ts`·`pre_game_render.ts`·`crafting_screen.ts`·`equipment_screen.ts`
  (이들은 `state.message` 를 복사해 표시만 함).

### 1.2 읽는 곳 (소비자)
| 파일:줄 | 무엇에 의존 | 위험 |
|---|---|---|
| `renderer/run_screen.ts:172` | `/\+\d[\d,]*\s+credits/` — 승리 크레딧 | **위험** |
| `renderer/run_screen.ts:173` | `/Loot:\s*(.+)$/` — 전리품 목록 | **위험** |
| `renderer/run_screen.ts:182-183` | `startsWith("Acquired ")` + `split(" — ")[0]` | **위험** |
| `renderer/ending.ts:207,209` | `startsWith("Acquired ")` / `startsWith("Loot: ")` (엔딩 화면, `lootMessage`) | **위험** |
| `renderer/combat_grid.ts:95` | 표시(`setInnerText(state.message)`) | 안전(표시 전용) |
| `renderer/encounter.ts:139` | 표시(`wrapWords(state.message,…)`) | 안전 |
| `core/state/state.ts:325` | 전투 로그 fallback `[state.message]` | 안전 |
| `renderer/{crafting,equipment,pre_game}_screen.ts` | `view.message` 표시 | 안전 |
| `save/storage.ts:40…98`, `storage_quota.ts:47`, `main.ts:1317` | `Error.message` (≠ `state.message`) | **무관** |

### 1.3 위험 지점 (문자열 내용 의존) — **5곳**
`run_screen.ts` 3곳 + `ending.ts` 2곳. 파서가 기대하는 **정확한 포맷**과 생산자:
| 생산자 | 포맷 | 파서 |
|---|---|---|
| `combat/victory.ts:231` | `… +${totalReward} credits …` | `run_screen.ts:172` |
| `combat/victory.ts:222` | `` ` Loot: ${item} x${n}, …` `` | `run_screen.ts:173`, `ending.ts:209` |
| `state_actions_phases.ts:204,339` | `` `Acquired ${card.name} — …` `` | `run_screen.ts:182`, `ending.ts:207` |

### 1.4 저장/골든
- **세이브**: `state.message` 는 `GameState` 의 일부로 직렬화된다(포맷 변경 시 마이그레이션 필요).
- **런 골든**: `scripts/headless/cases.ts signatureOf()` 가 **`JSON.stringify(state)` 전체의 FNV-1a 해시**다 →
  `message`(및 `combatLog`) 문자열이 바뀌면 **골든 전부 변경**(`tests/headless_reducer.test.ts` 가 단언).
- **밸런스/기어 골든**: 전투 시뮬레이션만 → `message` 무관(영향 없음).

## 2. 설계안 비교

### 안 ① 구조화 저장 — `message: { key, params }`
- **범위**: 생산자 ≈83 + 파서 5 + 렌더러 표시 지점 전부. `t(key)` 로 렌더.
- **세이브 호환**: **깨짐** — 구버전 `message: string` 마이그레이션/폴백 필요.
- **골든**: **깨짐** — `signatureOf` 가 전체 JSON 해시 → `message` 형태 변경 시 18케이스 해시 전부 변경 →
  **`playrun.golden.json` 재생성 필요(제약 위반)**.
- **롤백/위험**: 롤백 어려움(저장 포맷), 위험 높음.

### 안 ② 표시 계층 패턴 매핑 (영어 저장 유지)
- **범위**: `state.message` 는 **영어 그대로**. 표시 시점에 **영어→KO 패턴 사전**(`t()` 키 추가)으로 변환. 파서·생산자 불변.
- **세이브 호환**: **불변**(state 형태 그대로).
- **골든**: **불변**(state 문자열 그대로).
- **파서**: 파서는 `state.message`(영어)를 읽음 → 매핑은 그 **뒤** 표시 단계 → 파서 안전. (단, `run_screen` 은
  `state.message` 를 파싱한 **뒤** 표시하므로 매핑은 "파싱 결과 조각/라벨"에 적용하거나, 매핑이 `Loot:`/`Acquired `
  접두를 보존해야 함.)
- **롤백/위험**: 롤백 쉬움(렌더 되돌리기), 위험 낮음. **단점**: 패턴이 안 맞으면 **영어 잔존(불완전)**; 동적 삽입값
  (ICE 이름·수치·재료)은 매핑에서 변수로 보존해야 함.

### 안 ③ 생산자에 언어 주입 — **거부**
`GameState` 에는 `language` 가 없다(설계상 언어는 프리게임/설정 계층). 생산 시점 번역은 불가.

### 비교 요약
| 항목 | ① 구조화 | ② 표시 매핑 |
|---|---|---|
| 세이브 호환 | 깨짐(마이그레이션) | **불변** |
| `playrun.golden.json` | **깨짐(재생성 필요)** | **불변** |
| 파서 | 구조 필드로 재작성 | **불변(영어 파싱)** |
| 롤백 | 어려움 | 쉬움 |
| 완전성 | 높음 | **불완전 가능(영어 잔존)** |
| 위험 | 높음 | **낮음** |

## 3. 권고
**안 ② 를 1차로 진행**(제약 전부 충족 + 낮은 위험 + 점진). 안 ①(구조화)는 완전하지만 **골든 재생성 + 세이브
마이그레이션 승인**이 필요하므로 P1 후속으로 보류.

### 가장 작은 안전 첫 슬라이스 (미구현, 제안)
1. **파서가 읽지 않는 정적 메시지 3~5개**만 표시 매핑에 추가한다. 후보(모두 `run_screen`/HUD 표시 전용, 파서 미의존):
   - `` `Core sealed — ${n} more ICE must fall (${k}/${n}).` ``
   - `Travel blocked. BREACH: fight. …`(조우 게이트) — 단 조우 화면은 이미 정적 라벨을 KO 화
   - `Boss …`/`Jacked out — mission abandoned`
2. **파서 의존 메시지(전리품)는 제외** — `+N credits`/`Loot:`/`Acquired ` 는 라벨만 번역하거나 다음 슬라이스로.
3. **매핑 실패 시 영어 원문 그대로**(동작 불변) — `language==="en"` 이면 **바이트 동일**임을 테스트로 고정.
4. **동작 불변 고정 테스트**: 아래 (4) 특성화 테스트 + 기존 골든/`npm test` 그대로.

### 위험 지점 특성화 테스트 (추가함, 소스 불변)
`tests/message_format.test.ts`:
- `signatureOf`(런 골든)가 `state.message` 변화에 **민감**함을 고정 → 메시지 문자열 변경 금지 계약.
- 전리품 파서 정규식/접두가 **생산자 포맷**을 그대로 읽음을 고정(`+1,200 credits`, `Loot: …`, `Acquired … — …`).

## 4. 오너 결정 목록
- 파서가 읽는 **전리품 라벨** 번역 여부(불완전/파서 리스크 trade-off).
- 표시 매핑의 **불완전 허용**(일부 메시지는 영어 잔존) 여부.
- 용어 일관(직전 슬라이스: `ENCOUNTER`→조우, `jack out`→잭아웃 등)과 신규 용어.
- 종국적으로 **안 ①(구조화)** 로 갈지 — 그 경우 **골든 재생성 + 세이브 마이그레이션** 승인 필요(P1).

## 5. 확인하지 못한 것
- 생산자 **출력**을 직접 단언하는 테스트는 못 넣었다 — 전리품/승리 메시지는 **최종 상태가 아니라 중간(전리품 정지)
  상태**에만 존재해(최종 정지 케이스에 없음) 픽스처가 필요. 표시 매핑 첫 슬라이스에서 픽스처를 만들 것을 권장.
- 표시 매핑의 **완전성**은 메시지별 수동 확인이 필요(패턴 사전 커버리지).
