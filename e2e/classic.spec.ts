// The classic design keeps nothing, so nothing has to move from there. What counts is that no work is lost on the
// way from one design to the other. Runs with both designs behind the real web server.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { button, type Design, listen, open, press, shows, stored } from "./both/steps";
import { cell, file, label, looked, steps } from "./desk";

const name = (page: Page) => page.getByRole("heading", { level: 1 });
/** From here on the page may go at any time. */
const kept = (page: Page) => expect(page.getByText("Kept in this browser")).toBeVisible();
const field = (page: Page) => page.getByRole("textbox", { name: /^Edit / });
const choose = (page: Page, title: string, text: string) => page.locator('input[type="file"]').first().setInputFiles(file(title, text));
async function openPets(page: Page): Promise<void> {
  await open(page, "/editor/", "new");
  await looked(page);
  await choose(page, "pets.csv", "Name,Kind\n Milo ,cat\nRex,dog\n");
  await expect(name(page)).toHaveText("pets.csv");
  await looked(page);
}
/** Presses the button of a page with open work: the other design comes in a tab of its own. */
async function pressBeside(context: BrowserContext, page: Page, here: Design): Promise<Page> {
  const opened = context.waitForEvent("page");
  await button(page, here).filter({ visible: true }).first().click();
  const beside = await opened;
  await shows(beside, here === "new" ? "classic" : "new");
  await shows(page, here);
  return beside;
}

test("work in the new design outlives a look at the classic one", async ({ page }) => {
  const faults = listen(page);
  await openPets(page);
  await kept(page);
  await label(page).getByRole("button", { name: "Wash this table" }).click();
  await expect(steps(page).getByRole("listitem")).toHaveCount(1);
  // Left in the middle of writing.
  await cell(page, 1, 0).dblclick();
  await field(page).fill("Rexy");
  await press(page, "new");
  await expect(page.locator('input[type="file"]').first()).toBeAttached();
  expect(await stored(page)).toEqual({});
  await press(page, "classic");
  await expect(name(page)).toHaveText("pets.csv");
  await expect(cell(page, 1, 0)).toHaveText("Rexy");
  await expect(cell(page, 0, 0)).toHaveText("Milo");
  await expect(steps(page).getByRole("listitem")).toHaveCount(2);
  expect(faults).toEqual([]);
});

test("a table in the classic design stays open beside the new one", async ({ page, context }) => {
  const faults = listen(page);
  await openPets(page);
  await kept(page);
  await open(page, "/editor/", "classic");
  await choose(page, "birds.csv", "Name,Kind\n Pip ,owl\nTil,crow\nTil,crow\n");
  const bird = (text: string) => page.getByRole("gridcell", { name: text, exact: true });
  await expect(bird("Til")).toHaveCount(2);
  await page.getByRole("button", { name: /^Quick clean/ }).click();
  await expect(bird("Til")).toHaveCount(1);
  const beside = await pressBeside(context, page, "classic");
  // There is the table from before, and here the one that is open.
  await expect(name(beside)).toHaveText("pets.csv");
  await expect(cell(beside, 1, 0)).toHaveText("Rex");
  await expect(bird("Til")).toHaveCount(1);
  await expect(bird("Pip")).toHaveCount(1);
  expect(await stored(page)).toEqual({});
  expect(faults).toEqual([]);
});

test("the bar of the classic editor is no higher with the button, also beside an open table", async ({ page }) => {
  const higher: string[] = [];
  for (const language of ["en", "de", "ru", "ar"]) {
    await page.setViewportSize({ width: 1024, height: 800 });
    await open(page, `/editor/?lang=${language}`, "classic");
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await page.getByRole("button", { name: /\.xlsx/ }).click();
    await expect(page.getByRole("grid")).toBeVisible();
    for (const width of [344, 360, 390, 640, 768, 900, 960, 1024, 1060, 1180, 1240, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const [now, before] = await page.evaluate(() => {
        const bar = document.querySelector("header") as HTMLElement;
        const button = bar.querySelector(".ld-design") as HTMLElement;
        const group = button.parentElement as HTMLElement;
        const now = bar.getBoundingClientRect().height;
        // As it was before there was a button, with its wider gaps.
        button.style.setProperty("display", "none", "important");
        if (innerWidth >= 640) for (const [part, gap] of [[bar, "12px"], [group, "4px"]] as const) part.style.setProperty("column-gap", gap, "important");
        const before = bar.getBoundingClientRect().height;
        button.style.removeProperty("display");
        for (const part of [bar, group]) part.style.removeProperty("column-gap");
        return [now, before];
      });
      if (now > before) higher.push(`${language} ${width}: ${before} to ${now}`);
    }
  }
  expect(higher).toEqual([]);
});

test("work that this browser cannot keep is not left behind", async ({ page, context }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException("No room", "QuotaExceededError");
    };
  });
  await openPets(page);
  await expect(page.getByText("Not kept: this browser gives the page no room")).toBeVisible();
  await cell(page, 1, 0).dblclick();
  await field(page).fill("Rexy");
  await field(page).press("Enter");
  await pressBeside(context, page, "new");
  await expect(name(page)).toHaveText("pets.csv");
  await expect(cell(page, 1, 0)).toHaveText("Rexy");
});

test("the classic design never runs two phone numbers together", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  await choose(page, "calls.csv", "Name,Phone\nAnn,555-0101 / 555-0102\nBob,(020) 7946-0123\nCem,030 / 1234567\n");
  const said = (text: string) => page.getByRole("gridcell", { name: text, exact: true });
  await expect(said("555-0101 / 555-0102")).toBeVisible();
  await page.getByRole("button", { name: /^Clean phone numbers/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Apply", exact: true }).click();
  await expect(said("02079460123")).toBeVisible();
  await expect(said("0301234567")).toBeVisible();
  await expect(said("555-0101 / 555-0102")).toBeVisible();
  expect(faults).toEqual([]);
});
