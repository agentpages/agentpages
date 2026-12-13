import { expect, type Page, test as base } from "@playwright/test";
import type { ViewPrintParams } from "@agentpages/protocol";
import JSZip from "jszip";
import { deckOf } from "../tests/support/trial-decks.ts";
import { publishDeck } from "./support/deck.ts";
import { PHOTO } from "./support/typed-page.ts";
import { pagesOf } from "./support/pdf.ts";
import { type Press, startPress } from "./support/printing.ts";
import { sizeOf } from "./support/render.ts";

const test = base.extend<object, { press: Press }>({
  press: [
    async ({ browserName }, use) => {
      const press = await startPress(browserName);
      await use(press);
      await press.stop();
    },
    { scope: "worker" },
  ],
});

/** The file of a page, which there must be. */
const madeOf = async (press: Press, [pageId, print]: [string, ViewPrintParams]): Promise<{ bytes: Uint8Array; mimeType: string; losses: string[] }> => {
  const made = await press.fileOf(pageId, print);
  if (!made.ok) throw new Error(made.refusal.message);
  return made.value;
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

test("[DECK-91] [DECK-92] [DECK-95] [VIEW-21] a PDF of a deck has a page for each slide of a show, with its words, its pictures and links that work", async ({ press, page }) => {
  const dusk = { mimeType: "image/png", blob: await photographed(page) };
  const { pageId } = await publishDeck(press, { html: REPORT, photos: { dusk, arches: PHOTO }, ...SKIPPING });
  const { bytes, mimeType, losses } = await madeOf(press, [pageId, { as: "pdf" }]);
  const pages = pagesOf(bytes);

  expect(mimeType).toBe("application/pdf");
  expect(pages).toEqual([
    { size: [1440, 810], words: "Results by teamRead the report or the planWe grew by a third", sizes: [30, 96], links: ["https://example.com/report", 2], pictures: 0 },
    { size: [1440, 810], words: "The plan", sizes: [96], links: [], pictures: 1 },
  ]);
  expect(losses).toEqual(["Left out, as in a show: slide 2 (s2).", "Notes are left out: slide 1 (s1).", "What comes step by step is there at once: slide 1 (s1).", "Transitions are left out: slide 1 (s1)."]);
});

const SOFT = `<section style="background:linear-gradient(90deg,rgba(255,0,0,0.5),rgba(255,0,0,0))">
<div style="position:absolute;left:100px;top:100px;width:400px;height:200px;background-color:#ffffff;border-radius:20px;box-shadow:0px 16px 40px rgba(0,0,0,0.5)"><p style="font-size:30px">On a <a href="https://example.com/card">card</a></p></div>
<h1 style="position:absolute;left:100px;top:400px;font-size:96px;text-shadow:0px 4px 8px rgba(0,0,0,0.5)">Glowing</h1>
<table style="position:absolute;left:700px;top:100px;width:400px;height:200px;box-shadow:0px 16px 40px rgba(0,0,0,0.5)"><tr><td style="font-size:40px">Cell</td></tr></table></section>`;

test("[DECK-92] soft shadows are pictures in a PDF and words are still words, once each", async ({ press }) => {
  const { pageId } = await publishDeck(press, { html: SOFT });
  const [page] = pagesOf((await madeOf(press, [pageId, { as: "pdf" }])).bytes);

  expect(page?.words.split("").toSorted().join("")).toBe("On a cardGlowingCell".split("").toSorted().join(""));
  expect(page).toMatchObject({ sizes: [30, 40, 96], links: ["https://example.com/card"] });
  expect(page?.pictures).toBeGreaterThanOrEqual(3);
});

test("[DECK-92] a slide whose whole background fades makes a PDF of less than 1 MB", async ({ press }) => {
  const look = "background:radial-gradient(circle,rgba(80,60,200,0.35),rgba(80,60,200,0)),linear-gradient(160deg,#0b1020,#1c2748)";
  const { pageId } = await publishDeck(press, { html: `<section style="${look}"><h1>Glow</h1></section>` });
  const { bytes } = await madeOf(press, [pageId, { as: "pdf" }]);

  expect(pagesOf(bytes)).toMatchObject([{ words: "Glow", pictures: 1 }]);
  expect(bytes.length).toBeLessThan(1_000_000);
});

test("[DECK-93] notes follow their slide, on as many pages as they take, at the size of the deck", async ({ press }) => {
  const line = "Pause here and let them read. ";
  const { pageId } = await publishDeck(press, { html: `<section><h1>One</h1><aside><p>${line.repeat(120)}</p></aside></section><section><h1>Two</h1></section>`, set: { size: "4:3" } });
  const { bytes, losses } = await madeOf(press, [pageId, { as: "pdf", notes: true }]);
  const pages = pagesOf(bytes);
  const [slide, ...rest] = pages.map(({ words }) => words);
  const notes = rest.slice(0, -1);

  expect(new Set(pages.map(({ size }) => size.join("x")))).toEqual(new Set(["1080x810"]));
  expect([slide, rest.at(-1), losses]).toEqual(["One", "Two", []]);
  expect(notes.length).toBeGreaterThan(1);
  expect(notes.join("").replaceAll(/\s/gu, "")).toBe(`Notes to slide 1${line.repeat(120)}`.replaceAll(/\s/gu, ""));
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

/** The colour in the middle of a PNG, red, green and blue from 0 to 255. */
const middleOf = (page: Page, png: Uint8Array): Promise<number[]> =>
  page.evaluate(async (base64) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const context = new OffscreenCanvas(1, 1).getContext("2d");
    context?.drawImage(image, -image.width / 2, -image.height / 2);
    return [...(context?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
  }, Buffer.from(png).toString("base64"));

test("[DECK-94] [DECK-95] a video without a poster is its first picture, in a PDF and in a PNG", async ({ press, page }) => {
  const arches = { mimeType: "video/webm", blob: await filmed(page) };
  const { pageId } = await publishDeck(press, { html: `<section><video src="file:arches" style="position:absolute;left:0px;top:0px;width:1920px;height:1080px"></video></section>`, photos: { dusk: PHOTO, arches } });
  const pdf = await madeOf(press, [pageId, { as: "pdf" }]);
  const png = await madeOf(press, [pageId, { as: "png", part: "s1" }]);
  const [red, green, blue] = await middleOf(page, png.bytes);

  expect(pagesOf(pdf.bytes)).toMatchObject([{ pictures: 1 }]);
  expect(pdf.losses).toEqual(["Videos are still pictures without sound: slide 1 (s1)."]);
  expect(Number(green) - Number(red) - Number(blue)).toBeGreaterThan(100);
});

const COLOURS = `
<section style="background:#cc0000"><p>Red <a href="https://example.com">there</a></p></section>
<section style="background:#00cc00"><p>Green</p></section>
<section style="background:#0000cc"><p>Blue</p></section>`;

test("[DECK-96] [DECK-95] [VIEW-21] the PNG of every slide of a show come in a ZIP, in order and at the size of the deck", async ({ press, page }) => {
  const { pageId } = await publishDeck(press, { html: COLOURS, ...SKIPPING });
  const { bytes, mimeType, losses } = await madeOf(press, [pageId, { as: "png" }]);
  const { files } = await JSZip.loadAsync(bytes);
  const pngs = await Promise.all(Object.values(files).map((file) => file.async("nodebuffer")));

  expect([mimeType, Object.keys(files)]).toEqual(["application/zip", ["001.png", "002.png"]]);
  expect(pngs.map(sizeOf)).toEqual([[1920, 1080], [1920, 1080]]);
  expect(await Promise.all(pngs.map((png) => middleOf(page, png)))).toEqual([[204, 0, 0], [0, 0, 204]]);
  expect(losses).toEqual(["Left out, as in a show: slide 2 (s2).", "Links do not open in a picture: slide 1 (s1)."]);
});

test("[DECK-91] [DECK-97] a slide that is named has a file of its own, skipped or not, and one that is not there has none", async ({ press, page }) => {
  const { pageId } = await publishDeck(press, { html: COLOURS, ...SKIPPING });
  const png = await madeOf(press, [pageId, { as: "png", part: "s2" }]);
  const pdf = await madeOf(press, [pageId, { as: "pdf", part: "s2" }]);

  expect([png.mimeType, png.losses, sizeOf(Buffer.from(png.bytes))]).toEqual(["image/png", [], [1920, 1080]]);
  expect(await middleOf(page, png.bytes)).toEqual([0, 204, 0]);
  expect(pagesOf(pdf.bytes).map(({ words }) => words)).toEqual(["Green"]);
  expect(await press.fileOf(pageId, { as: "png", part: "s9" })).toEqual({ ok: false, refusal: { error: "NotFound", message: "The page has no part s9. Its parts are s1, s2, s3." } });
});

test("[DECK-97] a deck that shows no slide has no file", async ({ press }) => {
  const { pageId } = await publishDeck(press, { html: "<section><p>One</p></section>", outline: [{ id: "s1", kind: "slide", set: { skipped: true } }] });

  expect(await press.fileOf(pageId, { as: "pdf" })).toMatchObject({ ok: false, refusal: { error: "InvalidParams" } });
});

test("[DECK-91] [DECK-92] a deck that a model made is whole in a PDF: each slide on one page, with every word of it", async ({ press }) => {
  const html = deckOf("p1k");
  const { pageId } = await publishDeck(press, { html });
  const pages = pagesOf((await madeOf(press, [pageId, { as: "pdf" }])).bytes);

  expect(pages).toHaveLength(html.split("<section").length - 1);
  expect(pages.every(({ size, words }) => size.join("x") === "1440x810" && words.length > 20 && !words.includes("\u{FFFD}"))).toBe(true);
});
