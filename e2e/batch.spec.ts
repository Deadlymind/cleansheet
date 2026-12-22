// Many files at once: the samples, own files, one table out of all, and the line after a reload.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { paste } from "./paste";
import { settle, shoot, sizes, watch } from "./site";

const file = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const texts = async (page: import("@playwright/test").Page, press: () => Promise<void>) => {
  const [download] = await Promise.all([page.waitForEvent("download"), press()]);
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
};

test("washes the sample files and packs them", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/batch/");
  await expect(page.getByText(/rows in, \d+ out/)).toHaveCount(6, { timeout: 20_000 });
  await settle(page);
  await shoot(page, "batch-samples");
  const { name, bytes } = await texts(page, () => page.getByRole("button", { name: "Download all as ZIP" }).click());
  expect(name).toBe("Clean files.zip");
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 3, 4]));
  for (const month of ["january", "february", "march", "april", "may"]) expect(bytes.includes(`${month}-cleaned.csv`)).toBe(true);
  expect(problems).toEqual([]);
});

test("puts own files into one table and keeps them on the line", async ({ page }) => {
  await page.goto("/batch/");
  await settle(page);
  await page.locator('input[type="file"]').setInputFiles([
    file("north.csv", "Name,Town\n Ada ,York\nBo,Leeds\n,\n"),
    file("south.csv", "town;name\nHove;Cy\nHove;Cy\n"),
    file("broken.xlsx", "this is not a workbook"),
  ]);
  await expect(page.getByText("This file has a .xlsx extension")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(3);
  // The free place at the end of the line opens the picker as well.
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^Add files/ }).click()]);
  expect(picker.isMultiple()).toBe(true);
  await settle(page, 700);
  await shoot(page, "batch-own-files");
  await page.getByLabel("All in one table").check();
  const { name, bytes } = await texts(page, () => page.getByRole("button", { name: "Download one table" }).click());
  expect(name).toBe("All files.csv");
  expect(bytes.toString("utf8")).toBe("\ufeffFile,Name,Town\r\nnorth.csv,Ada,York\r\nnorth.csv,Bo,Leeds\r\nsouth.csv,Cy,Hove");
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByRole("heading", { name: "south.csv" })).toBeVisible({ timeout: 20_000 });
  // What is taken off comes back to its place, and so does a line that was cleared.
  const names = page.getByRole("heading", { level: 3 });
  await page.getByRole("button", { name: "Take south.csv off the line" }).click();
  await expect(names).toHaveText(["north.csv", "broken.xlsx"]);
  await expect(page.getByRole("button", { name: "Take broken.xlsx off the line" })).toBeFocused();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(names).toHaveText(["north.csv", "south.csv", "broken.xlsx"]);
  await page.getByRole("button", { name: "Clear the line" }).click();
  await expect(page.getByText("The line is empty.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add your files" })).toBeFocused();
  await settle(page, 500);
  await shoot(page, "batch-empty");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("2 rows in, 1 out")).toBeVisible({ timeout: 20_000 });
  await expect(names).toHaveText(["north.csv", "south.csv", "broken.xlsx"]);
});

