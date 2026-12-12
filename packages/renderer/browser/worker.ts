import { BLOCK_ATTRIBUTE } from "@agentpages/protocol";
import { type Clip, type OpenPage, type Report, startProxy, takePicture, type Task, watchPage } from "@agentpages/renderer";
import { lookup } from "node:dns/promises";
import { once } from "node:events";
import { mkdirSync, rmSync, writeSync } from "node:fs";
import { connect } from "node:net";
import { networkInterfaces } from "node:os";
import { type Browser, chromium, type Page } from "playwright-core";
import { folderOf } from "./folder.js";

interface Parent {
  once(event: "message", heard: (task: Task) => void): unknown;
}

const end = (): never => process.exit();

process.once("SIGTERM", end);
process.once("disconnect", end);

const say = (report: Report): Promise<void> =>
  new Promise((resolve) => {
    process.send?.(report, undefined, undefined, () => {
      resolve();
    });
  });

/** Makes the folder this process writes to, and nobody else reads. */
const makeFolder = (): void => {
  const folder = folderOf(process.pid);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { mode: 0o700 });
  process.env.TMPDIR = folder;
  process.env.TEMP = folder;
};

const launch = async (deployment: string): Promise<Browser> => {
  makeFolder();
  const proxy = await startProxy({
    deployment,
    lookup: (name) => lookup(name, { order: "ipv4first" }),
    dial: async (to) => {
      const socket = connect(to);
      await once(socket, "connect");
      return socket;
    },
    own: () => Object.values(networkInterfaces()).flatMap((addresses = []) => addresses.map(({ address }) => address)),
  });
  const address = proxy.address();
  return chromium.launch({
    chromiumSandbox: true,
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
    proxy: { server: `http://127.0.0.1:${typeof address === "object" ? address?.port : 0}`, bypass: "<-loopback>" },
    args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
  });
};

const newPage = (browser: Browser, { viewport, theme }: Task): Promise<Page> =>
  browser.newPage({
    viewport,
    colorScheme: theme,
    reducedMotion: "reduce",
    timezoneId: "UTC",
    locale: "en-US",
    deviceScaleFactor: 1,
    acceptDownloads: false,
    serviceWorkers: "block",
  });

const open = async (page: Page, address: string): Promise<void> => {
  page.setDefaultTimeout(0);
  const response = await page.goto(address, { waitUntil: "commit" });
  if (response?.ok() !== true) throw new Error(`The page answered ${response?.status()}.`);
  await say({ kind: "opened" });
};

/** The size that a PNG says it has. */
const sizeOf = (png: Buffer): { width: number; height: number } => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

/** The highest that a window is made, to show all of a block. */
const HIGHEST_WINDOW = 8000;

const showingBlocks = (page: Page, { width, height }: Task["viewport"]): OpenPage["showBlock"] => async (id) => {
  const [block] = await page.frameLocator("iframe").locator(`[${BLOCK_ATTRIBUTE}="${id}"]`).all();
  const box = await block?.boundingBox();
  if (!block || !box) return null;
  await page.setViewportSize({ width, height: Math.min(HIGHEST_WINDOW, Math.max(height, Math.ceil(box.height))) });
  await block.evaluate((element) => { element.scrollIntoView({ block: "start", behavior: "instant" }); });
  return block.boundingBox();
};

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

const capturing = async (page: Page): Promise<OpenPage["capture"]> => {
  const devtools = await page.context().newCDPSession(page);
  return async (part?: Clip) => {
    if (part) await enlarge(page, part);
    const { data } = await devtools.send("Page.captureScreenshot", { format: "png", ...(part && { clip: cornerOf(part) }) });
    return { png: data, size: sizeOf(Buffer.from(data, "base64")) };
  };
};

const render = async (browser: Browser, task: Task): Promise<void> => {
  const page = await newPage(browser, task);
  const watch = watchPage(page);
  await open(page, task.address);
  const root = page.frameLocator("iframe").locator(":root");
  const taken = await takePicture(
    {
      loaded: () =>
        root.evaluate(async () => {
          if (document.readyState !== "complete") await new Promise((resolve) => { addEventListener("load", resolve); });
          await document.fonts.ready;
        }),
      scrollTo: (y) => root.evaluate((_, top) => { scrollTo({ top, behavior: "instant" }); }, y),
      measure: () => root.evaluate(({ scrollWidth, scrollHeight }) => ({ width: scrollWidth, height: scrollHeight })),
      showBlock: showingBlocks(page, task.viewport),
      capture: await capturing(page),
    },
    { ...task, watch },
  );
  await say(taken);
};

/** Says why the browser does not start, on one line. */
const fail = (error: unknown): never => {
  writeSync(process.stderr.fd, String(error).replace(/\n.*/su, ""));
  return process.exit(1);
};

const browser = await launch(String(process.argv[2])).catch(fail);
const parent: Parent = process;
const asked = new Promise<Task>((resolve) => {
  parent.once("message", resolve);
});
await say({ kind: "ready" });
await render(browser, await asked);
end();
