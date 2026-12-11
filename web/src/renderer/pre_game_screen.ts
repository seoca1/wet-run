import { makeGrid } from "../core/grid";
import type { ScreenKind, Mission } from "../core/types";
import type { FactionScores } from "../core/state/faction_reputation";
import { t, type Language } from "../core/i18n";
import type { DungeonCrawler } from "../core/dungeon/dungeon_crawler";
import { MENU_OPTIONS, renderMainMenu, renderStubScreen, type MenuEntry } from "./menu";
import type { MenuProfile } from "./menu_profile";
import { renderColdOpen, type ColdOpen } from "./menu_cold_open";
import { renderBetweenContract, type BetweenContractSummary } from "./between_contract";
import { renderDefeatDebrief } from "./defeat_debrief";
import type { DefeatDebrief } from "../core/state/defeat_debrief";
import { renderMissionList } from "./mission_select";
import { renderFarGridHub } from "./far_grid_hub";
import { renderSprawlMap, SPRAWL_DISTRICTS } from "./sprawl_map";
import { renderSettingsScreen, type SettingsState } from "./settings";
import { renderDungeonMap, renderDungeonUi } from "./dungeon";
import { renderCraftingScreen, type CraftingView } from "./crafting_screen";
import { renderEquipmentScreen } from "./equipment_screen";
import type { EquipmentLoadout } from "../core/types";
import type { EquipSlot } from "../core/state/equipment";
import type { ScreenView } from "./screen_view";
import { PALETTE } from "./palette";
import { readPersistentProgress } from "../core/state/persistent_progress";

export interface PreGameView {
  readonly screen: ScreenKind;
  readonly menuIndex: number;
  /** ADR-0315: the menu entries this profile has unlocked. */
  readonly menuOptions?: ReadonlyArray<MenuEntry>;
  /** ADR-0315 slice 1: situation summary + recommended destination. */
  readonly menuProfile?: MenuProfile;
  /** ADR-0356 slice 4: the cold-open owning the menu, or null. */
  readonly menuColdOpen?: ColdOpen | null;
  /** ADR-0364 step 5: what carries into the next contract. */
  readonly between?: BetweenContractSummary;
  /** C2 (2026-12-11): the post-defeat debrief facts, when the screen is it. */
  readonly defeat?: DefeatDebrief;
  readonly missionIndex: number;
  readonly missionRows: readonly string[];
  /** ADR-0316: the selected mission's briefing, or null when it has none. */
  readonly missionBriefing?: string | null;
  /** ADR-0318: the contract the highlighted mission starts, one line. */
  readonly missionContract?: string | null;
  readonly farGridMissions: readonly Mission[];
  readonly hasSave: boolean;
  readonly saveMeta: {
    readonly missionId: string;
    readonly turnCount: number;
    readonly savedAt: string;
  } | null;
  readonly message: string;
  readonly farGridUnlocked: boolean;
  readonly language: Language;
  readonly settings: SettingsState;
  readonly crafting: CraftingView;
  readonly loadout: EquipmentLoadout;
  readonly equipmentSlots: readonly EquipSlot[];
  readonly dungeon: DungeonCrawler | null;
  /** ADR-0368: sprawl map state */
  readonly sprawlMapSelectedDistrict?: number;
  readonly sprawlMapFactionScores?: FactionScores;
  readonly sprawlMapActiveContracts?: ReadonlyArray<{
    districtId: string;
    missionId: string;
    title: string;
  }>;
  readonly sprawlMapRevealedDungeons?: ReadonlySet<string>;
}

/** Pause intentionally has a blank grid; its instructions live only in the HUD. */
export function pauseLayout(cols: number, rows: number) {
  return { cols, rows } as const;
}

/** ADR-0367: which view the screen is being composed for. */
export interface PreGameRenderOptions {
  /** The layered view stacks the HUD under the scene, so a screen may lay its
   * map and its HUD band out differently. Defaults to the side view. */
  readonly layered?: boolean;
  /** ADR-0367/F2: the viewport's orientation. The layered scene is not the
   * viewport — a 56×42 scene is wider than tall while the screen is portrait —
   * so screens that adapt to portrait must read this, not `cols > rows`. */
  readonly orientation?: "portrait" | "landscape";
}

