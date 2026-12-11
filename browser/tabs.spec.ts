import { expect } from "@playwright/test";
import { openDoc, PHONE, test } from "./support/test.ts";

const TABS = [
  { op: "put", collection: "tabs", id: "t2", data: { name: "Budget", order: 1 } },
  { op: "put", collection: "tabs", id: "t3", data: { name: "Risks", order: 2 } },
];

const bare = (text: string): string =>
  text
    .split("\n")
    .filter((line) => !line.startsWith("@"))
    .join("\n");

test("[DOC-22] a person adds a tab, names it and writes in it, and the agent reads it", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Plan" });
  const editor = await openDoc(page, doc);
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Add tab" }).click();
  await frame.getByRole("textbox", { name: "Tab name" }).fill("Budget");
  await page.keyboard.press("Enter");
  await expect(editor).toHaveAttribute("contenteditable", "true");
  await editor.click();
  await page.keyboard.type("Costs");

  await expect(frame.getByRole("navigation", { name: "Tabs" }).getByRole("button", { name: "Budget", exact: true })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => doc.view({ kind: "tabs" })).toMatch(/^@main Tab 1\n@\w+ Budget$/u);
  const id = /@(\w+) Budget/u.exec(await doc.view({ kind: "tabs" }))?.[1];
  await expect.poll(async () => bare(await doc.view({ kind: "document" }, id))).toBe("Costs");
  await frame.getByRole("button", { name: "Tab 1", exact: true }).click();
  await expect(editor.locator("p")).toHaveText(["Plan"]);
});

test("[DOC-22] [DOC-23] a person reorders tabs by dragging, nests one under another, and deletes one with undo", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Plan" });
  await doc.commit(...TABS);
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "Kept" } });
  await openDoc(page, doc);
  const tabs = page.frameLocator("iframe").getByRole("navigation", { name: "Tabs" });
  await tabs.getByRole("button", { name: "Risks", exact: true }).dragTo(tabs.getByRole("button", { name: "Budget", exact: true }), { targetPosition: { x: 10, y: 2 } });
  await expect.poll(() => doc.view({ kind: "tabs" })).toBe("@main Tab 1\n@t3 Risks\n@t2 Budget");
  await tabs.getByRole("button", { name: "Menu of Budget" }).click();
  await page.frameLocator("iframe").getByRole("button", { name: "Put under the tab above" }).click();
  await expect.poll(() => doc.view({ kind: "tabs" })).toBe("@main Tab 1\n@t3 Risks\n  @t2 Budget");
  await tabs.getByRole("button", { name: "Menu of Risks" }).click();
  await page.frameLocator("iframe").getByRole("button", { name: "Move up" }).click();
  await expect.poll(() => doc.view({ kind: "tabs" })).toBe("@t3 Risks\n  @t2 Budget\n@main Tab 1");
  await tabs.getByRole("button", { name: "Menu of Budget" }).click();
  await page.frameLocator("iframe").getByRole("button", { name: "Take out" }).click();
  await expect.poll(() => doc.view({ kind: "tabs" })).toBe("@t3 Risks\n@t2 Budget\n@main Tab 1");
  await tabs.getByRole("button", { name: "Menu of Budget" }).click();
  await page.frameLocator("iframe").getByRole("button", { name: "Put under the tab above" }).click();
  await tabs.getByRole("button", { name: "Menu of Risks" }).click();
  await page.frameLocator("iframe").getByRole("button", { name: "Delete tab" }).click();

  await expect.poll(() => doc.view({ kind: "tabs" })).toBe("@t2 Budget\n@main Tab 1");
  await page.frameLocator("iframe").getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => doc.view({ kind: "tabs" })).toBe("@t3 Risks\n  @t2 Budget\n@main Tab 1");
});

test("[DOC-24] [DOC-25] a link to a tab shows its name now, opens it, and says when the tab is gone", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.commit(...TABS);
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "See :tab[Budget]" } });
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "Money" } });
  const editor = await openDoc(page, doc);
  const chip = editor.locator('.chip[data-chip="tab"]');
  await expect(chip).toHaveAttribute("data-label", "Budget");
  await doc.commit({ op: "put", collection: "tabs", id: "t2", data: { name: "Costs", order: 1 } });
  await expect(chip).toHaveAttribute("data-label", "Costs");
  await chip.click();
  await page.frameLocator("iframe").getByRole("button", { name: "Open Costs" }).click();

  await expect(page.frameLocator("iframe").getByRole("button", { name: "Costs", exact: true })).toHaveAttribute("aria-current", "page");
  await doc.commit({ op: "delete", collection: "tabs", id: "t2" });
  await expect(page.frameLocator("iframe").getByRole("button", { name: "Tab 1", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(chip).toHaveAttribute("data-broken", "true");
  await expect.poll(async () => bare(await doc.view({ kind: "document" }))).toBe("See :tab[]{id=t2 gone}\nMoney");
});

test.describe("on a phone", () => {
  test.use(PHONE);

  test("[DOC-22] the tabs are a strip above the text, and a tap opens one", async ({ page, agent }) => {
    const doc = await agent.publish({ a1: "Plan" });
    await doc.commit(...TABS);
    const editor = await openDoc(page, doc);
    const tabs = page.frameLocator("iframe").getByRole("navigation", { name: "Tabs" });
    const [strip, text] = [await tabs.boundingBox(), await editor.getByText("Plan").boundingBox()];
    await tabs.getByRole("button", { name: "Risks", exact: true }).tap();
    await editor.tap();
    await page.keyboard.type("Late");

    expect((strip?.y ?? 0) + (strip?.height ?? 0)).toBeLessThanOrEqual(text?.y ?? 0);
    await expect.poll(async () => bare(await doc.view({ kind: "document" }, "t3"))).toBe("Late");
  });
});
