/** C2 post-defeat debrief (2026-12-11) — the in-game path.
 *
 * A real defeat raises the debrief screen: HP0 in combat (flatline) and JACK OUT
 * at the board (abandon) both reach it, with the right cause. Its keys route to
 * the EXISTING craft / equipment / title screens and ESC always leaves. Pillar 3
 * (ADR-0264): once a run ends its save is retired, so CONTINUE cannot revive it.
 */
import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { openMissionSelect, launchRun, enterForRunPhase, gotoIceNode } from "./menu-nav";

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
    state?: {
      runPhase?: string;
      player?: { hp?: number; maxHp?: number; credits?: number };
      inventory?: { materials?: Record<string, number> };
      droppedEquipment?: string[];
    } | null;
  };
};

type Page = import("@playwright/test").Page;

/** KEPT payloads for the screenshots: a normal filled run, and a long list that
 * forces the `+N` total on the narrow (mobile) panel. */
const FILLED_MATERIALS = { ice_shard: 12, data_fragment: 3 };
const FILLED_GEAR = ["gloves_chrome", "eyes_militech"];
const LONG_MATERIALS = {
  ice_shard: 12,
  data_fragment: 3,
  combat_module: 5,
  construct_shard: 4,
  rom_echo: 2,
  glitch_fragment: 7,
};
const LONG_GEAR = [
  "gloves_chrome",
  "eyes_militech",
  "deck_street",
  "bodysuit_subdermal",
  "deck_corporate",
  "head_basic",
];

const screenOf = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => (window as unknown as Wetrun).wetrun?.getScreen?.() ?? undefined);

const runPhaseOf = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => (window as unknown as Wetrun).wetrun?.state?.runPhase ?? undefined);

/** Screenshots in `docs/` are tracked evidence, not test output. Writing them on
 * every run rewrites the committed images (e.g. the pre-fix `compare-crafting`
 * shots) and dirties the tree. Only write them when explicitly asked; the
 * assertions run either way. Regenerate with:
 *   DEBRIEF_SHOTS=1 PLAYWRIGHT_BASE_URL=http://localhost:5197 npx playwright test e2e/defeat_debrief.spec.ts */
const WRITE_SHOTS = process.env.DEBRIEF_SHOTS === "1";

const shot = async (page: Page, name: string): Promise<void> => {
  if (!WRITE_SHOTS) return;
  if (!fs.existsSync(SHOT)) fs.mkdirSync(SHOT, { recursive: true });
  await page.screenshot({ path: path.join(SHOT, name), fullPage: true });
};

