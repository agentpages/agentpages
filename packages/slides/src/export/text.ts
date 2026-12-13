import type { LaidOutElement, Paragraph, ShapePreset, TextRun } from "@agentpages/pptx";
import { px } from "../dom/px.js";
import type { Paint } from "./paint.js";
import type { Measured } from "./context.js";
import { firstInsets, type FirstLine, ParagraphMetrics, widened } from "./metrics.js";
import { inlineStyles, padding, typography } from "./styles.js";

const align = (css: CSSStyleDeclaration): NonNullable<Paragraph["align"]> => {
  const value = css.textAlign;
  if (value === "left" || value === "right" || value === "center" || value === "justify") return value;
  return (value === "end") === (css.direction === "rtl") ? "left" : "right";
};

const marks = (node: Element, css: CSSStyleDeclaration): Partial<TextRun> => {
  const href = node.closest("a")?.getAttribute("href");
  const script = node.closest("sub,sup")?.localName;
  return {
    italic: css.fontStyle === "italic",
    underline: css.textDecorationLine.includes("underline") || node.closest("u") !== null,
    strike: css.textDecorationLine.includes("line-through") || node.closest("s") !== null,
    ...(script !== undefined && { script: script === "sub" ? "sub" : "super" }),
    ...(typeof href === "string" && { href }),
  };
};

const face = (css: CSSStyleDeclaration, { palette, losses }: Paint) => {
  const font = palette.font(css.fontFamily);
  const weight = css.fontWeight;
  if (weight === "600" && /^"?Avenir Next"?(?:,|$)/u.test(css.fontFamily)) return { font: "Avenir Next Demi Bold", bold: false };
  if (!["", "normal", "bold", "400", "700"].includes(weight)) losses.push(`font-weight ${weight}`);
  return { font, bold: weight === "bold" || Number(weight) >= 600 };
};

const letters = (text: string, css: CSSStyleDeclaration): string => {
  if (css.textTransform === "uppercase") return text.toUpperCase();
  if (css.textTransform === "lowercase") return text.toLowerCase();
  if (css.textTransform === "capitalize") return text.replaceAll(/(?<![\p{L}\p{N}’'])\p{L}/gu, (letter) => letter.toUpperCase());
  return text;
};

const run = (node: Element, paint: Paint): Omit<TextRun, "text"> => {
  const css = getComputedStyle(node);
  const spacing = css.letterSpacing;
  const letterSpacing = spacing === "normal" ? 0 : px(spacing);
  typography(css, paint.losses);
  return { size: px(css.fontSize), color: paint.palette.ink(css.color), letterSpacing, ...face(css, paint), ...marks(node, css) };
};

interface Reading {
  metrics: ParagraphMetrics;
  paint: Paint;
  runs: TextRun[];
  gap: number;
}

const separate = ({ runs, gap }: Reading, next: TextRun): void => {
  const previous = runs.at(-1);
  if (gap === 0 || !previous || previous.text.endsWith("\n") || next.text.startsWith("\n")) return;
  const size = Math.max(previous.size, next.size);
  if (gap >= size * 0.2 && gap <= size * 0.45) {
    next.text = " " + next.text;
    return;
  }
  track(previous, { gap, runs });
};

const track = (previous: TextRun, { gap, runs }: Pick<Reading, "gap" | "runs">): void => {
  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const last = graphemes.segment(previous.text).containing(previous.text.length - 1);
  if (!last) return;
  const letterSpacing = (previous.letterSpacing ?? 0) + gap;
  if (last.index === 0) previous.letterSpacing = letterSpacing;
  else {
    previous.text = previous.text.slice(0, last.index);
    runs.push({ ...previous, text: last.segment, letterSpacing });
  }
};

const margin = (value: string): number => value === "auto" ? 0 : px(value);

const shown = (node: ChildNode): boolean => {
  if (node instanceof HTMLBRElement) return node.nextSibling instanceof Text;
  return !(node instanceof Text && node.length === 0);
};

const read = (node: Element, reading: Reading): void => {
  const { metrics, paint, runs } = reading;
  const css = getComputedStyle(node);
  for (const child of Array.from(node.childNodes).filter(shown)) {
    if (child instanceof Text || child instanceof HTMLBRElement) {
      const text = child instanceof Text ? letters(child.data, css) : "\n";
      const words = { text, ...run(node, paint) };
      metrics.read(child);
      separate(reading, words);
      reading.gap = 0;
      runs.push(words);
    } else if (child instanceof Element && !child.matches("ol,ul,.behind")) {
      const inline = getComputedStyle(child);
      inlineStyles(inline, paint.losses);
      reading.gap += margin(inline.marginLeft) + px(inline.paddingLeft);
      read(child, reading);
      reading.gap += margin(inline.marginRight) + px(inline.paddingRight);
    }
  }
};

interface MeasuredText {
  paragraphs: Paragraph[];
  first?: FirstLine;
}

const paragraph = (node: Element, paint: Paint) => {
  const css = getComputedStyle(node);
  const metrics = new ParagraphMetrics(node);
  const runs: TextRun[] = [];
  read(node, { metrics, paint, runs, gap: 0 });
  const { first, leading } = metrics.measure(css);
  if (first?.single === false && new Set(runs.map((part) => part.size)).size > 1) paint.losses.push("Mixed sizes share one line height per paragraph");
  const text: Paragraph = { align: align(css), runs, ...(leading !== undefined && { lineSpacing: { px: leading } }) };
  return { text, first };
};

const level = (item: Element, root: Element): number => {
  const parent = item.parentElement;
  return parent === root || parent === null ? 0 : Number(parent.localName === "li") + level(parent, root);
};

export const paragraphsOf = (element: Element, paint: Paint): MeasuredText => {
  if (!element.matches("ol,ul")) {
    const { text, first } = paragraph(element, paint);
    return { paragraphs: [text], ...(first && { first }) };
  }
  const items = Array.from(element.querySelectorAll("li"), (item) => {
    const kind = item.parentElement?.localName === "ol" ? "number" : "bullet";
    return { ...paragraph(item, paint), kind, depth: level(item, element), left: item.getBoundingClientRect().left } as const;
  });
  const [start] = items;
  if (!start) return { paragraphs: [] };
  const { first } = start;
  const paragraphs = items.map(({ text, kind, depth, left }) => ({
    ...text, list: { kind, depth, marginLeft: left - start.left },
  }));
  return { paragraphs, ...(first && { first: { ...first, single: first.single && items.length === 1 } }) };
};

export const textBox = (node: Element, context: Measured & { shape?: ShapePreset }): LaidOutElement => {
  const { place, shape, slideWidth } = context;
  const css = getComputedStyle(node);
  const { paragraphs, first } = paragraphsOf(node, context);
  const alignment = align(css);
  const margins = padding(css, true);
  const origin = context.node.getBoundingClientRect();
  const insets = first ? firstInsets(first, { origin, align: alignment, insets: margins }) : margins;
  const wrap = !["nowrap", "pre"].includes(css.whiteSpace);
  const body = { ...place, paragraphs, insets, wrap };
  if (shape !== undefined) return { ...body, kind: "shape", shape };
  const box = first?.single === true && wrap ? widened(place.box, { slideWidth, align: alignment }) : place.box;
  return { ...body, box, kind: "text" };
};
