// Where a file leaves something open: the app says so, keeps its hands off, and people decide.
import { expect, type Page, test } from "@playwright/test";
import { apply, cell, file, headings, label, lines, looked, saved, size, steps, tool, upload } from "./desk";
import { settle, shoot, watch } from "./site";

const says = (page: Page) => label(page).getByRole("status");
const field = (page: Page) => page.getByRole("textbox", { name: /^Edit / });

test("does not merge what only looks alike", async ({ page }) => {
  await upload(page, file("donors.csv", "Name,Blood,Town\n Ada ,A+,London\nBo,A-,London\nCy,B+,Londn\nDi,A-,London\nEd,O-,London\nFy,A+,London\n"));
  const found = label(page).getByRole("listitem").filter({ hasText: "Odd spellings" });
  await expect(found).toHaveCount(1);
  await expect(found).toContainText("Londn → London");
  await expect(found).toContainText("They may mean the same. Only you can tell.");
  await expect(found.getByRole("checkbox")).not.toBeChecked();
  await settle(page, 300);
  await shoot(page, "doubt-findings");
  await label(page).getByRole("button", { name: "Wash this table" }).click();
  await expect(cell(page, 0, 0)).toHaveText("Ada");
  // Blood groups are no spellings of each other, and the town is still as somebody wrote it.
  const washed = ["Name,Blood,Town", "Ada,A+,London", "Bo,A-,London", "Cy,B+,Londn", "Di,A-,London", "Ed,O-,London", "Fy,A+,London"];
  expect(await lines(page)).toEqual(washed);
  await label(page).getByRole("button", { name: "Look closer: Odd spellings" }).click();
  await expect(label(page).getByRole("heading", { level: 2, name: "Merge similar values" })).toBeVisible();
  await expect(says(page)).toHaveText("1 cell will change.");
  await apply(page, "Merge similar values");
  await expect(cell(page, 2, 2)).toHaveText("London");
  expect(await lines(page)).toEqual(washed.map((line) => line.replace("Londn", "London")));
});

test("does not take the first record for the headings", async ({ page }) => {
  await upload(page, file("readings.csv", "1001,2026-01-03,0\n1002,2026-01-04,12.5\n1003,2026-01-07,3\n"));
  await expect(headings(page)).toHaveText(["Column 1", "Column 2", "Column 3"]);
  await expect(size(page)).toContainText("3 rows");
  const note = "The first line looks like data, so the columns have numbers instead of names.";
  await expect(label(page).getByText(note)).toBeVisible();
  await settle(page, 300);
  await shoot(page, "doubt-headings");
  // The list of changes says it as well, and the way to put it right is one click away.
  await tool(page, "Cells", "Find & replace");
  await label(page).getByLabel("Find", { exact: true }).fill("12.5");
  await label(page).getByLabel("Replace with", { exact: true }).fill("12");
  await apply(page, "Find & replace");
  await page.getByRole("button", { name: "Download", exact: true }).click();
  const { bytes } = await saved(page, () => label(page).getByRole("button", { name: "Save a list of all changes" }).click());
  expect(bytes.toString("utf8")).toBe(`\ufeffStep,Row,Column,Before,After\r\nHow this file is read,,,,"${note}"\r\nFind & replace,2,Column 3,12.5,12`);
  await page.keyboard.press("Escape");
  await label(page).getByRole("button", { name: "Look: How this file is read" }).click();
  await label(page).getByRole("radio", { name: /^1001/ }).check();
  await expect(headings(page)).toHaveText(["1001", "2026-01-03", "0"]);
  await expect(size(page)).toContainText("2 rows");
  await expect(label(page).getByText(note)).toBeHidden();
});