test.describe("post-defeat debrief (C2 minimal slice)", () => {
  test.describe.configure({ timeout: 90_000 });

  const boot = async (page: Page, language: "en" | "ko"): Promise<void> => {
    await page.goto("./");
    await page.evaluate((lang) => {
      localStorage.setItem("wetrun_tutorial_completed", "true");
      localStorage.setItem("wetrun_language", lang);
    }, language);
    await page.goto("./");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
  };

  /** A real JACK OUT at the board ends the run (abandon). */
  const jackOut = async (page: Page, fill?: "filled" | "long"): Promise<void> => {
    await openMissionSelect(page);
    await launchRun(page);
    await enterForRunPhase(page, "matrix");
    if (fill === "filled") await injectKept(page, FILLED_MATERIALS, FILLED_GEAR);
    if (fill === "long") await injectKept(page, LONG_MATERIALS, LONG_GEAR);
    // A beat card can own the screen for one key; `q` jacks out once it is gone.
    for (let i = 0; i < 6 && (await screenOf(page)) !== "defeat_debrief"; i += 1) {
      await page.keyboard.press("q");
      await page.waitForTimeout(400);
    }
    await expect.poll(() => screenOf(page), { timeout: 8000 }).toBe("defeat_debrief");
  };

  /** A real HP0 flatline: enter combat, drop to 1 HP, let the ICE land the kill.
   *  Deterministic — the reducer sets `runPhase:"dead"` on the first hit. */
  const flatline = async (page: Page): Promise<void> => {
    await openMissionSelect(page);
    await launchRun(page);
    await enterForRunPhase(page, "matrix");
    await gotoIceNode(page); // walk to the ICE, BREACH → combat
    await page.evaluate(() => {
      const w = (window as unknown as Wetrun).wetrun;
      if (w?.state)
        w.state = { ...w.state, player: { ...w.state.player, hp: 1, maxHp: 1 } };
    });
    // Play hand cards until the ICE kills. A beat card may eat the first key.
    for (let i = 0; i < 40 && (await runPhaseOf(page)) !== "dead"; i += 1) {
      await page.keyboard.press(String((i % 5) + 1));
      await page.waitForTimeout(120);
    }
    // The death raises a flatline beat; ENTER dismisses it, then leaves the
    // death screen to the menu — which is what fires `runFailed` → the debrief.
    for (let i = 0; i < 8 && (await screenOf(page)) !== "defeat_debrief"; i += 1) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
    }
    await expect.poll(() => screenOf(page), { timeout: 8000 }).toBe("defeat_debrief");
  };

  /** Give the run materials, credits and salvaged gear so KEPT/craft are filled. */
  const injectKept = async (
    page: Page,
    materials: Record<string, number>,
    gear: readonly string[],
  ): Promise<void> => {
    await page.evaluate(
      ({ materials: mats, gear: ids }) => {
        const w = (window as unknown as Wetrun).wetrun as
          | (NonNullable<Wetrun["wetrun"]> & { runWalletSeed?: unknown })
          | undefined;
        if (!w?.state) return;
        // Start the run from an empty wallet so the injected materials are all
        // "earned" (kept) and the craft row computes from them.
        w.runWalletSeed = { credits: 0, materials: {}, programs: [] };
        w.state = {
          ...w.state,
          player: { ...w.state.player, credits: 420 },
          inventory: { ...w.state.inventory, materials: mats },
          droppedEquipment: [...ids],
        };
      },
      { materials, gear },
    );
  };

  const causeOf = (page: Page): Promise<string | null> =>
    page.evaluate(() => (window as unknown as Wetrun).wetrun?.defeatDebrief?.cause ?? null);

  const hasSave = (page: Page): Promise<boolean | null> =>
    page.evaluate(() => (window as unknown as Wetrun).wetrun?.hasSaveCache ?? null);

  test("HP0 flatline: a real combat death shows the debrief, ESC leaves, no revive (Pillar 3)", async ({
    page,
  }) => {
    await boot(page, "en");
    await flatline(page);
    // The screen must say the run FLATLINED — this is the HP0 path.
    expect(await causeOf(page)).toBe("flatline");
    // ADR-0264: the death retires the run — CONTINUE cannot revive it.
    expect(await hasSave(page)).toBe(false);
    // The debrief offers no revive: ESC always leaves to the title (ADR-0263).
    await page.keyboard.press("Escape");
    await expect.poll(() => screenOf(page)).toBe("menu");
  });

  test("JACK OUT: the debrief says jacked out and routes to craft / equipment / title", async ({
    page,
  }) => {
    await boot(page, "en");
    await jackOut(page);
    // The screen must say the run was JACKED OUT, never a flatline it was not.
    expect(await causeOf(page)).toBe("jackout");
    // 1 → the crafting screen (an existing screen), then ESC back to the title.
    await page.keyboard.press("1");
    await expect.poll(() => screenOf(page)).toBe("crafting");
    // Evidence for the HUD-label overlap question: another pre-game screen's
    // HUD label sits in the same band (hud[0] = "CRAFTING").
    await shot(page, `compare-crafting-${test.info().project.name}.png`);
    await page.keyboard.press("Escape");
    await expect.poll(() => screenOf(page)).toBe("menu");
    // Re-run, then 2 → equipment and ESC leaves.
    await jackOut(page);
    await page.keyboard.press("2");
    await expect.poll(() => screenOf(page)).toBe("equipment");
    await page.keyboard.press("Escape");
    await expect.poll(() => screenOf(page)).toBe("menu");
  });

  // The empty vs filled contrast the README shows: a fresh jack-out keeps
  // nothing (the baseline name), a run with materials + salvaged gear fills the
  // KEPT/craft rows (the `-filled` name).
  for (const [state, fill] of [
    ["", undefined],
    ["-filled", "filled"],
  ] as const) {
    test(`renders the ${fill ? "filled" : "empty"} debrief, EN + KO (screenshots)`, async ({
      page,
    }) => {
      for (const lang of ["en", "ko"] as const) {
        await boot(page, lang);
        await jackOut(page, fill);
        await shot(page, `debrief${state}-${test.info().project.name}-${lang}.png`);
        expect(await screenOf(page)).toBe("defeat_debrief");
      }
    });
  }

  // dispatch-26 (2026-12-13): ESC/Q in COMBAT must ask before ending the run.
  test("ESC in combat asks first: cancel keeps the fight, confirm reaches the debrief", async ({
    page,
  }) => {
    const quitOpen = (): Promise<boolean> =>
      page.evaluate(
        () => (window as unknown as { wetrun?: { quitConfirm?: boolean } }).wetrun?.quitConfirm ?? false,
      );
    await boot(page, "en");
    await openMissionSelect(page);
    await launchRun(page);
    await enterForRunPhase(page, "matrix");
    await gotoIceNode(page); // BREACH → combat
    // 1) ESC opens the prompt; the run is NOT over yet (a beat card may eat the
    //    first key, so press until the prompt is up).
    for (let i = 0; i < 5 && !(await quitOpen()); i += 1) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
    }
    expect(await quitOpen()).toBe(true);
    expect(await runPhaseOf(page)).toBe("combat"); // still alive
    await shot(page, `quit-confirm-${test.info().project.name}-en.png`);
    // 2) ESC again cancels — the fight resumes unchanged.
    await page.keyboard.press("Escape");
    await expect.poll(quitOpen).toBe(false);
    expect(await runPhaseOf(page)).toBe("combat");
    // 3) ESC → ENTER confirms → the existing death → debrief path.
    await page.keyboard.press("Escape");
    await expect.poll(quitOpen).toBe(true);
    await page.keyboard.press("Enter");
    await expect.poll(() => runPhaseOf(page), { timeout: 8000 }).toBe("dead");
    for (let i = 0; i < 8 && (await screenOf(page)) !== "defeat_debrief"; i += 1) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
    }
    await expect.poll(() => screenOf(page)).toBe("defeat_debrief");
    expect(await causeOf(page)).toBe("flatline");
  });

  // One extra shot: a long KEPT list on the NARROW (mobile) panel, where the
  // list overflows and must name its total rather than hide entries.
  test("renders a long KEPT list with the total named (screenshot, mobile)", async ({ page }) => {
    test.skip(
      test.info().project.name !== "mobile-portrait-chromium",
      "the narrow panel is the truncation case",
    );
    await boot(page, "en");
    await jackOut(page, "long");
    await shot(page, `debrief-filled-long-${test.info().project.name}-en.png`);
    expect(await screenOf(page)).toBe("defeat_debrief");
  });
});
