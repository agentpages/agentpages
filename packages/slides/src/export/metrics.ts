import type { PptxSide, Paragraph, Placement } from "@agentpages/pptx";
import { px } from "@agentpages/parts";

export interface FirstLine {
  left: number;
  right: number;
  top: number;
  single: boolean;
}

export class ParagraphMetrics {
  readonly #first: DOMRect[] = [];
  #wrapped = false;

  read(node: ChildNode): void {
    if (this.#wrapped) return;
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

  measure(css: CSSStyleDeclaration): { first?: FirstLine; leading: number | undefined } {
    const height = px(css.lineHeight);
    const [tallest] = this.#first.toSorted((a, b) => b.height - a.height);
    if (!tallest) return { leading: Number.isFinite(height) ? height : undefined };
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
  origin: DOMRect; align: Paragraph["align"]; insets: Record<PptxSide, number>;
}): Record<PptxSide, number> => {
  const top = first.top - origin.top;
  const left = first.left - origin.left;
  const right = origin.right - first.right;
  if (align === "center") {
    const shift = left - right - insets.left + insets.right;
    return { ...insets, top, left: insets.left + Math.max(0, shift), right: insets.right + Math.max(0, -shift) };
  }
  return align === "right" ? { ...insets, top, right } : { ...insets, top, left };
};
