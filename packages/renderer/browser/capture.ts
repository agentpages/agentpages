import { type Clip, framedIn, type OpenPage, type Task } from "@agentpages/renderer";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright-core";

/**
 * Prints the page in an archive of the document that frames it. A browser cuts a frame where a sheet of paper ends, and
 * breaks the lines of a page of its own between sheets. Nothing runs in an archive, and it loads nothing.
 */
const printed = async (browser: Browser, archive: string): Promise<string> => {
  const path = join(tmpdir(), "page.mhtml");
  writeFileSync(path, framedIn(archive));
  const page = await browser.newPage({ javaScriptEnabled: false, offline: true });
  await page.goto(String(pathToFileURL(path)));
  return (await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true })).toString("base64");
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

/** What takes the picture of a page, or prints it. A PDF has the size of the window that it was printed from. */
export const capturing = async (browser: Browser, { page, print, viewport }: { page: Page } & Pick<Task, "print" | "viewport">): Promise<OpenPage["capture"]> => {
  const devtools = await page.context().newCDPSession(page);
  return async (part) => {
    if (print !== undefined) return { data: await printed(browser, (await devtools.send("Page.captureSnapshot")).data), size: viewport };
    if (part) await enlarge(page, part);
    const { data } = await devtools.send("Page.captureScreenshot", { format: "png", ...(part && { clip: cornerOf(part) }) });
    return { data, size: sizeOf(Buffer.from(data, "base64")) };
  };
};
