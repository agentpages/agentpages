import { type Report, startProxy, takePicture, type Task, watchPage } from "@agentpages/renderer";
import type { Inspection, Printout, ViewPrintParams } from "@agentpages/protocol";
import { lookup } from "node:dns/promises";
import { once } from "node:events";
import { mkdirSync, rmSync, writeSync } from "node:fs";
import { connect } from "node:net";
import { networkInterfaces } from "node:os";
import { type Browser, chromium, type Locator, type Page } from "playwright-core";
import { fileOf, unframed } from "./file.js";
import { folderOf } from "./folder.js";

declare global {
  /** What the document that frames the page has for the process of a render. */
  var inspectPage: (parts: string[]) => Promise<Inspection | undefined>;
  var printPage: (asked: ViewPrintParams) => Promise<Printout | undefined>;
}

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

/** Resolves once the frame has drawn what it shows. */
const painted = (root: Locator): Promise<unknown> => root.evaluate(() => new Promise((drawn) => { requestAnimationFrame(() => { requestAnimationFrame(drawn); }); }));

const render = async (browser: Browser, task: Task): Promise<void> => {
  const page = await newPage(browser, task);
  const watch = watchPage(page);
  await open(page, task.address);
  const devtools = await page.context().newCDPSession(page);
  const root = page.frameLocator("iframe").locator(":root");
  const picture = await takePicture(
    {
      loaded: () =>
        root.evaluate(async () => {
          if (document.readyState !== "complete") await new Promise((resolve) => { addEventListener("load", resolve); });
          await document.fonts.ready;
        }),
      inspect: async (parts) => {
        const inspection = await page.evaluate((asked) => inspectPage(asked), parts);
        await painted(root);
        return inspection;
      },
      print: async (asked) => {
        const printout = await page.evaluate((wanted) => printPage(wanted), asked);
        await painted(root);
        return printout;
      },
      scrollTo: (y) => root.evaluate((_, top) => { scrollTo({ top, behavior: "instant" }); }, y),
      measure: () => root.evaluate(({ scrollWidth, scrollHeight }) => ({ width: scrollWidth, height: scrollHeight })),
      capture: async () => (await devtools.send("Page.captureScreenshot", { format: "png" })).data,
      file: async (printout) => fileOf(await unframed(browser, (await devtools.send("Page.captureSnapshot")).data), { ...task, printout }),
    },
    { ...task, watch },
  );
  if (picture !== undefined) await say({ kind: "picture", picture });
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
