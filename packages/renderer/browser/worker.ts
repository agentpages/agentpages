import { framedIn, OPENING_MARK, type Report, startProxy, takePicture, type Task, watchPage } from "@agentpages/renderer";
import { lookup } from "node:dns/promises";
import { once } from "node:events";
import { mkdirSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { connect } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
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
    args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp", "--disable-blink-features=CaretBlinking"],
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

const render = async (browser: Browser, task: Task): Promise<void> => {
  const page = await newPage(browser, task);
  const watch = watchPage(page);
  await open(page, task.address);
  const devtools = await page.context().newCDPSession(page);
  const root = page.frameLocator("iframe").locator(`:root:not([${OPENING_MARK}])`);
  const picture = await takePicture(
    {
      loaded: () =>
        root.evaluate(async () => {
          if (document.readyState !== "complete") await new Promise((resolve) => { addEventListener("load", resolve); });
          await document.fonts.ready;
        }),
      scrollTo: (y) => root.evaluate((_, top) => { scrollTo({ top, behavior: "instant" }); }, y),
      measure: () => root.evaluate(({ scrollWidth, scrollHeight }) => ({ width: scrollWidth, height: scrollHeight })),
      capture: async () => (task.print ? printed(browser, (await devtools.send("Page.captureSnapshot")).data) : (await devtools.send("Page.captureScreenshot", { format: "png" })).data),
    },
    { ...task, watch },
  );
  await say({ kind: "picture", picture });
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