test("reads columns of fixed widths, and lets people move their edges", async ({ page }) => {
  await upload(page, file("stock.txt", "Item      Town        Pieces\nSock      Leeds           31\nLong sock York             7\nHat       Hull          1250\nGlove     Bath            20\n"));
  await expect(headings(page)).toHaveText(["Item", "Town", "Pieces"]);
  await expect(cell(page, 1, 0)).toHaveText("Long sock");
  await expect(cell(page, 1, 1)).toHaveText("York");
  await page.locator(".status-reading").click();
  await expect(label(page).getByLabel("Columns are separated by")).toHaveValue("fixed");
  const edges = label(page).getByLabel("Columns begin at the characters");
  await expect(edges).toHaveValue("1, 11, 23");
  await settle(page, 300);
  await shoot(page, "doubt-fixed-widths");
  await edges.fill("1, 11");
  await edges.press("Enter");
  await expect(headings(page)).toHaveCount(2);
  await label(page).getByRole("button", { name: "Find out again" }).click();
  await expect(headings(page)).toHaveText(["Item", "Town", "Pieces"]);
  expect(await lines(page)).toEqual(["Item,Town,Pieces", "Sock,Leeds,31", "Long sock,York,7", "Hat,Hull,1250", "Glove,Bath,20"]);
});

test("reads thousands with a point the way the whole column writes them", async ({ page }) => {
  // The rent is twelve hundred: the trip with its comma shows how this file writes its decimals.
  await upload(page, file("kosten.csv", "Posten;Betrag\nMiete;1.200\nStrom;950\nReise;12,5\nLohn;2.500\n"));
  await page.getByRole("button", { name: "Column options for Betrag" }).click();
  await page.getByRole("menuitem", { name: "Filter by this column" }).click();
  await label(page).getByRole("combobox", { name: "Condition", exact: true }).selectOption({ label: "is greater than (number)" });
  await label(page).getByLabel("Value to compare").fill("many");
  await expect(says(page)).toHaveText("Type a number to compare with.");
  await label(page).getByLabel("Value to compare").fill("1.000");
  await expect(says(page)).toHaveText("Matching rows: 2 of 4. Remaining rows: 2.");
  await page.keyboard.press("Escape");
  // 1200 + 950 + 12.5 + 2500, for the whole column and for two of its cells.
  await headings(page).filter({ hasText: "Betrag" }).click();
  await expect(label(page).locator(".facts")).toContainText("4,662.5");
  await cell(page, 0, 1).click();
  await page.keyboard.press("Shift+ArrowDown");
  await expect(page.locator(".status-cell")).toContainText("Sum 2,150");
  await label(page).getByRole("button", { name: /^Fix: Mixed numbers/ }).click();
  expect(await lines(page)).toEqual(["Posten;Betrag", "Miete;1200", "Strom;950", "Reise;12.5", "Lohn;2500"]);
});

test("asks for the country of phone numbers, and writes them in a shape of one's own", async ({ page }) => {
  // Written the American way, but nothing in the file says that they are from there.
  await upload(page, file("calls.csv", "Name,Phone\nAda,(212) 555-0143\nBo,212.555.0119\nCy,+44 20 7946 0102\nDi,none\n"));
  await expect(label(page).getByText("2 numbers do not say their country. Look closer to name it.")).toBeVisible();
  await tool(page, "Formats", "Clean phone numbers");
  await label(page).getByRole("radio", { name: /Works from every country/ }).check();
  await expect(label(page).getByRole("listitem").filter({ hasText: "(212) 555-0143" })).toContainText("does not say its country");
  await label(page).getByLabel("Country code of numbers without one").fill("+1");
  await expect(cell(page, 0, 1)).toHaveText("+12125550143");
  await label(page).getByRole("radio", { name: /In a shape of your own/ }).check();
  await expect(label(page).getByLabel("Shape", { exact: true })).toHaveValue("(###) ###-####");
  await label(page).getByLabel("Shape", { exact: true }).fill("");
  await expect(says(page)).toHaveText("Put a # where a digit belongs.");
  await label(page).getByLabel("Shape", { exact: true }).fill("###-###-####");
  await expect(cell(page, 1, 1)).toHaveText("212-555-0119");
  await settle(page, 300);
  await shoot(page, "doubt-phones");
  await apply(page, "Clean phone numbers");
  expect(await lines(page)).toEqual(["Name,Phone", "Ada,212-555-0143", "Bo,212-555-0119", "Cy,+442079460102", "Di,none"]);
});

