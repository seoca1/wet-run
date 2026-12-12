/** HUD/D-pad overlap evidence capture (2026-12-13).
 *
 * Gated on `HUD_SHOTS=1` so it never runs in the normal suite. Captures the
 * portrait (layered) screens whose first HUD line sits over the touch D-pad,
 * plus a desktop frame to prove the side-view layout is byte-unchanged.
 *
 *   HUD_SHOTS=1 HUD_SHOT_TAG=before PLAYWRIGHT_BASE_URL=http://localhost:5197 \
 *     npx playwright test e2e/hud_overlap_shots.spec.ts
 *
 * Writes to docs/design/defeat-comeback/hud-overlap/<tag>/.
 */
import { test, expect, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import {
  chooseEncounterVerb,
  ensureMenu,
  enterForPhase,
  enterForRunPhase,
  gotoEncounterDecision,
  launchRun,
  openMissionSelect,
  suppressStoryBeats,
} from "./menu-nav";

const ENABLED = process.env.HUD_SHOTS === "1";
const TAG = process.env.HUD_SHOT_TAG ?? "shot";
const DIR = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "docs",
  "design",
  "defeat-comeback",
  "hud-overlap",
  TAG,
);

const screenOf = (page: Page): Promise<string | undefined> =>
  page.evaluate(
    () =>
      (window as unknown as { wetrun?: { getScreen?(): string } }).wetrun?.getScreen?.() ??
      undefined,
  );

const shot = async (page: Page, name: string): Promise<void> => {
  if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
  await page.screenshot({ path: path.join(DIR, `${test.info().project.name}-${name}.png`) });
};

/** MENU → a fresh run on the Matrix board. */
const launchToMatrix = async (page: Page): Promise<void> => {
  await openMissionSelect(page);
  await launchRun(page);
  await enterForRunPhase(page, "matrix");
};

/** JACK OUT at the board and land on the debrief. */
const jackOut = async (page: Page): Promise<void> => {
  await launchToMatrix(page);
  for (let i = 0; i < 6 && (await screenOf(page)) !== "defeat_debrief"; i += 1) {
    await page.keyboard.press("q");
    await page.waitForTimeout(400);
  }
  await expect.poll(() => screenOf(page), { timeout: 8000 }).toBe("defeat_debrief");
};

test.describe("HUD overlap evidence capture", () => {
  test.describe.configure({ timeout: 120_000 });
  test.skip(!ENABLED, "capture-only: set HUD_SHOTS=1");

  test.beforeEach(async ({ page }) => {
    await page.goto("./");
    await page.evaluate(() => localStorage.setItem("wetrun_tutorial_completed", "true"));
    await page.goto("./");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
  });

  test("portrait screens (menu, board, encounter, combat, debrief, crafting, equipment)", async ({
    page,
  }) => {
    test.skip(test.info().project.name !== "mobile-portrait-chromium", "portrait-only evidence");
    await suppressStoryBeats(page);
    await ensureMenu(page);
    await shot(page, "menu");

    await launchToMatrix(page);
    await shot(page, "board");

    await gotoEncounterDecision(page);
    await shot(page, "encounter");
    await chooseEncounterVerb(page, "BREACH");
    await enterForRunPhase(page, "combat");
    await enterForPhase(page, "combat"); // approach → combat (the phase, not runPhase)
    await shot(page, "combat");

    // Flatline deterministically: drop to 1 HP and give the ICE plenty of HP so
    // the player cannot win the exchange — the ICE's attack lands the kill.
    await page.evaluate(() => {
      const w = (window as unknown as { wetrun?: { state?: Record<string, unknown> | null } })
        .wetrun;
      const s = w?.state as
        | { player?: Record<string, unknown>; iceRoster?: Array<Record<string, unknown>> }
        | null
        | undefined;
      if (!w || !s) return;
      w.state = {
        ...s,
        player: { ...s.player, hp: 1, maxHp: 1 },
        iceRoster: (s.iceRoster ?? []).map((ice) => ({ ...ice, hp: 999, maxHp: 999 })),
      };
    });
    for (let i = 0; i < 40; i += 1) {
      const dead = await page.evaluate(
        () =>
          (window as unknown as { wetrun?: { state?: { runPhase?: string } | null } }).wetrun
            ?.state?.runPhase === "dead",
      );
      if (dead) break;
      // STRIKE (slot 1) never shields — the ICE's turn lands the kill.
      await page.keyboard.press("1");
      await page.waitForTimeout(150);
    }
    for (let i = 0; i < 8 && (await screenOf(page)) !== "defeat_debrief"; i += 1) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
    }
    await expect.poll(() => screenOf(page)).toBe("defeat_debrief");
    await shot(page, "debrief");

    // The debrief routes to the existing craft / equipment screens.
    await page.keyboard.press("1");
    await expect.poll(() => screenOf(page)).toBe("crafting");
    await shot(page, "crafting");
    await page.keyboard.press("Escape");
    await expect.poll(() => screenOf(page)).toBe("menu");

    await jackOut(page);
    await page.keyboard.press("2");
    await expect.poll(() => screenOf(page)).toBe("equipment");
    await shot(page, "equipment");
  });

  test("desktop frames (side view must be byte-unchanged)", async ({ page }) => {
    test.skip(test.info().project.name !== "desktop-chromium", "desktop invariance");
    await suppressStoryBeats(page);
    await ensureMenu(page);
    await shot(page, "menu");

    await launchToMatrix(page);
    await shot(page, "board");

    await gotoEncounterDecision(page);
    await shot(page, "encounter");
  });
});
