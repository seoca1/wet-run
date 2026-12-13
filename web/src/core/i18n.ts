/** i18n Manager — internationalization support for English/Korean. */

export type Language = "en" | "ko";

export interface I18nState {
  readonly language: Language;
  readonly translations: Readonly<Record<string, string>>;
}

const EN_TRANSLATIONS: Readonly<Record<string, string>> = Object.freeze({
  // Menu
  "menu.new_run": "NEW RUN",
  "menu.continue": "CONTINUE",
  "menu.settings": "SETTINGS",
  "menu.credits": "CREDITS",
  "menu.hall_of_dead": "HALL OF DEAD",
  "menu.help": "HELP",
  "menu.back": "BACK",

  // Main menu surface (ADR-0207/0209 renderers: menu_main.ts)
  "menu.title": "WET RUN",
  "menu.subtitle": "Gibson's Sprawl, as a roguelike",
  "menu.far_grid_hub": "FAR GRID",
  "menu.dungeon_crawl": "DUNGEON CRAWL",
  "menu.craft": "CRAFT",
  "menu.equipment": "EQUIPMENT",
  "menu.endings": "ENDINGS",
  "menu.stats": "STATS",
  "menu.tutorial": "TUTORIAL",
  "menu.no_save": "(no save)",
  "menu.locked": "(locked)",
  // Sprawl Map (ADR-0368)
  "menu.spawn_map": "SPRAWL MAP",
  "menu.desc.sprawl_map": "city districts",
  // ADR-0315: group headers + one-line descriptions, so the menu reads as
  // choices rather than a list of words.
  "menu.group.play": "PLAY",
  "menu.group.side_job": "SIDE JOB",
  "menu.group.workshop": "WORKSHOP",
  "menu.group.archive": "ARCHIVE",
  "menu.group.system": "SYSTEM",
  "menu.desc.continue": "resume run",
  "menu.desc.new_run": "start a run",
  "menu.desc.far_grid_hub": "orbit grid",
  "menu.desc.dungeon_crawl": "side crawl",
  "menu.desc.tutorial": "first steps",
  "menu.desc.craft": "spend parts",
  "menu.desc.equipment": "fit deck",
  "menu.desc.hall_of_dead": "the fallen",
  "menu.desc.endings": "your ending",
  "menu.desc.stats": "your stats",
  "menu.desc.settings": "audio, keys",
  "menu.desc.help": "how to play",
  "menu.desc.credits": "who made it",
  "menu.footer": "↑↓ move · ENTER pick · ESC back",
  "menu.version": "Tier 4 · v0.1.0 · ADR-0209 IDB",
  // Compact grids (cols < 40) drop the inline description and shorten the
  // chrome so nothing is clipped at 32x50.
  "menu.subtitle.compact": "Sprawl roguelike",
  "menu.footer.compact": "↑↓ · ENTER · ESC",
  "menu.version.compact": "Tier 4 · v0.1.0",
  // ADR-0315 slice 1: one-line situation summary.
  "menu.status.save": "SAVE",
  "menu.status.turn": "turn",
  "menu.status.no_save": "NO SAVE",
  "menu.status.fresh": "FRESH DECK",
  "menu.status.dead": "LAST RUN: FLATLINE",
  "menu.status.ended": "LAST RUN: ENDING",
  // ADR-0354 slice 2: cyberdeck shell + fixer packet.
  "menu.shell.title": "WET RUN // DECK 7",
  "menu.fixer.speaker": "FINN // INCOMING",
  "menu.fixer.resume": "the line's still warm. pick it up.",
  "menu.fixer.after_death": "you flatlined. the deck's still yours.",
  "menu.fixer.after_ending": "you made it out. the grid remembers.",
  "menu.fixer.crawl_offer": "the old server's still open. side work.",
  "menu.fixer.orbit": "the far grid's listening.",
  "menu.fixer.first_return": "back already? the sprawl doesn't sleep.",
  // ADR-0356 slice 4: cold-open scenes (one screen, one-key skip).
  "menu.cold_open.after_death.title": "THE LINE IS STILL WARM",
  "menu.cold_open.after_death.line1": "The last decker's deck is still logged in.",
  "menu.cold_open.after_death.line2": "The sprawl does not ask who you were.",
  "menu.cold_open.after_ending.title": "YOU MADE IT OUT",
  "menu.cold_open.after_ending.line1": "The grid remembers what you did.",
  "menu.cold_open.after_ending.line2": "It is already rewriting the record.",
  "menu.cold_open.orbit.title": "SOMETHING OUT THERE",
  "menu.cold_open.orbit.line1": "A signal past the sprawl, patient and cold.",
  "menu.cold_open.orbit.line2": "The far grid is listening for you.",
  "menu.cold_open.first_return.title": "BACK IN THE CHAIR",
  "menu.cold_open.first_return.line1": "The sprawl did not wait while you were gone.",
  "menu.cold_open.first_return.line2": "It never does.",
  "menu.cold_open.take": "[ENTER] take the line",
  "menu.cold_open.skip": "[ESC]   skip",
  // ADR-0364 step 5: the between-contract screen.
  "between.title": "CONTRACT COMPLETE",
  "between.subtitle": "What carries into the next one",
  "between.kept": "KEPT",
  "between.gear_none": "no gear equipped",
  "between.reset": "RESET",
  "between.reset_body": "deck + credits start fresh next contract",
  "between.contracts": "contracts finished:",
  "between.footer": "[ENTER] next contract",
  // ADR-0366: the intermission between a contract's legs. Same screen language
  // as `between.*`, but the run is still live — nothing resets here.
  "intermission.title": "MISSION COMPLETE",
  "intermission.subtitle": "The job's done — what's next?",
  "intermission.standing": "STANDING",
  "intermission.next_mission": "next mission",
  "intermission.next_mission.note": "straight to the next leg",
  "intermission.dungeon": "dungeon crawl",
  "intermission.dungeon.note": "the old server — depth pays",
  "intermission.footer": "[ENTER] pick · ↑↓ move",

  // Far Grid hub surface (ADR-0213 renderer: far_grid_hub.ts)
  "far_grid.header": "FAR GRID HUB",
  "far_grid.intro": "Beyond the Sprawl — Far Grid-tagged missions",
  "far_grid.empty": "(no Far Grid missions available)",
  "far_grid.footer": "↑↓: navigate | ENTER: launch | ESC: back",
  "far_grid.locked_message": "Clear all Sprawl Arc 1 missions to unlock the Far Grid",

  // Sprawl Map hub surface (ADR-0368 renderer: sprawl_map.ts)
  "sprawl_map.title": "SPRAWL MAP",
  "sprawl_map.chiba": "CHIBA CITY",
  "sprawl_map.sprawl_core": "SPRAWL CORE",
  "sprawl_map.freeside": "FREESIDE",
  "sprawl_map.night_market": "NIGHT MARKET",
  "sprawl_map.maas_biozone": "MAAS BIOZONE",
  "sprawl_map.desc_chiba":
    "The sprawl's neon artery. Street docs, black clinics, and the oldest decks in the trade. Finn's bar sits in the shadow of the Ono-Sendai towers.",
  "sprawl_map.desc_sprawl_core":
    "The beating heart. Corporate towers pierce the smog. Hosaka and Tessier-Ashpool wage shadow war through fixers and constructs. High-risk, high-reward contracts.",
  "sprawl_map.desc_freeside":
    "L5 orbital colony. The wealthy float above the sprawl. 3Jane's villa, Straylight, and the Tessier-Ashpool ice. Access requires orbital jack-in.",
  "sprawl_map.desc_night_market":
    "Underground bazaar beneath Chiba. Stolen wetware, viral programs, and info brokers. The Vendor and Dixie Flatline operate here. Everything has a price.",
  "sprawl_map.desc_maas_biozone":
    "Maas Biotech's sovereign enclave. Biochip fabrication, combat stims, and the heist that started a war. Kumiko's yakuza contacts run deep.",
  "sprawl_map.locked": "(locked)",
  "sprawl_map.dungeon_hidden": "Dungeon coordinates encrypted. Conditions unmet.",
  "sprawl_map.contract_active": "ACTIVE CONTRACT: ",
  "sprawl_map.faction_standing": "FACTION STANDING: ",
  "sprawl_map.controls": "←→↑↓: navigate | ENTER: select | ESC: menu",

  // Game
  "game.credits": "CREDITS",
  "game.hp": "HP",
  "game.ap": "AP",
  "game.level": "LEVEL",
  "game.mission": "MISSION",

  // Combat
  "combat.attack": "ATTACK",
  "combat.defend": "DEFEND",
  "combat.skill": "SKILL",
  "combat.item": "ITEM",
  "combat.flee": "FLEE",
  "combat.victory": "VICTORY",
  "combat.defeat": "DEFEAT",

  // Settings
  "settings.language": "LANGUAGE",
  "settings.volume": "VOLUME",
  "settings.sfx": "SFX",
  "settings.bgm": "BGM",
  "settings.difficulty": "DIFFICULTY",
  "settings.easy": "EASY",
  "settings.normal": "NORMAL",
  "settings.hard": "HARD",
  "settings.pwa": "PWA",
  "settings.pwa_install": "INSTALL APP",
  "settings.pwa_installed": "INSTALLED",
  "settings.pwa_update": "APPLY UPDATE",
  "settings.pwa_update_available": "UPDATE AVAILABLE",
  "settings.pwa_offline": "OFFLINE",
  "settings.pwa_online": "ONLINE",
  "settings.pwa_unavailable": "UNAVAILABLE",

  // Hub
  "hub.bar": "BAR",
  "hub.shop": "SHOP",
  "hub.workshop": "WORKSHOP",
  "hub.medbay": "MEDBAY",
  "hub.command": "COMMAND",
  "hub.dormitory": "DORMITORY",

  // Generic
  "common.yes": "YES",
  "common.no": "NO",
  "common.ok": "OK",
  "common.cancel": "CANCEL",
  "common.confirm": "CONFIRM",
  "common.save": "SAVE",
  "common.load": "LOAD",
  "common.delete": "DELETE",

  // In-run: ICE gate (encounter) screen (2026-12-10 i18n slice)
  "encounter.hud_title": "ENCOUNTER",
  "encounter.node": "Node",
  "encounter.blocks": "ICE blocks travel until resolved",
  "encounter.reward": "Reward",
  "encounter.exits": "EXITS",
  "encounter.exact_threat": "EXACT THREAT",
  "encounter.threat_hidden": "Threat hidden — PROBE or SCAN",
  "encounter.nothing_selected": "Nothing selected — press ↓ to pick",
  "encounter.footer_choose": "↑↓/←→: choose · ENTER/SPACE: act",
  "encounter.footer_esc": "ESC: jack out (abandon run)",
  "encounter.revealed": "REVEALED",
  "encounter.blocked": "BLOCKED",
  "encounter.no_utility": "NO UTILITY IN HAND",
  "encounter.detail_probe": "Reveal ICE identity and HP",
  "encounter.detail_bypass": "No fight / no loot / no heal",
  "encounter.detail_breach": "Fight for the full reward",
  "encounter.detail_jackout": "Abandon the run (unchanged)",
  "encounter.detail_scan_used": "Threat already revealed; no payment",
  "encounter.detail_scan_none": "Requires utility program in hand",

  // Post-defeat debrief (2026-12-11, "C2 minimal slice"). DRAFT text — owner review.
  "debrief.title": "DEFEAT",
  "debrief.lost": "LOST",
  "debrief.lost_flatline": "LOST — flatline",
  "debrief.lost_jackout": "LOST — jacked out",
  "debrief.reset": "RESET — lost with the run",
  "debrief.deck": "deck",
  "debrief.credits": "credits",
  "debrief.kept": "KEPT — banked for the next run",
  "debrief.materials": "materials",
  "debrief.gear": "salvaged gear",
  "debrief.craft": "CRAFT NOW",
  "debrief.craft_none": "nothing craftable yet",
  "debrief.act_craft": "[1] CRAFT",
  "debrief.act_equip": "[2] EQUIP",
  "debrief.act_retry": "[3] RE-CHALLENGE",
  "debrief.act_esc": "ESC: title",
  "debrief.expectation": "Grades fall over runs, not one.",
  "debrief.more_materials": "(+{n} more)",
  "debrief.more_gear": "(+{n} more)",

  // Combat jack-out confirmation (dispatch-26, 2026-12-13)
  "quit.title": "JACK OUT?",
  "quit.confirm": "ENTER: confirm — the run ends",
  "quit.cancel": "ESC/Q: keep fighting",

  // In-run slice 2 (2026-12-11): run intro card, board legend, encounter-reason.
  // DRAFT KO — owner review. EN values are the pre-existing literals, verbatim.
  "run_intro.1.title": "FIRST JACK",
  "run_intro.1.l1": "The deck is cold in your hands.",
  "run_intro.1.l2":
    "The matrix opens like a door somebody paid for, and somebody is already inside.",
  "run_intro.2.title": "THE SPRAWL",
  "run_intro.2.l1": "The city files everything. Tonight it files you.",
  "run_intro.2.l2": "Keep your name off the record and your hands on the deck.",
  "run_intro.3.title": "CORPORATE ICE",
  "run_intro.3.l1": "Their walls are older than your hands.",
  "run_intro.3.l2": "They build them to be forgotten, and then they forget nothing.",
  "run_intro.4.title": "THE AIS",
  "run_intro.4.l1": "Something in there is awake, and pretending not to be.",
  "run_intro.4.l2": "Ask the question carefully. It is listening.",
  "run_intro.5.title": "THE CHOICE",
  "run_intro.5.l1": "One last run. After this the Sprawl decides what you were.",
  "run_intro.5.l2": "Go.",
  "run_intro.jacks_in": "JACKS IN",
  "run_intro.any_key": "PRESS ANY KEY",
  "board.legend1": "@ you ◆ boss >·< target #·# ICE",
  "board.legend2": "· NEW ✓ SEEN + CLEAR ─route ┄link",
  "encounter.bypass_no_encounter": "No encounter to bypass.",
  "encounter.bypass_must_breach": "Must BREACH to complete the run.",
  "encounter.bypass_no_route": "Must BREACH: no adjacent route.",
});

