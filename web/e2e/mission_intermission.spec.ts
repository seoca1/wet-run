/** ADR-0366 (batch B part 1) — the intermission, end to end in a browser.
 *
 * The unit tests pin the gate, the renderer and the handlers; this drives the
 * real build. A profile whose standing opens the door gets the choice after the
 * between-leg advance, the dungeon row dives the run's own crawl, and leaving
 * it hands the board back. `main.ts` is outside the balance harness's import
 * graph, so this is the guard for the wiring the unit tests cannot see.
 */
import { test, expect, type Page } from "@playwright/test";
import { launchRun, openMissionSelect } from "./menu-nav";

async function screen(page: Page): Promise<string> {
  return page.evaluate(() => {
    const w = window as unknown as { wetrun?: { getScreen?(): string } };
    return w.wetrun?.getScreen?.() ?? "";
  });
}

/** Seed the profile's meta progression (ADR-0364) so `startRun` carries it into
 *  the run — the standing the gate reads is the run's, seeded from here, and the
 *  gate's free-contract count is read from this same record (ADR-0369). */
async function seedProgress(page: Page, ta: number, contracts: number): Promise<void> {
  await page.evaluate(
    ([score, done]) => {
      localStorage.setItem(
        "wetrun_progress",
        JSON.stringify({
          factionScores: { hosaka: 0, maas: 0, sense_net: 0, ta: score },
          contractsCompleted: done,
        }),
      );
    },
    [ta, contracts],
  );
}

/** Put the run on the between-leg advance. How the reducer gets there is
 *  `run_end_save`'s subject; here the subject is what the advance hands off to. */
async function forceContractPrep(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { wetrun?: { screen?: string; draw?: () => void } };
    if (!w.wetrun) return;
    w.wetrun.screen = "contract_prep";
    w.wetrun.draw?.();
  });
}

async function bootRun(page: Page, ta: number, contracts: number): Promise<void> {
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("wetrun_tutorial_completed", "true");
    localStorage.removeItem("wetrun_tutorial_step");
  });
  await seedProgress(page, ta, contracts);
  await page.goto("./");
  await page.waitForLoadState("networkidle");
  await openMissionSelect(page);
  await launchRun(page);
}

test.describe("the intermission between legs (ADR-0366 / gate ADR-0369)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("a faction's standing opens the dungeon row past the free contracts, and it dives the run's crawl", async ({
    page,
  }) => {
    // Two contracts finished, TA at the threshold — the standing path, not the
    // free path, so this is the gate the ADR-0369 rule adds.
    await bootRun(page, 10, 2);
    await forceContractPrep(page);

    // ENTER spends the advance; a pending card may eat the first press.
    for (let i = 0; i < 3 && (await screen(page)) !== "mission_intermission"; i += 1) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
    }
    expect(await screen(page)).toBe("mission_intermission");

    // The default row is the next leg; the dungeon row is one step down.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => {
      const w = window as unknown as { wetrun?: { getScreen?(): string } };
      return w.wetrun?.getScreen?.() === "dungeon";
    });
    expect(await screen(page)).toBe("dungeon");

    // ESC leaves the crawl and returns to the run's board, not the title.
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => {
      const w = window as unknown as { wetrun?: { getScreen?(): string } };
      return w.wetrun?.getScreen?.() !== "dungeon";
    });
    const after = await page.evaluate(() => {
      const w = window as unknown as {
        wetrun?: { getScreen?(): string; state?: unknown; crawlInRun?: boolean };
      };
      return {
        screen: w.wetrun?.getScreen?.() ?? null,
        live: w.wetrun?.state != null,
        crawlInRun: w.wetrun?.crawlInRun ?? null,
      };
    });
    expect(after.screen).not.toBe("dungeon");
    expect(after.live).toBe(true);
    expect(after.crawlInRun).toBe(false);
  });

  test("past the free contracts, with no faction at the score, the intermission never appears", async ({
    page,
  }) => {
    await bootRun(page, 0, 2); // two contracts done, no standing → door shut
    await forceContractPrep(page);

    for (let i = 0; i < 2; i += 1) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
      expect(await screen(page)).not.toBe("mission_intermission");
    }
  });
});
