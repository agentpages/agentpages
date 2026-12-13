import { expect, type BrowserContext, type Locator } from "@playwright/test";
import type { Doc } from "./support/agent.ts";
import { openDoc, test } from "./support/test.ts";

const TABS = Array.from({ length: 8 }, (_, tab) => tab);

const timed = async (run: () => Promise<unknown>): Promise<number> => {
  const started = performance.now();
  await run();
  return performance.now() - started;
};

interface Opened {
  editors: Locator[];
  /** How many milliseconds each tab took until its document could be edited. */
  took: number[];
}

/** Opens a document in one more tab after the other. Each is visible, and has been open for a while when the next one opens. */
const openTabs = async (context: BrowserContext, doc: Doc): Promise<Opened> => {
  const opened: Opened = { editors: [], took: [] };
  await TABS.reduce(async (before) => {
    await before;
    const tab = await context.newPage();
    opened.took.push(await timed(async () => opened.editors.push(await openDoc(tab, doc))));
    await tab.waitForTimeout(1500);
  }, Promise.resolve());
  return opened;
};

test("[HOST-20] a document opens as fast in an eighth tab as in the first, and all of them show what an agent writes", async ({ page, agent, context }) => {
  test.setTimeout(120_000);
  await expect(page.getByRole("status")).toBeVisible();
  const doc = await agent.publish({ a1: "First" });
  const { editors, took } = await openTabs(context, doc);
  const [first = 0] = took;
  await doc.write("a2", "From the agent");
  const shown = await Promise.all(editors.map((editor) => timed(() => editor.getByText("From the agent").waitFor())));

  expect(Math.max(...took) - first).toBeLessThan(1000);
  expect(Math.max(...shown)).toBeLessThan(2000);
});
