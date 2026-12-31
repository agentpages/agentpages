import type { LaidOutElement, Paragraph, ShapePreset, TextRun } from "@agentpages/pptx";
import { px } from "@agentpages/parts";
import type { Paint } from "./paint.js";
import type { Measured } from "./context.js";
import { firstInsets, type FirstLine, ParagraphMetrics, widened } from "./metrics.js";
import { inlineStyles, padding, typography } from "./styles.js";

const align = (css: CSSStyleDeclaration): NonNullable<Paragraph["align"]> => {
  const value = css.textAlign;
  if (value === "left" || value === "right" || value === "center" || value === "justify") return value;
  return (value === "end") === (css.direction === "rtl") ? "left" : "right";
};

const SCRIPTS: Readonly<Record<string, TextRun["script"]>> = { sub: "sub", sup: "super" };

const marks = (node: Element, css: CSSStyleDeclaration) => {
  const href = node.closest("a")?.getAttribute("href") ?? undefined;
  const script = node.closest("sub,sup")?.localName;
  return { italic: css.fontStyle === "italic", script: SCRIPTS[String(script)], href };
};

const face = (css: CSSStyleDeclaration, { palette, losses }: Paint) => {
  const font = palette.font(css.fontFamily);
  const weight = css.fontWeight;
  if (weight === "600" && /^"?Avenir Next"?(?:,|$)/u.test(css.fontFamily)) return { font: "Avenir Next Demi Bold", bold: false };
  if (!["400", "700"].includes(weight)) losses.push(`font-weight ${weight}`);
  return { font, bold: Number(weight) >= 600 };
};