const KO_TRANSLATIONS: Readonly<Record<string, string>> = Object.freeze({
  // Menu
  "menu.new_run": "새 런",
  "menu.continue": "이어서 하기",
  "menu.settings": "설정",
  "menu.credits": "크레딧",
  "menu.hall_of_dead": "죽은 자의 전당",
  "menu.help": "도움말",
  "menu.back": "뒤로",

  // Main menu surface (ADR-0207/0209 renderers: menu_main.ts)
  "menu.title": "WET RUN",
  "menu.subtitle": "깁슨 스프롤 3부작 로그라이크",
  "menu.far_grid_hub": "FAR GRID",
  "menu.dungeon_crawl": "던전 크롤",
  "menu.craft": "제작",
  "menu.equipment": "장비",
  "menu.endings": "엔딩",
  "menu.stats": "통계",
  "menu.tutorial": "튜토리얼",
  "menu.no_save": "(저장 없음)",
  "menu.locked": "(잠김)",
  // Sprawl Map (ADR-0368)
  "menu.spawn_map": "스프롤 맵",
  "menu.desc.sprawl_map": "도시 구역",
  // ADR-0315
  "menu.group.play": "플레이",
  "menu.group.side_job": "사이드 잡",
  "menu.group.workshop": "작업대",
  "menu.group.archive": "기록",
  "menu.group.system": "시스템",
  "menu.desc.continue": "런 이어하기",
  "menu.desc.new_run": "런 시작",
  "menu.desc.far_grid_hub": "궤도 그리드",
  "menu.desc.dungeon_crawl": "사이드 크롤",
  "menu.desc.tutorial": "첫 걸음",
  "menu.desc.craft": "재료 소모",
  "menu.desc.equipment": "장비 맞추기",
  "menu.desc.hall_of_dead": "죽은 자키",
  "menu.desc.endings": "도달한 결말",
  "menu.desc.stats": "내 기록",
  "menu.desc.settings": "오디오 · 키",
  "menu.desc.help": "조작법",
  "menu.desc.credits": "만든 사람",
  "menu.footer": "↑↓: 이동 | ENTER: 선택 | ESC: 뒤로",
  "menu.version": "Tier 4 · v0.1.0 · ADR-0209 IDB",
  "menu.subtitle.compact": "스프롤 로그라이크",
  "menu.footer.compact": "↑↓ · ENTER · ESC",
  "menu.version.compact": "Tier 4 · v0.1.0",
  "menu.status.save": "저장",
  "menu.status.turn": "턴",
  "menu.status.no_save": "저장 없음",
  "menu.status.fresh": "새 덱",
  "menu.status.dead": "마지막 런: 사망",
  "menu.status.ended": "마지막 런: 엔딩",
  // ADR-0354 slice 2: cyberdeck shell + fixer packet.
  "menu.shell.title": "WET RUN // DECK 7",
  "menu.fixer.speaker": "FINN // 수신",
  "menu.fixer.resume": "라인은 아직 따뜻해. 이어받아.",
  "menu.fixer.after_death": "평평해졌군. 덱은 아직 네 거야.",
  "menu.fixer.after_ending": "빠져나왔어. 그리드는 기억해.",
  "menu.fixer.crawl_offer": "옛 서버가 아직 열려 있어. 사이드 일.",
  "menu.fixer.orbit": "파 그리드가 듣고 있어.",
  "menu.fixer.first_return": "벌써 돌아왔어? 스프롤은 안 자.",
  // ADR-0356 slice 4: cold-open scenes (one screen, one-key skip).
  "menu.cold_open.after_death.title": "라인은 아직 따뜻하다",
  "menu.cold_open.after_death.line1": "마지막 데커의 덱은 아직 로그인돼 있다.",
  "menu.cold_open.after_death.line2": "스프롤은 네가 누구였는지 묻지 않는다.",
  "menu.cold_open.after_ending.title": "빠져나왔다",
  "menu.cold_open.after_ending.line1": "그리드는 네가 한 일을 기억한다.",
  "menu.cold_open.after_ending.line2": "그리고 이미 기록을 다시 쓰고 있다.",
  "menu.cold_open.orbit.title": "저 너머에 무언가",
  "menu.cold_open.orbit.line1": "스프롤 너머의 신호, 차갑고 참을성 있게.",
  "menu.cold_open.orbit.line2": "파 그리드가 너를 기다린다.",
  "menu.cold_open.first_return.title": "다시 의자에 앉다",
  "menu.cold_open.first_return.line1": "네가 없는 동안 스프롤은 기다리지 않았다.",
  "menu.cold_open.first_return.line2": "언제나 그렇다.",
  "menu.cold_open.take": "[ENTER] 라인을 받는다",
  "menu.cold_open.skip": "[ESC]   건너뛴다",
  // ADR-0364 step 5: the between-contract screen.
  "between.title": "계약 완료",
  "between.subtitle": "다음 계약으로 이어지는 것",
  "between.kept": "유지",
  "between.gear_none": "장착 장비 없음",
  "between.reset": "초기화",
  "between.reset_body": "덱·크레딧은 다음 계약에서 새로 시작",
  "between.contracts": "완료한 계약:",
  "between.footer": "[ENTER] 다음 계약",
  // ADR-0366: 다리 사이의 인터미션. 화면 언어는 `between.*` 와 같지만 런은 아직
  // 살아 있다 — 여기서 초기화되는 것은 없다.
  "intermission.title": "미션 완료",
  "intermission.subtitle": "일은 끝났다 — 다음은 무엇인가",
  "intermission.standing": "평판",
  "intermission.next_mission": "다음 미션으로",
  "intermission.next_mission.note": "다음 다리로 곧장",
  "intermission.dungeon": "던전 탐색",
  "intermission.dungeon.note": "오래된 서버 — 깊을수록 보상이 크다",
  "intermission.footer": "[ENTER] 선택 · ↑↓ 이동",

  // Far Grid hub surface (ADR-0213 renderer: far_grid_hub.ts)
  "far_grid.header": "FAR GRID 허브",
  "far_grid.intro": "스프롤 너머 — FAR GRID 임무",
  "far_grid.empty": "(표시할 FAR GRID 임무 없음)",
  "far_grid.footer": "↑↓: 이동 | ENTER: 출격 | ESC: 뒤로",
  "far_grid.locked_message": "스프롤 1장 임무를 모두 완료하면 FAR GRID가 열립니다",

  // Sprawl Map hub surface (ADR-0368 renderer: sprawl_map.ts)
  "sprawl_map.title": "스프롤 맵",
  "sprawl_map.chiba": "치바 시티",
  "sprawl_map.sprawl_core": "스프롤 코어",
  "sprawl_map.freeside": "프리스타운",
  "sprawl_map.night_market": "나이트 마켓",
  "sprawl_map.maas_biozone": "마스 바이오존",
  "sprawl_map.desc_chiba":
    "스프롤의 네온 동맥. 스트리트 닥터, 블랙 클리닉, 그리고 거래에서 가장 오래된 덱들. 핀의 바는 오노-센다이 타워의 그림자 아래 있다.",
  "sprawl_map.desc_sprawl_core":
    "심장부. 기업 타워들이 스모그를 찔러올린다. 호사카와 테시에-애시풀은 픽서와 컨스트럭트를 통해 그림자 전쟁을 벌인다. 고위험, 고보상 계약.",
  "sprawl_map.desc_freeside":
    "L5 궤도 식민지. 부유층이 스프롤 위에 떠 있다. 3제인의 빌라, 스트레이라이트, 그리고 테시에-애시풀의 아이스. 궤도 잭인이 필요.",
  "sprawl_map.desc_night_market":
    "치바 아래의 지하 시장. 훔친 웻웨어, 바이럴 프로그램, 정보 브로커. 벤더와 딕시 플랫라인이 여기서 활동한다. 모든 것엔 가격이 있다.",
  "sprawl_map.desc_maas_biozone":
    "마스 바이오텍의 주권 엔클레이브. 바이오칩 제작, 전투 스팀, 전쟁을 시작한 하이스트. 쿠미코의 야쿠자 인맥이 깊다.",
  "sprawl_map.locked": "(잠김)",
  "sprawl_map.dungeon_hidden": "던전 좌표 암호화됨. 조건 미충족.",
  "sprawl_map.contract_active": "진행 중 계약: ",
  "sprawl_map.faction_standing": "팩션 평판: ",
  "sprawl_map.controls": "←→↑↓: 이동 | ENTER: 선택 | ESC: 메뉴",

  // Game
  "game.credits": "크레딧",
  "game.hp": "체력",
  "game.ap": "행동력",
  "game.level": "레벨",
  "game.mission": "미션",

  // Combat
  "combat.attack": "공격",
  "combat.defend": "방어",
  "combat.skill": "스킬",
  "combat.item": "아이템",
  "combat.flee": "도망",
  "combat.victory": "승리",
  "combat.defeat": "패배",

  // Settings
  "settings.language": "언어",
  "settings.volume": "볼륨",
  "settings.sfx": "효과음",
  "settings.bgm": "배경음악",
  "settings.difficulty": "난이도",
  "settings.easy": "쉬움",
  "settings.normal": "보통",
  "settings.hard": "어려움",
  "settings.pwa": "PWA",
  "settings.pwa_install": "앱 설치",
  "settings.pwa_installed": "설치됨",
  "settings.pwa_update": "업데이트 적용",
  "settings.pwa_update_available": "업데이트 가능",
  "settings.pwa_offline": "오프라인",
  "settings.pwa_online": "온라인",
  "settings.pwa_unavailable": "사용 불가",

  // Hub
  "hub.bar": "술집",
  "hub.shop": "상점",
  "hub.workshop": "공방",
  "hub.medbay": "의무실",
  "hub.command": "지휘실",
  "hub.dormitory": "기숙사",

  // Generic
  "common.yes": "예",
  "common.no": "아니오",
  "common.ok": "확인",
  "common.cancel": "취소",
  "common.confirm": "확인",
  "common.save": "저장",
  "common.load": "불러오기",
  "common.delete": "삭제",

  // In-run: ICE gate (encounter) screen (2026-12-10 i18n slice)
  "encounter.hud_title": "조우",
  "encounter.node": "노드",
  "encounter.blocks": "ICE가 이동을 막습니다 — 해결해야 통과",
  "encounter.reward": "보상",
  "encounter.exits": "출구",
  "encounter.exact_threat": "정확한 위협",
  "encounter.threat_hidden": "위협 숨김 — PROBE 또는 SCAN",
  "encounter.nothing_selected": "선택 없음 — ↓로 고르세요",
  "encounter.footer_choose": "↑↓/←→: 선택 · ENTER/SPACE: 실행",
  "encounter.footer_esc": "ESC: 잭아웃 (런 포기)",
  "encounter.revealed": "드러남",
  "encounter.blocked": "차단됨",
  "encounter.no_utility": "유틸리티 없음",
  "encounter.detail_probe": "ICE 정체와 HP를 드러낸다",
  "encounter.detail_bypass": "싸움 없음 / 전리품 없음 / 회복 없음",
  "encounter.detail_breach": "싸워서 보상을 전부 받는다",
  "encounter.detail_jackout": "런을 포기한다 (그대로)",
  "encounter.detail_scan_used": "위협은 이미 드러남; 비용 없음",
  "encounter.detail_scan_none": "유틸리티 프로그램이 필요하다",

  // Post-defeat debrief (2026-12-11, "C2 minimal slice"). 초안 문구 — 오너 검토.
  "debrief.title": "패배",
  "debrief.lost": "패배",
  "debrief.lost_flatline": "패배 — 플랫라인",
  "debrief.lost_jackout": "패배 — 잭아웃",
  "debrief.reset": "RESET — 런과 함께 사라짐",
  "debrief.deck": "덱",
  "debrief.credits": "크레딧",
  "debrief.kept": "KEPT — 다음 런을 위해 보관",
  "debrief.materials": "재료",
  "debrief.gear": "회수 장비",
  "debrief.craft": "지금 제작 가능",
  "debrief.craft_none": "아직 제작 가능한 것 없음",
  "debrief.act_craft": "[1] 제작",
  "debrief.act_equip": "[2] 재장비",
  "debrief.act_retry": "[3] 재도전",
  "debrief.act_esc": "ESC: 타이틀",
  "debrief.expectation": "고등급은 여러 런에 걸쳐 무너진다.",
  "debrief.more_materials": "외 {n}종",
  "debrief.more_gear": "외 {n}개",

  // Combat jack-out confirmation (dispatch-26, 2026-12-13)
  "quit.title": "잭아웃?",
  "quit.confirm": "ENTER: 확인 — 런이 끝납니다",
  "quit.cancel": "ESC/Q: 계속 싸운다",

  // In-run slice 2 (2026-12-11) — DRAFT, owner review.
  "run_intro.1.title": "첫 잭인",
  "run_intro.1.l1": "덱이 손 안에서 차갑다.",
  "run_intro.1.l2": "매트릭스가 누군가 돈 주고 산 문처럼 열리고, 그 안엔 이미 누군가 있다.",
  "run_intro.2.title": "스프롤",
  "run_intro.2.l1": "도시는 모든 것을 기록한다. 오늘 밤은 너를 기록한다.",
  "run_intro.2.l2": "이름은 기록 밖에, 손은 덱 위에 두어라.",
  "run_intro.3.title": "기업 ICE",
  "run_intro.3.l1": "그들의 벽은 네 손보다 오래됐다.",
  "run_intro.3.l2": "잊히도록 지었지만, 잊는 법은 없다.",
  "run_intro.4.title": "AI들",
  "run_intro.4.l1": "그 안의 무언가가 깨어 있고, 아닌 척하고 있다.",
  "run_intro.4.l2": "질문은 조심히 해라. 듣고 있다.",
  "run_intro.5.title": "선택",
  "run_intro.5.l1": "마지막 런. 이 뒤에 스프롤이 네가 무엇이었는지 정한다.",
  "run_intro.5.l2": "가라.",
  "run_intro.jacks_in": "잭인",
  "run_intro.any_key": "아무 키나 누르세요",
  "board.legend1": "@ 나 ◆ 보스 >·< 목표 #·# ICE",
  "board.legend2": "· NEW ✓ SEEN + CLEAR ─경로 ┄연결",
  "encounter.bypass_no_encounter": "우회할 조우가 없습니다.",
  "encounter.bypass_must_breach": "런을 완료하려면 BREACH 필요.",
  "encounter.bypass_no_route": "BREACH 필요: 인접 경로 없음.",
});

