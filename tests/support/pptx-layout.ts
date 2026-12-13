import { vi } from "vitest";

const rectangles = (...boxes: DOMRect[]): DOMRectList => Object.assign(boxes, { item: (index: number) => boxes[index] ?? null });

const measuredWords = (measure: (range: Range) => DOMRectList): void => {
  class TextRange extends Range {
    override getClientRects(): DOMRectList {
      return measure(this);
    }
    override getBoundingClientRect(): DOMRect {
      const [first] = this.getClientRects();
      if (!first) throw new Error("Missing text rectangle");
      return first;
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

export const wrappedMetrics = (): void => {
  const first = new DOMRect(158, 279, 50, 20);
  const second = new DOMRect(158, 311, 40, 20);
  measuredWords(({ startOffset, endOffset }) => {
    if (startOffset === 4) return rectangles(second);
    return endOffset > 4 ? rectangles(first, second) : rectangles(first);
  });
};
