import { expect } from "@playwright/test";
import { atEnd, fence } from "../tests/support/markdown.ts";
import { photographerOn, sizeOf } from "./support/render.ts";
import { openDoc, test } from "./support/test.ts";
import type { Page } from "@playwright/test";

const writing = atEnd;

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
  expect((await editor.locator(".chart").boundingBox())?.width).toBeGreaterThan(500);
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

/** A page that asks its host to begin, and says when it was answered. */
const GREETING = `<p id="said">Waiting</p><script>
addEventListener("message", ({ data }) => { if (data.id === 1 && data.result) document.getElementById("said").textContent = "Answered"; });
parent.postMessage({ jsonrpc: "2.0", id: 1, method: "ui/initialize", params: { protocolVersion: "2026-01-26" } }, "*");
</script>`;

test("[DOC-54] [FRAME-5] [FRAME-6] a person sees a page an agent showed by its id, in a frame of its own that its host answers", async ({ page, agent }) => {
  const doc = await agent.publish();
  const shown = await agent.publishHtml(GREETING);
  await doc.edit(writing(`::page{id=${shown.pageId}}`));
  const editor = await openDoc(page, doc);

  await expect(editor.locator(".embed-title")).toHaveText("Sales · Only its owner can open it");
  await expect(page.frameLocator("iframe").frameLocator("iframe").locator("#said")).toHaveText("Answered");
  await expect.poll(doc.markdown).toMatch(/^::page\{url="http[^"]+"\}$/u);
});

/** A PNG of 1600 by 800 pixels, red but for a blue square of 100 at the right of its top. */
const SQUARED = async (page: Page): Promise<Buffer> => {
  const url = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1600, height: 800 });
    const pen = canvas.getContext("2d");
    if (pen === null) throw new Error("There is no canvas.");
    Object.assign(pen, { fillStyle: "rgb(255, 0, 0)" }).fillRect(0, 0, 1600, 800);
    Object.assign(pen, { fillStyle: "rgb(0, 0, 255)" }).fillRect(1500, 0, 100, 100);
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(String(url.split(",")[1]), "base64");
};

/** The colours of a PNG at some places, each a share of its width and its height. */
const coloursAt = (page: Page, [png, ...places]: [Buffer, ...[number, number][]]): Promise<number[][]> =>
  page.evaluate(async ([data, at]) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const pen = new OffscreenCanvas(image.width, image.height).getContext("2d");
    pen?.drawImage(image, 0, 0);
    return at.map(([x, y]) => [...(pen?.getImageData(Math.floor(x * image.width), Math.floor(y * image.height), 1, 1).data ?? [])].slice(0, 3));
  }, [png.toString("base64"), places] as const);

const [RED, BLUE] = [[255, 0, 0], [0, 0, 255]];

test("[DOC-46] [RENDER-28] [RENDER-29] an agent looks at a picture of a document, and at a part of it closer", async ({ page, agent, command }) => {
  const doc = await agent.publish({ a1: "Above" });
  await doc.put({ id: "squared", mimeType: "image/png", bytes: await SQUARED(page) });
  const said = await doc.edit(writing("![A square](file:squared)"));
  const block = String(/@(\w+) \w+ !\[/u.exec(said)?.[1]);
  const { render } = await photographerOn(command);
  const whole = await render(doc.pageId, { block: { id: block } });
  const corner = await render(doc.pageId, { block: { id: block, crop: { x: 0.9375, y: 0, width: 0.0625, height: 0.125 } } });

  expect(whole.result).toMatchObject({ settled: true, image: { width: sizeOf(whole.png)[0], height: sizeOf(whole.png)[1] } });
  await page.goto("about:blank");
  expect(await coloursAt(page, [whole.png, [0.5, 0.5], [0.97, 0.06]])).toEqual([RED, BLUE]);
  expect(await coloursAt(page, [corner.png, [0.1, 0.5], [0.5, 0.5], [0.9, 0.5]])).toEqual([BLUE, BLUE, BLUE]);
});

test("[DOC-52] [RENDER-27] an agent gets a picture of one chart in either theme, and learns that a block is gone", async ({ page, agent, command }) => {
  const doc = await agent.publish({ a1: "Above" });
  const said = await doc.edit(writing(fence("chart", '{"mark": "bar", "x": "Quarter", "y": ["Revenue"]}\n\nQuarter,Revenue\nQ1,10\nQ2,12')));
  const block = String(/^@(\w+)/mu.exec(said)?.[1]);
  const { render } = await photographerOn(command);
  const [light, dark] = [await render(doc.pageId, { block: { id: block } }), await render(doc.pageId, { block: { id: block }, theme: "dark" })];
  await page.goto("about:blank");
  const [onLight = [], onDark = []] = [await coloursAt(page, [light.png, [0.01, 0.01]]), await coloursAt(page, [dark.png, [0.01, 0.01]])].flat();

  expect(sizeOf(light.png)).toEqual(sizeOf(dark.png));
  expect(Math.min(...onLight)).toBeGreaterThan(200);
  expect(Math.max(...onDark)).toBeLessThan(80);
  expect((await render(doc.pageId, { block: { id: "gone1" } })).error).toBe("NotFound");
});

test("[DOC-54] [RENDER-20] a picture of a document shows a page that is shared by its link in its frame, and no private one", async ({ agent, command }) => {
  const doc = await agent.publish();
  const [shared, hidden] = [await agent.publishHtml('<script>console.error("shared")</script>'), await agent.publishHtml('<script>console.error("private")</script>')];
  await agent.share(shared.pageId);
  await doc.edit(writing(`::page{id=${shared.pageId}}

::page{id=${hidden.pageId}}`));
  const { render } = await photographerOn(command);

  expect((await render(doc.pageId)).said).toEqual(["shared"]);
});

test("[DOC-46] a person zooms a picture to its own size, and closes it with Escape", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.put({ id: "squared", mimeType: "image/png", bytes: await SQUARED(page) });
  await doc.edit(writing("![A square](file:squared)"));
  const editor = await openDoc(page, doc);
  await editor.locator("figure").hover();
  await editor.getByRole("button", { name: "Zoom" }).click();
  const zoomed = page.frameLocator("iframe").getByRole("dialog", { name: "A square" });

  expect(await zoomed.locator("img").evaluate((image) => image.getBoundingClientRect().width)).toBe(1600);
  await page.keyboard.press("Escape");
  await expect(zoomed).toHaveCount(0);
});

test("[RENDER-28] an agent gets a picture of a block in another tab than the first", async ({ page, agent, command }) => {
  const doc = await agent.publish({ a1: "Above" });
  await doc.commit({ op: "put", collection: "tabs", id: "t2", data: { name: "Budget", order: 1 } });
  await doc.put({ id: "squared", mimeType: "image/png", bytes: await SQUARED(page) });
  const said = await doc.editIn("t2", [writing("![A square](file:squared)")]);
  const { png } = await (await photographerOn(command)).render(doc.pageId, { block: { id: String(/@(\w+) \w+ !\[/u.exec(said)?.[1]) } });
  await page.goto("about:blank");

  expect(await coloursAt(page, [png, [0.5, 0.5], [0.97, 0.06]])).toEqual([RED, BLUE]);
});