test("washes every worksheet of a workbook", async ({ page }) => {
  await page.goto("/editor/?sample=orders");
  const panel = page.getByRole("complementary", { name: "Wash programme" });
  await page.getByRole("button", { name: "Download", exact: true }).click({ timeout: 20_000 });
  await panel.getByLabel("All worksheets, each with its own steps").check();
  const { bytes } = await texts(page, () => panel.getByRole("button", { name: "Download XLSX" }).click());
  const book = (name: string) => ({ name, mimeType: "application/octet-stream", buffer: bytes });
  await page.goto("/batch/");
  await settle(page);
  await page.locator('input[type="file"]').setInputFiles([book("north.xlsx"), book("south.xlsx")]);
  const names = page.getByRole("heading", { level: 3 });
  await expect(names).toHaveText(["north.xlsxQ3 Orders", "north.xlsxSales Reps", "south.xlsxQ3 Orders", "south.xlsxSales Reps"], { timeout: 20_000 });
  await expect(page.getByText(/rows in, \d+ out/)).toHaveCount(5, { timeout: 20_000 });
  // Workbooks come out as workbooks, with their sheets together.
  await expect(page.getByRole("combobox", { name: "Format", exact: true })).toHaveValue("xlsx");
  // The last cloth has to be wiped first.
  await settle(page, 700);
  await shoot(page, "batch-workbooks");
  const both = await texts(page, () => page.getByRole("button", { name: "Download all as ZIP" }).click());
  for (const name of ["north-cleaned.xlsx", "south-cleaned.xlsx"]) expect(both.bytes.includes(name)).toBe(true);
  // One worksheet comes off, and the ones with the same name go with it.
  await page.getByRole("button", { name: "Take north.xlsx, Sales Reps off the line" }).click();
  await page.getByRole("button", { name: "Take them off too" }).click();
  await expect(names).toHaveText(["north.xlsxQ3 Orders", "south.xlsxQ3 Orders"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(names).toHaveText(["north.xlsxQ3 Orders", "north.xlsxSales Reps", "south.xlsxQ3 Orders", "south.xlsxSales Reps"]);
  await expect(page.getByText(/rows in, \d+ out/)).toHaveCount(5, { timeout: 20_000 });
  await page.getByRole("button", { name: "Take south.xlsx, Sales Reps off the line" }).click();
  await page.getByRole("button", { name: "Take them off too" }).click();
  const one = await texts(page, () => page.getByRole("button", { name: "Download north.xlsx, Q3 Orders" }).click());
  expect(one.name).toBe("north Q3 Orders-cleaned.xlsx");
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(names).toHaveText(["north.xlsxQ3 Orders", "south.xlsxQ3 Orders"], { timeout: 20_000 });
});

test("shows the line of another tab", async ({ page, context }) => {
  const names = (tab: typeof page) => tab.getByRole("heading", { level: 3 });
  const add = async (tab: typeof page, name: string) => {
    await tab.locator('input[type="file"]').setInputFiles(file(name, "Name,Town\n Ada ,York\n"));
    await expect(tab.getByRole("heading", { name })).toBeVisible({ timeout: 20_000 });
    await tab.waitForTimeout(1300);
  };
  await page.goto("/batch/");
  await settle(page, 1200);
  await add(page, "north.csv");
  const second = await context.newPage();
  await second.goto("/batch/");
  await expect(names(second)).toHaveText(["north.csv"], { timeout: 20_000 });
  await settle(second, 1200);
  await add(second, "south.csv");
  // Cells from a spreadsheet hang on the line like a file.
  await paste(page, "Name\tTown\r\n Bo \tDeal\r\n");
  await expect(names(page)).toHaveText(["north.csv", "Pasted table.csv"]);
  await page.getByRole("button", { name: "Take Pasted table.csv off the line" }).click({ timeout: 20_000 });
  await add(page, "east.csv");
  await second.reload();
  await expect(names(second)).toHaveText(["north.csv", "east.csv"], { timeout: 20_000 });
  await second.getByRole("button", { name: "Show the other one" }).click();
  await expect(names(second)).toHaveText(["north.csv", "south.csv"], { timeout: 20_000 });
});

test("fits a phone", async ({ page }) => {
  await page.setViewportSize(sizes.phone);
  await page.goto("/batch/");
  await expect(page.getByText(/rows in, \d+ out/)).toHaveCount(6, { timeout: 20_000 });
  await settle(page);
  await shoot(page, "batch-phone-label");
  const label = page.getByRole("region", { name: "Wash programme" });
  await expect(label.getByText("Remove duplicates")).toBeHidden();
  await label.getByRole("button", { name: "Show the steps" }).click();
  await expect(label.getByText("Remove duplicates")).toBeVisible();
  await label.getByRole("button", { name: "Hide the steps" }).click();
  await page.getByRole("heading", { name: "march.csv" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shoot(page, "batch-phone-files");
  await expect(page.getByRole("button", { name: "Download all as ZIP" })).toBeInViewport();
});
