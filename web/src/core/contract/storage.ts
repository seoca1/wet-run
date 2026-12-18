/** The core's storage port — the seam between a rule and the place it persists.
 *
 * A rule that reads `localStorage` cannot be reused by a shell that keeps
 * its profile somewhere else: a Godot shell writes a config file, a test
 * writes nothing at all. So the core asks for a *storage* — two methods,
 * `getItem` and `setItem` — and the shell hands it one.
 *
 * The browser's `localStorage` satisfies this interface as it stands, which
 * is why the migration is cheap: the shell passes `localStorage` and the
 * core stops naming it.
 *
 * Two properties matter and are enforced by the callers:
 *
 *  - **Storage is a convenience, never a requirement.** A profile that
 *    cannot be read is a *fresh* profile, not a broken one. Every read
 *    degrades to a default and every write is allowed to fail silently.
 *    A blocked or quota-exceeded store must never break a boot.
 *  - **`null` means "no storage at all".** A headless caller has no
 *    storage, and saying so explicitly beats passing a stub that throws.
 *
 * The interface is deliberately the smallest thing that works. `removeItem`
 * is needed by the reset paths (a test or an admin clears a flag), so it is
 * part of the port — but it is optional, because a read-only store (a
 * headless run, a sealed profile) is still a legitimate store.
 */

export interface CoreStorage {
  /** The value for `key`, or `null` when it is not set. */
  getItem(key: string): string | null;
  /** Store `value` under `key`. */
  setItem(key: string, value: string): void;
  /** Remove `key`, if the store has one. */
  removeItem?(key: string): void;
}

/**
 * Read a raw value, degrading to `null` on any failure.
 *
 * Every rule that persists something reads through this, so a blocked
 * store is handled in exactly one place.
 */
export function safeGet(storage: CoreStorage | null | undefined, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    // A blocked / quota-exceeded store must never break the boot.
    return null;
  }
}

/**
 * Write a raw value, ignoring any failure.
 *
 * Storage is a convenience: a profile that cannot be written is a profile
 * that starts fresh next time, which is a worse experience but not a
 * broken one.
 */
export function safeSet(storage: CoreStorage | null | undefined, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // ignore — storage full or blocked.
  }
}

/**
 * Read and parse a JSON value, degrading to `fallback` on any failure.
 *
 * The stored value is untrusted: it may be missing, it may not be JSON,
 * and it may be JSON of the wrong shape. The caller validates the shape.
 */
export function safeGetJson(storage: CoreStorage | null | undefined, key: string): unknown {
  const raw = safeGet(storage, key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** Write a JSON value, ignoring any failure. */
export function safeSetJson(
  storage: CoreStorage | null | undefined,
  key: string,
  value: unknown,
): void {
  safeSet(storage, key, JSON.stringify(value));
}

/**
 * Remove a key, ignoring any failure — and ignoring a store that cannot.
 *
 * The reset paths use this. A read-only store simply keeps its value.
 */
export function safeRemove(storage: CoreStorage | null | undefined, key: string): void {
  if (!storage || typeof storage.removeItem !== "function") return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore — a stale flag is better than a broken frame.
  }
}

/** The property the storage port rides under. */
const STORAGE = Symbol.for("wetrun.storage");

/** A state that may carry the storage port. */
export interface StorageCarrier {
  readonly [STORAGE]?: CoreStorage | null;
}

/**
 * Carry a storage port on a state.
 *
 * Most core rules take the store as an argument, and that is the right
 * shape. But a few rules are *reached from* a reducer — the loot stop
 * records a finished mission, a victory banks the prep stockpile — and
 * threading a store through the whole reducer chain would make the
 * reducer's signature a function of where it is called from.
 *
 * So the port rides on the state instead, under a symbol. This is the same
 * trick the sound-cue queue uses (`contract/sound.ts`), and for the same
 * two reasons:
 *
 *  - `JSON.stringify` ignores symbol keys, so the port never reaches the
 *    run golden (`scripts/headless/cases.ts` hashes `JSON.stringify(state)`).
 *  - the save slot's allowlist (`save/slot_schema.ts`) lists *named* fields,
 *    so the port never reaches a save slot.
 *
 * The symbol is *enumerable*, because reducers compose: a reducer's output
 * is usually `{ ...input, ...changes }`, and an enumerable symbol survives a
 * spread while a non-enumerable one is dropped. A store that vanished on the
 * way out of a reducer would silently turn every later write into a no-op.
 *
 * A state that carries no port is a state with *no storage* — a fresh
 * profile, never an error. That is the same degradation the `safe*` helpers
 * already make, so a missing port changes nothing about the outcome.
 */
export function withStorage<T extends object>(
  state: T,
  storage: CoreStorage | null,
): T & StorageCarrier {
  const next = { ...state } as T & StorageCarrier;
  Object.defineProperty(next, STORAGE, {
    value: storage,
    enumerable: true,
    writable: true,
    configurable: true,
  });
  return next;
}

/**
 * The storage port a state carries, or `null` when it carries none.
 *
 * The shell attaches the port once, right after it builds the state, and
 * every later read goes through this. A state built by a test (or by the
 * headless runner) carries no port and reads as "no storage" — which is
 * exactly what those callers want.
 */
export function storageOf(state: object | null | undefined): CoreStorage | null {
  if (!state) return null;
  const carrier = state as StorageCarrier;
  return carrier[STORAGE] ?? null;
}
