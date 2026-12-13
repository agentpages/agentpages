import { expect, type FrameLocator, type Page } from "@playwright/test";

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
    const spacing = css.letterSpacing === "normal" ? 0 : Number(css.letterSpacing.replace("px", ""));
    const container = parent.closest("td,th") ?? label;
    const leading = getComputedStyle(container).lineHeight;
    return Array.from(range.getClientRects()).filter((rect) => rect.width > 0).map((rect, at) => ({
      id: String(label.dataset.element), text: at === 0 ? text : "", size, spacing, color, weight: Number(css.fontWeight),
      leading: leading === "normal" ? null : Number(leading.replace("px", "")), width: rect.width / scale,
      left: (rect.left - origin.left) / scale, baseline: (rect.top - origin.top) / scale + ascent,
      ascent, descent: metrics.fontBoundingBoxDescent,
    }));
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
      const frame = { id, x, y, width, height, body: one(cell, "txBody"), properties: one(cell, "tcPr") };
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
  return body ? [{ id, ...boxOf(one(part, "spPr")), body, properties: one(body, "bodyPr") }] : [];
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

const textIn = (frame: Frame, shown: Shown[]) => {
  const box = interior(frame);
  const paragraph = one(frame.body, "p");
  const props = one(paragraph, "pPr");
  const runs = children(paragraph, "r");
  const slices = shown.splice(0, runs.length);
  const [largest] = slices.toSorted((a, b) => b.size - a.size);
  if (!largest) throw new Error(`Unexpected text in ${frame.id}`);
  const height = Number(one(one(props, "lnSpc"), "spcPts").attrs.val) / 75;
  const anchor = frame.properties.attrs.anchor;
  const top = box.y + (box.height - height) * (anchor === "ctr" ? 0.5 : Number(anchor === "b"));
  const baseline = top + (height + largest.ascent - largest.descent) / 2;
  const slack = box.width - slices.reduce((total, slice) => total + slice.width, 0);
  let left = box.x + slack * (props.attrs.algn === "ctr" ? 0.5 : Number(props.attrs.algn === "r"));
  return runs.map((run, at) => {
    const visible = slices[at];
    if (!visible) throw new Error(`Unexpected run in ${frame.id}`);
    const { color, size, weight, spacing, id, leading } = visible;
    expect(frame.id).toBe(id);
    expect(style(one(run, "rPr")), visible.text).toEqual({ color, weight, size: Math.round(size * 75), spacing: Math.round(spacing * 75) });
    expect(Math.abs(visible.baseline - baseline), visible.text).toBeLessThanOrEqual(2);
    expect(Math.abs(visible.left - left), visible.text).toBeLessThanOrEqual(2);
    if (leading !== null) expect(height).toBeCloseTo(leading, 1);
    left += visible.width;
    return one(run, "t").text;
  });
};

export const compareText = async (page: Page, { source, shown }: { source: string; shown: Shown[] }): Promise<void> => {
  const slide = await xml(page, source);
  const blocks = frames(one(one(slide, "cSld"), "spTree"));
  const expected = shown.map(({ text }) => text).join("");
  const remaining = [...shown];
  expect(blocks.flatMap((frame) => textIn(frame, remaining)).join("")).toBe(expected);
  expect(remaining).toHaveLength(0);
  expect(expected.length).toBeGreaterThan(0);
};
