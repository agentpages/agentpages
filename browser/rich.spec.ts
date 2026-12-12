import { blocksIn } from "@agentpages/prose";
import { expect } from "@playwright/test";
import { openDoc, placeCaret, test } from "./support/test.ts";

test("[DOC-3] [DOC-5] a person styles selected words from the bubble, and the agent reads the styles", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "We ship on Friday" });
  const editor = await openDoc(page, doc);
  await editor.getByText("We ship on Friday").dblclick();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Underline" }).click();
  await frame.getByRole("button", { name: "Colour" }).click();
  await frame.getByRole("button", { name: "Blue text" }).click();

  await expect(frame.getByRole("button", { name: "Underline" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(doc.markdown).toBe('We ship on <u><font color="blue">Friday</font></u>');
});

test("[DOC-76] a person drags a block by its handle, and it keeps its id", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "First", a2: "Second", a3: "Third" });
  const editor = await openDoc(page, doc);
  await editor.getByText("Third").hover();
  const handle = page.frameLocator("iframe").getByRole("button", { name: "Block menu" });
  const box = await handle.boundingBox();
  const target = await editor.getByText("First").boundingBox();
  if (box === null || target === null) throw new Error("Nothing is on the screen.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, target.y + 2, { steps: 8 });
  await page.mouse.up();

  await expect(editor.locator("p")).toHaveText(["Third", "First", "Second"]);
  await expect.poll(doc.read).toEqual(["paragraph: Third", "paragraph: First", "paragraph: Second"]);
  expect(blocksIn(await doc.body()).map(({ attrs }) => String(attrs.id))).toEqual(["a3", "a1", "a2"]);
});

test("[DOC-12] [DOC-17] a person makes a toggle from the slash menu by keyboard, and opens and closes it", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Plan" });
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("Plan"), 4);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/togg");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Why");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Because");
  await page.locator("iframe").contentFrame().locator(".arrow").click();

  await expect(editor.getByText("Because")).toBeHidden();
  await expect.poll(doc.markdown).toBe("Plan\n<details><summary>Why</summary></details>\n  Because");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true });

  test("[DOC-9] [DOC-12] a person opens the menu of a block by its handle, which is beside the caret", async ({ page, agent }) => {
    const doc = await agent.publish({ a1: "First", a2: "Second" });
    const editor = await openDoc(page, doc);
    await editor.getByText("Second").tap();
    const frame = page.frameLocator("iframe");
    await frame.getByRole("button", { name: "Block menu" }).tap();
    await frame.getByRole("button", { name: "Heading 2" }).tap();
    await frame.getByRole("button", { name: "Block menu" }).tap();
    await frame.getByRole("button", { name: "Align centre" }).tap();

    await expect(editor.locator("h2")).toHaveText("Second");
    await expect.poll(doc.markdown).toBe("First\n## Second");
    await expect(editor.locator("h2")).toHaveCSS("text-align", "center");
  });
});
