/** ADR-0357 slice 5 — veteran speed, measured in a browser.
 *
 * The menu promises a returning player two short paths: resume the run they
 * left, and start the next contract. `menu_veteran_speed.test.ts` pins the
 * model (the recommendation points at a row that is on screen, CONTINUE is
 * first when a save waits). This spec pins the *cost*: how many keys it really
 * takes, from the menu, to be back in the run or on the mission board.
 *
 * A veteran is a player who finished the tutorial and story beats, so the
 * overlay/cards that eat a key are already behind them.
 */
import { test, expect, type Page } from "@playwright/test";
import {
  ensureMenu,
  enterForPhase,
  enterForRunPhase,
  gotoIceNode,
  openMissionSelect,
} from "./menu-nav";

async function screen(page: Page): Promise<string> {
  return page.evaluate(() => {
    const w = window as unknown as { wetrun?: { getScreen?(): string } };
    return w.wetrun?.getScreen?.() ?? "";
  });
}

async function waitForScreen(page: Page, want: string): Promise<void> {
  await page.waitForFunction(
    (w: string) => {
      const h = window as unknown as { wetrun?: { getScreen?(): string } };
      return h.wetrun?.getScreen?.() === w;
    },
    want,
    { timeout: 5000 },
  );
}

async function cursorKey(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const w = window as unknown as {
      wetrun?: { getMenuOptionKeys?(): string[]; getSelectedMenuIndex?(): number };
    };
    const keys = w.wetrun?.getMenuOptionKeys?.() ?? [];
    const idx = w.wetrun?.getSelectedMenuIndex?.() ?? -1;
    return keys[idx] ?? null;
  });
}

/** Poll IDB for the autosave slot (the write is fire-and-forget, ADR-0209). */
async function waitForSave(page: Page): Promise<void> {
  for (let i = 0; i < 24; i += 1) {
    const has = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const req = indexedDB.open("wetrun_save_v1");
          req.onsuccess = () => {
            const db = req.result;
            const getReq = db.transaction("slots", "readonly").objectStore("slots").get("slot_0");
            getReq.onsuccess = () => {
              resolve(getReq.result !== undefined);
              db.close();
            };
            getReq.onerror = () => {
              resolve(false);
              db.close();
            };
          };
          req.onerror = () => resolve(false);
        }),
    );
    if (has) return;
    await page.waitForTimeout(250);
  }
  throw new Error("veteran_speed: autosave never landed in IDB");
}

async function veteranProfile(page: Page): Promise<void> {
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("wetrun_tutorial_completed", "true");
    localStorage.removeItem("wetrun_tutorial_step");
  });
  await page.goto("./");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
}

test.describe("Veteran speed", () => {
  test.describe.configure({ timeout: 120_000 });

  test("resume costs one key: the cursor is already on CONTINUE", async ({ page }) => {
    await veteranProfile(page);
    // The autosave lands once a move commits, so mirror the CONTINUE walk
    // (ADR-0252) to the ICE node, then reload to the title with the save.
    await openMissionSelect(page);
    await enterForRunPhase(page, "matrix");
    await enterForPhase(page, "approach");
    await gotoIceNode(page);
    await waitForSave(page);
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);

    expect(await screen(page)).toBe("menu");
    // A save is not a milestone: no cold-open steals the first key.
    const coldOpen = await page.evaluate(() => window.wetrun?.getMenuColdOpenId?.() ?? null);
    expect(coldOpen).toBeNull();
    // Zero navigation keys: the recommendation is the first visible row.
    expect(await cursorKey(page)).toBe("continue");

    // One key. `continueRun` keeps `screen === "menu"` on purpose (the run is
    // keyed off `state != null`), so resume is proven by the phase, not the
    // screen — exactly the signal CONTINUE's own spec uses.
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => {
      const h = window as unknown as { wetrun?: { getPhase?(): string | null } };
      return h.wetrun?.getPhase?.() != null;
    });
    expect(await page.evaluate(() => window.wetrun?.getPhase?.() ?? null)).not.toBeNull();
  });

  test("the next contract is three keys from the menu", async ({ page }) => {
    await veteranProfile(page);
    // A fresh profile boots into the run flow (ADR-0315 Q6), not the menu.
    await ensureMenu(page);
    const keys = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getMenuOptionKeys?(): string[] } };
      return w.wetrun?.getMenuOptionKeys?.() ?? [];
    });
    // A funded-or-fresh veteran starts on NEW RUN, so no navigation keys.
    expect(await cursorKey(page)).toBe("new_run");

    let cost = 0;
    // Menu → jockey select.
    await page.keyboard.press("Enter");
    cost += 1;
    await waitForScreen(page, "jockey_select");
    // Jockey → the run's prologue.
    await page.keyboard.press("Enter");
    cost += 1;
    await waitForScreen(page, "graphic_novel");
    // ESC skips the story (ADR-0317), not the run → the board.
    await page.keyboard.press("Escape");
    cost += 1;
    await waitForScreen(page, "mission_select");

    expect(await screen(page)).toBe("mission_select");
    expect(cost).toBeLessThanOrEqual(3);
    expect(keys.length).toBeGreaterThan(0);
  });
});
