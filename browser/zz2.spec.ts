import { expect } from "@playwright/test";
import { openDoc, placeCaret, test } from "./support/test.ts";
for (const ms of [0, 200, 400, 800, 1500]) test("reload after "+ms, async ({ page, agent }) => {
  const doc = await agent.publish({a1:"First"});
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("First"), 5);
  await page.keyboard.type("ZZZ");
  await page.waitForTimeout(ms);
  await page.reload();
  await expect(editor).toHaveAttribute("contenteditable","true");
  console.log(ms, await editor.innerText(), await doc.read());
});
test("long offline", async ({ page, agent, context }) => {
  test.setTimeout(120000);
  const doc = await agent.publish({a1:"First"});
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("First"), 5);
  await context.setOffline(true);
  await page.keyboard.type("ZZZ");
  for (let i=0;i<8;i++){ await page.waitForTimeout(5000); console.log(i, await page.frameLocator("iframe").getByRole("status").textContent(), await page.getByRole("status").textContent()); }
  await page.keyboard.type("Y");
  await context.setOffline(false);
  const t=Date.now();
  await expect.poll(doc.read,{timeout:60000}).toEqual(["paragraph: FirstZZZY"]);
  console.log("saved after", Date.now()-t);
});
