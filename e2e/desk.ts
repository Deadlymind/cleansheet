// The parts of the workspace, and what the tests do in it again and again.
import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { settle } from "./site";

export type Upload = { name: string; mimeType: string; buffer: Buffer };
export const file = (name: string, text: string | Buffer): Upload => ({ name, mimeType: "text/csv", buffer: typeof text === "string" ? Buffer.from(text) : text });
export const pets = file("pets.csv", "Name,Kind,Age\nMilo,cat,3\nRex,dog,5\nKiwi,bird,1\n");

export const table = (page: Page) => page.getByRole("grid", { name: "Table" });
export const label = (page: Page) => page.getByRole("complementary", { name: "Wash programme" });
export const steps = (page: Page) => label(page).getByRole("region", { name: "Steps done" });
export const size = (page: Page) => page.locator(".status-size");
export const cell = (page: Page, row: number, column: number) => page.locator(`[id$="-cell-${row}-${column}"] .grid-text`);
export const headings = (page: Page) => table(page).locator(".grid-name > span:first-child");

export const looked = (page: Page) => expect(label(page).getByText(/stains? left|All clean/)).toBeVisible({ timeout: 20_000 });
export async function open(page: Page, sample = "socks"): Promise<void> {
  await page.goto(`/editor/?sample=${sample}`);
  await looked(page);
  await settle(page);
}
export async function upload(page: Page, ...files: Upload[]): Promise<void> {
  await page.goto("/editor/");
  await looked(page);
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(files[0].name, { timeout: 20_000 });
  await looked(page);
}
/** Opens a tool from the bar above the table. */
export async function tool(page: Page, group: string, name: string): Promise<void> {
  await page.getByRole("group", { name: "Tools" }).getByRole("button", { name: group }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
  await expect(label(page).getByRole("heading", { level: 2, name })).toBeVisible();
}
/** The button that ends a tool has the name of the tool. */
export const apply = (page: Page, name: string) => label(page).getByRole("button", { name, exact: true }).click();
export async function saved(page: Page, press: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const [made] = await Promise.all([page.waitForEvent("download"), press()]);
  return { name: made.suggestedFilename(), bytes: readFileSync(await made.path()) };
}
/** The clean file as lines, without the mark that Excel wants in front. */
export async function lines(page: Page): Promise<string[]> {
  const { bytes } = await saved(page, () => page.keyboard.press("ControlOrMeta+s"));
  return bytes.toString("utf8").replace(/^\ufeff/, "").split("\r\n");
}
