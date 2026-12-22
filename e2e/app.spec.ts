// The workspace: opening files, washing them, writing in the table, every tool, and what comes out.
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { copied, paste } from "./paste";
import { overflow, settle, shoot, sizes, watch } from "./site";

type Upload = { name: string; mimeType: string; buffer: Buffer };
const file = (name: string, text: string | Buffer): Upload => ({ name, mimeType: "text/csv", buffer: typeof text === "string" ? Buffer.from(text) : text });
const pets = file("pets.csv", "Name,Kind,Age\nMilo,cat,3\nRex,dog,5\nKiwi,bird,1\n");

const table = (page: Page) => page.getByRole("grid", { name: "Table" });
const label = (page: Page) => page.getByRole("complementary", { name: "Wash programme" });
const steps = (page: Page) => label(page).getByRole("region", { name: "Steps done" });
const size = (page: Page) => page.locator(".status-size");
const cell = (page: Page, row: number, column: number) => page.locator(`[id$="-cell-${row}-${column}"] .grid-text`);
const headings = (page: Page) => table(page).locator(".grid-name > span:first-child");

const looked = (page: Page) => expect(label(page).getByText(/stains? left|All clean/)).toBeVisible({ timeout: 20_000 });
async function open(page: Page, sample = "socks"): Promise<void> {
  await page.goto(`/editor/?sample=${sample}`);
  await looked(page);
  await settle(page);
}
async function upload(page: Page, ...files: Upload[]): Promise<void> {
  await page.goto("/editor/");
  await looked(page);
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(files[0].name, { timeout: 20_000 });
  await looked(page);
}
/** Opens a tool from the bar above the table. */
async function tool(page: Page, group: string, name: string): Promise<void> {
  await page.getByRole("group", { name: "Tools" }).getByRole("button", { name: group }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
  await expect(label(page).getByRole("heading", { level: 2, name })).toBeVisible();
}
/** The button that ends a tool has the name of the tool. */
const apply = (page: Page, name: string) => label(page).getByRole("button", { name, exact: true }).click();
async function saved(page: Page, press: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const [made] = await Promise.all([page.waitForEvent("download"), press()]);
  return { name: made.suggestedFilename(), bytes: readFileSync(await made.path()) };
}
/** The clean file as lines, without the mark that Excel wants in front. */
async function lines(page: Page): Promise<string[]> {
  const { bytes } = await saved(page, () => page.keyboard.press("ControlOrMeta+s"));
  return bytes.toString("utf8").replace(/^\ufeff/, "").split("\r\n");
}

test("washes a table with one button, and takes it back", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("odd-sock-society.csv");
  await expect(size(page)).toContainText("164 rows");
  await shoot(page, "app-open");
  await label(page).getByRole("button", { name: "Wash this table" }).click();
  await expect(size(page)).toContainText("145 rows");
  await expect(steps(page).getByRole("listitem")).toHaveCount(12);
  await expect(cell(page, 2, 0)).toHaveText("Paz García");
  await expect(cell(page, 2, 2)).toHaveText("+12125550187");
  await settle(page, 500);
  await shoot(page, "app-washed");
  // Every step has a switch of its own.
  const doubles = steps(page).getByRole("switch", { name: "Remove duplicates" });
  await doubles.click();
  await expect(size(page)).toContainText("156 rows");
  await expect(doubles).toHaveAttribute("aria-checked", "false");
  await doubles.click();
  await expect(size(page)).toContainText("145 rows");
  for (let step = 0; step < 3; step += 1) await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(size(page)).toContainText("164 rows");
  await expect(steps(page)).toBeHidden();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(size(page)).toContainText("145 rows");
  const { name, bytes } = await saved(page, () => page.keyboard.press("ControlOrMeta+s"));
  expect(name).toBe("odd-sock-society-cleaned.csv");
  const text = bytes.toString("utf8");
  expect(text.startsWith("\ufeffMember,Town,Phone,Joined,Odd socks,Dues,Email,Best sock\r\nNell Fairweather,New York,+12125550143,2026-01-15,7,12.00,nell@example.org,the striped one\r\n")).toBe(true);
  expect(text.trimEnd().split("\r\n")).toHaveLength(146);
  expect(problems).toEqual([]);
});