const WORD = /[\p{L}\p{N}’']$/u;

const capitalize = (text: string, after: string): string => {
  const lead = WORD.test(after) ? "a" : "";
  return (lead + text).replaceAll(/(?<![\p{L}\p{N}’'])\p{L}/gu, (letter) => letter.toUpperCase()).slice(lead.length);
};

const letters = (text: string, { css, after }: { css: CSSStyleDeclaration; after: string }): string => {
  if (css.textTransform === "uppercase") return text.toUpperCase();
  if (css.textTransform === "lowercase") return text.toLowerCase();
  if (css.textTransform === "capitalize") return capitalize(text, after);
  return text;
};

const MIN_SIZE = 4 / 3;
const MAX_SIZE = 400_000 / 75;
const MAX_LEADING = 2112;

const clamped = (value: number, { limits: [min, max], loss, losses }: { limits: readonly [number, number]; loss: string; losses: string[] }): number => {
  const kept = Math.min(max, Math.max(min, value));
  if (kept !== value) losses.push(loss);
  return kept;
};

const lookOf = (node: Element, { paint, lines }: Reading): Omit<Run, "text"> => {
  const css = getComputedStyle(node);
  const spacing = css.letterSpacing;
  const letterSpacing = clamped(spacing === "normal" ? 0 : px(spacing), { limits: [-MAX_SIZE, MAX_SIZE], loss: "Letter spacing adjusted to PowerPoint limits", losses: paint.losses });
  const size = clamped(px(css.fontSize), { limits: [MIN_SIZE, MAX_SIZE], loss: "Font size adjusted to PowerPoint limits", losses: paint.losses });
  typography(css, paint.losses);
  return { size, color: paint.palette.ink(css.color), letterSpacing, ...face(css, paint), ...marks(node, css), ...lines };
};

interface Lines {
  underline: boolean;
  strike: boolean;
}

interface Run extends TextRun {
  letterSpacing: number;
}

interface Reading {
  metrics: ParagraphMetrics;
  paint: Paint;
  runs: Run[];
  gap: number;
  lines: Lines;
}

const linesOf = (node: Element, { css, lines }: { css: CSSStyleDeclaration; lines: Lines }): Lines => ({
  underline: lines.underline || css.textDecorationLine.includes("underline") || node.localName === "u",
  strike: lines.strike || css.textDecorationLine.includes("line-through") || node.localName === "s",
});

const separate = ({ runs, gap }: Reading, next: Run): void => {
  const previous = runs.at(-1);
  if (gap === 0 || !previous || [previous.text, next.text].includes("\n")) return;
  const size = Math.max(previous.size, next.size);
  if (gap >= size * 0.2 && gap <= size * 0.45) {
    next.text = " " + next.text;
    return;
  }
  track(previous, { gap, runs });
};

const track = (previous: Run, { gap, runs }: Pick<Reading, "gap" | "runs">): void => {
  const last = String(Array.from(new Intl.Segmenter().segment(previous.text), ({ segment }) => segment).at(-1));
  previous.text = previous.text.slice(0, -last.length);
  runs.push({ ...previous, text: last, letterSpacing: previous.letterSpacing + gap });
};

const margin = (value: string): number => value === "auto" ? 0 : px(value);

const shown = (node: ChildNode): boolean => {
  if (node instanceof HTMLBRElement) return node.nextSibling instanceof Text;
  return node instanceof Element ? !node.matches("ol,ul,.behind") : node.nodeValue !== "";
};

const read = (node: Element, reading: Reading): void => {
  const { metrics, paint, runs } = reading;
  const css = getComputedStyle(node);
  const before = reading.lines;
  reading.lines = linesOf(node, { css, lines: before });
  for (const child of Array.from(node.childNodes).filter(shown)) {
    if (child instanceof Element && child.localName !== "br") {
      const inline = getComputedStyle(child);
      inlineStyles(inline, paint.losses);
      reading.gap += margin(inline.marginLeft) + px(inline.paddingLeft);
      read(child, reading);
      reading.gap += margin(inline.marginRight) + px(inline.paddingRight);
    } else {
      const words = { text: child instanceof Text ? letters(child.data, { css, after: runs.at(-1)?.text ?? "" }) : "\n", ...lookOf(node, reading) };
      metrics.read(child);
      separate(reading, words);
      reading.gap = 0;
      runs.push(words);
    }
  }
  reading.lines = before;
};

interface MeasuredText {
  paragraphs: Paragraph[];
  first: FirstLine | undefined;
}

const paragraph = (node: Element, paint: Paint) => {
  const css = getComputedStyle(node);
  const metrics = new ParagraphMetrics();
  const runs: Run[] = [];
  read(node, { metrics, paint, runs, gap: 0, lines: { underline: false, strike: false } });
  const { first, leading } = metrics.measure(css);
  if (first?.single === false && new Set(runs.map((part) => part.size)).size > 1) paint.losses.push("Mixed sizes share one line height per paragraph");
  const lineSpacing = leading === undefined ? undefined : { px: clamped(leading, { limits: [0, MAX_LEADING], loss: "Line height adjusted to PowerPoint limits", losses: paint.losses }) };
  const text: Paragraph = { align: align(css), runs, lineSpacing };
  return { text, first };
};

const depthOf = (item: Element, items: readonly Element[]): number => items.filter((around) => around !== item && around.contains(item)).length;

export const paragraphsOf = (element: Element, paint: Paint): MeasuredText => {
  if (!element.matches("ol,ul")) {
    const { text, first } = paragraph(element, paint);
    return { paragraphs: [text], first };
  }
  const nodes = Array.from(element.querySelectorAll("li"));
  const items = Array.from(nodes, (item) => ({
    ...paragraph(item, paint), isOrdered: item.matches("ol > li"), depth: depthOf(item, nodes), left: item.getBoundingClientRect().left,
  }));
  const [start] = items;
  if (!start) return { paragraphs: [], first: undefined };
  const { first } = start;
  const paragraphs = items.map(({ text, isOrdered, depth, left }) => ({
    ...text, list: { isOrdered, depth, marginLeft: left - start.left },
  }));
  return { paragraphs, first: first && { ...first, single: first.single && items.length === 1 } };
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
