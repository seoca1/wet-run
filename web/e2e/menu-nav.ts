import { expect, type Page } from "@playwright/test";
import type { EncounterVerb } from "../src/core/state/encounter_verbs";
import { beatKey } from "../src/core/state/story_flags";

/** ADR-0317 (3b): pre-mark the profile's one-time story beats as heard.
 *
 * The first-fight and first-victory cards each own the screen until a key, so
 * they would eat a keypress mid-run and break every spec that counts keys —
 * exactly what happened when they shipped (run_end_save, continue). This is the
 * same treatment the tutorial overlay gets. The beats have their own spec
 * (`narrative_beats.spec.ts`) and the story trace, which do not come through
 * here. */
export async function suppressStoryBeats(page: Page): Promise<void> {
  const keys = [beatKey("first_fight_warning"), beatKey("first_victory"), beatKey("met_the_finn")];
  await page.evaluate((ks: string[]) => {
    for (const k of ks) localStorage.setItem(k, "true");
  }, keys);
}

/** ADR-0315: a fresh profile boots into the run flow (jockey select), not the
 *  title menu. Every spec that wants the menu starts here, so the boot path
 *  stays an implementation detail of the game. */
export async function ensureMenu(page: Page): Promise<void> {
  // A fresh profile also auto-shows the tutorial overlay, which eats Escape
  // (one step per press), so allow enough attempts to walk through it and
  // then out of the jockey screen.
  for (let i = 0; i < 14; i += 1) {
    const screen = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getScreen?(): string } };
      return w.wetrun?.getScreen?.() ?? "";
    });
    if (screen === "menu") {
      // ADR-0356: a cold-open owns the menu until ENTER/ESC. Tests do not read
      // the scene, so dismiss it before anyone walks the palette.
      await dismissColdOpen(page);
      return;
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
  }
}

/** ADR-0356: a cold-open owns the menu until ENTER/ESC. Tests do not want to
 *  read the scene, so dismiss it before walking the palette. */
export async function dismissColdOpen(page: Page): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const id = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getMenuColdOpenId?(): string | null } };
      return w.wetrun?.getMenuColdOpenId?.() ?? null;
    });
    if (id === null) return;
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
  }
}

/** Resolve a menu option's live index and walk to it. Position-independent:
 *  hardcoded ArrowDown counts broke when FAR GRID et al. were inserted. */
export async function gotoMenuOption(page: Page, key: string): Promise<void> {
  await ensureMenu(page);
  const nav = await page.evaluate((k: string) => {
    const w = window as unknown as {
      wetrun?: { getMenuOptionKeys(): string[]; getSelectedMenuIndex(): number };
    };
    const keys = w.wetrun?.getMenuOptionKeys?.() ?? [];
    const cur = w.wetrun?.getSelectedMenuIndex?.() ?? 0;
    return { idx: keys.indexOf(k), cur, len: keys.length };
  }, key);
  if (nav.idx < 0 || nav.len === 0) throw new Error(`menu option not found: ${key}`);
  const downs = (nav.idx - nav.cur + nav.len) % nav.len;
  for (let i = 0; i < downs; i += 1) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(120);
  }
}

/** Press Enter until a phase predicate holds (absorbs CI-load latency).
 *  Matches either getPhase() or state.runPhase: launch lands in runPhase
 *  "matrix" while getPhase() already reports "approach". */
export async function enterForPhase(page: Page, want: string, tries = 6): Promise<void> {
  // getPhase()-only on purpose: runPhase leads by one confirm (node entry
  // sets runPhase combat while getPhase stays approach), so an OR-probe
  // false-positives here. Use enterForRunPhase for entry steps.
  const probe = (w: string) => {
    const h = window as unknown as { wetrun?: { getPhase(): string | null } };
    return h.wetrun?.getPhase?.() === w;
  };
  for (let i = 0; i < tries; i += 1) {
    if (await page.evaluate(probe, want)) return;
    await page.keyboard.press("Enter");
    try {
      await page.waitForFunction(probe, want, { timeout: 2500 });
      return;
    } catch {
      // Transition not yet visible — retry the keypress.
    }
  }
  throw new Error(`enterForPhase: phase ${want} not reached`);
}

/** Reach an ICE node and open its fixed-verb decision, without committing. */
export async function gotoEncounterDecision(page: Page): Promise<void> {
  for (let i = 0; i < 30; i += 1) {
    const route = await page.evaluate(() => {
      const w = window as unknown as {
        wetrun?: {
          state?: {
            matrix?: { nodes: Array<{ iceIds: string[]; adjacent: number[] }> } | null;
            currentNodeIndex: number;
          } | null;
        };
      };
      const s = w.wetrun?.state;
      if (!s?.matrix) throw new Error("gotoIceNode: missing matrix");
      const { nodes } = s.matrix;
      const start = s.currentNodeIndex;
      if (nodes[start]?.iceIds.length) return { hasIce: true, slot: -1 };
      const queue = [{ index: start, first: -1 }];
      const seen = new Set([start]);
      for (const entry of queue) {
        for (const next of nodes[entry.index]?.adjacent ?? []) {
          if (seen.has(next)) continue;
          seen.add(next);
          const first = entry.first < 0 ? next : entry.first;
          if (nodes[next]?.iceIds.length) {
            return { hasIce: false, slot: nodes[start]?.adjacent.indexOf(first) ?? -1 };
          }
          queue.push({ index: next, first });
        }
      }
      throw new Error("gotoIceNode: no reachable ICE");
    });
    if (route.hasIce) break;
    if (route.slot < 0) throw new Error("gotoIceNode: route is not adjacent");
    for (let selection = 0; selection <= route.slot; selection += 1) {
      await page.keyboard.press("ArrowDown");
    }
    await page.keyboard.press("Enter");
    if (i === 29) throw new Error("gotoIceNode: no ICE node reached in 30 moves");
  }
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.wetrun?.state?.encounterDecision != null);
  expect(
    await page.evaluate(() => window.wetrun?.state?.encounterDecision?.selectedVerb),
  ).toBeNull();
}

