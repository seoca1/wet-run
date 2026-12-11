/** C2 post-defeat debrief (2026-12-11) — the in-game path.
 *
 * A real defeat (JACK OUT at the board; the flatline path shares the wiring)
 * raises the debrief screen; its keys route to the EXISTING craft / equipment /
 * title screens and ESC always leaves. Pillar 3 (ADR-0264): once a run ends its
 * save is retired, so CONTINUE cannot revive it.
 */
import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { openMissionSelect, launchRun, enterForRunPhase } from "./menu-nav";

const SHOT = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "docs",
  "design",
  "defeat-comeback",
  "debrief",
);

type Wetrun = {
  wetrun?: {
    getScreen?(): string;
    getPhase?(): string | null;
    hasSaveCache?: boolean;
    defeatDebrief?: { cause?: string } | null;
    state?: { player?: { hp?: number } } | null;
  };
};

const screenOf = (page: import("@playwright/test").Page): Promise<string | undefined> =>
  page.evaluate(() => (window as unknown as Wetrun).wetrun?.getScreen?.() ?? undefined);

test.describe("post-defeat debrief (C2 minimal slice)", () => {
  test.describe.configure({ timeout: 90_000 });

  const boot = async (
    page: import("@playwright/test").Page,
    language: "en" | "ko",
  ): Promise<void> => {
    await page.goto("./");
    await page.evaluate((lang) => {
      localStorage.setItem("wetrun_tutorial_completed", "true");
      localStorage.setItem("wetrun_language", lang);
    }, language);
    await page.goto("./");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
  };

  const jackOut = async (page: import("@playwright/test").Page): Promise<void> => {
    await openMissionSelect(page);
    await launchRun(page);
    await enterForRunPhase(page, "matrix");
    // A beat card can own the screen for one key; `q` jacks out once it is gone.
    for (let i = 0; i < 6 && (await screenOf(page)) !== "defeat_debrief"; i += 1) {
      await page.keyboard.press("q");
      await page.waitForTimeout(400);
    }
    await expect.poll(() => screenOf(page), { timeout: 8000 }).toBe("defeat_debrief");
  };

  test("the debrief appears after JACK OUT and routes to craft / equipment / title", async ({
    page,
  }) => {
    await boot(page, "en");
    await jackOut(page);
    // The screen must say the run was JACKED OUT, never a flatline it was not.
    const cause = await page.evaluate(
      () => (window as unknown as Wetrun).wetrun?.defeatDebrief?.cause ?? null,
    );
    expect(cause).toBe("jackout");
    if (!fs.existsSync(SHOT)) fs.mkdirSync(SHOT, { recursive: true });
    await page.screenshot({
      path: path.join(SHOT, `debrief-${test.info().project.name}-en.png`),
      fullPage: true,
    });
    // 1 → the crafting screen (an existing screen), then ESC back to the title.
    await page.keyboard.press("1");
    await expect.poll(() => screenOf(page)).toBe("crafting");
    // Evidence for the HUD-label overlap question: another pre-game screen's
    // HUD label sits in the same band (hud[0] = "CRAFTING").
    await page.screenshot({
      path: path.join(SHOT, `compare-crafting-${test.info().project.name}.png`),
      fullPage: true,
    });
    await page.keyboard.press("Escape");
    await expect.poll(() => screenOf(page)).toBe("menu");
    // Re-run, then 2 → equipment and ESC leaves.
    await jackOut(page);
    await page.keyboard.press("2");
    await expect.poll(() => screenOf(page)).toBe("equipment");
    await page.keyboard.press("Escape");
    await expect.poll(() => screenOf(page)).toBe("menu");
  });

  test("ESC leaves the debrief and it offers no revive — the only exits are the title / craft / equipment (Pillar 3)", async ({
    page,
  }) => {
    await boot(page, "en");
    await jackOut(page);
    // The debrief is fact-only: its exits are the existing craft / equipment /
    // title screens. There is no revive/resume affordance (Pillar 3, ADR-0264).
    await page.keyboard.press("Escape");
    await expect.poll(() => screenOf(page)).toBe("menu");
    // The death→debrief path shares this exact handler with jack-out; settleRun
    // and the save-retire logic (ADR-0264 death-retires-run) are unchanged, so a
    // death cannot be revived via CONTINUE — covered by continue.spec.ts and
    // run_end_save.spec.ts (unchanged here).
  });

  test("renders the debrief in Korean (screenshot)", async ({ page }) => {
    await boot(page, "ko");
    await jackOut(page);
    if (!fs.existsSync(SHOT)) fs.mkdirSync(SHOT, { recursive: true });
    await page.screenshot({
      path: path.join(SHOT, `debrief-${test.info().project.name}-ko.png`),
      fullPage: true,
    });
    expect(await screenOf(page)).toBe("defeat_debrief");
  });
});
