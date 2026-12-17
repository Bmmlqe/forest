import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import { readFileSync, existsSync } from "node:fs";
import { C } from "../shared/engine";
for (const [width, height] of [
  [375, 667],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1440, 900],
]) {
  test("responsive " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText("Harvest Scheduling");
    await page.waitForTimeout(300);
    await page.screenshot({ path: "test-results/welcome" + width + ".png" });
    await page.getByPlaceholder("Your name").fill("Léa");
    await page.keyboard.press("Enter");
    await expect(page.locator(".tile")).toHaveCount(C.rows * C.columns);
    await page.waitForTimeout(350);
    await page.screenshot({ path: "test-results/game" + width + ".png" });
    expect(
      await page.evaluate(
        () =>
          document.body.scrollWidth <= innerWidth &&
          document.body.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    expect(
      (await page.locator(".tile").first().boundingBox())!.width,
    ).toBeGreaterThan(43);
  });
}
const path = "analysis/private/secrets.json";
test("private presenter", async ({ page }) => {
  test.skip(!existsSync(path));
  await page.goto("/presenter");
  await page
    .getByLabel("Presenter key")
    .fill(JSON.parse(readFileSync(path, "utf8")).PRESENTER_KEY);
  await page.getByText("Open solution").click();
  await expect(page.locator(".board")).toBeVisible();
});
test("three-period game, permanent cuts, recovery, replay and public QR", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const tile = (i: number) => page.locator(".board button").nth(i);
  await expect(page.locator("a[href*='legacy']")).toHaveCount(0);
  await btn("How to play").click();
  await expect(page.locator("dialog")).toContainText("3 periods");
  await expect(page.locator("dialog")).toContainText("only once");
  await expect(page.locator("dialog")).not.toContainText(
    /regrow|sapling|Period 4|legacy/i,
  );
  await btn("Got it").click();
  await page.getByPlaceholder("Your name").fill("Caroline");
  await btn("Play").click();
  await expect(page.locator("header")).toContainText("Period 1 of 3");
  await tile(0).click();
  await tile(8).click();
  await tile(16).click();
  await expect(page.getByRole("status")).toContainText("Maximum 2");
  await btn("Undo").click();
  await tile(1).click();
  await page.reload();
  await expect(page.locator(".score")).toHaveText("9");
  await btn("Next period").click();
  await expect(page.locator("header")).toContainText("Period 2 of 3");
  await tile(0).click();
  await expect(page.getByRole("status")).toContainText("Already harvested");
  await tile(2).click();
  await tile(3).click();
  await expect(page.locator(".score")).toHaveText("14");
  await btn("Next period").click();
  await expect(page.locator("header")).toContainText("Period 3 of 3");
  await expect(page.locator(".spent")).toHaveCount(4);
  await expect(page.locator(".regrown")).toHaveCount(0);
  await tile(0).click();
  await expect(page.getByRole("status")).toContainText("Already harvested");
  await tile(4).click();
  await tile(5).click();
  await btn("Finish").click();
  await expect(page.locator(".ranks")).toContainText("#");
  await expect(page.locator(".score")).toHaveText("24");
  await expect(page.locator("main")).not.toHaveClass("ending");
  await btn("Review strategy").click();
  await btn("Next period").click();
  await btn("Next period").click();
  await expect(btn("Next period")).toBeDisabled();
  await expect(page.locator(".marked")).toHaveCount(2);
  await btn("Back to results").click();
  await btn("Leaderboard").click();
  await expect(page.locator(".mine")).toContainText("Caroline");
  await btn("QR code").click();
  await page.setViewportSize({ width: 1440, height: 900 });
  const png = PNG.sync.read(await page.locator("aside svg").screenshot());
  expect(
    jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data,
  ).toEqual(page.url());
});
test("direct routes isolate recovery, including old browser keys", async ({
  page,
  request,
}) => {
  const legacy = await page.goto("/legacy");
  expect(legacy?.headers()["x-robots-tag"]).toContain("noindex");
  await page.getByPlaceholder("Your name").fill("Taylor");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.locator(".board button").nth(0).click();
  expect(await page.evaluate(() => localStorage.getItem("game"))).toBeTruthy();
  const main = await page.goto("/");
  expect(main?.headers()["x-robots-tag"]).toBeUndefined();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.locator(".board button").nth(3).click();
  for (const [url, periods, score] of [
    ["/legacy", 7, 5],
    ["/", 3, 1],
  ] as const) {
    await page.goto(url);
    await expect(page.locator("header")).toContainText(
      "Period 1 of " + periods,
    );
    await expect(page.locator(".score")).toHaveText(String(score));
  }
  expect((await request.get("/sitemap.xml")).status()).toBe(404);
  expect((await request.get("/unknown")).status()).toBe(404);
});
test("server uses separate leaderboards, histories and limits for one identity", async ({
  request,
  playwright,
}) => {
  const start = async (prefix: string, name: string) =>
    (
      await request.post(prefix + "/games", {
        data: { name, scenarioVersion: "forest-v4" },
      })
    ).json();
  const game = await start("/api", "Current");
  const old = await start("/api/legacy", "Previous");
  expect(game.scenarioVersion).toBe("forest-v5");
  expect(old.scenarioVersion).toBe("forest-v4");
  const main = "/api/games/" + game.id;
  const backup = "/api/legacy/games/" + old.id;
  const stranger = await playwright.request.newContext({
    baseURL: "http://localhost:8787",
  });
  expect((await stranger.get(main)).status()).toBe(403);
  await stranger.dispose();
  const post = (path: string, period: number, row: number[]) =>
    request.post(path + "/periods", { data: { period, row, score: 999 } });
  for (const path of ["/api/legacy/games/" + game.id, "/api/games/" + old.id]) {
    expect((await request.get(path)).status()).toBe(404);
    expect((await request.get(path + "/replay")).status()).toBe(404);
    expect((await post(path, 1, [3])).status()).toBe(404);
  }
  expect((await post(main, 1, [0, 8, 16])).status()).toBe(422);
  expect((await post(main, 1, [0, 1])).status()).toBe(200);
  expect((await post(main, 2, [0])).status()).toBe(422);
  expect((await post(main, 2, [2, 3])).status()).toBe(200);
  for (const res of await Promise.all([
    post(main, 3, [4, 5]),
    post(main, 3, [4, 5]),
  ]))
    expect((await res.json()).score).toBe(24);
  expect((await post(main, 4, [])).ok()).toBe(false);
  expect((await post(main, 3, [4])).status()).toBe(409);
  expect((await post(backup, 1, [0, 1])).status()).toBe(200);
  expect((await post(backup, 2, [2])).status()).toBe(422);
  for (let t = 2; t <= 7; t++)
    expect((await post(backup, t, t === 4 ? [0] : [])).ok()).toBe(true);
  for (const window of ["hour", "all"]) {
    for (const [prefix, name, score] of [
      ["/api", "Current", 24],
      ["/api/legacy", "Previous", 10],
    ]) {
      const res = await request.get(prefix + "/leaderboard?window=" + window);
      expect((await res.json()).own).toMatchObject({ name, score });
    }
  }
  for (const prefix of ["/api", "/api/legacy"]) {
    expect(
      (
        await request.post(prefix + "/presenter", { data: { key: "wrong" } })
      ).status(),
    ).toBe(403);
  }
});

