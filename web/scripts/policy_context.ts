/** Shared policy context + options (P3.1, 2026-12-10).
 *
 * The headless reducer and the browser gamer express the same "plausible player"
 * in two forms (P3 spike `docs/design/reducer-policy-unification-2026-12-10.md`:
 * 97.1% same first action at the same state). This module holds the two things
 * they can share — the state → context classifier and the option surface — so
 * the classification has one home instead of living inside `gamer/brain.ts`.
 *
 * P3.1 is a **behaviour-unchanged extraction**: the classifier is moved verbatim
 * and `PolicyOptions` is introduced as the type the gamer's `Brain` already
 * accepted. The two residual rule differences (board target selection, loot
 * terminal handling) are P3.2 and are NOT touched here.
 */
import type { GamerLootPolicy } from "./gamer/brain";
import type { Observation } from "./gamer/projection";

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

/** The options the gamer policy reads (P3 spike §1). This is the shared type so
 *  a single policy expression can be configured once; `Brain` already accepted
 *  exactly these fields. Defaults live in `DEFAULT_POLICY_OPTIONS`. */
export interface PolicyOptions {
  /** The grade the mission pick is held to (ADR-0374), or undefined for lowest. */
  readonly targetGrade?: number;
  /** How the loot stop is spent (ADR-0377). Default `value`. */
  readonly lootPolicy?: GamerLootPolicy;
  /** True when the runner drives the on-screen touch controls (ADR-0377). */
  readonly touch?: boolean;
  /** True when the Data Vault dive is disabled (P1 transfer check). */
  readonly noDive?: boolean;
  /** True when the crawl is left at once (P1 transfer check). */
  readonly noCrawl?: boolean;
}

/** The shipped defaults (`lootPolicy` is the only non-false default). */
export const DEFAULT_POLICY_OPTIONS: PolicyOptions = Object.freeze({
  lootPolicy: "value",
  touch: false,
  noDive: false,
  noCrawl: false,
});
