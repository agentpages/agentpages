import { expect, type Page } from "@playwright/test";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import type { Deployment } from "../tests/support/agent.ts";
import { deckOf } from "../tests/support/trial-decks.ts";
import { publishDeck } from "./support/deck.ts";
import { jpegsOf, pagesOf } from "./support/pdf.ts";
import { type Printed, printedOf, type ToPrint } from "./support/printing.ts";
import { test } from "./support/test.ts";
import { PHOTO } from "./support/typed-page.ts";

/** The file of a page, which there must be. */
const madeOf = async (command: Deployment, asked: ToPrint): Promise<Printed> => {
  const made = await printedOf(command, asked);
  if (!("bytes" in made)) throw new Error(String(made.message));
  return made;
};

/** The slides of a deck, of which the second is skipped. */
const SKIPPING = { outline: [{ id: "s1", kind: "slide" }, { id: "s2", kind: "slide", set: { skipped: true } }, { id: "s3", kind: "slide" }] };

const REPORT = `
<style>h1 { font-size: 96px; } .small { font-size: 30px; }</style>
<section transition="fade"><h1>Results by team</h1><p class="small">Read <a href="https://example.com/report">the report</a> or <a href="#s3">the plan</a></p>
<p class="small" step="1">We grew by a third</p><aside>Say hello first.</aside></section>
<section><p>Never shown</p></section>
<section><h1>The plan</h1><img src="file:dusk" alt="" style="position:absolute;left:0px;top:540px;width:1920px;height:540px"></section>`;

/** A photo that a PDF keeps as a picture, not as a drawing. */
const photographed = async (page: Page): Promise<string> => {
  const address = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 36 });
    const context = canvas.getContext("2d");
    if (context !== null) context.fillStyle = "#cc3300";
    context?.fillRect(0, 0, 64, 36);
    return canvas.toDataURL("image/png");
  });
  return String(address.split(",")[1]);
};

test("[DECK-91] [DECK-92] [DECK-95] [VIEW-21] a PDF of a deck has a page for each slide of a show, with its words, its pictures and links that work", async ({ command, page }) => {
  const dusk = { mimeType: "image/png", blob: await photographed(page) };
  const { pageId } = await publishDeck(command, { html: REPORT, photos: { dusk, arches: PHOTO }, ...SKIPPING });
  const { bytes, losses } = await madeOf(command, { pageId });
  const pages = pagesOf(bytes);

  expect(pages).toEqual([
    { size: [1440, 810], words: "Results by teamRead the report or the planWe grew by a third", sizes: [30, 96], links: ["https://example.com/report", 2], pictures: 0 },
    { size: [1440, 810], words: "The plan", sizes: [96], links: [], pictures: 1 },
  ]);
  expect(losses).toEqual(["Left out, as in a show: slide 2 (s2).", "Notes are left out: slide 1 (s1).", "What comes step by step is there at once: slide 1 (s1).", "Transitions are left out: slide 1 (s1)."]);
});

const SOFT = `<section style="background:linear-gradient(90deg,rgba(255,0,0,0.5),rgba(255,0,0,0))">
<div style="position:absolute;left:100px;top:100px;width:400px;height:200px;background-color:#ffffff;border-radius:20px;box-shadow:0px 16px 40px rgba(0,0,0,0.5)"><p style="font-size:30px">On a <a href="https://example.com/card">card</a></p></div>
<h1 style="position:absolute;left:100px;top:400px;font-size:96px;text-shadow:0px 4px 8px rgba(0,0,0,0.5)">Glowing</h1>
<table style="position:absolute;left:700px;top:100px;width:400px;height:200px;box-shadow:0px 16px 40px rgba(0,0,0,0.5)"><tr><td style="font-size:40px">Cell</td></tr></table>
<svg viewBox="0 0 400 200" style="position:absolute;left:700px;top:400px;width:400px;height:200px;box-shadow:0px 16px 40px rgba(0,0,0,0.5)"><rect width="400" height="200" fill="#ffffff"/><text x="20" y="100" font-size="40">Drawn</text></svg></section>`;

test("[DECK-92] soft shadows are pictures in a PDF and words are still words, once each", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: SOFT });
  const [page] = pagesOf((await madeOf(command, { pageId })).bytes);

  expect(page?.words.split("").toSorted().join("")).toBe("On a cardGlowingCellDrawn".split("").toSorted().join(""));
  expect(page).toMatchObject({ sizes: [30, 40, 96], links: ["https://example.com/card"] });
  expect(page?.pictures).toBeGreaterThanOrEqual(4);
});

test("[DECK-92] a slide whose whole background fades makes a PDF of less than 1 MB, over white", async ({ command, page }) => {
  const look = "background:linear-gradient(90deg,rgba(255,0,0,0.5),rgba(255,0,0,0.5)),linear-gradient(0deg,rgba(0,0,0,0),rgba(0,0,0,0))";
  const { pageId } = await publishDeck(command, { html: `<section style="${look}"><h1>Glow</h1></section>` });
  const { bytes } = await madeOf(command, { pageId });
  const [jpeg] = jpegsOf(bytes);
  if (jpeg === undefined) throw new Error("No JPEG in PDF.");
  const [red, green, blue] = await middleOf(page, jpeg);

  expect(pagesOf(bytes)).toMatchObject([{ words: "Glow", pictures: 1 }]);
  expect(bytes.length).toBeLessThan(1_000_000);
  expect([Number(red) > 240, Number(green) > 110, Number(blue) > 110]).toEqual([true, true, true]);
});