test("only the final blocked selection ends play, even with standing trees", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByPlaceholder("Your name").fill("Alex");
  await page.keyboard.press("Enter");
  let submissions = 0;
  let submittedAt = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/periods")) {
      submissions++;
      submittedAt = Date.now();
    }
  });
  const cuts = [
    [
      0, 1, 3, 4, 6, 13, 14, 15, 17, 18, 27, 28, 29, 31, 32, 34, 42, 43, 45, 46,
      48,
    ],
    [2, 5, 7, 9, 11, 20, 21, 22, 24, 25, 35, 36, 38, 39, 41],
    [8, 10, 12, 19, 23, 30, 33, 40, 44],
  ];
  for (const [t, row] of cuts.entries()) {
    await expect(page.locator("header")).toContainText("Period " + (t + 1));
    for (const i of row) await page.locator(".board button").nth(i).click();
    if (t < 2) {
      await expect(page.locator("header")).toContainText("Period " + (t + 1));
      await page.getByRole("button", { name: "Next period" }).click();
    }
  }
  await expect(page.locator("header .score")).toHaveText("165");
  await expect(page.getByRole("button", { name: "Finish" })).toBeDisabled();
  await page.waitForFunction(() => {
    const board = document.querySelector(".play");
    return board && getComputedStyle(board).animationName === "fade-out";
  });
  await expect(page.locator(".results .score")).toHaveText("165");
  expect(Date.now() - submittedAt).toBeGreaterThanOrEqual(1900);
  await expect(page.locator(".results")).toHaveCSS("animation-name", "appear");
  await expect(page.locator(".ranks")).toContainText("#");
  await page.reload();
  await expect(page.locator(".results .score")).toHaveText("165");
  expect(submissions).toBe(3);
  await page.getByText("Review strategy").click();
  for (let i = 0; i < 2; i++) await page.getByLabel("Next period").click();
  await expect(page.locator(".marked")).toHaveCount(9);
  await expect(page.locator(".tile:not(.spent):not(.marked)")).toHaveCount(4);
});

