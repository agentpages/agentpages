import { type BrowserContext, expect, type Page } from "@playwright/test";
import { freePort } from "../tests/support/sockets.ts";
import { test } from "./support/test.ts";

const SAYS_SIZE = `<h1></h1><script>
  document.querySelector("h1").textContent = innerWidth + " by " + innerHeight;
  document.body.dataset.ranAt = Date.now();
</script>`;

const BUSY_MS = 1000;

/** Keeps the shell busy for a second each time its frame is made or has loaded, and notes since when on its body. */
const keepShellBusy = async (page: Page): Promise<void> => {
  await page.addInitScript((ms) => {
    if (window !== top) return;
    const starts: number[] = [];
    const work = (): void => {
      const start = Date.now();
      starts.push(start);
      document.body.dataset.busySince = starts.join(" ");
      while (Date.now() < start + ms);
    };
    new MutationObserver((_, observer) => {
      const frame = document.querySelector("iframe");
      if (frame === null) return;
      observer.disconnect();
      frame.addEventListener("load", () => { setTimeout(work); });
      setTimeout(work);
    }).observe(document, { childList: true, subtree: true });
  }, BUSY_MS);
};

test("[HOST-27] the first script of a page finds the size of its frame, however busy the shell is", async ({ page, agent }) => {
  const { url } = await agent.publishHtml(SAYS_SIZE);
  await keepShellBusy(page);
  await page.goto(url);
  const view = page.frameLocator("iframe").locator("body[data-ran-at]");
  const ranAt = Number(await view.getAttribute("data-ran-at"));
  const stage = await page.locator("main").boundingBox();
  const starts = String(await page.locator("body").getAttribute("data-busy-since")).split(" ").map(Number);

  expect(starts.some((start) => start <= ranAt && ranAt < start + BUSY_MS)).toBe(true);
  await expect(view.getByRole("heading")).toHaveText(`${stage?.width} by ${stage?.height}`);
});

/** A test with the tabs of a browser as a person has it, where one behind another is hidden. Playwright shows every tab of a browser it starts. */
const tabbed = test.extend<{ tabs: BrowserContext }>({
  tabs: async ({ playwright }, use) => {
    const port = await freePort();
    const started = await playwright.chromium.launch({ channel: "chromium", args: [`--remote-debugging-port=${port}`] });
    const browser = await playwright.chromium.connectOverCDP(`http://127.0.0.1:${port}`, { noDefaults: true });
    await Promise.all(browser.contexts().map(use));
    await started.close();
  },
});

tabbed("[HOST-27] a page in a tab behind another opens there, and its first script finds the size of its frame", async ({ tabs, agent, command }) => {
  const { url } = await agent.publishHtml(SAYS_SIZE);
  const page = await tabs.newPage();
  await page.goto(command.signin);
  await expect(page.getByRole("status")).toHaveText("You are signed in.");
  await (await tabs.newPage()).bringToFront();
  await keepShellBusy(page);
  await page.goto(url);
  const stage = await page.locator("main").boundingBox();

  await expect(page.frameLocator("iframe").getByRole("heading")).toHaveText(`${stage?.width} by ${stage?.height}`);
  expect(await page.evaluate(() => document.visibilityState)).toBe("hidden");
});
