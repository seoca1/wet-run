/** Which ICE taglines this profile has already heard (ADR-0317 3b).
 *
 * The design file says ICE are usually silent, and a few broadcast a tagline.
 * A tagline is worth hearing once; after that it is noise, and a player who has
 * met a Wisp already knows what a Wisp says. So the heard set is remembered per
 * profile, the same way the tutorial and the run count are (ADR-0315).
 *
 * Storage is a single JSON array of ICE catalog ids. A blocked or unreadable
 * store degrades to "nothing heard yet" — the tagline repeats, which is
 * harmless, rather than throwing on a render frame.
 */
import { safeGetJson, safeSet, type CoreStorage } from "../contract/storage";

/** The key: a JSON array of ICE ids whose tagline has been heard. */
export const ICE_INTRO_SEEN_KEY = "wetrun_ice_intro_seen";

/** The ICE ids this profile has already heard. Empty when storage is absent. */
export function seenIceIntros(storage: CoreStorage | null | undefined): ReadonlySet<string> {
  const parsed = safeGetJson(storage, ICE_INTRO_SEEN_KEY);
  if (!Array.isArray(parsed)) return new Set();
  return new Set(parsed.filter((id): id is string => typeof id === "string"));
}

/** Remember that these ICE taglines have been heard. No-ops without storage. */
export function markIceIntrosSeen(
  storage: CoreStorage | null | undefined,
  ids: readonly string[],
): void {
  if (!storage || ids.length === 0) return;
  const seen = new Set(seenIceIntros(storage));
  for (const id of ids) seen.add(id);
  safeSet(storage, ICE_INTRO_SEEN_KEY, JSON.stringify([...seen].sort()));
}