test("a failed automatic submission keeps the last draft for recovery", async ({
  page,
}) => {
  await page.goto("/");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByPlaceholder("Your name").fill("Jules");
  await page.keyboard.press("Enter");
  for (let t = 0; t < 2; t++) {
    await page.getByText("Next period").click();
    await page.getByRole("button", { name: "Skip", exact: true }).click();
  }
  await expect(page.locator("header")).toContainText("Period 3");
  await page.route("**/periods", (r) => r.abort(), { times: 1 });
  for (const i of [
    0, 1, 3, 4, 6, 13, 14, 15, 17, 18, 27, 28, 29, 31, 32, 34, 42, 43, 45, 46,
    48,
  ])
    await page.locator(".board button").nth(i).click();
  await expect(page.getByRole("status")).toContainText("Connection lost");
  const score = await page.locator("header .score").textContent();
  await page.reload();
  await expect(page.locator(".results .score")).toHaveText(score!);
  await expect(page.locator(".results")).toHaveCSS("animation-name", "none");
});

test("the direct score page leaves an active game and its undo history intact", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByPlaceholder("Your name").fill("Alex");
  await page.keyboard.press("Enter");
  const tile = (i: number) => page.locator(".board button").nth(i);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await tile(0).click();
  await button("Next period").click();
  await expect(page.locator("header")).toContainText("Period 2");
  await tile(1).click();
  await expect(page.locator("header .score")).toHaveText("10");

  const games: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/api/games")) games.push(req.url());
  });
  const home = page.url();
  await page.goto("/score");
  await expect(
    page.getByRole("heading", { name: "Leaderboard" }),
  ).toBeVisible();
  await page.reload();
  await expect(button("Last hour")).toHaveAttribute("aria-pressed", "true");
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/leaderboard?window=all") && r.ok(),
    ),
    button("All time").click(),
  ]);
  await button("QR code").click();
  const png = PNG.sync.read(await page.locator("aside svg").screenshot());
  expect(
    jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data,
  ).toEqual(home);
  await button("‹ Back").click();
  expect(games).toEqual([]);
  await button("‹ Back").click();
  await expect(page).toHaveURL(home);
  await expect(page.locator("header")).toContainText("Period 2");
  await expect(page.locator("header .score")).toHaveText("10");
  await page.goto("/score/");
  await button("Play").click();
  await expect(page).toHaveURL(home);
  await expect(page.locator("header .score")).toHaveText("10");
  await button("Undo").click();
  await expect(page.locator("header .score")).toHaveText("5");
});