export async function chooseEncounterVerb(page: Page, verb: EncounterVerb): Promise<void> {
  for (let step = 0; step < 4; step += 1) {
    const selected = await page.evaluate(
      () => window.wetrun?.state?.encounterDecision?.selectedVerb,
    );
    if (selected === verb) break;
    await page.keyboard.press("ArrowDown");
  }
  expect(await page.evaluate(() => window.wetrun?.state?.encounterDecision?.selectedVerb)).toBe(
    verb,
  );
  await page.keyboard.press("Enter");
}

export async function gotoIceNode(page: Page): Promise<void> {
  await gotoEncounterDecision(page);
  await chooseEncounterVerb(page, "BREACH");
  expect(await page.evaluate(() => window.wetrun?.state?.runPhase)).toBe("combat");
  await enterForPhase(page, "combat");
}

/** Press Enter until runPhase matches (matrix/combat entry live in
 *  runPhase while getPhase() lags one action behind). */
export async function enterForRunPhase(page: Page, want: string, tries = 6): Promise<void> {
  const probe = (w: string) => {
    const h = window as unknown as {
      wetrun?: { state?: { runPhase?: string } | null };
    };
    return h.wetrun?.state?.runPhase === w;
  };
  for (let i = 0; i < tries; i += 1) {
    if (await page.evaluate(probe, want)) return;
    await page.keyboard.press("Enter");
    try {
      await page.waitForFunction(probe, want, { timeout: 2500 });
      return;
    } catch {
      // Transition not yet visible — retry the keypress.
    }
  }
  throw new Error(`enterForRunPhase: runPhase ${want} not reached`);
}
export async function enterForScreen(page: Page, want: string, tries = 6): Promise<void> {
  const probe = (w: string) => {
    const h = window as unknown as { wetrun?: { getScreen(): string } };
    return h.wetrun?.getScreen?.() === w;
  };
  for (let i = 0; i < tries; i += 1) {
    if (await page.evaluate(probe, want)) return;
    await page.keyboard.press("Enter");
    try {
      await page.waitForFunction(probe, want, { timeout: 2500 });
      return;
    } catch {
      // Transition not yet visible — retry the keypress.
    }
  }
  throw new Error(`enterForScreen: screen ${want} not reached`);
}

/** Walk from the main menu to the mission list: NEW RUN → jockey select
 *  (ADR-0274) → the run's prologue (ADR-0317) → mission select.
 *
 *  The prologue is skipped with ESC: ADR-0317 makes ESC skip the STORY, not the
 *  run, so this is the same door a player uses. */
export async function openMissionSelect(page: Page): Promise<void> {
  await suppressStoryBeats(page);
  await gotoMenuOption(page, "new_run");
  await page.keyboard.press("Enter"); // → jockey select
  await enterForScreen(page, "jockey_select");
  await page.keyboard.press("Enter"); // → the run's prologue
  await enterForScreen(page, "graphic_novel");
  await page.keyboard.press("Escape"); // skip the prologue → mission list
  await enterForScreen(page, "mission_select");
}

/** Take the fixer's advance while a between-leg prep owns the screen
 *  (ADR-0318 (a)), then the intermission behind it (ADR-0366). Legs 2 and 3 of
 *  a contract open with them, and they eat the keys a driver would otherwise
 *  spend on the board. ENTER takes the default row on both — the advance, then
 *  the next leg — so a driver never wanders into a dungeon dive by accident. */
export async function clearContractPrep(page: Page): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    const screen = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getScreen?(): string } };
      return w.wetrun?.getScreen?.();
    });
    if (screen !== "contract_prep" && screen !== "mission_intermission") return;
    await page.keyboard.press("Enter");
    await page.waitForTimeout(60);
  }
}

/** Launch the highlighted mission: mission select → briefing (ADR-0317) →
 *  PREP (ADR-0283) → matrix.
 *  Screens keep being inserted here after the drivers were first written, and
 *  each one silently broke every spec that pressed ENTER a fixed number of
 *  times; walk to the phase instead of counting keys. */
export async function launchRun(page: Page): Promise<void> {
  await enterForScreen(page, "briefing");
  await page.keyboard.press("Enter"); // briefing → prep
  await enterForScreen(page, "prep");
  await enterForRunPhase(page, "matrix");
  await clearContractPrep(page);
}
