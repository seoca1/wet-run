/** One-time story beats this profile has already heard (ADR-0317 3b).
 *
 * Some beats are worth hearing once and are noise after that: the construct's
 * warning before your first fight, her relief after your first win. Which ones
 * have been heard is per profile, the same way the tutorial and the run count
 * are (ADR-0315).
 *
 * One key per flag rather than one JSON blob: a corrupt value then costs one
 * beat, not the whole set, and the keys are readable in devtools.
 */
import { safeGet, safeSet, type CoreStorage } from "../contract/storage";

/** The beats that fire once per profile. */
export type StoryBeatFlag =
  | "first_fight_warning"
  | "first_victory"
  /** ADR-0317 3b: the fixer has introduced himself (once per profile). */
  | "met_the_finn";

const KEYS: Readonly<Record<StoryBeatFlag, string>> = {
  first_fight_warning: "wetrun_beat_first_fight",
  first_victory: "wetrun_beat_first_victory",
  met_the_finn: "wetrun_beat_met_finn",
};

/** Has this profile already heard the beat? False without storage. */
export function hasHeardBeat(
  storage: CoreStorage | null | undefined,
  flag: StoryBeatFlag,
): boolean {
  return safeGet(storage, KEYS[flag]) === "true";
}

/** Remember that the beat has been heard. No-ops without storage. */
export function markBeatHeard(storage: CoreStorage | null | undefined, flag: StoryBeatFlag): void {
  safeSet(storage, KEYS[flag], "true");
}

/** The storage key for a flag. Exported so tests and tools can read it. */
export function beatKey(flag: StoryBeatFlag): string {
  return KEYS[flag];
}
