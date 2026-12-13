import type { Paragraph, TextRun } from "@agentpages/pptx";
import { px } from "../dom/px.js";
import type { Paint } from "./paint.js";

const align = (css: CSSStyleDeclaration): NonNullable<Paragraph["align"]> => {
  const value = css.textAlign;
  if (value === "left" || value === "right" || value === "center" || value === "justify") return value;
  return (value === "end") === (css.direction === "rtl") ? "left" : "right";
};

const marks = (node: Element, css: CSSStyleDeclaration): Partial<TextRun> => {
  const href = node.closest("a")?.getAttribute("href");
  const script = node.closest("sub,sup")?.localName;
  return {
    bold: Number(css.fontWeight) >= 600,
    italic: css.fontStyle === "italic",
    underline: css.textDecorationLine.includes("underline") || node.closest("u") !== null,
    strike: css.textDecorationLine.includes("line-through") || node.closest("s") !== null,
    ...(script !== undefined && { script: script === "sub" ? "sub" : "super" }),
    ...(typeof href === "string" && { href }),
  };
};

const run = (node: Element, { palette, losses }: Paint): Omit<TextRun, "text"> => {
  const css = getComputedStyle(node);
  const size = px(css.fontSize);
  if (css.letterSpacing !== "" && css.letterSpacing !== "normal") losses.push("Letter spacing");
  if (css.textTransform !== "" && css.textTransform !== "none") losses.push("Text case transformation");
  return { size, color: palette.ink(css.color), font: palette.font(css.fontFamily), ...marks(node, css) };
};

const runs = (node: Element, paint: Paint): TextRun[] => {
  const result: TextRun[] = [];
  for (const child of node.childNodes) {
    if (child instanceof Text) result.push({ text: child.data, ...run(node, paint) });
    else if (child instanceof HTMLBRElement) result.push({ text: "\n", ...run(node, paint) });
    else if (child instanceof Element && !child.matches("ol,ul,.behind")) result.push(...runs(child, paint));
  }
  return result;
};

const paragraph = (node: Element, paint: Paint): Paragraph => {
  const css = getComputedStyle(node);
  const leading = px(css.lineHeight);
  const words = runs(node, paint);
  if (node.lastElementChild?.localName === "br" && words.at(-1)?.text === "\n") words.pop();
  return { align: align(css), runs: words, ...(Number.isFinite(leading) && { lineSpacing: { px: leading } }) };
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
