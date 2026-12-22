import type { Page } from "@playwright/test";

/** Pastes the way a spreadsheet does it: the cells come as text, and with them a picture of the cells. */
export const paste = (page: Page, text: string): Promise<void> =>
  page.evaluate((text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    clipboardData.items.add(new File(["cells"], "image.png", { type: "image/png" }));
    (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, text);

/** What the page finds when it looks at the clipboard. Null: the browser does not let it look. */
export const copied = (page: Page, text: string | null): Promise<void> =>
  page.evaluate((text) => {
    const readText = () => (text === null ? Promise.reject(new DOMException("Not allowed", "NotAllowedError")) : Promise.resolve(text));
    Object.defineProperty(navigator.clipboard, "readText", { configurable: true, value: readText });
  }, text);