/** A short film of one colour. */
const filmed = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
    const context = canvas.getContext("2d");
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: "video/webm" });
    const taken = new Promise<Blob>((resolve) => { recorder.addEventListener("dataavailable", ({ data }) => { resolve(data); }); });
    recorder.start();
    await Array.from({ length: 10 }, (_, at) => at).reduce<Promise<unknown>>(async (before, at) => {
      await before;
      if (context !== null) context.fillStyle = at % 2 === 0 ? "#00cc33" : "#00cc34";
      context?.fillRect(0, 0, 320, 180);
      return new Promise((drawn) => { requestAnimationFrame(drawn); });
    }, Promise.resolve());
    recorder.stop();
    const bytes = new Uint8Array(await (await taken).arrayBuffer());
    return btoa(Array.from(bytes, (byte) => String.fromCodePoint(byte)).join(""));
  });

/** The colour in the middle of a PNG or JPEG, red, green and blue from 0 to 255. */
const middleOf = (page: Page, picture: Uint8Array): Promise<number[]> =>
  page.evaluate(async ([base64, mime]) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (letter) => letter.codePointAt(0) ?? 0)], { type: mime }));
    const context = new OffscreenCanvas(1, 1).getContext("2d");
    context?.drawImage(image, -image.width / 2, -image.height / 2);
    return [...(context?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
  }, [Buffer.from(picture).toString("base64"), picture[0] === 0xff ? "image/jpeg" : "image/png"] as const);

test("[DECK-94] [DECK-95] a video without a poster is its first picture, in a PDF and in a PNG", async ({ command, page }) => {
  const arches = { mimeType: "video/webm", blob: await filmed(page) };
  const { pageId } = await publishDeck(command, { html: `<section><video src="file:arches" style="position:absolute;left:0px;top:0px;width:1920px;height:1080px"></video></section>`, photos: { dusk: PHOTO, arches } });
  const pdf = await madeOf(command, { pageId });
  const { files } = await JSZip.loadAsync((await madeOf(command, { pageId, format: "png", part: "s1" })).bytes);
  const [png] = await Promise.all(Object.values(files).map((file) => file.async("uint8array")));
  if (png === undefined) throw new Error("No PNG in the ZIP.");
  const [red, green, blue] = await middleOf(page, png);

  expect(pagesOf(pdf.bytes)).toMatchObject([{ pictures: 1 }]);
  expect(pdf.losses).toEqual(["Videos are still pictures without sound: slide 1 (s1)."]);
  expect(Number(green) - Number(red) - Number(blue)).toBeGreaterThan(100);
});

test("[DECK-93] notes follow their slide, on as many pages as they take, at the size of the deck", async ({ command }) => {
  const line = "Pause here and let them read. ";
  const { pageId } = await publishDeck(command, { html: `<section><h1>One</h1><aside><p>${line.repeat(120)}</p></aside></section><section><h1>Two</h1></section>`, set: { size: "4:3" } });
  const { bytes, losses } = await madeOf(command, { pageId, notes: true });
  const pages = pagesOf(bytes);
  const [slide, ...rest] = pages.map(({ words }) => words);
  const notes = rest.slice(0, -1);

  expect(new Set(pages.map(({ size }) => size.join("x")))).toEqual(new Set(["1080x810"]));
  expect([slide, rest.at(-1), losses]).toEqual(["One", "Two", []]);
  expect(notes.length).toBeGreaterThan(1);
  expect(notes.join("").replaceAll(/\s/gu, "")).toBe(`Notes to slide 1${line.repeat(120)}`.replaceAll(/\s/gu, ""));
});

const COLOURS = `
<section style="background:#cc0000"><p>Red <a href="https://example.com">there</a></p></section>
<section style="background:#00cc00"><p>Green</p></section>
<section style="background:#0000cc"><p>Blue</p></section>`;

test("[DECK-96] [DECK-95] [VIEW-21] the PNG of every slide of a show come in a ZIP, in order and at the size of the deck", async ({ command, page }) => {
  const { pageId } = await publishDeck(command, { html: COLOURS, ...SKIPPING });
  const { bytes, mimeType, losses } = await madeOf(command, { pageId, format: "png" });
  const { files } = await JSZip.loadAsync(bytes);
  const pngs = await Promise.all(Object.values(files).map((file) => file.async("nodebuffer")));

  expect([mimeType, Object.keys(files)]).toEqual(["application/zip", ["001.png", "002.png"]]);
  expect(pngs.map((png) => [png.readUInt32BE(16), png.readUInt32BE(20)])).toEqual([[1920, 1080], [1920, 1080]]);
  expect(await Promise.all(pngs.map((png) => middleOf(page, png)))).toEqual([[204, 0, 0], [0, 0, 204]]);
  expect(losses).toEqual(["Left out, as in a show: slide 2 (s2).", "Links do not open in a picture: slide 1 (s1)."]);
});

