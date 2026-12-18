/** The pre-game input ladder.
 *
 * Refactoring Stage 3a-1c (2026-11-25). `handlePreGameInput` was the
 * `if (this.screen === …)` ladder that routes every key while no run is live —
 * menu, jockey select, briefing, prep, mission select, far-grid hub, and the
 * pre-game settings screen. `main.ts` is outside the balance harness's import
 * graph, so e2e is the guard.
 *
 * The settings branch hands off to `app/settings_input.ts`, so this host
 * extends that one rather than repeating its members.
 *
 * Behaviour is preserved exactly.
 */
import type { GameAction, Mission, ScreenKind } from "../core/types";
import type { MenuEntry, MenuOption } from "../renderer/menu";
import type { DialogueBeat } from "../core/state/event_beats";
import type { PlayMode } from "../core/graphic_novel/graphic_novel_types";
import { JOCKEYS } from "../core/state/jockey";
import { PREP_OPTIONS, prepGrantFor, type PrepChoice } from "../core/state/prep";
import { readPrepWallet, spendPrepWallet } from "../core/state/prep_wallet";
import { missionGradeOf } from "../core/combat/ice_scaling";
import { filterMissionsByUniverse } from "../core/missions_filter";
import { FAR_GRID_LOCKED_MESSAGE } from "../core/dungeon/far_grid_gate";
import { getNextDistrictIndex, SPRAWL_DISTRICTS } from "../renderer/sprawl_map";
import { finnIntroBeat } from "../core/state/event_beats";
import { hasHeardBeat, markBeatHeard } from "../core/state/story_flags";
import { handleSettingsInput, type SettingsInputHost } from "./settings_input";
import type { ColdOpen } from "../renderer/menu_cold_open";

/** A story card: a title, and the voice it carries (ADR-0317 3b). */
export interface BeatCard {
  readonly title: string;
  readonly beat: DialogueBeat;
}

/** What the pre-game ladder needs from the game controller. */
export interface PreGameInputHost extends SettingsInputHost {
  _message: string;
  selectedMenuIndex: number;
  selectedJockey: number;
  selectedMission: number;
  prepCursor: number;
  prepChoice: PrepChoice;
  prepWalletOutlay: number;
  farGridUnlockedCache: boolean;
  missions: ReadonlyArray<Mission>;
  /** ADR-0356 slice 4: a cold-open owns the menu until it is dismissed. */
  menuColdOpen: ColdOpen | null;
  dismissMenuColdOpen(): void;
  visibleMenu(): ReadonlyArray<MenuEntry>;
  selectMenuOption(option: MenuOption | undefined): void;
  initGraphicNovel(mode: PlayMode): void;
  launchSelected(): void;
  showBeat(card: BeatCard): void;
  /** ADR-0368: Sprawl Map hub state */
  sprawlMapSelectedDistrict: number;
}

