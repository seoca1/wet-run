/** The shell's storage — where the profile actually lives.
 *
 * The core asks for a `CoreStorage` (see `core/contract/storage.ts`); the
 * shell answers with whatever it has. In the browser that is `localStorage`.
 * In a test, in SSR, or in a native shell that stores a profile elsewhere,
 * it is `null` — and every core rule treats `null` as "no storage", which
 * means "a fresh profile", never an error.
 *
 * The `typeof localStorage === "undefined"` guard appears once here instead of
 * at every call site: a rule that reached for the global itself could not be
 * reused by a shell with a different store.
 */
import type { CoreStorage } from "../core/contract/storage";

/** The browser's store, or `null` where there is none. */
export function browserStorage(): CoreStorage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}