const TRANSLATIONS: Readonly<Record<Language, Readonly<Record<string, string>>>> = Object.freeze({
  en: EN_TRANSLATIONS,
  ko: KO_TRANSLATIONS,
});

/** Get translation for a key. Falls back to English if not found. */
export function t(key: string, language: Language = "en"): string {
  const translations = TRANSLATIONS[language];
  return translations[key] ?? TRANSLATIONS.en[key] ?? key;
}

/** Get all translations for a language. */
export function getTranslations(language: Language): Readonly<Record<string, string>> {
  return TRANSLATIONS[language];
}

const AVAILABLE_LANGUAGES: ReadonlyArray<Language> = Object.freeze(["en", "ko"]);

/** Get available languages. */
export function getAvailableLanguages(): ReadonlyArray<Language> {
  return AVAILABLE_LANGUAGES;
}

/** Check if a language is supported. */
export function isLanguageSupported(lang: string): lang is Language {
  return lang === "en" || lang === "ko";
}

/** Default i18n state. */
export const DEFAULT_I18N_STATE: I18nState = Object.freeze({
  language: "en",
  translations: EN_TRANSLATIONS,
});

/** Create i18n state for a language. */
export function createI18nState(language: Language): I18nState {
  return Object.freeze({
    language,
    translations: TRANSLATIONS[language],
  });
}