/** Route one key while no run is live. */
export function handlePreGameInput(host: PreGameInputHost, action: GameAction): void {
  // ADR-0356 slice 4: a cold-open owns the menu screen. ENTER or ESC dismisses
  // it; every other key is swallowed so the beat cannot be skipped by accident
  // and the palette never receives a key meant for the scene.
  if (host.screen === "menu" && host.menuColdOpen !== null) {
    if (action.type === "confirm" || action.type === "jack_out") host.dismissMenuColdOpen();
    return;
  }
  // Digit keys 1-9 → menu selection on menu screen (otherwise → combat program select).
  if (action.type === "select_program" && host.screen === "menu") {
    const options = host.visibleMenu();
    const idx = action.handIndex - 1;
    if (idx >= 0 && idx < options.length) {
      host.selectedMenuIndex = idx;
      const opt = options[idx];
      host.selectMenuOption(opt ? opt.key : undefined);
    }
    return;
  }
  if (host.screen === "between_contract") {
    // ADR-0364 step 5: the between-contract screen is one key to the title.
    if (action.type === "confirm" || action.type === "jack_out") {
      host.screen = "menu";
      host.draw();
    }
    return;
  }
  if (host.screen === "defeat_debrief") {
    // C2 (2026-12-11): the debrief routes to the EXISTING screens. ESC / confirm
    // leave to the title (ADR-0263: the defeat screen must be escapable).
    const go = (screen: ScreenKind): void => {
      host.screen = screen;
      host.draw();
    };
    if (action.type === "select_program") {
      if (action.handIndex === 1) go("crafting");
      else if (action.handIndex === 2) go("equipment");
      else if (action.handIndex === 3) go("menu");
    } else if (
      action.type === "confirm" ||
      action.type === "jack_out" ||
      action.type === "cancel"
    ) {
      go("menu");
    }
    return;
  }
  if (host.screen === "menu") {
    const options = host.visibleMenu();
    const count = Math.max(1, options.length);
    if (action.type === "move_south") {
      host.selectedMenuIndex = (host.selectedMenuIndex + 1) % count;
      host.draw();
    } else if (action.type === "move_north") {
      host.selectedMenuIndex = (host.selectedMenuIndex - 1 + count) % count;
      host.draw();
    } else if (action.type === "confirm") {
      const opt = options[host.selectedMenuIndex];
      host.selectMenuOption(opt ? opt.key : undefined);
    } else if (action.type === "jack_out") {
      // No-op: already at top-level menu
      host.draw();
    }
    return;
  }
  if (host.screen === "jockey_select") {
    // ADR-0367: the layered view's roster is a horizontal strip, so ←→ walk it
    // as well as ↑↓. Both directions wrap; the roster has no ends.
    if (action.type === "move_south" || action.type === "move_east") {
      host.selectedJockey = (host.selectedJockey + 1) % JOCKEYS.length;
      host.draw();
    } else if (action.type === "move_north" || action.type === "move_west") {
      host.selectedJockey = (host.selectedJockey - 1 + JOCKEYS.length) % JOCKEYS.length;
      host.draw();
    } else if (action.type === "confirm") {
      // ADR-0317: the prologue opens the run — this jockey's story plays,
      // then the mission list. ESC skips the story, not the run.
      host.screen = "graphic_novel";
      host.selectedMission = 0;
      const jockeyId = JOCKEYS[host.selectedJockey]?.id;
      host.initGraphicNovel(jockeyId === "veteran" || jockeyId === "heretic" ? jockeyId : "novice");
    } else if (action.type === "jack_out") {
      host.screen = "menu";
      host.draw();
    }
    return;
  }
  if (host.screen === "briefing") {
    // ADR-0317: ENTER continues to the advance; ESC goes back to the list.
    host.screen = action.type === "jack_out" ? "mission_select" : "prep";
    host.draw();
    return;
  }
  if (host.screen === "prep") {
    // ADR-0283 C: spend the fixer's advance. Two rows, so the screen needs no
    // new key -- ↑↓ picks, ENTER jacks in with the pick, ESC goes back.
    const count = PREP_OPTIONS.length;
    if (action.type === "move_south" || action.type === "move_east") {
      host.prepCursor = (host.prepCursor + 1) % count;
      host.draw();
    } else if (action.type === "move_north" || action.type === "move_west") {
      host.prepCursor = (host.prepCursor - 1 + count) % count;
      host.draw();
    } else if (action.type === "confirm") {
      const picked = PREP_OPTIONS[host.prepCursor];
      host.prepChoice = picked?.id ?? "stim";
      // Spend the stockpile's share, then launch.
      const mission = host.missions[host.selectedMission];
      if (mission) {
        const grant = prepGrantFor(
          missionGradeOf(mission),
          host.prepChoice,
          readPrepWallet(browserStorage()),
        );
        host.prepWalletOutlay = grant.fromWallet;
        spendPrepWallet(browserStorage(), grant.fromWallet);
      }
      host.launchSelected();
    } else if (action.type === "jack_out") {
      host.screen = "mission_select";
      host.draw();
    }
    return;
  }
  if (host.screen === "mission_select") {
    // ADR-0213 isolation: the Sprawl board lists sprawl-universe missions
    // only; far-grid missions live behind the gated hub.
    const sprawlMissions = filterMissionsByUniverse(host.missions, "sprawl");
    if (action.type === "move_south") {
      host.selectedMission = (host.selectedMission + 1) % sprawlMissions.length;
      host.draw();
    } else if (action.type === "move_north") {
      host.selectedMission =
        (host.selectedMission - 1 + sprawlMissions.length) % sprawlMissions.length;
      host.draw();
    } else if (action.type === "confirm") {
      const picked = sprawlMissions[host.selectedMission];
      const fullIndex = picked ? host.missions.indexOf(picked) : -1;
      if (fullIndex >= 0) {
        host.selectedMission = fullIndex;
        host.prepCursor = 0;
        // ADR-0317: the fixer briefs you on the job before you choose the
        // advance. ENTER there continues to prep; ESC comes back here.
        // ADR-0317 3b: the first time, he also introduces himself — the
        // screen is his office, and the game never opened it.
        const storage = browserStorage();
        if (!hasHeardBeat(storage, "met_the_finn")) {
          const intro = finnIntroBeat(host.settingsState?.language ?? "en");
          if (intro !== null) {
            host.showBeat({ title: "THE FINN", beat: intro });
            markBeatHeard(storage, "met_the_finn");
          }
        }
        host.screen = "briefing";
        host.draw();
      }
    } else if (action.type === "jack_out") {
      host.screen = "menu";
      host.draw();
    }
    return;
  }
  if (host.screen === "far_grid_hub") {
    // ADR-0213 Phase 2: defense in depth — if the unlock flag is missing,
    // bounce back to the main menu rather than running the hub.
    if (!host.farGridUnlockedCache) {
      host.screen = "menu";
      host._message = FAR_GRID_LOCKED_MESSAGE;
      host.draw();
      return;
    }
    const farGridMissions = filterMissionsByUniverse(host.missions, "far-grid");
    if (farGridMissions.length === 0) {
      if (action.type === "jack_out") {
        host.screen = "menu";
        host.draw();
      }
      return;
    }
    if (action.type === "move_south") {
      host.selectedMission = (host.selectedMission + 1) % farGridMissions.length;
      host.draw();
    } else if (action.type === "move_north") {
      host.selectedMission =
        (host.selectedMission - 1 + farGridMissions.length) % farGridMissions.length;
      host.draw();
    } else if (action.type === "confirm") {
      const picked = farGridMissions[host.selectedMission];
      const fullIndex = picked ? host.missions.indexOf(picked) : -1;
      if (fullIndex >= 0) {
        host.selectedMission = fullIndex;
        host.prepCursor = 0;
        host.screen = "prep";
        host.draw();
      }
    } else if (action.type === "jack_out") {
      host.screen = "menu";
      host.draw();
    }
    return;
  }
  if (host.screen === "settings") {
    handleSettingsInput(host, action);
    return;
  }
  if (host.screen === "sprawl_map") {
    // ADR-0368: Sprawl Map hub — navigate districts with cursor keys
    if (
      action.type === "move_north" ||
      action.type === "move_south" ||
      action.type === "move_east" ||
      action.type === "move_west"
    ) {
      let direction: "north" | "south" | "east" | "west";
      if (action.type === "move_north") direction = "north";
      else if (action.type === "move_south") direction = "south";
      else if (action.type === "move_east") direction = "east";
      else direction = "west";

      host.sprawlMapSelectedDistrict = getNextDistrictIndex(
        host.sprawlMapSelectedDistrict,
        direction,
        SPRAWL_DISTRICTS,
      );
      host.draw();
    } else if (action.type === "confirm") {
      // Enter selected district — for now go to mission select filtered by district
      // TODO: Implement district-specific mission list
      const district = SPRAWL_DISTRICTS[host.sprawlMapSelectedDistrict];
      if (district && district.unlocked) {
        host.screen = "mission_select";
        host.selectedMission = 0;
        host.draw();
      }
    } else if (action.type === "jack_out") {
      host.screen = "menu";
      host.draw();
    }
    return;
  }
}

import { browserStorage } from "./storage";
