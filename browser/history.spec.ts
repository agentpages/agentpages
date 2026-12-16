import { expect } from "@playwright/test";
import { openDoc, placeCaret, test } from "./support/test.ts";

test("[DOC-85] [DOC-86] a person looks at an earlier version of a tab, grouped by who made it, and brings it back", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "We ship on Friday" } });
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("We ship on Friday"), 17);
  await page.keyboard.type(" or later");
  await expect.poll(() => doc.markdown()).toBe("We ship on Friday or later");
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Version history" }).click();
  const versions = frame.getByRole("complementary", { name: "Version history" });
  await expect(versions.locator(".version")).toHaveText([/^Now.*by You$/u, /^Agent/u]);
  await versions.locator(".version").nth(1).click();
  await expect(versions.locator(".then")).toHaveText("We ship on Friday");
  await versions.getByRole("button", { name: "Restore this version" }).click();

  await expect(editor.locator("p")).toHaveText(["We ship on Friday"]);
  await expect.poll(() => doc.markdown()).toBe("We ship on Friday");
});
