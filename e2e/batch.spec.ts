// Many files at once: the samples, own files, one table out of all, and the line after a reload.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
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
  await settle(page, 700);
  await shoot(page, "batch-own-files");
  await page.getByLabel("All in one table").check();
  const { name, bytes } = await texts(page, () => page.getByRole("button", { name: "Download one table" }).click());
  expect(name).toBe("All files.csv");
  expect(bytes.toString("utf8")).toBe("\ufeffFile,Name,Town\r\nnorth.csv,Ada,York\r\nnorth.csv,Bo,Leeds\r\nsouth.csv,Cy,Hove");
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByRole("heading", { name: "south.csv" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Clear the line" }).click();
  await expect(page.getByText("The line is empty.")).toBeVisible();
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