test("finds partners with another spelling in a second table", async ({ page }) => {
  await upload(page, file("people.csv", "Name,Town\nAda,Leeds\nBo,Londn\nCy,Oslo\n"));
  await tool(page, "Columns", "Look up columns");
  await label(page).locator('input[type="file"]').setInputFiles(file("towns.csv", "City,Region\nLeeds,North\nLondon,South\n"));
  await expect(label(page).getByText("1 row has a match")).toBeVisible({ timeout: 20_000 });
  const partner = label(page).getByRole("checkbox", { name: /^Londn → London/ });
  await expect(partner).not.toBeChecked();
  await partner.check();
  await expect(label(page).getByText("2 rows have a match")).toBeVisible();
  await settle(page, 300);
  await shoot(page, "doubt-partners");
  await apply(page, "Look up columns");
  expect(await lines(page)).toEqual(["Name,Town,Region", "Ada,Leeds,North", "Bo,Londn,South", "Cy,Oslo,"]);
});

test("counts the cells that break a rule, here and in the next files", async ({ page }) => {
  await upload(page, file("march.csv", "Name,Email\nAda,ada@example.org\nBo,\n"));
  await tool(page, "Cells", "Check cells");
  await label(page).getByRole("group", { name: "Columns" }).getByRole("checkbox", { name: "Email" }).check();
  await expect(says(page)).toHaveText("1 cell breaks this rule");
  await settle(page, 300);
  await shoot(page, "doubt-rule");
  await apply(page, "Check cells");
  await expect(label(page).getByText("1 cell breaks a rule")).toBeVisible();
  // Mended by hand, the rule holds. It stays the last step.
  await page.locator('[id$="-cell-1-1"]').click();
  await page.keyboard.type("bo@example.org");
  await page.keyboard.press("Enter");
  await expect(label(page).getByText("All clean")).toBeVisible();
  await expect(steps(page).getByRole("listitem").last()).toContainText("Check cells");
  await expect(steps(page).getByRole("img", { name: "Every cell keeps this rule" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(label(page).getByText("1 cell breaks a rule")).toBeVisible();
  await label(page).getByRole("button", { name: "Save these steps" }).click();
  await label(page).getByLabel("Save these steps as").fill("Weekly list");
  await label(page).getByRole("button", { name: "Save programme" }).click();
  await expect(page.getByText("Saved “Weekly list”")).toBeVisible();
  await page.goto("/batch/");
  await settle(page);
  await page.locator('input[type="file"]').setInputFiles([file("april.csv", "Email;Name\ncy@example.org;Cy\n"), file("may.csv", "Name,Email\nDi,\nEd,\nFy,fy@example.org\n")]);
  await page.getByRole("combobox", { name: "Wash programme" }).selectOption({ label: "Weekly list" });
  const may = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "may.csv" }) });
  await expect(may).toContainText("2 cells in Email break the rule “No empty cells”", { timeout: 20_000 });
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "april.csv" }) })).not.toContainText("rule");
  await expect(page.getByText("1 file breaks a rule")).toBeVisible();
  await settle(page, 700);
  await shoot(page, "doubt-rule-files");
});

