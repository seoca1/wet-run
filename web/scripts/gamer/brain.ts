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
import { contextKey, type Observation, type StateProjection } from "./projection";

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
  source: "policy" | "novelty" | "explore" | "sweep";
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

/** The strongest affordable hand slot (1-based), or null. COST cap mirrors the
 *  real limit (`COST_LIMIT` in `play_policy.ts`). */
function strongestSlot(st: StateProjection): string | null {
  const affordable = st.deck
    .map((p, i) => ({ p, slot: i + 1 }))
    .filter(({ p }) => st.alarm + p.cost <= 100)
    .sort((a, b) => b.p.tier - a.p.tier || a.p.cost - b.p.cost);
  const best = affordable[0];
  return best && best.slot <= 9 ? String(best.slot) : null;
}

/** The plausible-player key for this context, or null when the policy has no
 *  opinion (the caller then tries curiosity). */
export function policyKey(obs: Observation): GamerKey | null {
  // A card that owns the screen (a beat, the run intro, the cold-open) is
  // dismissed with any key; Enter is the neutral choice.
  if (obs.ui.beat || obs.ui.runIntro || obs.ui.coldOpen !== null) return "Enter";
  const st = obs.state;
  if (st === null) {
    switch (obs.screen) {
      case "menu":
      case "jockey_select":
      case "briefing":
      case "prep":
      case "mission_select":
      case "tutorial":
      case "between_contract":
        return "Enter";
      case "graphic_novel":
        return "Escape";
      case "settings":
        return "Escape";
      default:
        return null;
    }
  }
  // The crawler's own state is not projected (stage 1: the run state is frozen
  // behind the dive), so the dungeon is explored blind — the stall escape sweeps
  // the movement keys. Returning null hands it to novelty/explore.
  if (obs.screen === "dungeon") return null;
  if (st.runPhase === "ending" || st.runPhase === "dead") return "Enter";
  if (st.runPhase === "loot") return "1";
  // The board is `runPhase "matrix"` (with `phase "approach"` until a node is
  // entered). Move on the board; do not just Enter — the opening node usually
  // has no ICE, so Enter alone refuses ("No ICE here — move to a node with ICE")
  // and the run freezes.
  if (st.runPhase === "matrix") {
    if (st.decision) return st.verb === "BREACH" ? "Enter" : "ArrowDown";
    if (st.phase === "combat") return (strongestSlot(st) as GamerKey | null) ?? "Enter";
    // Standing on an UNdived Data Vault: confirm to dive it (ADR-0359). A vault
    // already dived is spent — Enter is a no-op, so navigate it like any node.
    const here = st.nodes[st.cur];
    if (here?.vault && !st.divedVaults.includes(st.cur)) return "Enter";
    const target = nearestVault(st) ?? nearestEncounter(st);
    if (target === st.cur) return "Enter";
    const hop = firstHop(st, st.cur, target);
    if (hop === null) return "Enter";
    return st.sel !== hop ? "ArrowDown" : "Enter";
  }
  if (st.phase === "combat") return (strongestSlot(st) as GamerKey | null) ?? "Enter";
  if (st.phase === "approach") return "Enter";
  return "Enter";
}

/** Input→effect table, learned live and persisted. */
export class Brain {
  private effects: Record<string, Record<string, EffectRow>>;

  constructor(state?: PolicyState) {
    this.effects = state?.effects ?? {};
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
    const policy = policyKey(obs);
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
