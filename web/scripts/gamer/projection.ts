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
  /** ADR-0311: is the free unique pick still open? While it is, the loot screen's
   *  slots are the uniques and the repair/stop slots are NOT valid (ADR-0377). */
  readonly uniqueDone: boolean;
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
  /** On-screen touch targets in the loot reward row (`#wetrun-program-row`).
   *  0 means the offer is empty, so a touch player has nothing to tap and must
   *  confirm instead (ADR-0373 correction). */
  readonly lootRowButtons: number;
}

/** The in-run Data Vault crawl (ADR-0359, projected by ADR-0371 stage 2a).
 *
 * Read from `window.wetrun.dungeonCrawler` — the public read-only methods
 * (`getPlayerStats`/`getPlayerPosition`/`getStairsDown`/`isGameOver`) and its
 * read-only `state`. No getter was added: everything needed was already public.
 * With this, movement in the dungeon moves the semantic signature, so the
 * dead-key table stops reporting the crawl's keys as dead. */
export interface DungeonProjection {
  readonly pos: { readonly x: number; readonly y: number };
  readonly level: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly alarm: number;
  readonly turn: number;
  readonly over: boolean;
  /** The down-stairs — stepping onto them auto-advances a level — or null. */
  readonly stairsDown: { readonly x: number; readonly y: number } | null;
  /** Passable rows: "#" = wall, "." = walkable (floor, doors, stairs). */
  readonly walkable: readonly string[];
}

export interface Observation {
  readonly screen: string;
  readonly state: StateProjection | null;
  readonly ui: UiProjection;
  /** The crawl snapshot while `screen === "dungeon"`, else null. */
  readonly dungeon: DungeonProjection | null;
  /** The mission list while `screen === "mission_select"`, else null. A
   *  plausible player picks a beatable mission, not the first row. */
  readonly missionSelect: MissionSelectProjection | null;
}

export interface MissionSelectProjection {
  /** The row under the cursor. */
  readonly selected: number;
  /** Each row's grade, in display order (the sprawl universe). */
  readonly grades: readonly number[];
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
      /** The crawl, while one is live. Its read-only methods + state are public. */
      dungeonCrawler?: {
        getPlayerStats?: () => {
          hp: number;
          maxHp: number;
          alarm: number;
          level: number;
          turnCount: number;
        };
        getPlayerPosition?: () => { x: number; y: number };
        isGameOver?: () => boolean;
        state?: {
          tiles?: { type: string }[][];
          stairsDownX?: number | null;
          stairsDownY?: number | null;
        };
      } | null;
      /** Public fields the mission list is built from (no new getter needed). */
      missions?: Array<{ source_universe?: string; grade_max?: number; grade?: number }>;
      selectedMission?: number;
    };
  };
  const game = w.wetrun;
  const screen = game?.getScreen?.() ?? "unknown";
  const ui: UiProjection = {
    beat: (game?.getBeatCard?.() ?? null) !== null,
    runIntro: game?.runIntroArc != null,
    coldOpen: game?.getMenuColdOpenId?.() ?? null,
    // The touch reward row lives in the DOM; its button count is the number of
    // things a finger could tap right now. Read only — nothing is written.
    lootRowButtons:
      typeof document === "undefined"
        ? 0
        : document.querySelectorAll("#wetrun-program-row button").length,
  };
  // The crawl snapshot (inlined: this whole function is serialized into the
  // page, so it must not call module-level helpers).
  const crawler = game?.dungeonCrawler ?? null;
  let dungeon: DungeonProjection | null = null;
  if (screen === "dungeon" && crawler) {
    const stats = crawler.getPlayerStats?.();
    const pos = crawler.getPlayerPosition?.();
    const cs = crawler.state;
    const walkable = (cs?.tiles ?? []).map((row) =>
      row.map((t) => (t.type === "#" ? "#" : ".")).join(""),
    );
    const dx = cs?.stairsDownX;
    const dy = cs?.stairsDownY;
    dungeon = {
      pos: { x: pos?.x ?? 0, y: pos?.y ?? 0 },
      level: stats?.level ?? 0,
      hp: stats?.hp ?? 0,
      maxHp: stats?.maxHp ?? 0,
      alarm: stats?.alarm ?? 0,
      turn: stats?.turnCount ?? 0,
      over: crawler.isGameOver?.() ?? false,
      stairsDown: typeof dx === "number" && typeof dy === "number" ? { x: dx, y: dy } : null,
      walkable,
    };
  }
  const s = game?.state;
  // The mission list is `filterMissionsByUniverse(missions, "sprawl")` in raw
  // order; its grades let the brain pick a beatable row instead of row 0.
  let missionSelect: MissionSelectProjection | null = null;
  if (screen === "mission_select") {
    const grades = (game?.missions ?? [])
      .filter((m) => (m.source_universe ?? "sprawl") === "sprawl")
      .map((m) => m.grade_max ?? m.grade ?? 0);
    missionSelect = { selected: game?.selectedMission ?? 0, grades };
  }
  if (!s) return { screen, state: null, ui, dungeon, missionSelect };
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
    uniquePickDone?: boolean;
    mission?: { id?: string; grade_max?: number; grade?: number };
    endingChoice?: string | null;
  };
  return {
    screen,
    ui,
    dungeon,
    missionSelect,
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
      uniqueDone: st.uniquePickDone === true,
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