test("keeps what stands in an open cell when the page closes, and saves it", async ({ page }) => {
  const problems = watch(page);
  await upload(page, file("pets.csv", "Name,Kind\nMilo,cat\nRex,dog\n"));
  await cell(page, 1, 0).dblclick();
  await field(page).fill("Rexy");
  await page.reload();
  await expect(cell(page, 1, 0)).toHaveText("Rexy", { timeout: 20_000 });
  await looked(page);
  // It is a change like any other.
  await expect(steps(page).getByRole("listitem")).toHaveCount(1);
  await cell(page, 0, 1).dblclick();
  await field(page).fill("tomcat");
  expect(await lines(page)).toEqual(["Name,Kind", "Milo,tomcat", "Rexy,dog"]);
  await expect(field(page)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("opens work from the first version with the rows it was made for", async ({ page }) => {
  await upload(page, file("readings.csv", "1001,2026-01-03,0\n1002,2026-01-04,12.5\n1003,2026-01-07,3\n"));
  await cell(page, 0, 2).click();
  await page.keyboard.type("99");
  await page.keyboard.press("Enter");
  await expect(cell(page, 0, 2)).toHaveText("99");
  await expect(page.getByText("Kept in this browser")).toBeVisible();
  await page.waitForTimeout(1200);
  // That version took the first line for headings, and its work does not say how the file was read.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("loadout");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const change = request.result.transaction("drafts", "readwrite");
          const drafts = change.objectStore("drafts");
          const stored = drafts.get("editor");
          stored.onsuccess = () => {
            delete stored.result.value.reads;
            drafts.put(stored.result, "editor");
          };
          change.oncomplete = () => resolve();
          change.onerror = () => reject(change.error);
        };
      }),
  );
  await page.reload();
  await expect(headings(page)).toHaveText(["1001", "2026-01-03", "0"], { timeout: 20_000 });
  await expect(size(page)).toContainText("2 rows");
  await expect(cell(page, 0, 0)).toHaveText("1002");
  await expect(cell(page, 0, 2)).toHaveText("99");
});

const pets = file("pets.csv", "Name,Kind\n Milo ,cat\nRex,dog\n");
/** Whether the browser would ask before it leaves the page. */
const asks = (page: Page) => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));

test("asks before a file is left that is still on its way into the storage", async ({ page }) => {
  await page.goto("/editor/");
  await looked(page);
  await expect(page.getByText("Sample data")).toBeVisible();
  expect(await asks(page)).toBe(false);
  // A slow disk: the storage is busy until the test lets go of it.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("loadout");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const drafts = request.result.transaction("drafts", "readwrite").objectStore("drafts");
          const hold = () => {
            if (!("free" in window)) drafts.count().onsuccess = hold;
          };
          hold();
          resolve();
        };
      }),
  );
  await page.locator('input[type="file"]').first().setInputFiles(pets);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("pets.csv", { timeout: 20_000 });
  await expect(page.getByText("Saving…")).toBeVisible();
  expect(await asks(page)).toBe(true);
  await page.evaluate(() => void Object.assign(window, { free: true }));
  await expect(page.getByText("Kept in this browser")).toBeVisible();
  expect(await asks(page)).toBe(false);
  // From that word on the page may go at once.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("pets.csv", { timeout: 20_000 });
});

test("says so when the file of stored work is gone, and goes on when it is opened again", async ({ page }) => {
  await upload(page, pets);
  await label(page).getByRole("button", { name: "Wash this table" }).click();
  await expect(cell(page, 0, 0)).toHaveText("Milo");
  await expect(page.getByText("Kept in this browser")).toBeVisible();
  await page.waitForTimeout(1200);
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("loadout");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const change = request.result.transaction("drafts", "readwrite");
          change.objectStore("drafts").delete("editor-file");
          change.oncomplete = () => resolve();
          change.onerror = () => reject(change.error);
        };
      }),
  );
  await page.reload();
  await expect(page.getByText("pets.csv is no longer kept in this browser. Open the file again.")).toBeVisible({ timeout: 20_000 });
  await looked(page);
  // What is on the page now is the sample, and that is not what is kept.
  await expect(page.getByText("Sample data")).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles(pets);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("pets.csv");
  await expect(cell(page, 0, 0)).toHaveText("Milo");
  await expect(steps(page).getByRole("listitem")).toHaveCount(1);
});