test("[VIEW-6] [DECK-108] an agent exports a deck as PowerPoint, which its view makes, with a text box for each text and what it lacks by slide", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: `<section><h1 style="opacity:0.5">Faded</h1></section><section><p>Plain</p></section>` });
  const { bytes, mimeType, losses } = await madeOf(command, { pageId, format: "pptx" });
  const { files } = await JSZip.loadAsync(bytes);
  const first = await files["ppt/slides/slide1.xml"]?.async("string");

  expect(mimeType).toBe("application/vnd.openxmlformats-officedocument.presentationml.presentation");
  expect(Object.keys(files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/u.test(name))).toHaveLength(2);
  expect(first).toContain("<a:t>Faded</a:t>");
  expect(losses).toEqual(["Element opacity: slide 1 (s1)."]);
});

test("[DECK-91] [DECK-97] [DECK-108] a slide that is named has a file of its own, skipped or not, and one that is not there has none", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: COLOURS, ...SKIPPING });
  const pdf = await madeOf(command, { pageId, part: "s2" });
  const pptx = await madeOf(command, { pageId, format: "pptx", part: "s2" });
  const slide = await (await JSZip.loadAsync(pptx.bytes)).file("ppt/slides/slide1.xml")?.async("string");

  expect([pagesOf(pdf.bytes).map(({ words }) => words), pdf.losses]).toEqual([["Green"], []]);
  expect([slide?.includes('show="false"'), slide?.includes("<a:t>Green</a:t>"), pptx.losses]).toEqual([true, true, []]);
  expect(await printedOf(command, { pageId, part: "s9" })).toEqual({ error: "NotFound", message: "The page has no part s9. Its parts are s1, s2, s3." });
  expect(await printedOf(command, { pageId, format: "pptx", part: "s9" })).toEqual({ error: "NotFound", message: "The page has no part s9. Its parts are s1, s2, s3." });
});

test("[DECK-97] [DECK-108] a deck that shows no slide has no pdf, while pptx keeps a hidden slide and rejects an empty deck", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: "<section><p>One</p></section>", outline: [{ id: "s1", kind: "slide", set: { skipped: true } }] });
  const pptx = await madeOf(command, { pageId, format: "pptx" });
  const slide = await (await JSZip.loadAsync(pptx.bytes)).file("ppt/slides/slide1.xml")?.async("string");
  const empty = await publishDeck(command, { html: "<section><p>One</p></section>", outline: [] });

  expect(await printedOf(command, { pageId })).toMatchObject({ error: "InvalidParams" });
  expect(slide).toContain('show="false"');
  expect(await printedOf(command, { pageId: empty.pageId, format: "pptx" })).toMatchObject({ error: "InvalidParams" });
});

test("[DECK-91] [DECK-92] a deck that a model made is whole in a PDF: each slide on one page, with every word of it", async ({ command }) => {
  const html = deckOf("p1k");
  const { pageId } = await publishDeck(command, { html });
  const pages = pagesOf((await madeOf(command, { pageId })).bytes);

  expect(pages).toHaveLength(html.split("<section").length - 1);
  expect(pages.every(({ size, words }) => size.join("x") === "1440x810" && words.length > 20 && !words.includes("\u{FFFD}"))).toBe(true);
});

test("[FILES-15] [FILES-19] [DECK-93] [DECK-96] [DECK-108] [SLIDE-40] someone who may only read a deck downloads it as a PDF, a PDF with its notes, the PNG of each slide and PowerPoint", async ({ command, browser }) => {
  const deck = await publishDeck(command, { html: REPORT, ...SKIPPING });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(await deck.share());
  const view = page.frameLocator("iframe");
  await view.locator(".box section").waitFor();
  await view.getByText("Download", { exact: true }).click();
  const save = async (title: string): Promise<[string, Buffer]> => {
    const [download] = await Promise.all([page.waitForEvent("download"), view.getByRole("button", { name: title, exact: true }).click()]);
    return [download.suggestedFilename(), await readFile(await download.path())];
  };
  const [pdf, notes, png, pptx] = [await save("PDF"), await save("PDF with notes"), await save("PNG"), await save("PowerPoint")];
  await context.close();
  const pptxFiles = Object.keys((await JSZip.loadAsync(pptx[1])).files);

  expect([pdf[0], notes[0], png[0], pptx[0]]).toStrictEqual(["Slides.pdf", "Slides.pdf", "Slides.zip", "Slides.pptx"]);
  expect(pptxFiles.filter((name) => /^ppt\/slides\/slide\d+\.xml$/u.test(name))).toHaveLength(3);
  expect([pagesOf(pdf[1]).length, pagesOf(notes[1]).length]).toStrictEqual([2, 3]);
  expect(pagesOf(notes[1])[1]?.words).toBe("Notes to slide 1Say hello first.");
  expect(Object.keys((await JSZip.loadAsync(png[1])).files)).toStrictEqual(["001.png", "002.png"]);
});
