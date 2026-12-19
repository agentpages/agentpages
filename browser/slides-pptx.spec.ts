import { writeFile } from "node:fs/promises";
import { expect, type FrameLocator, type Page } from "@playwright/test";
import JSZip from "jszip";
import { inTurn } from "../tests/support/turns.ts";
import { deckOf } from "../tests/support/trial-decks.ts";
import { openDeck, publishDeck } from "./support/deck.ts";
import { pptxFrom } from "./support/pptx.ts";
import { compareText, deckText, expectedBox, shownText } from "./support/pptx-text.ts";
import { test } from "./support/test.ts";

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
  const text = deckText(html);
  const view = await openDeck(page, await publishDeck(command, { html }));
  await view.getByRole("button", { name: "Present" }).click();
  const shown = await inTurn([1, 2, 3, 4], async (number) => {
    await view.getByRole("group", { name: `Slide ${String(number)} of` }).waitFor();
    const elements = await measured(view);
    const shownRuns = await shownText(view);
    await view.locator(".box section").screenshot({ path: test.info().outputPath(`slide-${String(number)}.png`) });
    await page.keyboard.press("ArrowRight");
    return { number, elements, shownRuns };
  });
  const bytes = await pptxFrom(page, html);
  await writeFile(test.info().outputPath("board-report.pptx"), bytes);
  const deck = await JSZip.loadAsync(bytes);
  expect(deck.file(/^ppt\/slides\/slide\d+\.xml$/u)).toHaveLength(4);
  expect(deck.file(/^ppt\/media\/.*\.png$/u).length).toBeGreaterThan(0);
  await inTurn(shown, async ({ number, elements, shownRuns }) => {
    expect(elements.length).toBeGreaterThan(0);
    const part = deck.file(`ppt/slides/slide${String(number)}.xml`);
    const source = String(await part?.async("string"));
    const saved = await boxes(page, source);
    const expected = text[number - 1];
    if (!expected) throw new Error(String(number));
    await compareText(page, { source, shown: shownRuns, expected });
    for (const { id, box } of elements) {
      expect(saved[id], id).toHaveLength(4);
      expectedBox({ id, box }, shownRuns).forEach((px, at) => { expect(Math.abs(px - Number(saved[id]?.[at])), id).toBeLessThanOrEqual(1); });
    }
  });
});
