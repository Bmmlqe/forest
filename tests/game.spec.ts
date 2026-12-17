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
test("play, recover, finish, review, project and decode QR", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("How to play").click();
  await btn("Got it").click();
  await page.getByPlaceholder("Your name").fill("Simone");
  await btn("Play").click();
  const tile = (i: number) => page.locator(".board button").nth(i);
  await expect(page.locator("header")).toContainText("Period 1 of 7");
  const widths = await page
    .locator(".board .spot")
    .evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).width));
  expect(new Set(widths).size).toBe(1);
  const ground = () =>
    tile(1).evaluate((n) => getComputedStyle(n).backgroundColor);
  const initialGreen = await ground();
  await tile(0).click();
  await tile(8).click();
  await tile(16).click();
  await expect(page.getByRole("status")).toContainText("Maximum");
  await btn("Undo").click();
  await expect(page.locator(".score")).toHaveText("5");
  await page.reload();
  await expect(tile(0)).toHaveClass(/cut/);
  await page.route("**/periods", (r) => r.abort(), { times: 1 });
  await btn("Next period").click();
  await expect(page.getByRole("status")).toContainText("Connection");
  await btn("Next period").click();
  await expect(tile(1).locator(".spot")).toHaveCount(5);
  await expect.poll(ground).toBe(initialGreen);
  await expect(tile(1).locator(".spot").first()).toHaveCSS("opacity", "1");
  await page.waitForTimeout(350);
  await page.screenshot({ path: "test-results/period-two.png" });
  await tile(1).click();
  await expect(tile(1)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".score")).toHaveText("10");
  await tile(2).click();
  await expect(page.getByRole("status")).toContainText("Maximum 2");
  await expect(tile(2)).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(tile(0).locator("ellipse")).toHaveCount(5);
  await expect(tile(1)).toHaveClass(/cut/);
  await btn("Next period").click();
  for (let t = 3; t <= C.periods; t++) {
    await expect(page.locator("header")).toContainText("Period " + t);
    await expect(page.locator(".board small")).toHaveCount(0);
    if (t === 3) {
      await expect(tile(0)).toHaveClass(/regrown/);
      await expect(tile(0).locator(".pine")).toHaveCount(1);
      await expect(tile(1).locator("ellipse")).toHaveCount(5);
      await page.waitForTimeout(350);
      await page.screenshot({ path: "test-results/period-three.png" });
      await tile(0).click();
      await expect(page.getByRole("status")).toContainText("Ready in Period 4");
      await tile(2).click();
      await expect(tile(2)).toHaveClass(/cut/);
      await btn("Undo").click();
    }
    if (t === 4 || t === 7) {
      if (t === 4) await expect(tile(1)).toHaveClass(/regrown/);
      await expect(tile(0)).not.toHaveClass(/regrown/);
      await expect(tile(0).locator(".pine")).toHaveCount(1);
      await tile(0).click();
      await expect(page.locator(".score")).toHaveText(t === 4 ? "11" : "12");
      await btn(t === 4 ? "Next period" : "Finish").click();
      continue;
    }
    await btn(t === C.periods ? "Finish" : "Next period").click();
    await btn("Skip").click();
  }
  await expect(page.locator(".ranks")).toContainText("#");
  await page.reload();
  await expect(page.locator(".score")).toHaveText("12");
  await btn("Review strategy").click();
  await expect(page.locator(".marked")).toHaveCount(1);
  await btn("Next period").click();
  await expect(tile(0)).toHaveClass(/old/);
  await btn("Next period").click();
  await expect(tile(0)).toHaveClass(/regrown/);
  await btn("Back to results").click();
  await btn("Leaderboard").click();
  await expect(page.locator(".mine")).toContainText("Simone");
  await btn("All time").click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await btn("Present").click();
  const png = PNG.sync.read(await page.locator("aside svg").screenshot());
  expect(
    jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data,
  ).toEqual(page.url());
});
test("server ownership, concurrent submissions and score integrity", async ({
  request,
  playwright,
}) => {
  const res = await request.post("/api/games", { data: { name: "Mia" } });
  expect(res.ok()).toBeTruthy();
  const url = "/api/games/" + (await res.json()).id;
  const stranger = await playwright.request.newContext({
    baseURL: "http://localhost:8787",
  });
  expect((await stranger.get(url)).status()).toBe(403);
  await stranger.dispose();
  const submit = (period: number, row: number[]) =>
    request.post(url + "/periods", { data: { period, row, score: 999 } });
  for (const row of [[0, 0], [0, 1, 2], [0, 8, 16], [-1]])
    expect((await submit(1, row)).status()).toBe(422);
  const responses = await Promise.all([submit(1, [0]), submit(1, [0])]);
  for (const response of responses)
    expect(await response.json()).toMatchObject({
      plan: [[0]],
      score: C.forest[0],
    });
  expect((await submit(1, [2])).status()).toBe(409);
  expect((await submit(2, [1, 2])).status()).toBe(422);
  expect((await submit(2, [8, 16])).status()).toBe(422);
  expect((await submit(2, [1])).status()).toBe(200);
  expect((await submit(3, [0])).status()).toBe(422);
  for (let t = 3; t <= C.periods; t++)
    expect((await submit(t, t === 4 || t === 7 ? [0] : [])).ok()).toBeTruthy();
  expect((await submit(C.periods, [2])).status()).toBe(409);
  expect((await submit(C.periods + 1, [])).ok()).toBeFalsy();
  expect((await (await request.get(url + "/replay")).json()).score).toBe(12);
  expect(
    (await request.post("/api/presenter", { data: { key: "wrong" } })).status(),
  ).toBe(403);
});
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
