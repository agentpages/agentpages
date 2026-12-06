import { expect } from "@playwright/test";
import { openDoc, placeCaret, test } from "./support/test.ts";
const OUT="/private/tmp/claude-501/-Users-kunal-Desktop-startup-openArtifacts/83e2e0f6-44ec-48f3-b4ce-c0d07304ad8a/scratchpad/";
test("look", async ({ page, agent }) => {
  const doc = await agent.publish();
  const editor = await openDoc(page, doc);
  await editor.click();
  await page.keyboard.type("# Title\nHello **world** text\n- one\ntwo\n");
  await page.keyboard.press("Tab");
  await page.keyboard.type("inner\n\n\n1. num\nnum2\n\n> quote\n\n```\n");
  await page.keyboard.type("code line");
  await page.getByRole("button",{name:"Comments"}).click();
  await page.getByRole("textbox", { name: "Add a comment" }).fill("hello");
  await page.getByRole("button", { name: "Comment", exact:true }).click();
await page.screenshot({path:OUT+"c.png"});  await page.waitForTimeout(3000); console.log(await doc.threads());
  await page.screenshot({path:OUT+"a.png"});
  await page.setViewportSize({width:420,height:800});
  await page.emulateMedia({colorScheme:"dark"});
  await page.screenshot({path:OUT+"b.png"});
  console.log(await doc.read());
  // reload right after typing
  await editor.getByText("code line").click();
  await page.keyboard.type("ZZZ");
  await page.reload();
  await expect(editor).toHaveAttribute("contenteditable","true");
  console.log("after immediate reload:", (await editor.innerText()).includes("ZZZ"));
});
test("type before ready + long doc", async ({ page, agent }) => {
  const doc = await agent.publish(Object.fromEntries(Array.from({length:30},(_, i)=>["a"+(i+11)+"V", "para "+i])));
  const editor = await openDoc(page, doc);
  await editor.getByText("para 29").click();
  await page.keyboard.type("x");
  console.log(await editor.evaluate(()=>[scrollY, document.documentElement.scrollHeight, innerHeight]));
  await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.press("Backspace");
  await page.keyboard.type("fresh");
  await expect.poll(doc.read).toEqual(["paragraph: fresh"]);
  await page.getByRole("button",{name:"Comments"}).focus();
});
