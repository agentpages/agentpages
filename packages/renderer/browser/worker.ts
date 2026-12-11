import { type Report, startProxy, takePicture, type Task, watchPage } from "@agentpages/renderer";
import { lookup } from "node:dns/promises";
import { once } from "node:events";
import { connect } from "node:net";
import { networkInterfaces } from "node:os";
import { type Browser, chromium, type Page } from "playwright-core";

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

const launch = async (deployment: string): Promise<Browser> => {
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
    args: ["--disable-quic", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"],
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
      scrollTo: (y) => root.evaluate((_, top) => { scrollTo({ top, behavior: "instant" }); }, y),
      measure: () => root.evaluate(({ scrollWidth, scrollHeight }) => ({ width: scrollWidth, height: scrollHeight })),
      capture: async () => (await devtools.send("Page.captureScreenshot", { format: "png" })).data,
    },
    { ...task, watch },
  );
  await say({ kind: "picture", picture });
};

const browser = await launch(String(process.argv[2]));
const parent: Parent = process;
const asked = new Promise<Task>((resolve) => {
  parent.once("message", resolve);
});
await say({ kind: "ready" });
await render(browser, await asked);
end();
