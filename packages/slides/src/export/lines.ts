import type { LaidOutElement, Paragraph, ShapePreset, TextRun } from "@agentpages/pptx";
import { px } from "../dom/px.js";
import type { Measured } from "./context.js";
import { padding } from "./styles.js";
import { align, type Fragment, fragments, paragraphsOf } from "./text.js";

interface Piece {
  rect: DOMRect;
  words: TextRun;
}

interface Line {
  left: number;
  right: number;
  tallest: DOMRect;
  runs: TextRun[];
}

const pieces = ({ source, words }: Fragment): Piece[] => {
  if (!(source instanceof Text) || source.length === 0) return [];
  const range = document.createRange();
  range.selectNodeContents(source);
  const rects = Array.from(range.getClientRects()).filter(({ width }) => width > 0);
  if (rects.length < 2) return rects.map((rect) => ({ rect, words }));
  const result: Piece[] = [];
  let start = 0;
  for (let end = 1; end <= source.length; end++) {
    range.setStart(source, start);
    range.setEnd(source, end);
    const [first, next] = range.getClientRects();
    if (first === undefined || next === undefined || next.top === first.top) continue;
    result.push({ rect: first, words: { ...words, text: words.text.slice(start, end - 1) } });
    start = end - 1;
  }
  range.setStart(source, start);
  result.push({ rect: range.getBoundingClientRect(), words: { ...words, text: words.text.slice(start) } });
  return result;
};

const linesOf = (piecesOfText: Piece[]): Line[] => {
  const lines: Line[] = [];
  for (const { rect, words } of piecesOfText) {
    const line = lines.at(-1);
    if (line === undefined || Math.abs(rect.left - line.right) > 0.1 || rect.top >= line.tallest.bottom) {
      lines.push({ left: rect.left, right: rect.right, tallest: rect, runs: [words] });
    } else {
      line.runs.push(words);
      line.right = rect.right;
      line.tallest = rect.height > line.tallest.height ? rect : line.tallest;
    }
  }
  return lines;
};

interface Label extends Measured {
  shape?: ShapePreset;
}

const writing = (context: Label, paragraphs: Paragraph[]) => {
  const kind = context.shape === undefined ? { kind: "text" } as const : { kind: "shape", shape: context.shape } as const;
  return { ...context.place, ...kind, paragraphs };
};

const lineHeight = (css: CSSStyleDeclaration, line: Line): number => {
  const height = px(css.lineHeight);
  return Number.isFinite(height) ? height : line.tallest.height;
};

const center = (rect: DOMRect, origin: DOMRect): number => rect.top + rect.height / 2 - origin.top;

const split = (lines: Line[], { place, node }: Label): LaidOutElement => {
  const origin = node.getBoundingClientRect();
  const css = getComputedStyle(node);
  const children = lines.map((line, at): LaidOutElement => {
    const height = lineHeight(css, line);
    const x = place.box.x + line.left - origin.left;
    const y = place.box.y + center(line.tallest, origin) - height / 2;
    const box = { x, y, width: line.right - line.left, height };
    const paragraph = { runs: line.runs, align: align(css), lineSpacing: { px: height } };
    return { kind: "text", id: `${place.id}:line${String(at + 1)}`, box, anchor: "middle", wrap: false, paragraphs: [paragraph] };
  });
  return { ...place, kind: "group", children };
};

export const textBox = (node: Element, context: Label): LaidOutElement => {
  const css = getComputedStyle(node);
  const insets = padding(css, true);
  if (node.matches("ol,ul") || node.getClientRects().length === 0) {
    return { ...writing(context, paragraphsOf(node, context)), insets, wrap: !["nowrap", "pre"].includes(css.whiteSpace) };
  }
  const lines = linesOf(fragments(node, context).flatMap(pieces));
  const [line] = lines;
  if (line === undefined) return { ...writing(context, []), insets };
  if (lines.length > 1) return split(lines, context);
  const origin = context.node.getBoundingClientRect();
  const left = line.left - origin.left;
  const right = origin.right - line.right;
  const shift = center(line.tallest, origin) * 2 - origin.height;
  const offsets = { left, right, top: Math.max(0, shift), bottom: Math.max(0, -shift) };
  const paragraph = { runs: line.runs, align: align(css), lineSpacing: { px: lineHeight(css, line) } };
  return { ...writing(context, [paragraph]), insets: offsets, anchor: "middle", wrap: false };
};
