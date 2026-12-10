/** Adaptive heuristic brain (ADR-0371, 방식 A) — no LLM.
 *
 * The brain picks one key per step from the projection it is handed. Three
 * things shape the choice, in order:
 *
 *   1. **A plausible-player policy** (the intent `scripts/play_policy.ts` plays
 *      headlessly, expressed here as keys): advance screens, head for the
 *      nearest encounter on the board, fire the strongest affordable program,
 *      take the first reward. This is the default.
 *   2. **An input→effect table** learned live: for each `(screen|phase)`
 *      context, how often each key actually moved the structural state. It
 *      ranks what "explore" tries and flags keys that never do anything.
 *   3. **Curiosity on unseen contexts**: an untried key wins when the policy has
 *      no opinion for a `(screen, phase)` it has not seen, so a novel screen is
 *      probed instead of Enters being sprayed at it.
 *
 * When the last `STALL_THRESHOLD` steps changed nothing the brain stops trusting
 * the policy and explores — a frozen fight or a dead key is escaped, not endured.
 */
import {
  contextKey,
  type DungeonProjection,
  type MissionSelectProjection,
  type Observation,
  type StateProjection,
} from "./projection";
import type { DecisionSource } from "./log";
import { worthRepairing } from "../play_policy";
import { LOOT_REPAIR_SLOT } from "../../src/core/state/loot_choice";

/** Every key the game's `KEYBOARD_MAPPING` accepts that the gamer may press. */
export const GAMER_KEYS = [
  "Enter",
  "Escape",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
] as const;
export type GamerKey = (typeof GAMER_KEYS)[number];

/** Consecutive no-change steps before the brain abandons the policy. */
export const STALL_THRESHOLD = 12;

/** How the loot stop is spent (ADR-0377). `card` = the old behaviour (always
 *  take the offered card); `value` = reuse `play_policy.worthRepairing` and spend
 *  the stop on HP when a repair is worth more than the card (the default). */
export type GamerLootPolicy = "card" | "value";

/** The crawl is an optional dive (ADR-0359): descend this many levels for the
 *  per-floor yield (ADR-0358/0360), then leave and get on with the mission. */
export const CRAWL_DEPTH_TARGET = 2;
/** Do not linger in the crawl past this many turns. */
export const CRAWL_TURN_BUDGET = 90;

/** The four movement keys, in the order the gamer tries them. */
const MOVE_KEYS: ReadonlyArray<{ key: GamerKey; dx: number; dy: number }> = [
  { key: "ArrowUp", dx: 0, dy: -1 },
  { key: "ArrowDown", dx: 0, dy: 1 },
  { key: "ArrowLeft", dx: -1, dy: 0 },
  { key: "ArrowRight", dx: 1, dy: 0 },
];

function walkableAt(d: DungeonProjection, x: number, y: number): boolean {
  const row = d.walkable[y];
  return row !== undefined && row[x] === ".";
}

/** The key for the first step of a shortest path from the player to `to`, or
 *  null when no path exists. Pure BFS over the projected walkable grid. */
