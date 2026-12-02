# 메뉴 개선 준비 — 상호작용·서사 표면 (2026-11-28)

> **상태**: 6차 구현 완료 (2026-12-02) — ADR-0354(0a·0·0b·1) + ADR-0355(2·3) + ADR-0356(4) + ADR-0357(5) + ADR-0358(크롤 수확) + ADR-0359(런 안 데이터 금고).
> 크롤은 이제 **메뉴가 아니라 런의 데이터 금고 노드**다(ADR-0359). 계약 다리(B)는 기각 유지.
> **대상**: 메인 메뉴 1개 화면. 미션 선택은 후속 후보.
> **근거**: ADR-0315(메뉴 그룹·점진 노출) · ADR-0317(스토리는 런의 프롤로그) · ADR-0318(런=계약) ·
> Manus lite 리뷰(2026-11-28) · 코드 실측.
> **관련**: [`campaign-and-menu-2026-11-15.md`](campaign-and-menu-2026-11-15.md) §3–§7.

## 0. 한 줄

목록을 **버리지 않고** 같은 목적지 레지스트리 위에 **사이버덱 셸 + 픽서 패킷**을 입힌다.
기본 표면은 셸 하나, 목록은 폴백/테스트 표면으로 남긴다. **목적지는 고정 인벤토리가 아니라
"필요할 때 나타나는" 조건부 표면**으로 바꾼다. 던전 크롤은 메뉴 행에서 빼고 게임 안의 옵션 잡으로
옮긴다. 첫 릴리스는 **선행 수정 + 상황 요약 + 조건부 노출**, 셸은 그다음 슬라이스다.

## 1. 지금 메뉴 (실측)

### 1.1 목적지 13개 · 4그룹

| 그룹 | 목적지 | 현재 표시 조건 | 구현 | 설명 키 |
|---|---|---|---|---|
| PLAY | CONTINUE | 저장 있음 | 구현 | `menu.desc.continue` |
| PLAY | NEW RUN | 항상 | 구현 | `menu.desc.new_run` |
| PLAY | FAR GRID | Arc 1 클리어 | 구현 | `menu.desc.far_grid_hub` |
| PLAY | DUNGEON CRAWL | 런 1회 종료 | 구현 (독립 모드) | `menu.desc.dungeon_crawl` |
| PLAY | TUTORIAL | 튜토리얼 미완료 | 구현 | `menu.desc.tutorial` |
| WORKSHOP | CRAFT | 런 1회 종료 | 구현 | `menu.desc.craft` |
| WORKSHOP | EQUIPMENT | 런 1회 종료 | 구현 | `menu.desc.equipment` |
| ARCHIVE | HALL OF DEAD | 런 1회 종료 | **스텁** | `menu.desc.hall_of_dead` |
| ARCHIVE | ENDINGS | 런 1회 종료 | **스텁** | `menu.desc.endings` |
| ARCHIVE | STATS | 런 1회 종료 | **스텁** | `menu.desc.stats` |
| SYSTEM | SETTINGS | 항상 | 구현 | `menu.desc.settings` |
| SYSTEM | HELP | 항상 | **스텁** | `menu.desc.help` |
| SYSTEM | CREDITS | 항상 | **스텁** | `menu.desc.credits` |

> **스텁 5개**: `selectMenuOption`의 `default` 분기가 "coming soon in a future tier"만 출력한다.
> 즉 런을 한 번 끝낸 플레이어에게 **아무것도 열지 않는 행 5개**를 보여주고 있다.
> ADR-0315의 "열 것이 없으면 숨긴다" 원칙이 `runsFinished` 하나로 뭉뚱그려진 결과다.

- 구현: `web/src/renderer/menu_main.ts` (`MENU_OPTIONS`, `visibleMenuOptions`, `renderMainMenu`).
- 라우팅: `web/src/main.ts` (`selectMenuOption`, `visibleMenu`, `normalizeMenuSelection`).
- 입력: `web/src/app/pre_game_input.ts` (`handlePreGameInput`).
- 첫 부팅: `!hasPlayedBefore` → 메뉴를 건너뛰고 `jockey_select` (`main.ts` init).
- **문서 드리프트**: ADR-0315 Q8은 "첫 런 직후 메뉴는 6항목"이라고 적지만, 현재 게이팅 실측은
  **10항목**(튜토리얼 완료) / **11항목**(미완료)이다. 6항목은 그룹화 이전 기록으로 보인다.
  새 설계는 이 수치를 문서에 다시 적지 말고, `visibleMenuOptions()` 실측을 인용한다.

### 1.2 표면 크기

