import type { ElementContent, Slide, SlideElement } from "@agentpages/deck";
import { pptxOf, type PptxDeck } from "@agentpages/slides";
import JSZip from "jszip";
import { vi } from "vitest";
import { NO_THEME } from "./deck-html.ts";
import { attr, xml } from "./pptx-xml.ts";
import { layOut } from "./layout.ts";

const canvas = { width: 1440, height: 1080 };
export const style = { width: "240px", height: "60px", left: "100px", top: "200px", color: "#006655", "font-size": "20px", "font-family": "Georgia", "line-height": "32px" };
export const label: SlideElement = { id: "label", kind: "text", attributes: {}, style, classes: [], children: [] };
const theme = { ...NO_THEME, colors: { accent: "#006655", ink: "#123456", paper: "#fedcba" }, fonts: { body: "Arial", heading: "Georgia" } };
export const slide: Slide = { attributes: { transition: "push" }, style: { background: "#fedcba" }, classes: [], elements: [label] };
export const source: PptxDeck = {
  canvas, theme, slides: [{ id: "report", isSkipped: true }],
  slide: () => ({ slide, contents: new Map([["label", { words: [{ text: "A measured label" }] }]]), notes: [[{ text: "One" }], [{ text: "Two" }]] }),
};

export const setup = (): void => {
  vi.restoreAllMocks();
  layOut();
  measuredWords(() => rectangles());
  document.body.className = "screen";
  document.body.style.setProperty("--slide-width", String(canvas.width));
  document.body.style.setProperty("--slide-height", String(canvas.height));
  Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve() } });
};

export const pageOf = (zip: JSZip): Promise<Document> => xml(zip, "ppt/slides/slide1.xml");

/** The export of the source with some of it changed. */
export const exportOf = async (deck: Partial<PptxDeck>) => {
  const { bytes, notices } = await pptxOf({ ...source, ...deck });
  const zip = await JSZip.loadAsync(bytes);
  return { zip, page: await pageOf(zip), notices, losses: notices.map(({ loss }) => loss) };
};

export const render = (elements: SlideElement[], contents: Map<string, ElementContent>) => exportOf({ slide: () => ({ slide: { ...slide, elements }, contents }) });

export const lengths = (node: Element, keys: string[]) => keys.map((key) => Number(attr(node, key)) / 9525);

export const rectangles = (...boxes: DOMRect[]): DOMRectList => Object.assign(boxes, { item: (index: number) => boxes[index] ?? null });

export const measuredWords = (measure: (range: Range) => DOMRectList): void => {
  class TextRange extends Range {
    override getClientRects(): DOMRectList {
      return measure(this);
    }
  }
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function rects(this: Element) {
    return rectangles(this.getBoundingClientRect());
  });
  vi.spyOn(document, "createRange").mockImplementation(() => new TextRange());
};

export const inlineMetrics = (gap = 12): void => {
  const boxes = new Map([["Action", new DOMRect(150, 280, 60, 12)], ["Call", new DOMRect(210 + gap, 274, 50, 20)]]);
  measuredWords((range) => {
    const rect = boxes.get(range.toString());
    if (!rect) throw new Error("Unexpected run");
    return rectangles(rect);
  });
};

export const textMetrics = (...rects: DOMRect[]): void => {
  measuredWords(() => rectangles(...rects));
};
