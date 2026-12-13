import { framedIn, type Task, zipOf } from "@agentpages/renderer";
import type { Printout } from "@agentpages/protocol";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright-core";

/**
 * Opens the page in an archive of the document that frames it, with no frame around it. A browser cuts a frame where a
 * sheet of paper ends, and may take a picture before a frame has drawn what it scrolled to. Nothing runs in an archive,
 * and it loads nothing.
 */
export const unframed = async (browser: Browser, archive: string): Promise<Page> => {
  const path = join(tmpdir(), "page.mhtml");
  writeFileSync(path, framedIn(archive));
  const page = await browser.newPage({ javaScriptEnabled: false, offline: true });
  await page.goto(String(pathToFileURL(path)));
  return page;
};

/** The PNG of each sheet, in order. */
const pictured = async (page: Page, { sheets, sheet }: Printout): Promise<string[]> => {
  await page.setViewportSize(sheet);
  return [...sheets.keys()].reduce<Promise<string[]>>(async (before, at) => {
    const pngs = await before;
    const png = await page.screenshot({ fullPage: true, clip: { x: 0, y: at * sheet.height, ...sheet } });
    return [...pngs, png.toString("base64")];
  }, Promise.resolve([]));
};

/** The file of a page that is laid out, in base64. */
export const fileOf = async (page: Page, { print, printout }: Pick<Task, "print"> & { printout: Printout }): Promise<string> => {
  if (print?.as === "pdf") return (await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true })).toString("base64");
  const pngs = await pictured(page, printout);
  return print?.part === undefined ? zipOf(pngs) : pngs.join("");
};
