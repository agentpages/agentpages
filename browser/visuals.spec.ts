import { expect } from "@playwright/test";
import { openDoc, test } from "./support/test.ts";

const fence = (language: string, source: string): string => `\`\`\`${language}\n${source}\n\`\`\``;

const writing = (markdown: string): object => ({ op: "insert", at: { root: true }, side: "end", content: { markdown } });

/** A PNG of one red pixel. */
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

test("[DOC-47] a person sees a chart an agent wrote, in the colours of either theme, and the value of a bar", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.edit(writing(fence("chart", '{"mark": "bar", "x": "Quarter", "y": ["Revenue"], "title": "Revenue"}\n\nQuarter,Revenue\nQ1,10\nQ2,12')));
  const editor = await openDoc(page, doc);
  const bar = editor.locator(".chart .mark").first();
  const fill = (): Promise<string> => bar.evaluate((mark) => getComputedStyle(mark).fill);

  await expect(bar.locator("title")).toHaveText("Q1 · Revenue: 10");
  const light = await fill();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(fill).not.toBe(light);
  await expect(editor.locator(".chart")).toBeVisible();
});

test("[DOC-50] a person clicks the words of a label in a drawing and types others, and the agent reads them", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.edit(writing(fence("svg", '<svg viewBox="0 0 200 60"><text id="title" x="20" y="35" fill="currentColor">Start</text></svg>')));
  const editor = await openDoc(page, doc);
  await editor.locator("text.label").click();
  const box = page.frameLocator("iframe").getByRole("textbox", { name: "Words of title" });
  await box.fill("Begin");
  await box.press("Enter");

  await expect(editor.locator("text.label")).toHaveText("Begin");
  await expect.poll(doc.markdown).toContain('<text id="title" x="20" y="35" fill="currentColor">Begin</text>');
});

test("[DOC-45] a person inserts a picture from the slash menu, and the agent reads it as a file of the page", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Here" });
  const editor = await openDoc(page, doc);
  await editor.getByText("Here").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.type("/pictu");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles({ name: "red-dot.png", mimeType: "image/png", buffer: PIXEL });

  await expect(editor.locator("figure img")).toHaveAttribute("alt", "red dot");
  await expect.poll(doc.markdown).toMatch(/^Here\n!\[red dot\]\(file:picture-\w+\)$/u);
});

test("[DOC-53] a person sizes a picture by its grip, and the agent reads its width", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.put({ id: "dot-png", mimeType: "image/png", bytes: PIXEL });
  await doc.edit(writing("![A dot](file:dot-png)"));
  const editor = await openDoc(page, doc);
  await editor.locator("figure").click();
  const grip = await editor.locator(".picture-grip").boundingBox();
  if (grip === null) throw new Error("There is no grip.");
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 20);
  await page.mouse.down();
  await page.mouse.move(grip.x - 300, grip.y + 20, { steps: 5 });
  await page.mouse.up();

  await expect.poll(doc.text).toMatch(/^@ width=\d+\n!\[A dot\]\(file:dot-png\)$/u);
});
