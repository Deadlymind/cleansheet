// The home page: the wash on the line, the stain guide, the folded column and the five files.
import { expect, test } from "@playwright/test";
import { overflow, settle, shoot, sizes, watch } from "./site";

test("washes the hanging table with the keyboard alone", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await settle(page);
  const handle = page.getByRole("slider", { name: "Pull the washing line" });
  await handle.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(handle).toHaveAttribute("aria-valuetext", "2 of 7 steps done");
  await page.waitForTimeout(500);
  await shoot(page, "home-wash-foam");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(450);
  await shoot(page, "home-wash-iron");
  await page.keyboard.press("End");
  const table = page.getByRole("table", { name: "The table on the washing line" });
  await expect(table.getByRole("row")).toHaveCount(8);
  await expect(table.getByRole("row").nth(3)).toHaveText("Paz GarcíaNew York+121255501872026-02-28312.00");
  await page.waitForTimeout(1900);
  await shoot(page, "home-wash-done");
  await page.keyboard.press("Home");
  await expect(table.getByRole("row")).toHaveCount(12);
  expect(problems).toEqual([]);
});

test("runs by itself, leaves out what is switched off, and opens the result in the editor", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const dates = page.getByRole("switch", { name: /Dates/ });
  await dates.click();
  await expect(dates).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "Wash this table" }).click();
  const open = page.getByRole("link", { name: "Open this table in the editor" });
  await expect(open).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("stains stay in")).toBeVisible();
  await shoot(page, "home-wash-without-dates");
  await expect(open).toHaveAttribute("href", "/editor/?sample=socks&wash=letters,spaces,blankRows,similar,phones,doubles");
});

test("can be pulled with the mouse", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const handle = page.getByRole("slider", { name: "Pull the washing line" });
  const box = await handle.boundingBox();
  if (!box) throw new Error("The handle is not on the page");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 420, y, { steps: 12 });
  await page.waitForTimeout(260);
  await shoot(page, "home-wash-pulled");
  await page.mouse.up();
  const stage = Number(await handle.getAttribute("aria-valuenow"));
  expect(stage).toBeGreaterThan(1);
  expect(stage).toBeLessThan(5);
  // Let go, it rests at the knot next to it.
  const track = await page.locator(".track").boundingBox();
  if (!track) throw new Error("The rope is not on the page");
  const knot = track.x + (stage / 7) * (track.width - box.width);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.x ?? 0) - knot)).toBeLessThan(2);
});

test("shows the column it works on when the screen is narrow", async ({ page }) => {
  await page.setViewportSize(sizes.phone);
  await page.goto("/");
  await settle(page);
  const handle = page.getByRole("slider", { name: "Pull the washing line" });
  await handle.scrollIntoViewIfNeeded();
  await handle.focus();
  for (let step = 0; step < 5; step += 1) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(900);
  await shoot(page, "home-wash-phone");
  await expect.poll(() => page.locator(".line-scroll").evaluate((box) => box.scrollLeft)).toBeGreaterThan(100);
});

test("cleans what is typed into the stain guide", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.getByLabel("Before: Phone numbers").fill("0044 20 7946 0102\n(020) 7946-0103");
  await expect(page.getByLabel("After: Phone numbers")).toHaveText("+442079460102+442079460103");
  await page.getByLabel("Before: Stray spaces").fill("   ");
  await expect(page.getByLabel("After: Stray spaces")).toHaveText("empty");
});

test("folds a column open, before and after the wash", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await settle(page);
  await page.getByRole("tab", { name: "Joined" }).click();
  const panel = page.getByRole("tabpanel");
  await expect(panel).toContainText("Written in 15 ways");
  await page.getByRole("button", { name: "After the wash" }).click();
  await expect(panel).toContainText("Written in 1 way");
  await panel.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await shoot(page, "home-fold-dates");
  await page.keyboard.press("Tab");
  await page.getByRole("tab", { name: "Joined" }).press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Phone" })).toBeFocused();
  await expect(panel).toContainText("+12125550143");
  expect(problems).toEqual([]);
});

for (const [width, height] of [[1024, 768], [768, 1024], [360, 740]] as const) {
  test(`has room at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [name, route] of [["home", "/"], ["editor", "/editor/"], ["batch", "/batch/"]] as const) {
      await page.goto(route);
      await settle(page, 1200);
      await shoot(page, `${name}-${width}`);
      expect(await overflow(page), route).toEqual([]);
    }
  });
}

test("has its buttons where the other apps have them", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const parts = { design: ".ld-design", language: ".ld-lang:not(.ld-design)", theme: '[aria-label="Change theme"]', menu: ".top-menu", loadout: ".k-loadout" };
  /** The buttons that can be seen, from the name to the edge of the screen. */
  const order = async () => {
    const places = await Promise.all(Object.entries(parts).map(async ([name, part]) => ({ name, x: (await page.locator(`.top-tools ${part}`).boundingBox())?.x })));
    return places.filter(({ x }) => x !== undefined).sort((one, other) => (one.x ?? 0) - (other.x ?? 0)).map(({ name }) => name);
  };
  expect(await order()).toEqual(["design", "language", "theme", "loadout"]);
  await page.setViewportSize(sizes.phone);
  expect(await order()).toEqual(["language", "theme", "menu", "loadout"]);
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link")).toHaveText(["Editor", "Many files", "FAQ", "Privacy", "Classic design"]);
  await settle(page, 300);
  await shoot(page, "home-phone-menu");
});

test("shows the way when a page does not exist", async ({ page }) => {
  for (const [theme, size] of [["light", sizes.desktop], ["dark", sizes.phone]] as const) {
    await page.setViewportSize(size);
    const answer = await page.goto(`/no-such-page/?theme=${theme}`);
    expect(answer?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This sheet blew off the line");
    await settle(page, 1500);
    await shoot(page, `lost-${theme}`);
    expect(await overflow(page)).toEqual([]);
  }
  await page.getByRole("link", { name: "Open the editor" }).click();
  await expect(page).toHaveURL(/\/editor\/$/);
});

test("washes five files with one programme", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.getByRole("button", { name: "Wash all five" }).click();
  await expect(page.getByRole("link", { name: "Do this with your files" })).toBeVisible({ timeout: 20_000 });
  await page.locator(".five").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await shoot(page, "home-five-done");
});