| breakpoint | 그리드 | 메뉴 상태 |
|---|---|---|
| compact | **32×50** | **설명 16개 절단** (측정) |
| small | 40×60 | 절단 0 |
| medium | 60×40 | 절단 0 |
| large | 80×50 | 절단 0 |
| xlarge | 100×60 | 절단 0 |

**측정 명령**은 부록 A. `takeClippedText()` 기준 32×50에서 16개 문자열이 잘린다 —
자막 1개 + 목적지 설명 13개 + 푸터 2개. 40×60부터는 0이다.

> **현재 가드의 구멍**: `tests/adr0300_no_text_is_cut_off.test.ts` 는 `[40,60]`부터 검사한다.
> `[32,50]` 케이스가 없어서 컴팩트 폰의 절단이 테스트를 통과한다.

### 1.3 메뉴가 아는 프로필 상태

| 필드 | 출처 | 비고 |
|---|---|---|
| `hasSave` | `saveMetaCache` | 비동기 갱신 |
| `saveMeta` | `missionId`, `turnCount`, `savedAt` | 저장 1슬롯 |
| `runsFinished` | `localStorage` | 사망·엔딩 모두 카운트 |
| `farGridUnlocked` | 캐시 | Arc 1 클리어 |
| `tutorialCompleted` | `localStorage` | |
| `seenPrologues` | `localStorage` | 자키별 관람 여부 |
| **마지막 런 결과** | **없음** | 엔딩/사망/자키/등급을 저장하지 않는다 |

> 픽서가 "지난 런이 남긴 것"을 말하려면 **런 결과 1건**을 저장해야 한다.
> 이건 새 키 1개(`wetrun_last_run`)와 런 종료 시 1줄 기록이면 된다. 슬라이스 1에 포함 권고.

## 2. 무엇이 문제인가

**Manus 리뷰의 핵심 비판은 유효하다.**

- 메뉴가 **장소가 아니라 런처**처럼 동작한다. 기능 인벤토리를 보여주지, 다음 일에 대한 이유를 주지 않는다.
- CONTINUE와 NEW RUN이 같은 무게의 행이다. 긴급도와 감정의 차이가 평평해진다.
- 반복 방문에서 같은 스캔과 같은 키 입력이 반복된다. 이어하기/다음 계약만 원하는 베테랑에게 압축이 없다.
- 허브·기록·제작·장비가 **플레이어 작업의 결과**가 아니라 별도 앱처럼 보인다.
- 상태 수준의 방향이 약하다: "무엇을 하고 있었는지, 무엇이 바뀌었는지, 누가 기다리는지, 추천 다음 수"가 없다.
- 픽서·브리핑·그래픽 노블이 타이틀에서 끊긴다. 관계가 시작되어야 할 곳에서 관계가 멈춘다.

**내가 추가하는 비판.**

- **컴팩트 폰에서 이미 깨진다.** 32×50에서 설명 16개가 잘린다. 새 표면을 설계하기 전에 이걸 먼저 고쳐야 한다.
- **목록은 ADR-0315의 결정이다.** "목록형"을 없애는 것이 목표가 아니라, 목록이 **상태를 말하게** 하는 것이 목표다.
- **입력 모델이 좁다.** `GameAction`은 방향/확인/취소/숫자뿐이다. 자유 텍스트 파서는 넣지 않는다.
- **테스트 표면이 얇다.** e2e는 `getScreen()`/`getSelectedMenuIndex()` 훅에 의존한다. 화면 ID와 목적지 ID를 안정적으로 유지해야 한다.

## 3. 후보 5개

| 후보 | 첫 60초 | 장점 | 비용 | 위험 |
|---|---|---|---|---|
| **A. 사이버덱 셸** | 부팅 진단 1회 → 픽서 패킷 → 선택 가능한 명령 팔레트 | 40열 그리드 유지, 반복 방문 빠름, 기존 라우트 재사용 | 중간: 프롬프트 상태 머신, 메시지 로그, 읽음 상태 | 텍스트 파서로 오해될 수 있음. 선택 가능한 명령으로 고정 |
| **B. 세이프하우스 방** | 작은 텍스트 그리드 방에서 스테이션으로 이동 | 공간적 몰입, 허브와 연결 | 큼: 충돌 경계, 포커스, 반응형 렌더, 이동 상태 | 걷기 마찰, 인접성 모호, e2e가 픽셀에 의존 |
| **C. 픽서 대화/의뢰 보드** | "돌아왔군. 지난 런이 흔적을 남겼어." → 계약을 밀어줌 | 캐릭터·상태·서사, 평판/엔딩 반응 | 중간: 대화 노드, 변수 보간 | 스토리가 기능을 가림, 반복 피로 |
| **D. 진행 반응 콜드오픈** | 짧은 통화/모니터 경고/비 오는 장면 → 메뉴 | 서사 무게, 상태 반응 | 작음~중간: 씬 선택기 + 재사용 렌더 | 건너뛸 수 없는 세금, 분기 폭증 |
| **E. 하이브리드** | A + C, D의 흔적 | 속도·발견성·캐릭터·상태를 한 화면에 | 중간 | 두 제품이 될 위험 |

