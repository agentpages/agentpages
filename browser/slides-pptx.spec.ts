import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type * as slidesApi from "@agentpages/slides";
import { expect, type FrameLocator, type Page } from "@playwright/test";
import JSZip from "jszip";
import { build } from "tsdown";
import { inTurn } from "../tests/support/store.ts";
import { accepted } from "../tests/support/deck-html.ts";
import { deckOf } from "../tests/support/trial-decks.ts";
import { openDeck, publishDeck } from "./support/deck.ts";
import { test } from "./support/test.ts";

declare global {
  interface Window {
    slides: typeof slidesApi;
  }
}

test.use({ viewport: { width: 1920, height: 1400 } });

const measured = (view: FrameLocator) => view.locator(".box section").evaluate(async (section) => {
  await document.fonts.ready;
  const origin = section.getBoundingClientRect();
  const scale = origin.width / 1920;
  return Array.from(section.querySelectorAll<HTMLElement | SVGElement>("[data-element]"), (node) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    return { id: String(node.dataset.element), box: [left - origin.left, top - origin.top, width, height].map((x) => x / scale) };
  });
});

const exported = async (page: Page, html: string): Promise<Uint8Array> => {
  const { bundles } = await build({
    config: false, entry: fileURLToPath(import.meta.resolve("@agentpages/slides")), outputOptions: { name: "slides" }, deps: { alwaysBundle: /./u }, format: "iife", platform: "browser", write: false, clean: false, dts: false,
  });
  const script = bundles.flatMap(({ chunks }) => chunks).find((chunk) => chunk.type === "chunk");
  if (script?.type !== "chunk") throw new Error("Missing browser entry");
  await page.goto("about:blank");
  await page.addScriptTag({ content: script.code });
  const { slides, contents, added } = accepted(html);
  const bytes = await page.evaluate(async ({ sources, entries, theme }) => {
    const result = await window.slides.pptxOf({
      canvas: { width: 1920, height: 1080 }, theme,
      slides: sources.map((_, at) => ({ id: String(at) })),
      slide: (id) => {
        const source = sources[Number(id)];
        if (source === undefined) throw new Error(id);
        return { slide: source.slide, notes: source.notes, contents: new Map(entries) };
      },
    });
    return Array.from(result.bytes);
  }, { sources: slides, entries: Array.from(contents), theme: added });
  return new Uint8Array(bytes);
};

const boxes = (page: Page, source: string) => page.evaluate((xml) => {
  const slide = new DOMParser().parseFromString(xml, "application/xml");
  return Object.fromEntries(Array.from(slide.getElementsByTagNameNS("*", "cNvPr")).slice(1).map((name) => {
    const transform = name.parentElement?.parentElement?.getElementsByTagNameNS("*", "xfrm")[0];
    const origin = transform?.firstElementChild;
    const size = origin?.nextElementSibling;
    if (!origin || !size) throw new Error("Missing transform");
    const values = [origin.getAttribute("x"), origin.getAttribute("y"), size.getAttribute("cx"), size.getAttribute("cy")];
    return [String(name.getAttribute("name")), values.map((value) => Number(value) / 9525)];
  }));
}, source);

test("[SLIDE-44] the PowerPoint boxes of the board report agree with the viewer within one slide pixel", async ({ page, command }) => {
  const html = deckOf("p2k");
  const view = await openDeck(page, await publishDeck(command, { html }));
  await view.getByRole("button", { name: "Present" }).click();
  const shown = await inTurn([1, 2, 3, 4], async (number) => {
    await view.getByRole("group", { name: `Slide ${String(number)} of` }).waitFor();
    const elements = await measured(view);
    await page.keyboard.press("ArrowRight");
    return { number, elements };
  });
  const bytes = await exported(page, html);
  await writeFile(test.info().outputPath("board-report.pptx"), bytes);
  const deck = await JSZip.loadAsync(bytes);
  expect(deck.file(/^ppt\/slides\/slide\d+\.xml$/u)).toHaveLength(4);
  expect(deck.file(/^ppt\/media\/.*\.png$/u).length).toBeGreaterThan(0);
  await inTurn(shown, async ({ number, elements }) => {
    expect(elements.length).toBeGreaterThan(0);
    const part = deck.file(`ppt/slides/slide${String(number)}.xml`);
    const saved = await boxes(page, String(await part?.async("string")));
    for (const { id, box } of elements) {
      expect(saved[id], id).toHaveLength(4);
      box.forEach((px, at) => { expect(Math.abs(px - Number(saved[id]?.[at])), id).toBeLessThanOrEqual(1); });
    }
  });
});
