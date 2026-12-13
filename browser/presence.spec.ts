import { expect, type JSHandle, type Locator } from "@playwright/test";
import { openDoc, test } from "./support/test.ts";

const OTHERS = "agentpages/presence/others";

/** When a view was told of others, and what they show. */
interface Told {
  at: number;
  shown: unknown[];
}

/** What the view of `editor` is told of the others from now on. */
const listen = (editor: Locator): Promise<JSHandle<Told[]>> =>
  editor.evaluateHandle((_, method) => {
    const told: Told[] = [];
    window.addEventListener("message", ({ data }: MessageEvent<{ method?: string; params: { others: { data: unknown }[] } }>) => {
      if (data.method === method) told.push({ at: Date.now(), shown: data.params.others.map((other) => other.data) });
    });
    return told;
  }, OTHERS);

/** Waits until the last of `told` shows `shown`, and resolves with when that came. */
const toldAt = async (told: JSHandle<Told[]>, shown: unknown[]): Promise<number> => {
  const last = (): Promise<Told | undefined> => told.evaluate((all) => all.at(-1));
  await expect.poll(async () => (await last())?.shown).toEqual(shown);
  return Number((await last())?.at);
};

/** Shows `data` from the view of `editor`, and resolves with when. */
const show = (editor: Locator, data: object): Promise<number> =>
  editor.evaluate((_, shown) => {
    parent.postMessage({ jsonrpc: "2.0", method: "agentpages/presence/set", params: { data: shown } }, "*");
    return Date.now();
  }, data);

test("[PRESENCE-2] [PRESENCE-6] a view that is present sees what another shows within 300 ms, and within 10 s that it is gone", async ({ page, agent, context }) => {
  const doc = await agent.publish({ a1: "First" });
  const tab = await context.newPage();
  const [watching, moving] = [await openDoc(page, doc), await openDoc(tab, doc)];
  const told = await listen(watching);
  await show(watching, {});
  await show(moving, { x: 0 });
  await toldAt(told, [{ x: 0 }]);
  const took = await [1, 2, 3, 4, 5].reduce<Promise<number[]>>(async (before, x) => {
    const earlier = await before;
    await tab.waitForTimeout(200);
    const shownAt = await show(moving, { x });
    return [...earlier, (await toldAt(told, [{ x }])) - shownAt];
  }, Promise.resolve([]));
  const leftAt = Date.now();
  await tab.close();

  expect(Math.max(...took)).toBeLessThan(300);
  expect((await toldAt(told, [])) - leftAt).toBeLessThan(10_000);
});
