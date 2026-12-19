import type { SlideElement } from "@agentpages/deck";
import type { PptxDeck } from "@agentpages/slides";
import { beforeEach, expect, test, vi } from "vitest";
import { all, attr, one, order, xml } from "../support/pptx-xml.ts";
import { exportOf, label, setup, slide, source, style } from "../support/pptx-layout.ts";
import { browserWith, still } from "../support/pptx-pictures.ts";

beforeEach(setup);

/** Says what `look` finds of each drawn element while the export measures it. */
const whileMeasured = <T>(look: (node: HTMLElement) => T): Map<string | undefined, T> => {
  const found = new Map<string | undefined, T>();
  const computed = getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((node) => {
    if (node instanceof HTMLElement) found.set(node.dataset.element, look(node));
    return computed(node);
  });
  return found;
};

const withElements = (...elements: SlideElement[]): Partial<PptxDeck> => ({ slide: () => ({ slide: { ...slide, elements }, contents: new Map() }) });

test("[SLIDE-44] a slide that says nothing of itself is shown, without a background, notes or a transition", async () => {
  const { page, zip } = await exportOf({ slides: [{ id: "plain" }], slide: () => ({ slide: { ...slide, attributes: {}, style: { background: "transparent" } }, contents: new Map() }) });

  expect(attr(page.documentElement, "show")).toBe("true");
  expect(order(page.documentElement)).toBe("cSld clrMapOvr");
  expect(order(one(page, "cSld"))).toBe("spTree");
  expect(zip.file(/notesSlide/u)).toHaveLength(0);
});

test("[SLIDE-44] each paragraph of the notes is one of its own, and one with a look is a loss", async () => {
  const { zip, losses } = await exportOf({ slide: (id) => ({ ...source.slide(id), notes: [[{ text: "Plain" }], [{ text: "Ask ", bold: true }, { text: "why" }]] }) });
  const notes = await xml(zip, "ppt/notesSlides/notesSlide1.xml");

  expect(all(notes, "t").map((words) => words.textContent)).toStrictEqual(["Plain", "Ask why"]);
  expect(losses).toStrictEqual(["Speaker notes kept as plain text"]);
});

test("[SLIDE-44] the slide is measured at its full size, where nobody sees it or clicks on it", async () => {
  const slides = whileMeasured(() => document.querySelector<HTMLElement>(".slide")?.style.cssText);
  await exportOf({});

  expect(slides.get("label")).toBe("position: fixed; inset: 0px auto auto 0px; transform: none; contain: strict; pointer-events: none; opacity: 0; width: 1440px; height: 1080px; --scale: 1;");
});

test("[SLIDE-44] a turned element is measured as it is before it turns, and no other is touched", async () => {
  const transforms = whileMeasured((node) => node.style.transform);
  await exportOf(withElements(label, { ...label, id: "turned", style: { ...style, transform: "rotate(30deg)" } }));

  expect([transforms.get("turned"), transforms.get("label")]).toStrictEqual(["rotate(0deg)", ""]);
});

test("[SLIDE-44] a turned slide records its loss and removes its turn before measuring elements", async () => {
  const transforms = whileMeasured((node) => node.closest("section")?.style.transform);
  const { losses } = await exportOf({ slide: () => ({ slide: { ...slide, style: { background: "#fedcba", transform: "rotate(90deg)" } }, contents: new Map() }) });

  expect(losses).toStrictEqual(["Slide rotation"]);
  expect(transforms.get("label")).toBe("none");
});

test("[SLIDE-44] a video does not play while its slide is measured", async () => {
  browserWith();
  const playing = whileMeasured((node) => node.matches("[autoplay], [controls]"));
  await exportOf(withElements({ ...still("video", { start: "auto" }), id: "auto" }, { ...still("video"), id: "manual" }));

  expect([playing.get("auto"), playing.get("manual")]).toStrictEqual([false, false]);
});