**B는 지금 단계에서 과하다.** 32×50에서 방을 그리면 스테이션 5–6개가 한계이고,
이동 마찰이 e2e를 픽셀 좌표로 끌어들인다. ADR-0315의 "한 화면" 원칙과도 충돌한다.

**자유 텍스트 파서는 넣지 않는다.** 40열 ASCII에서 발견성이 떨어지고, 테스트가 프로즈에 의존한다.
명령은 **선택 가능한 목록**으로 보여주고, 필요하면 한 글자 단축키만 붙인다.

## 4. 권고 — E (A + C + D 흔적), 단계적

**같은 목적지 레지스트리**를 공유한다. 셸은 표현이고, 목록은 폴백이다.

1. **레지스트리**: 13개 목적지에 안정 ID, 라벨, 단축키, 설명, 라우트, **조건부 표시 predicate**를 부여.
2. **상황 요약**: 저장 상태, 크레딧/평판, 마지막 접촉, 추천 다음 수.
3. **셸 스킨**: 상태 텍스트 + 선택 가능한 프롬프트. 정적, 타이핑 효과 없음.
4. **픽서 패킷**: 결정적 메시지 1개. 상태 기반 소수 라인. 유틸리티는 항상 보임.
5. **콜드오픈**: 2–3개, 건너뛸 수 있는 변형. 마일스톤 키.
6. **베테랑 속도**: 마지막 목적지 기억, 직접 단축키, 이어하기/미션 선택까지 키 입력 측정.
7. **조건부 노출**: 목적지는 "지금 제공할 것이 있을 때"만 보인다. 스텁은 숨긴다.
   던전 크롤은 메뉴에서 빼고 게임 안 옵션 잡으로 옮긴다(§4-b).

**미션 선택은 이번 범위에서 바꾸지 않는다.** 계약 보드는 후속 슬라이스.
**런 루프는 건드리지 않는다.** 메뉴는 `screen === "menu"`일 때만 그린다.

## 4-b. 옵션은 필요할 때 나타난다 (오너 제안)

**원칙**: 메뉴는 기능 인벤토리가 아니라 **지금 쓸 수 있는 것의 목록**이다. 목적지는
"런을 한 번 끝냈는가"가 아니라 **지금 그 목적지가 제공할 것이 있는가**로 나타난다.

### 4-b.1 현재 게이팅의 문제

- `runsFinished > 0` 하나로 CRAFT·EQUIPMENT·HALL·ENDINGS·STATS·DUNGEON을 한꺼번에 연다.
- 그중 **5개는 스텁**이다. 플레이어는 "열었는데 아무것도 없는" 행을 보게 된다.
- CRAFT·EQUIPMENT는 재료/장비가 없어도 열린다. 열어보면 빈 화면이다.
- DUNGEON CRAWL은 게임 세계 밖의 독립 모드다. 메뉴에 있으면 "게임의 일부"가 아니라
  "별도 앱"으로 읽힌다.

### 4-b.2 목적지별 "필요" 정의

| 목적지 | 나타나는 조건 | 상태 출처 | 비고 |
|---|---|---|---|
| CONTINUE | 저장이 있다 | `saveMetaCache` | 현재와 동일 |
| NEW RUN | 항상 | — | 핵심 행동 |
| FAR GRID | Arc 1 클리어 | `farGridUnlockedCache` | 현재와 동일 |
| TUTORIAL | 튜토리얼 미완료 | `isTutorialCompleted` | 현재와 동일 |
| CRAFT | 만들 수 있는 레시피가 있다 (재료 ≥ 1 또는 구매 가능) | `inventory`, `recipes` | 빈 작업대 숨김 |
| EQUIPMENT | 소유 장비 중 장착되지 않은 것이 있다 | `ownedEquipment`, `equipmentLoadout` | 빈 장비 숨김 |
| HALL OF DEAD | 사망한 자키가 1명 이상 기록됐다 | 저장 슬롯/새 키 | **스텁이면 숨김** |
| ENDINGS | 도달한 엔딩이 1개 이상이다 | `wetrun_last_run` | **스텁이면 숨김** |
| STATS | 끝낸 런이 1회 이상이다 | `runsFinished` | **스텁이면 숨김** |
| SETTINGS | 항상 | — | 시스템 |
| HELP | 구현된 경우 항상 | — | **스텁이면 숨김** |
| CREDITS | 구현된 경우 항상 | — | **스텁이면 숨김** |
| DUNGEON CRAWL | **메뉴에서 제거** | — | 게임 안 옵션 잡으로 이동 |

