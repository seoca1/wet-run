/** ADR-0359 — the Data Vault dive, end to end in a browser.
 *
 * The unit tests pin the rules and the handler; this drives the real build:
 * stand on the vault, press ENTER, the crawl takes the screen, and leaving it
 * returns to the run with the vault marked dived. Before this the shipping
 * dive path had no browser coverage at all.
 */
import { test, expect, type Page } from "@playwright/test";
import { launchRun, openMissionSelect } from "./menu-nav";

async function screen(page: Page): Promise<string> {
  return page.evaluate(() => {
    const w = window as unknown as { wetrun?: { getScreen?(): string } };
    return w.wetrun?.getScreen?.() ?? "";
  });
}

test.describe("Data Vault dive (ADR-0359)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("standing on a vault and pressing ENTER dives, and exiting returns to the run", async ({
    page,
  }) => {
    await page.goto("./");
    await page.evaluate(() => {
      localStorage.setItem("wetrun_tutorial_completed", "true");
      localStorage.removeItem("wetrun_tutorial_step");
    });
    await page.goto("./");
    await page.waitForLoadState("networkidle");

    await openMissionSelect(page);
    await launchRun(page);

    // Move the run onto its Data Vault (the board itself is exercised by other
    // specs; here the subject is the dive wiring, so place the marker directly).
    const vaultIdx = await page.evaluate(() => {
      const w = window as unknown as {
        wetrun?: { state?: { matrix?: { nodes: Array<{ isCrawlVault?: boolean }> } } };
      };
      const s = w.wetrun?.state as
        { matrix?: { nodes: Array<{ isCrawlVault?: boolean }> } } | undefined;
      const idx = (s?.matrix?.nodes ?? []).findIndex((n) => n.isCrawlVault === true);
      if (idx >= 0 && s) {
        (w as unknown as { wetrun: { state: unknown } }).wetrun.state = {
          ...s,
          currentNodeIndex: idx,
          selectedMatrixNodeIndex: null,
        };
      }
      return idx;
    });
    expect(vaultIdx).toBeGreaterThanOrEqual(0);

    // ENTER: the first press may dismiss the run's opening beat; the dive is
    // the press that lands on the crawl screen.
    for (let i = 0; i < 3 && (await screen(page)) !== "dungeon"; i += 1) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(400);
    }
    expect(await screen(page)).toBe("dungeon");

    // ESC leaves the crawl and returns to the run board (not the title).
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => {
      const w = window as unknown as { wetrun?: { getScreen?(): string } };
      return w.wetrun?.getScreen?.() !== "dungeon";
    });

    const after = await page.evaluate(() => {
      const w = window as unknown as {
        wetrun?: { getScreen?(): string; state?: { divedVaults?: number[] } };
      };
      return {
        screen: w.wetrun?.getScreen?.() ?? null,
        divedVaults: w.wetrun?.state?.divedVaults ?? null,
      };
    });
    expect(after.screen).not.toBe("dungeon");
    expect(after.divedVaults).toContain(vaultIdx);
  });
});