export function stepToward(d: DungeonProjection, to: { x: number; y: number }): GamerKey | null {
  const { x: sx, y: sy } = d.pos;
  if (sx === to.x && sy === to.y) return null;
  const start = `${sx},${sy}`;
  const goal = `${to.x},${to.y}`;
  const prev = new Map<string, string>();
  const seen = new Set<string>([start]);
  const queue: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
  while (queue.length > 0) {
    const at = queue.shift() as { x: number; y: number };
    for (const dir of MOVE_KEYS) {
      const nx = at.x + dir.dx;
      const ny = at.y + dir.dy;
      const k = `${nx},${ny}`;
      if (seen.has(k) || !walkableAt(d, nx, ny)) continue;
      seen.add(k);
      prev.set(k, `${at.x},${at.y}`);
      if (k === goal) {
        let cur = k;
        while (prev.get(cur) !== start) {
          const p = prev.get(cur);
          if (p === undefined) return null;
          cur = p;
        }
        const [fx, fy] = cur.split(",").map(Number) as [number, number];
        const hit = MOVE_KEYS.find((m) => m.dx === fx - sx && m.dy === fy - sy);
        return hit?.key ?? null;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** One step in the crawl: walk to the down-stairs (stepping on them descends),
 *  or leave with ESC once the dive has paid enough or the body is low. */
export function dungeonKey(d: DungeonProjection | null, noCrawl = false): GamerKey {
  if (d === null) return "Enter";
  // P1 transfer check (2026-12-10): dive the vault (the node still resolves)
  // but leave the crawl at once, removing its turns/HP without changing which
  // nodes the run visits. The clean isolation of the crawl's cost.
  if (noCrawl) return "Escape";
  if (d.over) return "Escape";
  if (
    d.level >= CRAWL_DEPTH_TARGET ||
    d.hp <= d.maxHp * 0.5 ||
    d.turn >= CRAWL_TURN_BUDGET
  ) {
    return "Escape";
  }
  const stairs = d.stairsDown;
  if (stairs === null) return "Escape";
  return stepToward(d, stairs) ?? "Escape";
}

export interface EffectRow {
  tried: number;
  changed: number;
}

/** The learned table, persisted between sessions so a later run starts smarter. */
export interface PolicyState {
  version: 1;
  effects: Record<string, Record<string, EffectRow>>;
}

export interface Decision {
  keys: readonly GamerKey[];
  reason: string;
  /** Where the decision came from (ADR-0376 adds "llm"). */
  source: DecisionSource;
}

/** The node to head for: the nearest unresolved encounter, else the boss. */
export function nearestEncounter(st: StateProjection): number {
  const nodes = st.nodes;
  if (nodes.length === 0) return st.cur;
  const done = new Set([...st.visited, ...st.cleared, ...st.bypassed]);
  const isTarget = (i: number): boolean => {
    const n = nodes[i];
    return n !== undefined && n.ice > 0 && !done.has(i);
  };
  return bfsTarget(st, isTarget) ?? (nodes.findIndex((n) => n.boss) >= 0 ? nodes.findIndex((n) => n.boss) : st.cur);
}

/** The nearest unvisited, undived Data Vault (ADR-0359) — the in-run dungeon
 *  door, or null. The scenario is "reach the first dungeon", so the brain walks
 *  here. A vault already dived this run is spent and is skipped. */
export function nearestVault(st: StateProjection): number | null {
  const nodes = st.nodes;
  const done = new Set([...st.visited, ...st.cleared, ...st.bypassed, ...st.divedVaults]);
  return bfsTarget(st, (i) => {
    const n = nodes[i];
    return n !== undefined && n.vault && !done.has(i);
  });
}

function bfsTarget(st: StateProjection, isTarget: (i: number) => boolean): number | null {
  if (isTarget(st.cur)) return st.cur;
  const nodes = st.nodes;
  const seen = new Set<number>([st.cur]);
  const queue: number[] = [st.cur];
  while (queue.length > 0) {
    const at = queue.shift() as number;
    for (const nx of nodes[at]?.adj ?? []) {
      if (seen.has(nx)) continue;
      seen.add(nx);
      if (isTarget(nx)) return nx;
      queue.push(nx);
    }
  }
  return null;
}

/** The first step on a shortest path from `from` to `to`, or null. */
export function firstHop(st: StateProjection, from: number, to: number): number | null {
  const nodes = st.nodes;
  if (from === to) return null;
  const prev = new Map<number, number>();
  const seen = new Set<number>([from]);
  const queue: number[] = [from];
  while (queue.length > 0) {
    const at = queue.shift() as number;
    for (const nx of nodes[at]?.adj ?? []) {
      if (seen.has(nx)) continue;
      seen.add(nx);
      prev.set(nx, at);
      if (nx === to) {
        let step = to;
        while ((prev.get(step) ?? from) !== from) step = prev.get(step) as number;
        return step;
      }
      queue.push(nx);
    }
  }
  return null;
}

/** The row a plausible player launches: the lowest grade on offer (ties go to
 *  the first), so the opening deck fights something it can beat. Row 0 is the
 *  hardest mission in the catalog (a T5), which a novice deck loses to. */
export function lowestGradeIndex(grades: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < grades.length; i += 1) {
    if ((grades[i] ?? 0) < (grades[best] ?? 0)) best = i;
  }
  return best;
}

/** The row to launch for a target grade: the row whose grade is closest (ties
 *  go to the first). Without a target this is the lowest grade (the default
 *  plausible-player behaviour). ADR-0374 uses a target to hold the difficulty
 *  steady so the matrix can compare grades. */
export function pickGradeIndex(grades: readonly number[], target?: number): number {
  if (target === undefined) return lowestGradeIndex(grades);
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < grades.length; i += 1) {
    const d = Math.abs((grades[i] ?? 0) - target);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** One step toward the mission row for the target grade (ADR-0374). */
export function missionSelectKey(
  ms: MissionSelectProjection,
  target?: number,
): GamerKey {
  const idx = pickGradeIndex(ms.grades, target);
  if (ms.selected === idx) return "Enter";
  return idx > ms.selected ? "ArrowDown" : "ArrowUp";
}

/** The strongest affordable hand slot (1-based), or null. COST cap mirrors the
 *  real limit (`COST_LIMIT` in `play_policy.ts`). */function strongestSlot(st: StateProjection): string | null {
  const affordable = st.deck
    .map((p, i) => ({ p, slot: i + 1 }))
    .filter(({ p }) => st.alarm + p.cost <= 100)
    .sort((a, b) => b.p.tier - a.p.tier || a.p.cost - b.p.cost);
  const best = affordable[0];
  return best && best.slot <= 9 ? String(best.slot) : null;
}

/** One step on the loot screen. The game itself says "press ENTER" whenever
 *  proceeding is the only move left (a card was taken, the offer is empty, or
 *  one was already taken). `rowButtons` is the number of on-screen touch targets
 *  in the reward row: 0 means a touch player has nothing to tap, so confirm —
 *  the keyboard digit would set the "press ENTER" message, but the touch row
 *  simply has no button and no key would ever arrive (ADR-0373 correction).
 *
 *  ADR-0377: under `value`, when HP is low enough that a repair beats the card
 *  (`play_policy.worthRepairing`, ADR-0305) the stop is spent on the repair slot
 *  instead of the first card.
 *
 *  `touch` matters: the reward row is a touch-overlay element, so on a keyboard
 *  run it does not exist and `rowButtons` is 0 even when an offer is present —
 *  the keyboard digits still work, so only a touch run needs a button to press. */
export function lootKey(
  st: StateProjection,
  rowButtons: number,
  lootPolicy: GamerLootPolicy = "value",
  touch = false,
): GamerKey {
  if (st.taken !== null || /press ENTER/i.test(st.msg)) return "Enter";
  // ADR-0311/ADR-0377: while the free UNIQUE pick is open the loot slots are the
  // uniques — the repair slot is not valid there, and pressing it does nothing
  // (measured: 11 repeats, a stall). Take the first unique; the card/repair
  // offer follows once the pick is resolved.
  if (!st.uniqueDone) return "1";
  if (touch && rowButtons === 0) return "Enter";
  if (lootPolicy === "value" && worthRepairing(st.hp, st.maxHp, st.grade)) {
    const slot = String(LOOT_REPAIR_SLOT);
    if (/^[1-9]$/.test(slot)) return slot as GamerKey;
  }
  return "1";
}

/** The screen/phase context the policy and the legal-action set both key on.
 *
 * One classifier, two views (2026-12-10, ADR-0376 follow-up): `policyKey` picks
 * the plausible key; `legalKeys` lists every key the screen actually accepts.
 * Because both read this one classification, the "valid actions" handed to the
 * LLM cannot drift from the policy that the heuristic plays. */
export type ActionContext =
  | "card"
  | "graphic_novel"
  | "settings"
  | "menu"
  | "mission_select"
  | "briefing"
  | "prep"
  | "between"
  | "dungeon"
  | "loot"
  | "board"
  | "combat"
  | "ending"
  | "unknown";

/** Which context the current observation is in. The order and the fall-through
 *  match the original policy exactly (a card first; with no run state the screen
 *  decides; with run state the screen it launched from is stale, so the run
 *  phase decides). */
export function actionContext(obs: Observation): ActionContext {
  if (obs.ui.beat || obs.ui.runIntro || obs.ui.coldOpen !== null) return "card";
  const st = obs.state;
  if (st === null) {
    switch (obs.screen) {
      case "mission_select":
        return "mission_select";
      case "menu":
      case "jockey_select":
      case "tutorial":
      case "between_contract":
        return "menu";
      case "briefing":
        return "briefing";
      case "prep":
        return "prep";
      case "graphic_novel":
        return "graphic_novel";
      case "settings":
        return "settings";
      default:
        return "unknown";
    }
  }
  if (obs.screen === "dungeon") return "dungeon";
  if (obs.screen === "contract_prep" || obs.screen === "mission_intermission") return "between";
  if (st.runPhase === "ending" || st.runPhase === "dead") return "ending";
  if (st.runPhase === "loot") return "loot";
  if (st.runPhase === "matrix") return "board";
  if (st.phase === "combat") return "combat";
  return "unknown";
}

/** Keys each context actually accepts, grounded in the game's input handlers
 *  (`src/app/pre_game_input.ts`, `src/app/game_input.ts`). This is the
 *  acceptance view of `actionContext`; the policy's chosen key is a member
 *  (a unit test locks that invariant). */
const LEGAL_KEYS: Record<ActionContext, readonly GamerKey[]> = {
  card: ["Enter"],
  graphic_novel: ["Escape", "ArrowRight"],
  settings: ["ArrowUp", "ArrowDown", "Enter", "Escape"],
  menu: ["ArrowUp", "ArrowDown", "Enter", "Escape"],
  mission_select: ["ArrowUp", "ArrowDown", "Enter", "Escape"],
  briefing: ["Enter", "Escape"],
  prep: ["ArrowUp", "ArrowDown", "Enter", "Escape"],
  between: ["ArrowUp", "ArrowDown", "Enter", "Escape"],
  dungeon: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Escape"],
  loot: ["1", "2", "3", "4", "5", "6", "Enter"],
  board: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "1", "2", "3", "4", "5", "6"],
  combat: ["1", "2", "3", "4", "5", "6", "Enter", "Escape"],
  ending: ["Enter", "Escape"],
  unknown: GAMER_KEYS,
};

/** The keys the current screen accepts (projection-derived, same basis as the
 *  policy). The LLM prompt lists these and the reply is rejected unless it is
 *  one of them. Computed here, not in `project()`, because that function is
 *  serialized into the page and may not call module-level helpers. */
export function legalKeys(obs: Observation): readonly GamerKey[] {
  return LEGAL_KEYS[actionContext(obs)];
}

/** The plausible-player key for this context, or null when the policy has no
 *  opinion (the caller then tries curiosity). */
export function policyKey(
  obs: Observation,
  targetGrade?: number,
  lootPolicy: GamerLootPolicy = "value",
  touch = false,
  /** Disable the Data Vault dive (P1 transfer check, 2026-12-10): the board
   *  targets the nearest encounter only, so a run matches the headless reducer
   *  (which has no crawl). Default false — the shipped policy is unchanged. */
  noDive = false,
  /** Dive vaults but leave the crawl at once (P1 transfer check): removes the
   *  crawl's turns/HP without changing which nodes the run visits. Default
   *  false — the shipped policy is unchanged. */
  noCrawl = false,
): GamerKey | null {
  const st = obs.state;
  switch (actionContext(obs)) {
    case "card":
      // A card that owns the screen (a beat, the run intro, the cold-open) is
      // dismissed with any key; Enter is the neutral choice.
      return "Enter";
    case "graphic_novel":
    case "settings":
      return "Escape";
    case "menu":
    case "briefing":
    case "prep":
    case "between":
      return "Enter";
    case "mission_select":
      // Pick a beatable mission rather than row 0 (the catalog's hardest), or
      // the row the caller fixed the difficulty to (ADR-0374).
      return obs.missionSelect ? missionSelectKey(obs.missionSelect, targetGrade) : "Enter";
    case "dungeon":
      // The crawl has a projection: walk its stairs, then leave (stage 2a).
      return dungeonKey(obs.dungeon, noCrawl);
    case "ending":
      return "Enter";
    case "loot":
      return st ? lootKey(st, obs.ui.lootRowButtons, lootPolicy, touch) : "Enter";
    case "board": {
      if (st === null) return "Enter";
      if (st.decision) return st.verb === "BREACH" ? "Enter" : "ArrowDown";
      if (st.phase === "combat") return (strongestSlot(st) as GamerKey | null) ?? "Enter";
      // Standing on an UNdived Data Vault: confirm to dive it (ADR-0359). A vault
      // already dived is spent — Enter is a no-op, so navigate it like any node.
      const here = st.nodes[st.cur];
      if (here?.vault && !st.divedVaults.includes(st.cur) && !noDive) return "Enter";
      const target = (noDive ? null : nearestVault(st)) ?? nearestEncounter(st);
      if (target === st.cur) return "Enter";
      const hop = firstHop(st, st.cur, target);
      if (hop === null) return "Enter";
      return st.sel !== hop ? "ArrowDown" : "Enter";
    }
    case "combat":
      return st ? ((strongestSlot(st) as GamerKey | null) ?? "Enter") : "Enter";
    default:
      // An unknown screen with no run has no opinion (curiosity probes it); an
      // unknown phase inside a run still has the neutral confirm.
      return st === null ? null : "Enter";
  }
}

/** Input→effect table, learned live and persisted. */
/** A brain the runner can drive (ADR-0376). `choose` may be async — an LLM
 *  brain awaits a network call; the heuristic one returns synchronously. */
export interface PlayBrain {
  choose(obs: Observation, stallStreak: number): Decision | Promise<Decision>;
  record(before: Observation, keys: readonly string[], didChange: boolean): void;
}

export class Brain implements PlayBrain {
  private effects: Record<string, Record<string, EffectRow>>;
  /** The grade the mission pick is held to (ADR-0374), or undefined for lowest. */
  private readonly targetGrade: number | undefined;
  /** How the loot stop is spent (ADR-0377). */
  private readonly lootPolicy: GamerLootPolicy;
  /** True when the runner drives the on-screen touch controls (ADR-0377). */
  private readonly touch: boolean;
  /** True when the Data Vault dive is disabled (P1 transfer check). */
  private readonly noDive: boolean;
  /** True when the crawl is left at once (P1 transfer check). */
  private readonly noCrawl: boolean;

  constructor(
    state?: PolicyState,
    options: {
      targetGrade?: number;
      lootPolicy?: GamerLootPolicy;
      touch?: boolean;
      noDive?: boolean;
      noCrawl?: boolean;
    } = {},
  ) {
    this.effects = state?.effects ?? {};
    this.targetGrade = options.targetGrade;
    this.lootPolicy = options.lootPolicy ?? "value";
    this.touch = options.touch ?? false;
    this.noDive = options.noDive ?? false;
    this.noCrawl = options.noCrawl ?? false;
  }

  choose(obs: Observation, stallStreak: number): Decision {
    const ctx = contextKey(obs);
    if (stallStreak >= STALL_THRESHOLD) {
      return {
        keys: [this.exploreKey(ctx)],
        reason: `stalled ${stallStreak} steps — exploring ${ctx}`,
        source: "explore",
      };
    }
    const policy = policyKey(
      obs,
      this.targetGrade,
      this.lootPolicy,
      this.touch,
      this.noDive,
      this.noCrawl,
    );
    if (policy !== null) {
      return { keys: [policy], reason: `policy ${ctx} → ${policy}`, source: "policy" };
    }
    const novel = this.noveltyKey(ctx);
    if (novel !== null) {
      return { keys: [novel], reason: `unseen ${ctx} → probe ${novel}`, source: "novelty" };
    }
    return { keys: ["Enter"], reason: `no opinion on ${ctx} — Enter`, source: "policy" };
  }

  /** Record what the key(s) actually did in the context they were pressed in. */
  record(before: Observation, keys: readonly string[], didChange: boolean): void {
    const ctx = contextKey(before);
    const row = (this.effects[ctx] ??= {});
    for (const key of keys) {
      const e = (row[key] ??= { tried: 0, changed: 0 });
      e.tried += 1;
      if (didChange) e.changed += 1;
    }
  }

  /** Least-tried key: deterministic coverage when the policy gives up. */
  private exploreKey(ctx: string): GamerKey {
    const row = this.effects[ctx] ?? {};
    let best: GamerKey = "Enter";
    let bestTried = Number.POSITIVE_INFINITY;
    for (const key of GAMER_KEYS) {
      const tried = row[key]?.tried ?? 0;
      if (tried < bestTried) {
        bestTried = tried;
        best = key;
      }
    }
    return best;
  }

  /** A key never tried in this context, most promising first, or null. */
  private noveltyKey(ctx: string): GamerKey | null {
    const row = this.effects[ctx] ?? {};
    for (const key of GAMER_KEYS) {
      if ((row[key]?.tried ?? 0) === 0) return key;
    }
    return null;
  }

  toState(): PolicyState {
    return { version: 1, effects: this.effects };
  }
}
