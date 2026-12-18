/** Which jockey prologues this profile has watched to the end (ADR-0317 3b).
 *
 * The prologue is the run's opening beat, so it plays on every run — and the
 * story does not change between runs. A player who has watched it needs to know
 * that, because otherwise ESC looks like it might skip something they have not
 * read. The screen says so now.
 *
 * "Watched" means watched to the end: a player who skips has not seen it, and
 * the marker would be a lie. One JSON array of jockey modes, the same shape the
 * ICE taglines use.
 */
import { safeGetJson, safeSet, type CoreStorage } from "../contract/storage";

/** The key: a JSON array of prologue modes that have been watched. */
export const PROLOGUE_SEEN_KEY = "wetrun_prologue_seen";

/** The prologues this profile has watched. Empty when storage is absent. */
export function seenPrologues(storage: CoreStorage | null | undefined): ReadonlySet<string> {
  const parsed = safeGetJson(storage, PROLOGUE_SEEN_KEY);
  if (!Array.isArray(parsed)) return new Set();
  return new Set(parsed.filter((m): m is string => typeof m === "string"));
}

/** Remember that this jockey's prologue has been watched. No-ops without
 *  storage. */
export function markPrologueSeen(storage: CoreStorage | null | undefined, mode: string): void {
  if (!storage || mode.length === 0) return;
  const seen = new Set(seenPrologues(storage));
  seen.add(mode);
  safeSet(storage, PROLOGUE_SEEN_KEY, JSON.stringify([...seen].sort()));
}
