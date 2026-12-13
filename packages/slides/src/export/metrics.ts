import type { Paragraph, Placement, TextFrame } from "@agentpages/pptx";
import { px } from "../dom/px.js";

export interface FirstLine {
  left: number;
  right: number;
  top: number;
  single: boolean;
}

export class ParagraphMetrics {
  readonly #visible: boolean;
  readonly #first: DOMRect[] = [];
  #wrapped = false;

  constructor(element: Element) {
    this.#visible = element.getClientRects().length > 0;
  }

  read(node: Text | HTMLBRElement): void {
    if (!this.#visible || this.#wrapped) return;
    if (node instanceof HTMLBRElement) {
      this.#wrapped = true;
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    const [rect, next] = Array.from(range.getClientRects()).filter((box) => box.width > 0);
    if (!rect) return;
    const [first] = this.#first;
    if (first && Math.abs(rect.top + rect.bottom - first.top - first.bottom) >= Math.max(rect.height, first.height)) {
      this.#wrapped = true;
      return;
    }
    this.#first.push(rect);
    this.#wrapped = next !== undefined;
  }

  measure(css: CSSStyleDeclaration): { first?: FirstLine; leading?: number } {
    const height = px(css.lineHeight);
    const [tallest] = this.#first.toSorted((a, b) => b.height - a.height);
    if (!tallest) return Number.isFinite(height) ? { leading: height } : {};
    const leading = Number.isFinite(height) ? height : tallest.height;
    const left = Math.min(...this.#first.map((rect) => rect.left));
    const right = Math.max(...this.#first.map((rect) => rect.right));
    const top = tallest.top + (tallest.height - leading) / 2;
    return { leading, first: { left, top, right, single: !this.#wrapped } };
  }
}

type Box = Placement["box"];

export const widened = (box: Box, { slideWidth, align }: { slideWidth: number; align: Paragraph["align"] }): Box => {
  const { width, x } = box;
  const room = Math.max(0, slideWidth - x - width);
  const extra = width * 0.02;
  if (align === "justify") return box;
  if (align === "left") return { ...box, width: width + Math.min(room, extra) };
  const shift = Math.max(0, align === "center" ? Math.min(x, room, extra / 2) : Math.min(x, extra));
  return { ...box, x: x - shift, width: width + (align === "center" ? 2 : 1) * shift };
};

export const firstInsets = (first: FirstLine, { origin, align, insets }: {
  origin: DOMRect; align: Paragraph["align"]; insets: NonNullable<TextFrame["insets"]>;
}): NonNullable<TextFrame["insets"]> => {
  const top = first.top - origin.top;
  const left = first.left - origin.left;
  const right = origin.right - first.right;
  if (align === "center") {
    const start = insets.left ?? 0;
    const end = insets.right ?? 0;
    const shift = left - right - start + end;
    return { ...insets, top, left: start + Math.max(0, shift), right: end + Math.max(0, -shift) };
  }
  return align === "right" ? { ...insets, top, right } : { ...insets, top, left };
};
