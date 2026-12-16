import { expect } from "@playwright/test";
import { atEnd } from "../tests/support/markdown.ts";
import { openDoc, placeCaret, test } from "./support/test.ts";

/** A page that shows each key it hears. */
const HEARS_KEYS = `<h1>Keys</h1><output></output><script>
  addEventListener("keydown", ({ key }) => { document.querySelector("output").textContent += key; });
</script>`;

/** A page that shows each key its box hears, which its first script gives the focus. */
const TAKES_FOCUS = `<h1>Keys</h1><div tabindex="0">Box</div><output></output><script>
  const box = document.querySelector("div");
  box.addEventListener("keydown", ({ key }) => { document.querySelector("output").textContent += key; });
  box.focus();
</script>`;

[
  ["a page", HEARS_KEYS],
  ["the part of a page that its first script chooses", TAKES_FOCUS],
].forEach(([name, html = ""]) => {
  test(`[HOST-28] ${name} has the keys once the page is shown, without a click`, async ({ page, agent }) => {
    await page.goto((await agent.publishHtml(html)).url);
    const view = page.frameLocator("iframe");
    await expect(view.getByRole("heading")).toBeVisible();
    await page.keyboard.type("ab");

    await expect(view.locator("output")).toHaveText("ab");
  });
});

test("[HOST-28] a person leaves the page by key for what the shell has around it", async ({ page, agent }) => {
  await page.goto((await agent.publishHtml(HEARS_KEYS)).url);
  await expect(page.frameLocator("iframe").getByRole("heading")).toBeVisible();
  await page.keyboard.press("Shift+Tab");

  await expect(page.getByRole("button", { name: "Comments" })).toBeFocused();
});

test("[HOST-28] a page that shows in a document leaves the keys to the person who types there, though its first script asks for them", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Here" });
  const { pageId } = await agent.publishHtml(TAKES_FOCUS);
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("Here"), 4);
  await doc.edit(atEnd(`::page{id=${pageId}}`));
  const shown = page.frameLocator("iframe").frameLocator("iframe");
  await expect(shown.getByText("Box")).toBeVisible();
  await page.keyboard.type("ab");

  await expect(editor.locator("p").first()).toHaveText("Hereab");
  await expect(shown.locator("output")).toHaveText("");
});