**스텁은 목록에 올리지 않는다.** "곧 제공"은 약속이 아니라 인벤토리 오염이다. 구현된 것만
보여주고, 새 기능이 생기면 그때 나타난다.

### 4-b.3 던전 크롤을 게임 안 옵션으로

| 안 | 어디서 | 비용 | 장점 | 위험 |
|---|---|---|---|---|
| **A. 픽서 사이드 잡** | 메뉴/미션 보드에서 "옛 서버 크롤" 제안 | 낮음 | 기존 크롤 코드 재사용, 메뉴 행 제거 | 여전히 메뉴에서 시작하면 "별도 모드" 느낌 |
| **B. 계약의 한 다리** | 3미션 계약 중 1개를 크롤로 | 중간 | 게임 루프에 진짜로 결합 | 계약/엔딩 규칙과 충돌 |
| **C. 인런 다이버전** | 허브/매트릭스에서 사이드로 진입 | 중간~높음 | 가장 자연스러운 "옵션 요소" | 화면 전환/상태 저장 복잡 |

**권고**: **A로 시작**하고, B를 목표로 둔다. A는 `startDungeonCrawl`을 메뉴 라우트에서 떼어
`menuCrawlOffer(profile)`가 true일 때만 픽서 패킷/보드에 명령으로 노출한다. B는 계약 다리로
편입하는 별도 ADR.