test("is written in with the keyboard alone, and keeps the work after a reload", async ({ page }) => {
  const problems = watch(page);
  await upload(page, pets);
  await table(page).focus();
  await page.keyboard.type("Minka");
  await page.keyboard.press("Enter");
  await expect(cell(page, 0, 0)).toHaveText("Minka");
  await page.keyboard.press("F2");
  await page.keyboard.type("y");
  await settle(page, 400);
  await shoot(page, "app-writing");
  await page.keyboard.press("Tab");
  await expect(cell(page, 1, 0)).toHaveText("Rexy");
  // Tab went on to the next cell.
  await page.keyboard.press("Delete");
  await expect(cell(page, 1, 1)).toHaveText("");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(cell(page, 1, 1)).toHaveText("dog");
  await page.keyboard.press("Enter");
  await page.keyboard.type("not this");
  await page.keyboard.press("Escape");
  await expect(cell(page, 1, 1)).toHaveText("dog");
  // Two cells are copied to another place.
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.getByText("2 cells selected")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+c");
  await expect(page.getByText("Copied 2 cells")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ControlOrMeta+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(cell(page, 2, 0)).toHaveText("dog");
  await expect(cell(page, 2, 1)).toHaveText("5");
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+Space");
  await expect(page.getByText("1 row selected")).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(size(page)).toContainText("2 rows");
  await expect(page.getByText("Kept in this browser")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.reload();
  await looked(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("pets.csv");
  await expect(size(page)).toContainText("2 rows");
  expect(await lines(page)).toEqual(["Name,Kind,Age", "Minka,cat,3", "Rexy,dog,5"]);
  expect(problems).toEqual([]);
});

test("opens cells that were copied in a spreadsheet", async ({ page }) => {
  const problems = watch(page);
  const name = page.getByRole("heading", { level: 1 });
  await page.goto("/");
  await settle(page);
  await paste(page, "Name\tTown\r\n Ada \tYork\r\nBo\tLeeds\r\n");
  await page.waitForURL("**/editor/");
  await expect(name).toHaveText("Pasted table.csv", { timeout: 20_000 });
  await looked(page);
  await expect(headings(page)).toHaveText(["Name", "Town"]);
  await expect(size(page)).toContainText("2 rows");
  // In a table of one's own they go into the cells, and can still become a table.
  await paste(page, "Name\tTown\r\nCy\tHove\r\nDi\tDeal\r\n");
  await expect(cell(page, 1, 1)).toHaveText("Hove");
  await expect(page.getByText("The part that would have been outside the table was left out.")).toBeVisible();
  await page.getByRole("button", { name: "Open it as a table of its own" }).click();
  await expect(cell(page, 1, 1)).toHaveText("Deal", { timeout: 20_000 });
  await looked(page);
  expect(await lines(page)).toEqual(["Name,Town", "Cy,Hove", "Di,Deal"]);
  // Nobody wants to mend the sample with them.
  await open(page, "contacts");
  await paste(page, "Pet\tAge\r\nMilo\t3\r\n");
  await expect(name).toHaveText("Pasted table.csv", { timeout: 20_000 });
  await expect(headings(page)).toHaveText(["Pet", "Age"]);
  const fromMenu = async () => {
    await name.getByRole("button").click();
    await page.getByRole("menuitem", { name: "Paste a table" }).click();
  };
  await copied(page, null);
  await fromMenu();
  await expect(page.getByText("The browser did not let this page see what you have copied.")).toBeVisible();
  await copied(page, "only a word");
  await fromMenu();
  await expect(page.getByText("What you have copied is no table.")).toBeVisible();
  await copied(page, "Tea;Cups\nGreen;2\nMint;4\n");
  await fromMenu();
  await expect(headings(page)).toHaveText(["Tea", "Cups"], { timeout: 20_000 });
  expect(problems).toEqual([]);
});

test("keeps the work of two tabs apart", async ({ page, context }) => {
  const problems = watch(page);
  const name = (tab: Page) => tab.getByRole("heading", { level: 1 });
  const write = async (tab: Page, text: string) => {
    await cell(tab, 0, 0).click();
    await tab.keyboard.type(text);
    await tab.keyboard.press("Enter");
    await expect(cell(tab, 0, 0)).toHaveText(text);
    // A change is stored after a short pause.
    await tab.waitForTimeout(1300);
  };
  await upload(page, pets);
  await write(page, "Minka");
  const second = await context.newPage();
  await second.goto("/editor/");
  await expect(name(second)).toHaveText("pets.csv", { timeout: 20_000 });
  await looked(second);
  // What happens in the first second counts as the app's own doing.
  await second.waitForTimeout(1200);
  await second.locator('input[type="file"]').first().setInputFiles(file("towns.csv", "Town,People\nHove,90\n"));
  await expect(name(second)).toHaveText("towns.csv", { timeout: 20_000 });
  await looked(second);
  await write(second, "Hastings");
  await write(page, "Momo");
  // The next visit begins with what was changed last, and offers the work of the other tab.
  await second.goto("/editor/");
  await expect(name(second)).toHaveText("pets.csv", { timeout: 20_000 });
  await expect(cell(second, 0, 0)).toHaveText("Momo");
  await second.getByRole("button", { name: "Show the other one" }).click();
  await expect(name(second)).toHaveText("towns.csv", { timeout: 20_000 });
  await expect(cell(second, 0, 0)).toHaveText("Hastings");
  await looked(second);
  await second.getByRole("button", { name: "Switch back" }).click();
  await expect(name(second)).toHaveText("pets.csv", { timeout: 20_000 });
  await expect(cell(second, 0, 0)).toHaveText("Momo");
  expect(problems).toEqual([]);
});

test("moves, renames, sorts and resizes columns at their headings", async ({ page }) => {
  await upload(page, pets);
  await headings(page).nth(1).dblclick();
  const field = page.getByRole("textbox", { name: "Name of column 2" });
  await field.fill("Species");
  await field.press("Enter");
  await expect(headings(page)).toHaveText(["Name", "Species", "Age"]);
  // Escape leaves the name as it was.
  await headings(page).nth(0).dblclick();
  await page.getByRole("textbox", { name: "Name of column 1" }).fill("Nobody");
  await page.keyboard.press("Escape");
  await expect(headings(page)).toHaveText(["Name", "Species", "Age"]);
  const peg = await page.getByRole("button", { name: "Move Age" }).boundingBox();
  const first = await headings(page).nth(0).boundingBox();
  if (!peg || !first) throw new Error("The headings are not on the page");
  await page.mouse.move(peg.x + peg.width / 2, peg.y + peg.height / 2);
  await page.mouse.down();
  await page.mouse.move(first.x + 74, peg.y + 8, { steps: 10 });
  await page.waitForTimeout(350);
  await shoot(page, "app-column-dragged");
  await page.mouse.move(first.x + 4, peg.y + 8, { steps: 4 });
  await page.mouse.up();
  await expect(headings(page)).toHaveText(["Age", "Name", "Species"]);
  await table(page).focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect(headings(page)).toHaveText(["Name", "Age", "Species"]);
  await page.getByRole("button", { name: "Column options for Age" }).click();
  await shoot(page, "app-column-menu");
  await page.getByRole("menuitem", { name: "Sort A → Z" }).click();
  await expect(cell(page, 0, 0)).toHaveText("Kiwi");
  const head = table(page).getByRole("columnheader", { name: /Species/ });
  const before = (await head.boundingBox())?.width ?? 0;
  const grip = await head.locator(".grid-grip").boundingBox();
  if (!grip) throw new Error("There is nothing to pull at");
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 80, grip.y + grip.height / 2, { steps: 4 });
  await page.mouse.up();
  expect(((await head.boundingBox())?.width ?? 0) - before).toBeCloseTo(80, -1);
  expect(await lines(page)).toEqual(["Name,Age,Species", "Kiwi,1,bird", "Milo,3,cat", "Rex,5,dog"]);
});

test("shows what a tool would do before it does it", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  await tool(page, "Rows", "Remove duplicates");
  await expect(label(page).getByText("10 rows will go.")).toBeVisible();
  await settle(page, 400);
  await shoot(page, "app-duplicates");
  await label(page).getByRole("button", { name: "Show them" }).click();
  await expect(size(page)).toContainText("10 of 164 rows");
  await label(page).getByRole("button", { name: "Show all rows" }).click();
  await expect(size(page)).toContainText("164 rows");
  // The table shows a preview, so nobody can write in it.
  await cell(page, 0, 0).dblclick();
  await expect(page.getByText("Finish the tool first.")).toBeVisible();
  await apply(page, "Remove duplicates");
  await expect(size(page)).toContainText("154 rows");
  // The step can be changed later.
  await steps(page).getByRole("button", { name: /Remove duplicates/, exact: false }).first().click();
  await label(page).getByLabel("Ignore letter case").uncheck();
  await label(page).getByRole("button", { name: "Change this step" }).click();
  await expect(steps(page).getByRole("listitem")).toHaveCount(1);
  expect(problems).toEqual([]);
});

test("opens every tool", async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  const tools: [group: string, name: string, says: string | RegExp][] = [
    ["Rows", "Filter rows", "Tick one or more values above."],
    ["Rows", "Sort rows", "163 rows will move."],
    ["Columns", "Manage columns", "Nothing has changed yet."],
    ["Columns", "Split a column", "2 new columns"],
    ["Columns", "Join columns", "1 new column"],
    ["Columns", "Look up columns", "Choose the second table first."],
    ["Cells", "Trim whitespace", "92 cells will change."],
    ["Cells", "Merge similar values", /\d+ cells will change\.|Tick a group/],
    ["Cells", "Find & replace", "Type the text you want to find."],
    ["Cells", "Change case", "19 cells will change."],
    ["Cells", "Fill empty cells", "Select at least one column."],
    ["Cells", "Clear words for nothing", "34 cells will change."],
    ["Cells", "Repair garbled letters", "3 cells will change."],
    ["Formats", "Clean phone numbers", "156 cells will change."],
    ["Formats", "Write dates one way", "132 cells will change."],
    ["Formats", "Write numbers one way", "29 cells will change."],
  ];
  for (const [group, name, says] of tools) {
    await tool(page, group, name);
    await expect(label(page).getByRole("status")).toHaveText(says);
    if (name === "Write numbers one way") {
      // The two columns with numbers come first, the others on demand.
      await expect(label(page).getByRole("group", { name: "Number columns" }).getByRole("checkbox")).toHaveCount(2);
      await label(page).getByRole("button", { name: "Show all columns" }).click();
      await expect(label(page).getByRole("group", { name: "Number columns" }).getByRole("checkbox")).toHaveCount(9);
      await label(page).getByRole("button", { name: "Show fewer columns" }).click();
      await expect(label(page).getByRole("group", { name: "Number columns" }).getByRole("checkbox")).toHaveCount(2);
      // A page that has lost its focus listens to Escape as well.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    }
    if (name === "Sort rows") {
      // A menu closes before the panel does.
      await page.getByRole("group", { name: "Tools" }).getByRole("button", { name: "Cells" }).click();
      await expect(page.getByRole("menuitem", { name: "Change case" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menuitem", { name: "Change case" })).toBeHidden();
      await expect(label(page).getByRole("heading", { level: 2, name })).toBeVisible();
    }
    if (["Filter rows", "Write dates one way", "Write numbers one way", "Clean phone numbers", "Change case", "Trim whitespace"].includes(name)) {
      await settle(page, 300);
      await shoot(page, `app-tool-${name.toLowerCase().replaceAll(" ", "-")}`);
    }
    await page.keyboard.press("Escape");
    await expect(label(page).getByRole("heading", { level: 2, name: "Wash programme" })).toBeVisible();
  }
  // The two without options are done at once.
  await page.getByRole("group", { name: "Tools" }).getByRole("button", { name: "Rows" }).click();
  await page.getByRole("menuitem", { name: "Remove empty rows" }).click();
  await expect(size(page)).toContainText("156 rows");
});

test("merges spellings, and lets people choose the right one", async ({ page }) => {
  await open(page);
  await label(page).getByRole("button", { name: /Odd spellings.*Town/ }).click();
  await expect(label(page).getByText("59 cells will change.")).toBeVisible();
  await settle(page, 300);
  await shoot(page, "app-merge");
  // Typing mistakes are offered, but nobody decides about them but the visitor.
  const chicgo = label(page).getByRole("checkbox", { name: "Chicgo 5", exact: true });
  await expect(chicgo).not.toBeChecked();
  await chicgo.check();
  // The same mistake with a space behind it comes along: five cells and two.
  await expect(label(page).getByRole("checkbox", { name: "Chicgo 2", exact: true })).toBeChecked();
  await expect(label(page).getByText("66 cells will change.")).toBeVisible();
  // One spelling stays as it is: then the rule for all of its kind has to go.
  const loose = label(page).getByLabel(/^Also merge spellings/);
  await label(page).getByRole("checkbox", { name: "NEW YORK 3", exact: true }).uncheck();
  await expect(loose).not.toBeChecked();
  await expect(label(page).getByText("63 cells will change.")).toBeVisible();
  await loose.check();
  await expect(label(page).getByText("66 cells will change.")).toBeVisible();
  await label(page).getByRole("button", { name: "Use this: NEW YORK", exact: true }).click();
  await apply(page, "Merge similar values");
  await expect(steps(page).getByRole("listitem")).toHaveCount(1);
  await expect(cell(page, 2, 1)).toHaveText("NEW YORK");
});

test("filters, splits and joins", async ({ page }) => {
  await upload(page, file("staff.csv", "Name,Town,Pay\nAda Byron,Leeds,30\nBo Li,York,20\nCy Ames,Leeds,10\n"));
  await page.getByRole("button", { name: "Column options for Town" }).click();
  await page.getByRole("menuitem", { name: "Filter by this column" }).click();
  await label(page).getByRole("checkbox", { name: /^Leeds/ }).check();
  await expect(label(page).getByRole("status")).toHaveText("Matching rows: 2 of 3. Remaining rows: 2.");
  await apply(page, "Filter rows");
  await expect(size(page)).toContainText("2 rows");
  await tool(page, "Columns", "Split a column");
  // It starts with the column that is selected, and there is nothing to split in the towns.
  await expect(label(page).getByText("This sign is in none of the cells.")).toBeVisible();
  await label(page).getByRole("combobox", { name: "Column", exact: true }).selectOption({ label: "Name" });
  await label(page).getByLabel("Name of new column 1").fill("First");
  await label(page).getByLabel("Name of new column 2").fill("Last");
  await expect(cell(page, 0, 1)).toHaveText("Ada");
  await settle(page, 400);
  await shoot(page, "app-split");
  await apply(page, "Split a column");
  await expect(headings(page)).toHaveText(["First", "Last", "Town", "Pay"]);
  // Joining starts with the selected column and the one behind it.
  await cell(page, 0, 0).click();
  await tool(page, "Columns", "Join columns");
  await label(page).getByLabel("Name of the new column").fill("Who");
  await label(page).getByLabel("Put between them").selectOption({ label: "Comma" });
  await apply(page, "Join columns");
  await expect(headings(page)).toHaveText(["Who", "Town", "Pay"]);
  expect(await lines(page)).toEqual(["Who,Town,Pay", '"Ada,Byron",Leeds,30', '"Cy,Ames",Leeds,10']);
});

test("filters by day, and writes down everything it has changed", async ({ page }) => {
  await upload(page, file("visits.csv", "Name,Seen\n Milo ,2026-03-02\nRex,03/04/2026\nKiwi,12 March 2026\nBo,soon\n"));
  await tool(page, "Cells", "Trim whitespace");
  await apply(page, "Trim whitespace");
  await page.getByRole("button", { name: "Column options for Seen" }).click();
  await page.getByRole("menuitem", { name: "Filter by this column" }).click();
  await label(page).getByRole("combobox", { name: "Condition", exact: true }).selectOption({ label: "is on or after (date)" });
  await expect(label(page).getByRole("status")).toHaveText("Choose a day to compare with.");
  await label(page).getByLabel("Date", { exact: true }).fill("2026-03-10");
  await expect(label(page).getByRole("status")).toHaveText("Matching rows: 1 of 4. Remaining rows: 2.");
  // The 3rd of April or the 4th of March: that row stays, and the tool says why.
  await expect(label(page).getByRole("listitem").filter({ hasText: "03/04/2026" })).toContainText("3 April 2026 or 4 March 2026");
  await expect(label(page).getByRole("listitem").filter({ hasText: "soon" })).toBeVisible();
  await settle(page, 300);
  await shoot(page, "app-filter-date");
  await apply(page, "Filter rows");
  await expect(size(page)).toContainText("2 rows");
  await expect(steps(page).getByText("Keep if Seen is on or after March 10, 2026")).toBeVisible();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  const { name, bytes } = await saved(page, () => label(page).getByRole("button", { name: "Save a list of all changes" }).click());
  expect(name).toBe("visits-changes.csv");
  expect(bytes.toString("utf8")).toBe('\ufeffStep,Row,Column,Before,After\r\nTrim whitespace,1,Name," Milo ",Milo\r\nFilter rows,1,,Milo | 2026-03-02,\r\nFilter rows,4,,Bo | soon,');
});

test("does not wait for ever for a search pattern", async ({ page }) => {
  test.setTimeout(75_000);
  const problems = watch(page);
  await upload(page, file("codes.csv", `Name,Code\nMilo,${"a".repeat(64)}!\nRex,aab\n`));
  await tool(page, "Cells", "Find & replace");
  await label(page).getByLabel("Regular expression").check();
  const find = label(page).getByLabel("Find", { exact: true });
  await find.fill("^(a+)+$");
  const says = label(page).getByRole("status");
  await expect(says).toHaveText("This pattern takes too long. Try a simpler one.", { timeout: 30_000 });
  await expect(label(page).getByRole("button", { name: "Find & replace", exact: true })).toBeDisabled();
  await shoot(page, "app-slow-pattern");
  // The file is still open, and the next pattern is tried as usual.
  await find.fill("a+");
  await expect(says).toHaveText("2 cells will change.");
  await apply(page, "Find & replace");
  await expect(cell(page, 1, 1)).toHaveText("b");
  expect(await lines(page)).toEqual(["Name,Code", "Milo,!", "Rex,b"]);
  expect(problems).toEqual([]);
});

test("looks columns up in another sheet", async ({ page }) => {
  const problems = watch(page);
  await open(page, "orders");
  await expect(page.getByLabel("Worksheet")).toHaveValue("Q3 Orders");
  await tool(page, "Columns", "Look up columns");
  await label(page).getByRole("button", { name: "Worksheet “Sales Reps”" }).click();
  // Order numbers are nowhere in the second table, but the regions are.
  await expect(label(page).getByLabel("Look for the values of")).toHaveValue("c6");
  await expect(label(page).getByText(/rows have a match/)).toBeVisible();
  await settle(page, 300);
  await shoot(page, "app-lookup");
  await apply(page, "Look up columns");
  await expect(size(page)).toContainText("12 columns");
  // Every sheet keeps its own steps.
  await page.getByLabel("Worksheet").selectOption("Sales Reps");
  await expect(size(page)).toContainText("6 rows");
  await expect(steps(page)).toBeHidden();
  await page.getByLabel("Worksheet").selectOption("Q3 Orders");
  await expect(steps(page).getByRole("listitem")).toHaveCount(1);
  expect(problems).toEqual([]);
});

test("searches the rows", async ({ page }) => {
  await open(page, "contacts");
  await page.keyboard.press("ControlOrMeta+f");
  await page.keyboard.type("mumbai");
  await expect(page.getByText(/^\d+ of 77 rows$/).first()).toBeVisible();
  await expect(table(page).locator("mark").first()).toHaveText(/mumbai/i);
  await shoot(page, "app-search");
  await page.keyboard.type("xyz");
  await expect(page.getByText("No rows match your search.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(size(page)).toContainText("77 rows");
  await expect(table(page)).toBeFocused();
});

test("finds out how a file is written, and can be told better", async ({ page }) => {
  const text = "Mitgliederliste 2026\r\n\r\nName;Ort;Beitrag\r\nJörg Müller;Köln;12,50\r\nZoë Groß;Bönen;8,00\r\n";
  await upload(page, file("mitglieder.csv", Buffer.from(text, "latin1")));
  await expect(headings(page)).toHaveText(["Name", "Ort", "Beitrag"]);
  await expect(cell(page, 0, 0)).toHaveText("Jörg Müller");
  await page.locator(".status").getByRole("button", { name: /Windows-1252/ }).click();
  await expect(label(page).getByLabel("Columns are separated by")).toHaveValue(";");
  await settle(page, 300);
  await shoot(page, "app-reading");
  await label(page).getByLabel("There are no headings").check();
  await expect(headings(page).first()).toHaveText("Column 1");
  await label(page).getByRole("button", { name: "Find out again" }).click();
  await expect(headings(page)).toHaveText(["Name", "Ort", "Beitrag"]);
});

test("says what is wrong with a file and keeps the open one", async ({ page }) => {
  await open(page);
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles(file("broken.xlsx", "this is not a workbook"));
  await expect(page.getByText("Couldn't open broken.xlsx")).toBeVisible();
  await settle(page, 400);
  await shoot(page, "app-error");
  await input.setInputFiles(file("empty.csv", "\n\n"));
  await expect(page.getByText("Couldn't open empty.csv")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("odd-sock-society.csv");
  await expect(size(page)).toContainText("164 rows");
});

test("saves the steps as a programme and runs them on the next file", async ({ page }) => {
  await upload(page, file("march.csv", "Name,Phone\n ada ,(212) 555-0143\nbo,212.555.0119\nbo,212.555.0119\n"));
  await label(page).getByRole("button", { name: "Wash this table" }).click();
  await expect(size(page)).toContainText("2 rows");
  await label(page).getByRole("button", { name: "Save these steps" }).click();
  await label(page).getByLabel("Save these steps as").fill("Monthly list");
  await settle(page, 300);
  await shoot(page, "app-programmes");
  await label(page).getByRole("button", { name: "Save programme" }).click();
  await expect(page.getByText("Saved “Monthly list”")).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles(file("april.csv", "Phone;Name\n(212) 555-0187;  cy \n(212) 555-0187;cy\n"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("april.csv");
  await expect(page.getByText("Your programme “Monthly list” fits this file.")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Run it" }).click();
  await expect(size(page)).toContainText("1 row");
  await expect(cell(page, 0, 1)).toHaveText("cy");
  // The same programme can wash many files.
  await page.keyboard.press("ControlOrMeta+Shift+p");
  await page.getByRole("dialog", { name: "Commands" }).getByRole("combobox").fill("Saved programmes");
  await page.keyboard.press("Enter");
  await label(page).getByRole("button", { name: "More for Monthly list" }).click();
  await page.getByRole("menuitem", { name: "Run on many files" }).click();
  await expect(page).toHaveURL(/\/batch\/\?programme=/);
  await expect(page.getByRole("combobox", { name: "Wash programme" }).locator("option:checked")).toHaveText("Monthly list");
  await expect(page.getByText("The line is empty.")).toBeVisible();
});

test("writes a workbook with every sheet, and other formats", async ({ page }) => {
  await open(page, "orders");
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(label(page).getByLabel("File name")).toHaveValue("q3-sales-cleaned");
  await settle(page, 300);
  await shoot(page, "app-export");
  await label(page).getByLabel("All worksheets, each with its own steps").check();
  const book = await saved(page, () => label(page).getByRole("button", { name: "Download XLSX" }).click());
  expect(book.name).toBe("q3-sales-cleaned.xlsx");
  expect(book.bytes.subarray(0, 2).toString()).toBe("PK");
  // What was written can be read again.
  await page.locator('input[type="file"]').first().setInputFiles({ name: book.name, mimeType: "application/octet-stream", buffer: book.bytes });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("q3-sales-cleaned.xlsx", { timeout: 20_000 });
  await expect(page.getByLabel("Worksheet").getByRole("option")).toHaveText(["Q3 Orders", "Sales Reps"]);
  await expect(size(page)).toContainText("52 rows");
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await label(page).getByRole("radio", { name: /JSON/ }).check();
  const { name, bytes } = await saved(page, () => label(page).getByRole("button", { name: "Download JSON" }).click());
  expect(name).toBe("q3-sales-cleaned.json");
  expect(JSON.parse(bytes.toString("utf8"))[0]).toMatchObject({ "Order ID": "SO-01001", Customer: "OLIVER JOHNSON" });
});

test("says why a cell is marked and what the file said in it", async ({ page }) => {
  await open(page);
  const says = page.locator(".status-cell");
  await cell(page, 3, 0).click();
  await expect(says).toContainText("Garbled letters");
  await cell(page, 3, 2).click();
  await expect(says).toContainText("Mixed phone numbers");
  await label(page).getByRole("button", { name: "Wash this table" }).click();
  await expect(cell(page, 2, 0)).toHaveText("Paz García");
  await cell(page, 2, 0).click();
  await expect(says).toHaveText("MemberPaz GarcíaIn the file: Paz GarcÃ\u00ada");
  await settle(page, 300);
  await shoot(page, "app-origin");
  await cell(page, 2, 0).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Put back what the file says" }).click();
  await expect(cell(page, 2, 0)).toHaveText("Paz GarcÃ\u00ada");
  await expect(steps(page).getByRole("listitem")).toHaveCount(13);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(cell(page, 2, 0)).toHaveText("Paz García");
});

test("shows what is in a column", async ({ page }) => {
  await open(page);
  await headings(page).filter({ hasText: "Joined" }).click();
  await expect(label(page).getByRole("heading", { level: 2, name: "Joined" })).toBeVisible();
  await expect(label(page).getByText(/Written in \d+ ways/)).toBeVisible();
  await settle(page, 300);
  await shoot(page, "app-column");
  await headings(page).filter({ hasText: "Town" }).click();
  await label(page).getByRole("button", { name: /^Providence/ }).first().click();
  await expect(label(page).getByRole("heading", { level: 2, name: "Filter rows" })).toBeVisible();
  await expect(label(page).getByRole("status")).toHaveText("Matching rows: 16 of 164. Remaining rows: 16.");
});

test("can be used without a mouse and by those who listen", async ({ page }) => {
  test.setTimeout(90_000);
  const serious = async () => {
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    return violations.filter(({ impact }) => impact === "serious" || impact === "critical").map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(" ")} ${nodes[0]?.any[0]?.message ?? ""}`);
  };
  await open(page);
  for (const theme of ["light", "dark"] as const) {
    await page.goto(`/editor/?theme=${theme}&sample=socks`);
    await looked(page);
    await label(page).getByRole("button", { name: "Wash this table" }).click();
    await expect(size(page)).toContainText("145 rows");
    await settle(page, 400);
    expect(await serious(), `washed, ${theme}`).toEqual([]);
    await tool(page, "Formats", "Write dates one way");
    await settle(page, 300);
    expect(await serious(), `tool, ${theme}`).toEqual([]);
    if (theme === "dark") await shoot(page, "app-dates-dark");
    await page.keyboard.press("Escape");
    await label(page).getByRole("button", { name: /Odd spellings.*Town/ }).click();
    await settle(page, 300);
    expect(await serious(), `merge, ${theme}`).toEqual([]);
    await page.keyboard.press("Escape");
    await headings(page).first().click();
    await settle(page, 300);
    expect(await serious(), `column, ${theme}`).toEqual([]);
    await page.getByRole("button", { name: "Download", exact: true }).click();
    await settle(page, 300);
    expect(await serious(), `export, ${theme}`).toEqual([]);
    if (theme === "dark") await shoot(page, "app-export-dark");
    await page.getByRole("heading", { level: 1 }).getByRole("button").click();
    await expect(page.getByRole("menuitem", { name: "Open another file" })).toBeFocused();
    expect(await serious(), `menu, ${theme}`).toEqual([]);
    await page.keyboard.press("Escape");
  }
});

test("carries a hundred thousand rows", async ({ page }) => {
  test.setTimeout(120_000);
  const towns = ["Leeds", "York", "Hull", " leeds", "Bath"];
  const text = `Number,Name,Town,Joined\n${Array.from({ length: 100_000 }, (_, index) => `${index + 1},Person ${index % 9000},${towns[index % 5]},2026-0${(index % 9) + 1}-1${index % 10}`).join("\n")}\n`;
  await page.goto("/editor/");
  await looked(page);
  const start = Date.now();
  await page.locator('input[type="file"]').first().setInputFiles(file("large.csv", text));
  await expect(size(page)).toContainText("100,000 rows", { timeout: 30_000 });
  const opened = Date.now() - start;
  await table(page).focus();
  await page.keyboard.press("ControlOrMeta+End");
  await expect(cell(page, 99_999, 0)).toHaveText("100000");
  await looked(page);
  const looking = Date.now() - start;
  await label(page).getByRole("button", { name: "Wash this table" }).click();
  await expect(steps(page).getByRole("listitem").first()).toBeVisible({ timeout: 30_000 });
  await expect(table(page)).not.toHaveAttribute("data-busy", "true", { timeout: 30_000 });
  console.log(`100,000 rows: shown after ${opened} ms, looked through after ${looking} ms, washed after ${Date.now() - start} ms`);
  await shoot(page, "app-large");
  await page.keyboard.press("ControlOrMeta+Home");
  await expect(cell(page, 0, 0)).toHaveText("1");
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });
  test("washes, writes and saves with the thumb", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await expect(page.locator(".dock-count")).toBeVisible({ timeout: 20_000 });
    await settle(page);
    await shoot(page, "app-phone");
    const dock = page.locator(".dock");
    await dock.getByRole("button", { name: /Wash/ }).tap();
    await expect(label(page).getByRole("button", { name: "Wash this table" })).toBeInViewport();
    await settle(page, 300);
    await shoot(page, "app-phone-wash");
    await label(page).getByRole("button", { name: "Wash this table" }).tap();
    await expect(size(page)).toContainText("145 rows");
    await settle(page, 400);
    await shoot(page, "app-phone-washed");
    await label(page).getByRole("button", { name: "Close" }).tap();
    await expect(label(page)).toBeHidden();
    // One tap selects, a second one opens the cell.
    await cell(page, 1, 0).tap();
    await cell(page, 1, 0).tap();
    const field = page.getByRole("textbox", { name: /Edit Member/ });
    await expect(field).toBeFocused();
    await field.fill("Otto B.");
    await shoot(page, "app-phone-writing");
    await field.press("Enter");
    await expect(cell(page, 1, 0)).toHaveText("Otto B.");
    await dock.getByRole("button", { name: "Tools" }).tap();
    await settle(page, 300);
    await shoot(page, "app-phone-tools");
    await label(page).getByRole("button", { name: "Sort rows" }).tap();
    await expect(label(page).getByText(/rows will move/)).toBeVisible();
    await settle(page, 300);
    await shoot(page, "app-phone-tool");
    await label(page).getByRole("button", { name: "Sort rows", exact: true }).tap();
    await expect(label(page)).toBeHidden();
    await dock.getByRole("button", { name: "Download" }).tap();
    await settle(page, 300);
    await shoot(page, "app-phone-export");
    const { name } = await saved(page, () => label(page).getByRole("button", { name: "Download CSV" }).tap());
    expect(name).toBe("odd-sock-society-cleaned.csv");
    expect(await overflow(page)).toEqual([]);
    expect(problems).toEqual([]);
  });
});
