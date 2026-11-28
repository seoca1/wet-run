/** The title menu's destination registry (ADR-0315, extended 2026-11-28).
 *
 * One canonical table owns every destination's identity, order, label,
 * description, group and visibility predicate. The renderer draws what the
 * registry returns; the controller routes by the same stable key. A row is
 * never "a word that might open something" — it is a destination that has
 * declared when it appears.
 *
 * Two rules keep the surface honest:
 *   1. **Stubs are not destinations.** A row whose screen is "Coming soon"
 *      pollutes the inventory. `implemented: false` keeps it out of the menu
 *      until it has something to show.
 *   2. **Content is conditional; system is always.** SETTINGS must be
 *      reachable from every state. Content rows appear only when they have
 *      something to offer.
 */
import type { MenuProfile } from "./menu_profile";
import { menuCrawlOffer } from "./menu_profile";

export type MenuOption =
  | "new_run"
  | "continue"
  | "settings"
  | "craft"
  | "equipment"
  | "credits"
  | "hall_of_dead"
  | "help"
  | "endings"
  | "stats"
  | "tutorial"
  | "far_grid_hub"
  | "dungeon_crawl";

/** One destination's presentation fields. */
export interface MenuEntry {
  readonly key: MenuOption;
  /** i18n key for the label. */
  readonly label: string;
  /** i18n key for the one-line description. */
  readonly desc: string;
  readonly available: boolean;
  /** i18n key for the group header printed ABOVE this entry (undefined =
   * same group as the previous entry). */
  readonly group?: string;
}

/** A destination: the presentation fields plus its visibility contract. */
export interface MenuDestination extends MenuEntry {
  /** Stable identity. The key is the route; this is the registry's name. */
  readonly id: string;
  /** False while the screen is a "Coming soon" stub. */
  readonly implemented: boolean;
  /** Whether this destination has something to offer this profile. */
  readonly appears: (profile: MenuProfile) => boolean;
}

export const MENU_DESTINATIONS: ReadonlyArray<MenuDestination> = [
  // PLAY — the run itself.
  {
    id: "continue",
    key: "continue",
    label: "menu.continue",
    desc: "menu.desc.continue",
    available: true,
    group: "menu.group.play",
    implemented: true,
    appears: (p) => p.hasSave,
  },
  {
    id: "new_run",
    key: "new_run",
    label: "menu.new_run",
    desc: "menu.desc.new_run",
    available: true,
    implemented: true,
    appears: () => true,
  },
  {
    id: "far_grid_hub",
    key: "far_grid_hub",
    label: "menu.far_grid_hub",
    desc: "menu.desc.far_grid_hub",
    available: true,
    implemented: true,
    appears: (p) => p.farGridUnlocked,
  },
  {
    id: "tutorial",
    key: "tutorial",
    label: "menu.tutorial",
    desc: "menu.desc.tutorial",
    available: true,
    implemented: true,
    appears: (p) => !p.tutorialCompleted,
  },
  // SIDE JOB — the crawl is a game option, not a title-menu inventory row.
  {
    id: "dungeon_crawl",
    key: "dungeon_crawl",
    label: "menu.dungeon_crawl",
    desc: "menu.desc.dungeon_crawl",
    available: true,
    group: "menu.group.side_job",
    implemented: true,
    appears: (p) => p.runsFinished > 0 && menuCrawlOffer(p),
  },
  // WORKSHOP — only when there is something to make or fit.
  {
    id: "craft",
    key: "craft",
    label: "menu.craft",
    desc: "menu.desc.craft",
    available: true,
    group: "menu.group.workshop",
    implemented: true,
    appears: (p) => p.materials > 0,
  },
  {
    id: "equipment",
    key: "equipment",
    label: "menu.equipment",
    desc: "menu.desc.equipment",
    available: true,
    implemented: true,
    appears: (p) => p.unequippedGear > 0,
  },
  // ARCHIVE — stubs today; the predicate is the contract for when they land.
  {
    id: "hall_of_dead",
    key: "hall_of_dead",
    label: "menu.hall_of_dead",
    desc: "menu.desc.hall_of_dead",
    available: true,
    group: "menu.group.archive",
    implemented: false,
    appears: (p) => p.deadJockeys > 0,
  },
  {
    id: "endings",
    key: "endings",
    label: "menu.endings",
    desc: "menu.desc.endings",
    available: true,
    implemented: false,
    appears: (p) => p.endingsSeen > 0,
  },
  {
    id: "stats",
    key: "stats",
    label: "menu.stats",
    desc: "menu.desc.stats",
    available: true,
    implemented: false,
    appears: (p) => p.runsFinished > 0,
  },
  // SYSTEM — always reachable.
  {
    id: "settings",
    key: "settings",
    label: "menu.settings",
    desc: "menu.desc.settings",
    available: true,
    group: "menu.group.system",
    implemented: true,
    appears: () => true,
  },
  {
    id: "help",
    key: "help",
    label: "menu.help",
    desc: "menu.desc.help",
    available: true,
    implemented: false,
    appears: () => true,
  },
  {
    id: "credits",
    key: "credits",
    label: "menu.credits",
    desc: "menu.desc.credits",
    available: true,
    implemented: false,
    appears: () => true,
  },
] as const;

/** The full table, without the registry-only fields. Kept for callers that
 * want the 13 destinations regardless of the current profile. */
export const MENU_OPTIONS: ReadonlyArray<MenuEntry> = MENU_DESTINATIONS.map(
  ({ id: _id, implemented: _implemented, appears: _appears, ...entry }) => entry,
);

/** The destinations this profile can actually take. */
export function visibleDestinations(profile: MenuProfile): ReadonlyArray<MenuDestination> {
  return MENU_DESTINATIONS.filter((d) => d.implemented && d.appears(profile));
}

/** The visible entries, for the renderer's narrower type. */
export function visibleMenuOptions(profile: MenuProfile): ReadonlyArray<MenuEntry> {
  return visibleDestinations(profile);
}