> **2026-11-30 결정 (ADR-0358)**: **B는 기각**. 코드 실측으로 크롤에 완료 조건도 수확도 없음을
> 확인했고, 더 근본적으로 계약 다리는 크롤을 **필수 경로**로 만들어 "필요할 때 나타나는 옵션"
> 원칙과 반대다.
>
> **2026-12-02 결정 (ADR-0359)**: 오너 지시("별도 메뉴가 아니라 게임에서 자연스럽게, 아이템을
> 얻는 추가 미션처럼")로 **C(인런 다이버전)** 를 채택했다. 크롤은 **런의 데이터 금고 노드**가
> 되고, 도착해 잠입하면 깊이만큼 재료(+깊이 3에서 카드)를 런에 넣는다. **메뉴 행(SIDE JOB)과
> A는 제거**됐다.

**A의 조건 예시**: 저장이 없고, `runsFinished ≥ 1`이고, 마지막 런이 사망이 아닐 때.
또는 재료가 부족할 때. "지금 크롤이 제공할 것(부품/데이터)이 있을 때"만.

### 4-b.4 발견 가능성

조건부 노출의 최대 위험은 **있는 줄 모르는 기능**이다. 완화 3가지:

1. **픽서가 알린다**: 새 목적지가 열리면 패킷이 한 줄로 말한다. ("작업대가 열렸어. 부품이 쌓였어.")
2. **SYSTEM 그룹은 항상**: SETTINGS는 항상, HELP/CREDITS는 구현된 경우 항상. 스텁은 숨긴다.
3. **변화 표시**: 새로 열린 목적지에 `NEW` 마커를 1회 붙인다. 읽음 상태는 localStorage 1키.

### 4-b.5 빈 메뉴 위험

새 프로필은 메뉴를 건너뛰므로 빈 메뉴가 없다. 복귀 플레이어는 항상 CONTINUE 또는 NEW RUN이 있다.
시스템 그룹이 있으므로 최소 2–3행은 보장된다. 그래도 **0행이 되는 조합**은 테스트로 금지한다.

### 4-b.6 상태 의존성

| 상태 | 출처 | 슬라이스 |
|---|---|---|
| 마지막 런 결과 (엔딩/사망/자키/등급) | 새 키 `wetrun_last_run` | 0b |
| 재료 총량 | `inventory`/`prep_wallet` | 0b |
| 소유 장비/장착 | `owned_equipment`, `equipment_store` | 0b |
| 사망 자키 수 | 저장 슬롯 또는 새 키 | 0b (HALL 구현 시) |
| 도달 엔딩 | `wetrun_last_run` | 0b |
| 크롤 제공 여부 | 순수 함수 `menuCrawlOffer(profile)` | 3b |

## 5. 와이어프레임

### 5.1 32×50 — 셸 (컴팩트 기준)

```
╔══════════════════════════════╗
║ WET RUN // DECK 7            ║
║──────────────────────────────║
║ RUN   active · turn 12       ║
║ HEAT  40 · CREDITS 1,240     ║
║──────────────────────────────║
║ FINN // INCOMING             ║
║ "You're back. The last       ║
║  job left a mark. One        ║
║  clean contract. Then        ║
║  we talk."                   ║
║──────────────────────────────║
║ PLAY                         ║
║ ▸ CONTINUE                   ║
║   NEW RUN                    ║
║   FAR GRID                   ║
║   DUNGEON CRAWL              ║
║   TUTORIAL                   ║
║ WORKSHOP                     ║
║   CRAFT                      ║
║   EQUIPMENT                  ║
║ ARCHIVE                      ║
║   HALL OF DEAD               ║
║   ENDINGS                    ║
║   STATS                      ║
║ SYSTEM                       ║
║   SETTINGS                   ║
║   HELP                       ║
║   CREDITS                    ║
║──────────────────────────────║
║ CONTINUE: pick up the line   ║
║──────────────────────────────║
║ ↑↓ move · ENTER take         ║
║ ESC back · ? help            ║
║──────────────────────────────║
║ [N] direct · [S] system      ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
╚══════════════════════════════╝
```

> **이 예시는 전체 노출 상태다.** 조건부 노출(§4-b)이 켜지면 DUNGEON CRAWL과 스텁 5개가
> 빠지고, CRAFT/EQUIPMENT는 재료/장비가 있을 때만 남는다. 예: `CONTINUE / NEW RUN / CRAFT /
> EQUIPMENT / SYSTEM` + 필요 시 `SIDE JOB: CRAWL`. 행이 줄어도 셸의 골격(상태 → 패킷 →
> 팔레트 → 상세 → 푸터)은 같다.

### 5.2 40×60 — 셸 (설명 인라인)

```
╔══════════════════════════════════════╗
║ WET RUN // DECK 7                    ║
║──────────────────────────────────────║
║ RUN   active · turn 12               ║
║ HEAT  40 · CREDITS 1,240             ║
║──────────────────────────────────────║
║ FINN // INCOMING                     ║
║ "You're back. The last job left      ║
║  a mark. One clean contract.         ║
║  Then we talk."                      ║
║──────────────────────────────────────║
║ PLAY                                 ║
║ ▸ CONTINUE          resume the run   ║
║   NEW RUN           burn the old you ║
║   FAR GRID          orbit grid       ║
║   DUNGEON CRAWL     side crawl       ║
║   TUTORIAL          learn the ropes  ║
║ WORKSHOP                             ║
║   CRAFT             spend parts      ║
║   EQUIPMENT         fit the deck     ║
║ ARCHIVE                              ║
║   HALL OF DEAD      the fallen       ║
║   ENDINGS           your ending      ║
║   STATS             your record      ║
║ SYSTEM                               ║
║   SETTINGS          audio, keys      ║
║   HELP              controls         ║
║   CREDITS           who made this    ║
║──────────────────────────────────────║
║ CONTINUE: pick up the line           ║
║──────────────────────────────────────║
║ ↑↓ move · ENTER take · ESC back      ║
║ [N] direct · [S] system              ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
║                                      ║
╚══════════════════════════════════════╝
```

### 5.3 32×50 — 콜드오픈 (예: 사망 직후 복귀)

```
╔══════════════════════════════╗
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║   THE LINE IS STILL WARM     ║
║                              ║
║   The last decker's deck     ║
║   is still logged in.        ║
║   Someone is waiting.        ║
║                              ║
║   [ENTER] take the line      ║
║   [ESC]   skip               ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
║                              ║
╚══════════════════════════════╝
```

**폴백**: 셸이 렌더 불가/비활성일 때는 현재 목록을 그대로 쓴다. 같은 레지스트리에서
`renderMenuList()`를 호출한다. 기본값은 셸이지만, 목록은 테스트·스크린리더·긴급 폴백으로 남는다.

## 6. 상태 전이

```
boot ──(Enter)──> packet ──(Enter/Esc)──> palette ──(Enter)──> action ──> destination
  │                  │                        │
  └──(skip)──────────┘                        └──(Esc)──> palette (no-op)
cold_open ──(Enter/Esc)──> palette
```

| phase | 진입 조건 | 입력 | 다음 | 안정 ID |
|---|---|---|---|---|
| `boot` | 프로필 최초 1회 | Enter | `packet` | `menu.boot` |
| `packet` | 기본 진입 | Enter/Esc | `palette` | `menu.packet.<id>` |
| `cold_open` | 마일스톤 적격 | Enter/Esc | `palette` | `menu.cold_open.<id>` |
| `palette` | 패킷/콜드오픈 종료 | ↑↓/Enter/Esc | `action` | `menu.palette` |
| `action` | 목적지 선택 | — | 목적지 화면 | `menu.action.<command>` |

- **돌아오면** `palette`로 복귀. 커서는 마지막 위치를 기억한다(세션 내).
- **추천**: `menuRecommended(profile)`가 하나를 고른다. 첫 방문 커서는 추천에 둔다.
- **ESC**: 팔레트에서 no-op(현재 동작 유지). 셸에서 "뒤로"를 약속하지 않는다.
- **부팅 진단**: 프로필 최초 1회만. 이후에는 `packet`부터.
- **콜드오픈**: 적격일 때만. `packet`을 대체한다. 두 서사 비트를 연속으로 두지 않는다.

**순수 함수로 분리**:

```ts
// menu_profile.ts
export function menuProfile(storage): MenuProfile;
export function menuVisible(profile): readonly MenuDestination[];
export function menuRecommended(profile): MenuDestinationId;
export function menuColdOpen(profile): ColdOpenId | null;
export function menuNextPhase(phase, action, profile): MenuPhase;
```

`menuNextPhase`는 입력과 상태만 받는다. 렌더러는 그 결과를 그린다. 이 분리가 테스트 가능성의 핵심이다.

## 7. 프로필 fixture

| fixture | 저장 상태 | 보이는 목적지 | 추천 | 패킷/콜드오픈 |
|---|---|---|---|---|
| `fresh` | `hasPlayed=false` | (메뉴 건너뜀 → 자키 선택) | — | — |
| `fresh-menu` | `hasPlayed=true`, 저장 없음, `runsFinished=0`, 튜토리얼 미완료 | NEW RUN, TUTORIAL, SYSTEM | NEW RUN | `first_return` |
| `save` | 저장 있음, `runsFinished=1`, 튜토리얼 완료 | CONTINUE, NEW RUN, SYSTEM + 조건 충족분 | CONTINUE | `resume` |
| `save-materials` | 저장 + 재료 ≥ 1 | CONTINUE, NEW RUN, CRAFT, SYSTEM | CONTINUE | `resume` |
| `save-gear` | 저장 + 미장착 장비 | CONTINUE, NEW RUN, EQUIPMENT, SYSTEM | CONTINUE | `resume` |
| `dead` | 저장 없음, `runsFinished=1`, 마지막=사망 | NEW RUN, SYSTEM + 조건 충족분 | NEW RUN | `after_death` |
| `completed` | 저장 없음, `runsFinished=1`, 마지막=엔딩 | NEW RUN, SYSTEM + 조건 충족분 | NEW RUN | `after_ending` |
| `crawl-offer` | 저장 없음, `runsFinished=1`, 크롤 제공 | NEW RUN, SIDE JOB: CRAWL, SYSTEM | SIDE JOB: CRAWL | `crawl_offer` |
| `far_grid` | `farGridUnlocked=true` | FAR GRID 포함 | CONTINUE 또는 NEW RUN | `orbit` |
| `corrupt` | 잘못된 JSON | 기본값 | NEW RUN | `first_return` |

> `SYSTEM` = 설정(+구현된 도움말/크레딧). 스텁은 여기에도 올리지 않는다.
> `dead`/`completed`의 "조건 충족분"은 재료/장비/기록이 있을 때만 붙는다.

**테스트 원칙**: 프로즈를 검증하지 않는다. **선택 결과**(어떤 패킷 ID가 선택됐는지, 어떤 목적지가 보이는지, 어떤 목적지가 추천됐는지)를 검증한다.

## 8. 슬라이스 계획

| # | 범위 | 파일 | 테스트 | 수용 기준 | 위험 |
|---|---|---|---|---|---|
| **0a** | 컴팩트 폭 가드 | `renderer/menu_main.ts`, `tests/adr0300_*` | `[32,50]` 추가 | 32×50 절단 0. 설명은 선택 항목만 하단 1줄 | 낮음 |
| **0** | 목적지 레지스트리 | `renderer/menu_registry.ts` (신규), `menu_profile.ts` (신규) | 단위 | 13개 ID·순서·표시 조건이 현재와 동일. 시각 변화 0 | 낮음 |
| **0b** | 조건부 노출 | `menu_profile.ts`, `menu_registry.ts`, `menu_main.ts` | 단위 + fixture 10종 | 스텁 5개 숨김. 재료/장비/기록 조건 동작. 0행 조합 금지 | 중간 |
| **1** | 상황 요약 + 추천 | `menu_main.ts`, `main.ts`, `pre_game_input.ts` | 단위 + e2e 4 프로필 | 추천 목적지 정확. 32/40 절단 0. 저장 메타 표시 | 낮음 |
| **2** | 셸 스킨 | `menu_shell.ts` (신규), `pre_game_render.ts`, `main.ts` | 단위 + e2e + ADR-0300 | 32/40/60/80 절단 0. 라우트 동일. ESC 동작 유지 | 중간 |
| **3** | 픽서 패킷 | `menu_fixer.ts` (신규), `run_lifecycle.ts` (결과 1줄) | 단위 + e2e | 결정적 선택. 같은 라우트. 반복/소비 규칙 | 중간 |
| **3b** | 던전 크롤 통합 | `main.ts` 라우트 제거, `menu_crawl_offer.ts` (신규), `screen_input.ts` | 단위 + e2e | 메뉴에서 사라짐. 조건 충족 시 사이드 잡으로만 등장 | 중간 |
| **4** | 콜드오픈 | `menu_cold_open.ts` (신규) | 단위 + e2e | 선택과 표현 분리. 건너뛰기 동일 상태. 재생 1회 | 중간 |
| **5** | 베테랑 속도 | `main.ts`, `menu_profile.ts` | e2e | 이어하기/미션 선택까지 키 입력 측정 | 낮음 |

**첫 릴리스 권고**: **0a + 0 + 0b + 1**. 컴팩트 결함을 고치고, 레지스트리를 만들고,
**필요할 때만 나타나는 목록**으로 바꾼다. 셸(2)은 그 위에 올린다. 던전 통합(3b)은
크롤 제공 조건이 정해진 뒤. 3–4는 오너 리뷰 후.

**구현 상태 (2026-11-28)**: 0a·0·0b·1 **✅ 완료** (ADR-0354). 2·3·3b·4·5는 미착수.
- 0a: `menu_main.ts` 컴팩트 분기 + `adr0300_*` 32×50 가드.
- 0: `menu_registry.ts` + `menu_profile.ts` + `last_run.ts`.
- 0b: 스텁 5개 숨김, 재료/장비/크롤 조건 동작, `menuCrawlOffer`.
- 1: 상황 요약 + 추천 커서(`*` 마커), 세션 1회 시드.
- **선행 수정**: `equip_slots.ts` 로 `equipment ↔ loadout` 런타임 사이클을 끊어 부팅 TDZ 를 고쳤다.

**0a의 최소 수정**: `cols < 40`이면 인라인 설명을 생략하고, 선택 항목의 설명만 하단 1줄에 그린다.
셸의 레이아웃과 같은 원리라 2에서 재사용된다.

## 9. 오너 결정

| # | 질문 | 선택지 | 권고 |
|---|---|---|---|
| 1 | 기본 표면 | 셸 / 목록 / 둘 다 | **셸** (목록은 폴백) |
| 2 | 첫 릴리스 범위 | 0a+1 / +0b / +2 | **0a+0+0b+1** |
| 3 | 픽서 톤 | 건조한 계약 / 캐릭터 / 유머 | **건조한 계약** (스프롤 톤) |
| 4 | 콜드오픈 | 넣음 / 나중 / 안 넣음 | **나중** (2 이후) |
| 5 | 마지막 런 결과 저장 | 새 키 1개 / 저장 슬롯에 포함 / 안 함 | **새 키 1개** |
| 6 | 커서 기억 | 세션 내 / 영구 / 추천 고정 | **세션 내** |
| 7 | 미션 선택 | 이번 범위 / 후속 | **후속** |
| 8 | 텍스트 | EN만 / EN+KO | **EN+KO** (i18n 키 유지) |
| 9 | 던전 크롤 통합 지점 | 픽서 사이드 잡 / 계약 다리 / 인런 다이버전 | **픽서 사이드 잡** (A) → 계약 다리(B) 목표 |
| 10 | 스텁 5개 처리 | 숨김 / 최소 구현 / 유지 | **숨김** (구현 시 등장) |
| 11 | 조건부 노출 범위 | 콘텐츠만 / 시스템 포함 | **콘텐츠만** (SYSTEM은 항상) |

## 10. 실패 모드 3개

1. **분위기가 마찰이 된다.**
   타이핑 효과, 긴 대화, 걷기가 매 방문의 통행료가 된다.
   → 정적 렌더, 1키 스킵, 커서 기억, 이어하기 우선.

2. **스토리가 제품 표면을 가린다.**
   SETTINGS/HELP/NEW RUN이 여러 턴 뒤에 숨는다.
   → 팔레트에 항상 보이게. `[S]` 시스템 단축키. ESC는 팔레트에서 no-op.

3. **상태 기반 표현이 테스트 불가능해진다.**
   랜덤 메시지, 실시간 타이핑, 분기 프로즈가 e2e를 흔든다.
   → 선택과 표현 분리. 안정 ID. 프로필 fixture. 프로즈 대신 선택 결과 검증.

## 11. Manus 리뷰 요약 + 정정

**Manus 판정**: `request-changes`. 슬라이스 0–1만 먼저. 레지스트리는 canonical로 유지.
셸은 정적 표현으로. 콜드오픈은 나중.

**받아들임**:
- 레지스트리가 목적지·순서·라벨·라우트의 단일 소유자가 되어야 한다.
- 셸은 부팅/전환을 결정적 상태로. 실시간 타이핑 금지.
- 콜드오픈은 적격성/소비를 별도 전이로. e2e는 선택 결과만.
- 첫 릴리스는 0–1. 2는 정적 셸만.

**정정**:
- Manus는 그리드를 **40×24**로 가정했다. 실제 컴팩트는 **32×50**, 스몰은 40×60이다.
  **행은 넉넉하고, 폭이 병목**이다. 32×50에서 현재 메뉴가 이미 16개 문자열을 자른다.
- Manus는 "ten destinations"라고 했다. 실제는 **13개**다.
- Manus는 "CONTINUE와 NEW RUN이 평평한 행"이라고 했다. ADR-0315 이후 **그룹·설명**이 붙었다.
  비판의 핵심(상태 수준 방향 부재)은 여전히 유효하다.
- Manus의 후속 3개(와이어프레임, 상태 전이, fixture)는 이 문서 §5–§7에 반영했다.

**오너 추가 (Manus 리뷰 이후)**: 조건부 노출(§4-b)과 던전 크롤 통합은 리뷰 이후 제안이라
Manus 판정에 포함되지 않았다. 리뷰의 "레지스트리 canonical" 원칙과 충돌하지 않는다 —
predicate가 레지스트리에 들어가고, 셸은 그 결과를 그린다.

## 12. 다음 단계

1. 오너가 §9의 1–2번(표면/범위)과 9–11번(던전 통합/스텁/조건부 범위)을 정한다.
2. 정해지면 ADR 초안(다음 번호) + 슬라이스 0a/0/0b 착수.
3. 슬라이스 1 후 스크린샷 4장(32/40/80, 저장/사망)으로 리뷰.
4. 셸(2) 승인 후 3–4. 던전 통합(3b)은 크롤 제공 조건이 정해진 뒤.

## 부록 A — 측정 재현

```bash
cd Game/wet_run/web
npx tsx -e "
import { renderMainMenu } from './src/renderer/menu';
import { takeClippedText } from './src/core/grid';
for (const [w,h] of [[32,50],[40,60],[60,40],[80,50]] as const) {
  takeClippedText();
  renderMainMenu(0, w, h, true, { missionId: 'm', turnCount: 1 });
  console.log(w + 'x' + h, takeClippedText().length);
}
"
```

실측 출력: `32x50 16`, `40x60 0`, `60x40 0`, `80x50 0`.

## 부록 B — Manus 메모 요지

원문: `/tmp/menu_memo.md` (2026-11-28, Manus lite).

- 현재 목록은 **제어 표면으로 강하다**: 40열에서 읽히고, 키보드 네이티브, 결정적, 테스트 쉬움.
- 비용: **런처처럼 동작**한다. 기능 인벤토리를 보여주지, 다음 일에 대한 이유를 주지 않는다.
- CONTINUE/NEW RUN의 긴급도·감정 무게가 평평하다. 반복 방문에서 같은 스캔/키 입력이 반복된다.
- 허브·기록·제작·장비가 **별도 앱**처럼 보인다. 상태 수준 방향이 약하다.
- 5개 모델: A 셸, B 세이프하우스, C 픽서 대화, D 콜드오픈, E 하이브리드.
- 권고: **E (A+C, D 흔적)**. 미션 선택/런 루프는 대체하지 않는다.
- 6단계: 레지스트리 → 상황 요약 → 셸 → 픽서 패킷 → 콜드오픈 → 베테랑 속도.
- 실패 모드: 분위기=마찰, 스토리가 제품을 가림, 상태 표현이 테스트 불가.
