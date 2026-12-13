import type { Paragraph, TextRun } from "@agentpages/pptx";
import { px } from "../dom/px.js";
import type { Paint } from "./paint.js";
import { inlineStyles, typography } from "./styles.js";

export const align = (css: CSSStyleDeclaration): NonNullable<Paragraph["align"]> => {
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

export interface Fragment {
  source: Text | HTMLBRElement;
  words: TextRun;
}

export const fragments = (node: Element, paint: Paint): Fragment[] => {
  const result: Fragment[] = [];
  const css = getComputedStyle(node);
  for (const child of node.childNodes) {
    if (child instanceof Text || child instanceof HTMLBRElement) {
      const text = child instanceof Text ? letters(child.data, css) : "\n";
      result.push({ source: child, words: { text, ...run(node, paint) } });
    } else if (child instanceof Element && !child.matches("ol,ul,.behind")) {
      inlineStyles(getComputedStyle(child), paint.losses);
      result.push(...fragments(child, paint));
    }
  }
  return result;
};

const heightOf = (node: Element, css: CSSStyleDeclaration): number => {
  const leading = px(css.lineHeight);
  if (Number.isFinite(leading) || node.getClientRects().length === 0) return leading;
  const range = document.createRange();
  range.selectNodeContents(node);
  const [line] = range.getClientRects();
  return Number(line?.height);
};

const paragraph = (node: Element, paint: Paint): Paragraph => {
  const css = getComputedStyle(node);
  const leading = heightOf(node, css);
  const runs = fragments(node, paint).map(({ words }) => words);
  if (node.lastElementChild?.localName === "br" && runs.at(-1)?.text === "\n") runs.pop();
  return { align: align(css), runs, ...(Number.isFinite(leading) && { lineSpacing: { px: leading } }) };
};

const level = (item: Element, root: Element): number => {
  const parent = item.parentElement;
  return parent === root || parent === null ? 0 : Number(parent.localName === "li") + level(parent, root);
};

export const paragraphsOf = (element: Element, paint: Paint): Paragraph[] => {
  if (!element.matches("ol,ul")) return [paragraph(element, paint)];
  return Array.from(element.querySelectorAll("li"), (item) => {
    const list = { kind: item.parentElement?.localName === "ol" ? "number" : "bullet", depth: level(item, element) } as const;
    return { ...paragraph(item, paint), list };
  });
};
