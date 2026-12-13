import type { SlideWords } from "@agentpages/deck";
import { expect, type FrameLocator, type Page } from "@playwright/test";
import { accepted, idsIn } from "../../tests/support/deck-html.ts";

export const shownText = (view: FrameLocator) => view.locator(".box section").evaluate((section) => {
  const origin = section.getBoundingClientRect();
  const scale = origin.width / 1920;
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) throw new Error("Missing canvas");
  const labels = Array.from(section.querySelectorAll<HTMLElement>("[data-element]"));
  const textOf = (node: Text, label: HTMLElement) => {
    const parent = node.parentElement;
    if (parent === null || parent.closest("[data-element]") !== label || parent.closest("svg")) return [];
    const css = getComputedStyle(parent);
    const text = css.textTransform === "uppercase" ? node.data.toUpperCase() : node.data;
    context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const metrics = context.measureText(text);
    const ascent = metrics.fontBoundingBoxAscent;
    const range = document.createRange();
    range.selectNodeContents(node);
    const color = Array.from(css.color.matchAll(/\d+/gu), ([part]) => Number(part).toString(16).padStart(2, "0")).join("");
    const size = Number(css.fontSize.replace("px", ""));
    const spacing = Number(css.letterSpacing.replace("normal", "0").replace("px", ""));
    const container = parent.closest("td,th,li") ?? label;
    const leading = getComputedStyle(container).lineHeight;
    const [rect, next] = Array.from(range.getClientRects()).filter((part) => part.width > 0);
    if (!rect) return [];
    return [{
      id: String(label.dataset.element), text, raw: node.data, size, spacing, color, weight: Number(css.fontWeight),
      wrapped: next !== undefined, cell: label.localName === "table", align: getComputedStyle(container).textAlign,
      leading: leading === "normal" ? null : Number(leading.replace("px", "")), width: rect.width / scale,
      left: (rect.left - origin.left) / scale, baseline: (rect.top - origin.top) / scale + ascent,
      ascent, descent: metrics.fontBoundingBoxDescent,
    }];
  };
  return labels.flatMap((label) => {
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) if (walker.currentNode instanceof Text) nodes.push(walker.currentNode);
    return nodes.flatMap((node) => textOf(node, label));
  });
});

type Shown = Awaited<ReturnType<typeof shownText>>[number];

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Part {
  tag: string;
  attrs: Record<string, string>;
  children: Part[];
  text: string;
}

const xml = (page: Page, source: string): Promise<Part> => page.evaluate((value) => {
  const read = (node: Element): Part => ({
    tag: node.localName, text: node.childElementCount === 0 ? node.textContent : "",
    attrs: Object.fromEntries(Array.from(node.attributes, (attr) => [attr.localName, attr.value])),
    children: Array.from(node.children, read),
  });
  return read(new DOMParser().parseFromString(value, "application/xml").documentElement);
}, source);

const children = (part: Part, tag: string) => part.children.filter((child) => child.tag === tag);

const one = (part: Part, tag: string): Part => {
  const [first] = children(part, tag);
  if (!first) throw new Error(`Missing ${tag} in ${part.tag}`);
  return first;
};

const emu = (part: Part, key: string) => Number(part.attrs[key]) / 9525;

const boxOf = (part: Part): Box => {
  const transform = one(part, "xfrm");
  const offset = one(transform, "off");
  const size = one(transform, "ext");
  return { x: emu(offset, "x"), y: emu(offset, "y"), width: emu(size, "cx"), height: emu(size, "cy") };
};

interface Frame extends Box {
  id: string;
  body: Part;
  properties: Part;
  isBox: boolean;
}

const table = (part: Part, id: string): Frame[] => {
  const grid = one(one(one(part, "graphic"), "graphicData"), "tbl");
  const widths = children(one(grid, "tblGrid"), "gridCol").map((col) => emu(col, "w"));
  const origin = boxOf(part);
  let y = origin.y;
  return children(grid, "tr").flatMap((row) => {
    const height = emu(row, "h");
    let x = origin.x;
    const cells = children(row, "tc").map((cell, at) => {
      const width = Number(widths[at]);
      const frame = { id, isBox: false, x, y, width, height, body: one(cell, "txBody"), properties: one(cell, "tcPr") };
      x += width;
      return frame;
    });
    y += height;
    return cells;
  });
};

const frames = (parent: Part): Frame[] => parent.children.flatMap((part): Frame[] => {
  if (part.tag === "grpSp") return frames(part);
  if (part.tag !== "sp" && part.tag !== "graphicFrame") return [];
  const [nonVisual] = part.children;
  if (!nonVisual) throw new Error("Missing non-visual properties");
  const id = String(one(nonVisual, "cNvPr").attrs.name).split(":").slice(0, 1).join("");
  if (part.tag === "graphicFrame") return table(part, id);
  const [body] = children(part, "txBody");
  const isBox = one(nonVisual, "cNvSpPr").attrs.txBox === "true";
  return body ? [{ id, isBox, ...boxOf(one(part, "spPr")), body, properties: one(body, "bodyPr") }] : [];
});

const interior = (frame: Frame): Box => {
  const { properties } = frame;
  const margin = (edge: string) => emu(properties, properties.tag === "tcPr" ? "mar" + edge : edge.toLowerCase() + "Ins");
  return {
    x: frame.x + margin("L"), y: frame.y + margin("T"),
    width: frame.width - margin("L") - margin("R"), height: frame.height - margin("T") - margin("B"),
  };
};