/** Compose a pre-game screen from a read-only presentation snapshot. */
export function renderPreGameScreen(
  view: PreGameView,
  cols: number,
  rows: number,
  options: PreGameRenderOptions = {},
): ScreenView {
  switch (view.screen) {
    case "menu":
      if (view.menuColdOpen) {
        return {
          grid: renderColdOpen(view.menuColdOpen, cols, rows, view.language),
          hud: ["COLD OPEN", "", ""],
        };
      }
      return {
        grid: renderMainMenu(
          view.menuIndex,
          cols,
          rows,
          view.hasSave,
          view.saveMeta,
          view.message,
          view.farGridUnlocked,
          view.language,
          view.menuOptions ?? MENU_OPTIONS,
          view.menuProfile,
          Boolean(view.menuProfile),
        ),
        hud: [
          "MAIN MENU",
          "",
          `Selected: ${view.menuIndex + 1}/${(view.menuOptions ?? MENU_OPTIONS).length}`,
        ],
      };
    case "between_contract":
      // ADR-0364 step 5: what carries into the next contract.
      return {
        grid: renderBetweenContract(
          view.between ?? { gear: [], factions: [], contractsCompleted: 0 },
          cols,
          rows,
          view.language,
        ),
        hud: ["BETWEEN CONTRACTS", "", ""],
      };
    case "defeat_debrief":
      // C2 (2026-12-11): after a lost run — the facts of the settlement.
      return {
        grid: renderDefeatDebrief(
          view.defeat ?? {
            cause: "unknown",
            iceName: null,
            node: null,
            lost: { deck: 0, credits: 0 },
            kept: { materials: {}, gear: [] },
            craftable: { count: 0, topTier: 0 },
          },
          cols,
          rows,
          view.language,
        ),
        hud: ["DEFEAT", "", ""],
      };
    case "mission_select":
      return {
        grid: renderMissionList(
          view.missionRows,
          view.missionIndex,
          cols,
          rows,
          view.missionBriefing ?? null,
          view.missionContract ?? null,
        ),
        hud: [
          "MISSION SELECT",
          "",
          `Selected: ${view.missionIndex + 1}/${view.missionRows.length}`,
        ],
      };
    case "far_grid_hub":
      return {
        grid: renderFarGridHub(
          view.farGridMissions,
          view.missionIndex,
          cols,
          rows,
          "",
          view.language,
        ),
        hud: [
          "FAR GRID HUB",
          "",
          `Selected: ${view.missionIndex + 1}/${view.farGridMissions.length}`,
        ],
      };
    case "sprawl_map": {
      const storage = typeof localStorage !== "undefined" ? localStorage : null;
      const progress = readPersistentProgress(storage);
      const factionScores = view.sprawlMapFactionScores ?? progress.factionScores;
      const activeContracts = view.sprawlMapActiveContracts ?? [];
      const revealedDungeons = view.sprawlMapRevealedDungeons ?? new Set<string>();
      const selectedDistrict = view.sprawlMapSelectedDistrict ?? 0;
      return {
        grid: renderSprawlMap({
          districts: SPRAWL_DISTRICTS,
          selectedDistrictIndex: selectedDistrict,
          factionScores,
          activeContracts,
          revealedDungeons,
          language: view.language,
          layout: {
            cols,
            rows,
            // F2: the real viewport orientation, not the scene's aspect. In the
            // layered portrait view the scene (56×42) is wider than tall, so
            // `cols > rows` wrongly reported "landscape" and the map's portrait
            // path (vertical stack) never ran.
            orientation: options.orientation ?? (cols > rows ? "landscape" : "portrait"),
          },
        }),
        hud: ["SPRAWL MAP", "", ""],
      };
    }
    case "settings":
      return {
        grid: renderSettingsScreen(view.settings, cols, rows),
        hud: ["SETTINGS", "", "Audio controls — volumes persist"],
      };
    case "pause": {
      const layout = pauseLayout(cols, rows);
      return {
        grid: makeGrid(layout.cols, layout.rows),
        hud: ["PAUSED", "", "ESC: Resume | SETTINGS: Enter | ESC: Quit to Menu"],
      };
    }
    case "crafting":
      return {
        grid: renderCraftingScreen(view.crafting, cols, rows),
        hud: ["CRAFTING", "", ""],
      };
    case "equipment":
      return {
        grid: renderEquipmentScreen(
          {
            loadout: view.loadout,
            slots: view.equipmentSlots,
            message: view.message,
          },
          cols,
          rows,
        ),
        hud: ["EQUIPMENT", "", ""],
      };
    case "dungeon": {
      if (!view.dungeon)
        return {
          grid: makeGrid(cols, rows),
          hud: ["DUNGEON", "", "No dungeon active"],
        };
      const alarm = view.dungeon.state.playerAlarm;
      // ADR-0367: the layered view crops the map to a tall window that follows
      // the player, and stacks the stats in the HUD band beneath it.
      const follow = options.layered === true;
      return {
        grid: renderDungeonMap(view.dungeon, cols, rows, { follow }),
        hud: renderDungeonUi(view.dungeon, cols, rows, { follow }),
        colorFor: (line: string): string | undefined => {
          if (!line.startsWith("ALM:")) return undefined;
          if (alarm >= 100) return PALETTE.RED_BRIGHT;
          if (alarm >= 75) return PALETTE.YELLOW_AMBER;
          return undefined;
        },
      };
    }
    default: {
      const opt = (view.menuOptions ?? MENU_OPTIONS)[view.menuIndex];
      const label = opt ? t(opt.label, view.language).toUpperCase() : "WET RUN";
      return {
        grid: renderStubScreen(label, cols, rows),
        hud: ["STUB", "", "Coming soon — Tier 5+"],
      };
    }
  }
}
