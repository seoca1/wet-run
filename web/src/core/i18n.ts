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

  // Far Grid hub surface (ADR-0213 renderer: far_grid_hub.ts)
  "far_grid.header": "FAR GRID HUB",
  "far_grid.intro": "Beyond the Sprawl — Far Grid-tagged missions",
  "far_grid.empty": "(no Far Grid missions available)",
  "far_grid.footer": "↑↓: navigate | ENTER: launch | ESC: back",
  "far_grid.locked_message": "Clear all Sprawl Arc 1 missions to unlock the Far Grid",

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

  // Far Grid hub surface (ADR-0213 renderer: far_grid_hub.ts)
  "far_grid.header": "FAR GRID 허브",
  "far_grid.intro": "스프롤 너머 — FAR GRID 임무",
  "far_grid.empty": "(표시할 FAR GRID 임무 없음)",
  "far_grid.footer": "↑↓: 이동 | ENTER: 출격 | ESC: 뒤로",
  "far_grid.locked_message": "스프롤 1장 임무를 모두 완료하면 FAR GRID가 열립니다",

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
