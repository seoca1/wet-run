/** Semantic projection of the live game, generalized from the soak's `snap()`.
 *
 * `e2e/soak_playthrough.spec.ts` reads `window.wetrun.state` inside the page and
 * keeps only the fields that mean "something happened" — render-only fields
 * (VFX, animation clocks, the grid) are dropped so a redraw is not mistaken for
 * progress. The gamer must log the same thing, and `brain`/`analyze` need the
 * shape in Node, so the projection lives here as a plain function that can be
 * handed to `page.evaluate` unchanged.
 *
 * `projectObservation` is serialized into the browser: it must stay
 * self-contained (no imports, no outer constants). That is why the deck/tier
 * mapping is inline rather than reusing a core helper.
 *
 * ADR-0371.
 */

export interface ViewportSpec {
  readonly name: "desktop" | "portrait-touch";
  readonly width: number;
  readonly height: number;
}

export interface DeckEntry {
  readonly id: string;
  readonly cost: number;
  readonly tier: number;
}

export interface NodeProjection {
  readonly adj: readonly number[];
  readonly ice: number;
  readonly boss: boolean;
  /** ADR-0359: a Data Vault node — the in-run dungeon door. */
  readonly vault: boolean;
}

export interface StateProjection {
  readonly runPhase: string;
  readonly phase: string;
  readonly cur: number;
  readonly sel: number | null;
  readonly hp: number;
  readonly maxHp: number;
  readonly alarm: number;
  readonly credits: number;
  readonly turn: number;
  readonly deck: readonly DeckEntry[];
  readonly ice: readonly number[];
  readonly nodes: readonly NodeProjection[];
  readonly visited: readonly number[];
  readonly cleared: readonly number[];
  readonly bypassed: readonly number[];
  /** ADR-0359: Data Vaults already dived this run. A spent vault is an ordinary
   *  node — confirming on it does nothing, so the brain must not keep Entering. */
  readonly divedVaults: readonly number[];
  /** The status line, with the idle alarm's self-rewriting TRACE normalized. */
  readonly msg: string;
  readonly taken: string | null;
  readonly verb: string | null;
  readonly decision: boolean;
  readonly grade: number;
  readonly missionId: string;
  readonly ending: string | null;
}

export interface UiProjection {
  /** A story beat card owns the screen until a key (ADR-0317 3b). */
  readonly beat: boolean;
  /** The run's opening beat owns the screen until a key (ADR-0272). */
  readonly runIntro: boolean;
  /** The menu cold-open owning the title, or null (ADR-0356). */
  readonly coldOpen: string | null;
}

export interface Observation {
  readonly screen: string;
  readonly state: StateProjection | null;
  readonly ui: UiProjection;
}

/** Runs inside the page. Must not reference anything outside its own body. */
export function projectObservation(): Observation {
  const w = window as unknown as {
    wetrun?: {
      state: Record<string, unknown> | null;
      getScreen?: () => string;
      getBeatCard?: () => unknown;
      getMenuColdOpenId?: () => string | null;
      /** Private on the controller, read (never written) for observation only. */
      runIntroArc?: unknown;
    };
  };
  const game = w.wetrun;
  const screen = game?.getScreen?.() ?? "unknown";
  const ui: UiProjection = {
    beat: (game?.getBeatCard?.() ?? null) !== null,
    runIntro: game?.runIntroArc != null,
    coldOpen: game?.getMenuColdOpenId?.() ?? null,
  };
  const s = game?.state;
  if (!s) return { screen, state: null, ui };
  const st = s as {
    runPhase: string;
    phase: string;
    currentNodeIndex: number;
    selectedMatrixNodeIndex?: number | null;
    player: { hp: number; maxHp?: number; alarm: number; credits?: number };
    turnCount: number;
    deck: { id: string; cost?: number; tier?: number }[];
    iceRoster: { hp: number }[];
    matrix?: {
      nodes: { adjacent: number[]; iceIds?: string[]; isBoss?: boolean; isCrawlVault?: boolean }[];
    };
    message: string;
    cardRewardTaken?: string | null;
    encounterDecision?: { selectedVerb: string | null } | null;
    visitedNodes?: number[];
    clearedEncounterNodes?: number[];
    bypassedEncounterNodes?: number[];
    divedVaults?: number[];
    mission?: { id?: string; grade_max?: number; grade?: number };
    endingChoice?: string | null;
  };
  return {
    screen,
    ui,
    state: {
      runPhase: st.runPhase,
      phase: st.phase,
      cur: st.currentNodeIndex,
      sel: st.selectedMatrixNodeIndex ?? null,
      hp: st.player.hp,
      maxHp: st.player.maxHp ?? st.player.hp,
      alarm: st.player.alarm,
      credits: st.player.credits ?? 0,
      turn: st.turnCount,
      deck: st.deck.map((p) => ({
        id: p.id,
        cost: p.cost ?? 0,
        tier: p.tier ?? 1,
      })),
      ice: st.iceRoster.map((i) => i.hp),
      nodes: (st.matrix?.nodes ?? []).map((n) => ({
        adj: n.adjacent,
        ice: n.iceIds?.length ?? 0,
        boss: n.isBoss === true,
        vault: n.isCrawlVault === true,
      })),
      visited: st.visitedNodes ?? [],
      cleared: st.clearedEncounterNodes ?? [],
      bypassed: st.bypassedEncounterNodes ?? [],
      divedVaults: st.divedVaults ?? [],
      // The idle alarm rewrites this line on a wall clock with no key pressed.
      msg: /^TRACE \d+\/\d+$/.test(st.message) ? "(trace)" : st.message,
      taken: st.cardRewardTaken ?? null,
      verb: st.encounterDecision?.selectedVerb ?? null,
      decision: st.encounterDecision != null,
      grade: st.mission?.grade_max ?? st.mission?.grade ?? 0,
      missionId: st.mission?.id ?? "?",
      ending: st.endingChoice ?? null,
    },
  };
}

/** The screen+phase bucket an input was tried in.
 *
 * `screen` alone is not enough inside a run: the run keeps the screen it
 * launched from (`prep`, or `dungeon`) while `runPhase` moves matrix → combat →
 * loot. Logging only `screen` would collapse every in-run context into one and
 * make the dead-key table meaningless. Pre-run screens carry no run state, so
 * they fall back to the screen name.
 */
export function contextKey(obs: Observation): string {
  return obs.state === null
    ? obs.screen
    : `${obs.screen}|${obs.state.runPhase}/${obs.state.phase}`;
}

/** A compact label for reports: `prep|matrix/matrix`. */
export function contextLabel(obs: Observation): string {
  return contextKey(obs);
}

/** Screens this build can show. Used only to flag an unexpected surface in the
 * log; it is not an input routing table. Kept in sync with `ScreenKind` by
 * hand (that type has no runtime list). */
export const KNOWN_SCREENS: ReadonlySet<string> = new Set([
  "menu",
  "mission_select",
  "jockey_select",
  "prep",
  "briefing",
  "contract_prep",
  "travel",
  "bypass_security",
  "graphic_novel",
  "saved_progress",
  "settings",
  "credits",
  "help",
  "hall_of_dead",
  "death_summary",
  "hall_of_dead_list",
  "endings",
  "stats",
  "tutorial",
  "crafting",
  "equipment",
  "between_contract",
  "mission_intermission",
  "pause",
  "black_market",
  "ghost_encounter",
  "death_restart",
  "failed",
  "meet_npc",
  "extract_data",
  "dungeon",
  "far_grid_hub",
  "sprawl_map",
  "dungeon_debug",
]);
