import type { Printout } from "@agentpages/protocol";
import { type Clip, framedIn, type OpenPage, type Task, zipOf } from "@agentpages/renderer";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright-core";

/**
 * Prints the page in an archive of the document that frames it. A browser cuts a frame where a sheet of paper ends, and
 * breaks the lines of a page of its own between sheets. Nothing runs in an archive, and it loads nothing.
 */
const unframed = async (browser: Browser, archive: string): Promise<Page> => {
  const path = join(tmpdir(), "page.mhtml");
  writeFileSync(path, framedIn(archive));
  const page = await browser.newPage({ javaScriptEnabled: false, offline: true });
  await page.goto(String(pathToFileURL(path)));
  return page;
};

const printed = async (browser: Browser, archive: string): Promise<string> =>
  (await (await unframed(browser, archive)).pdf({ format: "A4", printBackground: true, preferCSSPageSize: true })).toString("base64");

/** A ZIP of the PNG of each sheet, in order. */
const pictured = async (page: Page, { sheets, sheet }: Printout): Promise<string> => {
  await page.setViewportSize(sheet);
  const pngs = await [...sheets.keys()].reduce<Promise<string[]>>(async (before, at) => {
    const png = await page.screenshot({ fullPage: true, clip: { x: 0, y: at * sheet.height, ...sheet } });
    return [...(await before), png.toString("base64")];
  }, Promise.resolve([]));
  return zipOf(pngs);
};

/** The size that a PNG says it has. */
const sizeOf = (png: Buffer): { width: number; height: number } => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

/** Enlarges the frame of a page and moves it, so that a part is at the corner of the window. The browser draws it anew at that size, and the page learns nothing of it. */
const enlarge = (page: Page, part: Clip): Promise<void> =>
  page.locator("iframe").evaluate(async (frame, { x, y, scale }) => {
    frame.style.transformOrigin = "0 0";
    frame.style.transform = `scale(${scale}) translate(${-x}px, ${-y}px)`;
    await new Promise((drawn) => {
      requestAnimationFrame(() => { requestAnimationFrame(drawn); });
    });
  }, part);

const cornerOf = ({ width, height, scale }: Clip): Clip => ({ x: 0, y: 0, width: width * scale, height: height * scale, scale: 1 });

/** What takes the picture of a page, prints it, or pictures each of its sheets. A file has the size of the window that it was made from. */
export const capturing = async (browser: Browser, { page, print, viewport }: { page: Page } & Pick<Task, "print" | "viewport">): Promise<Pick<OpenPage, "capture" | "picture">> => {
  const devtools = await page.context().newCDPSession(page);
  const archive = async (): Promise<string> => (await devtools.send("Page.captureSnapshot")).data;
  const picture: OpenPage["picture"] = async (printout) => ({ data: await pictured(await unframed(browser, await archive()), printout), size: printout.sheet });
  const capture: OpenPage["capture"] = async (part) => {
    if (print !== undefined) return { data: await printed(browser, await archive()), size: viewport };
    if (part) await enlarge(page, part);
    const { data } = await devtools.send("Page.captureScreenshot", { format: "png", ...(part && { clip: cornerOf(part) }) });
    return { data, size: sizeOf(Buffer.from(data, "base64")) };
  };
  return { capture, picture };
};