const style = (props: Part) => {
  const family = one(props, "latin").attrs.typeface;
  const weight = props.attrs.b === "true" ? 700 : family === "Avenir Next Demi Bold" ? 600 : 400;
  const color = one(one(props, "solidFill"), "srgbClr").attrs.val;
  return { color, weight, size: Number(props.attrs.sz), spacing: Number(props.attrs.spc) };
};


interface SourceFrame {
  id: string;
  isBox: boolean;
  paragraphs: SlideWords[][];
}

export const deckText = (html: string): SourceFrame[][] => {
  const { slides, contents } = accepted(html);
  return slides.map(({ slide }) => idsIn(slide.elements).flatMap((id): SourceFrame[] => {
    const value = contents.get(id);
    if (value === undefined) return [];
    if ("words" in value) return [{ id, isBox: true, paragraphs: [value.words] }];
    if ("items" in value) return [{ id, isBox: true, paragraphs: value.items.map((item) => item.words) }];
    if ("rows" in value) return value.rows.flat().map(({ words }) => ({ id, isBox: false, paragraphs: [words] }));
    return [];
  }));
};

const firstPosition = (frame: Frame, { props, visible }: { props: Part; visible: Shown[] }) => {
  const box = interior(frame);
  const [first] = visible;
  if (!first) throw new Error(`Missing text in ${frame.id}`);
  const line = visible.filter((run) => Math.abs(first.baseline - run.baseline) <= 2);
  const largest = line.reduce((a, b) => a.size > b.size ? a : b);
  const height = Number(one(one(props, "lnSpc"), "spcPts").attrs.val) / 75;
  const anchor = frame.properties.attrs.anchor;
  const top = box.y + (box.height - height) * (anchor === "ctr" ? 0.5 : Number(anchor === "b"));
  const baseline = top + (height + largest.ascent - largest.descent) / 2;
  const width = Math.max(...line.map((run) => run.left + run.width)) - first.left;
  const left = box.x + (box.width - width) * (props.attrs.algn === "ctr" ? 0.5 : Number(props.attrs.algn === "r"));
  expect(Math.abs(first.baseline - baseline), first.text).toBeLessThanOrEqual(2);
  expect(Math.abs(first.left - left), first.text).toBeLessThanOrEqual(2);
  if (first.leading !== null) expect(height).toBeCloseTo(first.leading, 1);
};

const checkWords = (paragraph: Part, { words, visible }: { words: SlideWords[]; visible: Shown[] }): void => {
  const runs = children(paragraph, "r");
  const expected = words.flatMap((word) => word.text.split("\n")).filter((text) => text.length > 0);
  expect(visible.map((item) => item.raw)).toEqual(expected);
  expect(runs).toHaveLength(expected.length);
  const rendered = visible.map((item, at) => {
    const run = runs[at];
    if (!run) throw new Error(item.text);
    const { color, weight, size, spacing } = item;
    expect(style(one(run, "rPr")), item.text).toEqual({ color, weight, size: Math.round(size * 75), spacing: Math.round(spacing * 75) });
    const before = visible[at - 1];
    const space = before !== undefined && Math.abs(before.baseline - item.baseline) < 2 && item.left - before.left - before.width > 2;
    return (space ? " " : "") + item.text;
  });
  const shown = words.map((word) => word.text.split("\n").map((segment) => segment === "" ? "" : rendered.shift()).join("\n")).join("");
  const written = paragraph.children.map((part) => part.tag === "br" ? "\n" : part.tag === "r" ? one(part, "t").text : "").join("");
  expect(written).toBe(shown);
};

interface Comparison {
  source: string;
  shown: Shown[];
  expected: SourceFrame[];
}

export const compareText = async (page: Page, { source, shown, expected }: Comparison): Promise<void> => {
  const slide = await xml(page, source);
  const blocks = frames(one(one(slide, "cSld"), "spTree"));
  expect(blocks.filter((part) => part.isBox)).toHaveLength(expected.filter((part) => part.isBox).length);
  expect(blocks.map(({ id, isBox }) => [id, isBox])).toEqual(expected.map(({ id, isBox }) => [id, isBox]));
  const remaining = [...shown];
  blocks.forEach((frame, index) => {
    const original = expected[index];
    if (!original) throw new Error(frame.id);
    const paragraphs = children(frame.body, "p");
    expect(paragraphs, frame.id).toHaveLength(original.paragraphs.length);
    paragraphs.forEach((paragraph, at) => {
      const words = original.paragraphs[at];
      if (!words) throw new Error(frame.id);
      const visible = remaining.splice(0, children(paragraph, "r").length);
      for (const run of visible) expect(run.id).toBe(frame.id);
      checkWords(paragraph, { words, visible });
      firstPosition(frame, { props: one(paragraph, "pPr"), visible });
    });
  });
  expect(remaining).toHaveLength(0);
  expect(expected.length).toBeGreaterThan(0);
};

export const expectedBox = ({ id, box }: { id: string; box: number[] }, shown: Shown[]): number[] => {
  const runs = shown.filter((item) => item.id === id && !item.cell);
  const [first] = runs;
  if (!first || runs.some((item) => item.wrapped || Math.abs(item.baseline - first.baseline) > 2)) return box;
  const x = Number(box[0]);
  const width = Number(box[2]);
  const y = Number(box[1]);
  const height = Number(box[3]);
  const space = Math.max(0, 1920 - x - width);
  if (first.align === "center") {
    const side = Math.min(space, x, width / 100);
    return [x - side, y, width + side * 2, height];
  }
  const right = first.align === "right" || first.align === "end";
  const extra = Math.min(width / 50, right ? x : space);
  return [right ? x - extra : x, y, width + extra, height];
};
