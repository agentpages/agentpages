import type { ElementContent, Slide, SlideElement } from "@agentpages/deck";
import { pptxOf, type PptxDeck } from "@agentpages/slides";
import JSZip from "jszip";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NO_THEME } from "../support/deck-html.ts";
import { all, attr, one, xml } from "../support/pptx-xml.ts";
import { inlineMetrics, wrappedMetrics } from "../support/pptx-layout.ts";
import { layOut } from "../support/layout.ts";

const canvas = { width: 1440, height: 1080 };
const style = { width: "240px", height: "60px", left: "100px", top: "200px", color: "#006655", "font-size": "20px", "font-family": "Georgia", "line-height": "32px" };
const label: SlideElement = { id: "label", kind: "text", attributes: {}, style, classes: [], children: [] };
const theme = { ...NO_THEME, colors: { accent: "#006655", ink: "#123456", paper: "#fedcba" }, fonts: { body: "Arial", heading: "Georgia" } };
const slide: Slide = { attributes: { transition: "push" }, style: { background: "#fedcba" }, classes: [], elements: [label] };
const source: PptxDeck = {
  canvas, theme, slides: [{ id: "report", isSkipped: true }],
  slide: () => ({ slide, contents: new Map([["label", { words: [{ text: "A measured label" }] }]]), notes: [[{ text: "One" }], [{ text: "Two" }]] }),
};

afterEach(() => { vi.restoreAllMocks(); });

beforeEach(() => {
  layOut();
  document.body.className = "screen";
  document.body.style.setProperty("--slide-width", String(canvas.width));
  document.body.style.setProperty("--slide-height", String(canvas.height));
  Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve() } });
});

const pageOf = (zip: JSZip): Promise<Document> => xml(zip, "ppt/slides/slide1.xml");

test("[SLIDE-44] measured text follows the viewer, with editable theme references, hidden slides, notes and transitions", async () => {
  const { bytes, notices } = await pptxOf(source);
  const zip = await JSZip.loadAsync(bytes);
  const page = await pageOf(zip);
  expect(notices).toEqual([]);
  expect(document.querySelector(".slide")).toBeNull();
  expect(page.documentElement.getAttribute("show")).toBe("false");
  expect(all(page, "push")).toHaveLength(1);
  expect(attr(one(page, "off"), "x")).toBe("952500");
  expect(attr(one(page, "ext"), "cy")).toBe("571500");
  expect(attr(one(page, "spcPts"), "val")).toBe("2400");
  expect(attr(one(page, "rPr"), "sz")).toBe("1500");
  expect(attr(one(page, "latin"), "typeface")).toBe("+mj-lt");
  expect(Array.from(all(page, "schemeClr"), (node) => node.getAttribute("val"))).toEqual(["lt1", "accent1"]);
  expect(page.documentElement.textContent).toBe("A measured label");
  expect(await zip.file("ppt/notesSlides/notesSlide1.xml")?.async("string")).toMatch(/One.*Two/u);
});

test("[SLIDE-44] missing pictures are reported by id and the temporary slide is removed on failure", async () => {
  const missing: SlideElement = { ...label, kind: "picture", attributes: { file: "unknown" } };
  const deck = { ...source, slide: () => ({ slide: { ...slide, elements: [missing] }, contents: new Map<string, never>() }) };
  const { notices } = await pptxOf(deck);
  expect(notices).toEqual([{ slide: "report", element: "label", loss: "Could not export picture" }]);
  await expect(pptxOf({ ...source, canvas: { width: 12, height: 10 } })).rejects.toThrow(RangeError);
  expect(document.querySelector(".slide")).toBeNull();
});

test("[SLIDE-44] a grouped shape and connector keep their local drawing order, endpoints and stroke", async () => {
  const shape: SlideElement = { ...label, id: "to", kind: "shape", style: { ...style, left: "400px", background: "#006655" }, attributes: { shape: "rect" } };
  const line: SlideElement = { ...label, id: "arrow", kind: "line", style: { "border-top": "2px dashed #123456" },
    attributes: { from: { element: "to", side: "left" }, to: { element: "label", side: "right" } } };
  const group: SlideElement = { ...label, id: "both", kind: "group", style: { left: "4px", top: "6px", width: "800px", height: "300px" }, children: [line, label, shape] };
  const { bytes } = await pptxOf({ ...source, slide: (id) => ({ ...source.slide(id), slide: { ...slide, elements: [group] } }) });
  const page = await pageOf(await JSZip.loadAsync(bytes));
  expect(all(page, "grpSp")).toHaveLength(1);
  expect(attr(one(page, "stCxn"), "idx")).toBe("1");
  expect(attr(one(page, "endCxn"), "idx")).toBe("3");
  const lineNode = one(page, "cxnSp");
  expect(attr(one(lineNode, "xfrm"), "flipH")).toBe("true");
  expect(attr(one(lineNode, "off"), "x")).toBe(String(344 * 9525));
  expect(attr(one(lineNode, "prstDash"), "val")).toBe("dash");
});

const render = async (elements: SlideElement[], contents: Map<string, ElementContent>) => {
  const { bytes, notices } = await pptxOf({ ...source, slide: () => ({ slide: { ...slide, elements }, contents }) });
  const zip = await JSZip.loadAsync(bytes);
  return { zip, page: await pageOf(zip), notices };
};

test("[SLIDE-44] a chart uses the viewer’s chosen category and series, preserving blanks and reporting unsupported marks", async () => {
  const chart: SlideElement = {
    ...label, kind: "chart", attributes: { x: "Day", y: ["Total"], mark: "line", colors: ["var(--accent)"], highlight: "Tue", unit: ["$", ""] },
  };
  const csv = "Total,Day,Ignore\n2,Mon,4\n,Tue,9\n6,Wed,5";
  const { page, zip, notices } = await render([chart], new Map([["label", { csv }]]));
  expect(all(page, "graphicFrame")).toHaveLength(1);
  const doc = await xml(zip, "ppt/charts/chart1-2.xml");
  expect(all(doc, "lineChart")).toHaveLength(1);
  expect(attr(one(doc, "schemeClr"), "val")).toBe("accent1");
  expect(all(doc, "v").map((value) => value.textContent)).toEqual(["Total", "Mon", "Tue", "Wed", "2", "6"]);
  expect(notices.map((n) => n.loss)).toEqual(["Chart units", "Chart highlight"]);
});

test("[SLIDE-44] computed paint order, rotation and unsupported effects follow the drawn elements", async () => {
  const above: SlideElement = { ...label, attributes: { step: 2 }, style: { ...style, "z-index": "3", transform: "rotate(-15deg)", opacity: "0.5" } };
  const below: SlideElement = { ...label, id: "bottom", style: { ...style, "z-index": "1" } };
  const { page, notices } = await render([above, below], new Map());
  expect(all(page, "cNvPr").map((node) => attr(node, "name"))).toEqual(["", "bottom", "label"]);
  expect(all(page, "xfrm").map((node) => attr(node, "rot"))).toEqual(["0", "-900000"]);
  expect(notices).toEqual(["Click animation", "Element opacity"].map((loss) => ({ slide: "report", element: "label", loss })));
});

test("[SLIDE-44] nested lists and cells use the actual words and styles of the drawn slide", async () => {
  const list: SlideElement = { ...label, attributes: { tag: "ol" } };
  const table: SlideElement = { ...label, id: "table", attributes: { tag: "table" } };
  const content = new Map<string, ElementContent>([["label", { items: [
    { ordered: true, depth: 0, look: style, words: [{ text: "First" }] },
    { ordered: false, depth: 1, look: style, words: [{ text: "Detail" }] },
  ] }], ["table", { rows: [[{
    header: false, style: { ...style, background: "#123456", "border-left": "2px solid #006655" }, words: [{ text: "Total" }], classes: [],
  }]] }]]);
  const { page } = await render([list, table], content);
  expect(all(page, "t").map((node) => node.textContent)).toEqual(["First", "Detail", "Total"]);
  expect(all(page, "pPr").map((node) => node.getAttribute("lvl"))).toEqual(["0", "1", null]);
  expect(all(page, "buAutoNum")).toHaveLength(1);
  expect(all(page, "buChar")).toHaveLength(1);
  expect(attr(one(page, "gridCol"), "w")).toBe("2286000");
  expect(attr(one(page, "lnL"), "w")).toBe("19050");
  expect(all(one(page, "tcPr"), "schemeClr").map((node) => attr(node, "val"))).toEqual(["accent1", "dk1"]);
});

test("[SLIDE-44] unavailable stills and plots leave no empty objects and identify the element that could not be shown", async () => {
  const elements = (["drawing", "frame", "video", "chart"] as const).map((kind): SlideElement => ({
    id: kind, kind, attributes: {}, style: { width: "0px", height: "0px" }, classes: [], children: [],
  }));
  const { notices, page, zip } = await render(elements, new Map([["drawing", { svg: "<svg></svg>" }]]));
  expect(zip.file(/^ppt\/media/u)).toHaveLength(0);
  expect(all(page, "cNvPr")).toHaveLength(1);
  expect(notices).toHaveLength(4);
  expect(notices).toEqual(expect.arrayContaining(elements.map(({ id }) => ({ slide: "report", element: id, loss: `Could not export ${id}` }))));
});

test("[SLIDE-44] speaker notes retain their words and report rich formatting reduced to plain text", async () => {
  const { bytes, notices } = await pptxOf({
    ...source, slide: (id) => ({ ...source.slide(id), notes: [[{ text: "Ask ", bold: true }, { text: "why" }]] }),
  });
  expect(notices).toEqual([{ slide: "report", element: null, loss: "Speaker notes kept as plain text" }]);
  const notes = await xml(await JSZip.loadAsync(bytes), "ppt/notesSlides/notesSlide1.xml");
  expect(one(notes, "t").textContent).toBe("Ask why");
});

test("[SLIDE-44] a two-colour CSS gradient uses the deck slots and the PowerPoint angle measured from the right", async () => {
  const shape: SlideElement = {
    ...label, kind: "shape", attributes: { shape: "rect" },
    style: { ...style, background: "linear-gradient(90deg, #006655, #123456)" },
  };
  const { page, notices } = await render([shape], new Map());
  expect(notices).toEqual([]);
  expect(attr(one(page, "lin"), "ang")).toBe("0");
  expect(all(one(page, "gradFill"), "schemeClr").map((node) => attr(node, "val"))).toEqual(["accent1", "dk1"]);
});

const lengths = (node: Element, keys: string[]) => keys.map((key) => Number(attr(node, key)) / 9525);

test("[SLIDE-44] a partial border is a group of editable rules centred inside the specified edges", async () => {
  const shape: SlideElement = { ...label, kind: "shape", attributes: { shape: "rect" }, style: {
    ...style, "border-top": "2px solid #006655", "border-left": "4px dashed #123456", "border-bottom": "6px dotted #006655",
  } };
  const { notices, page } = await render([shape], new Map());
  expect(notices).toEqual([]);
  const group = one(page, "grpSp");
  const lines = all(group, "cxnSp");
  expect(lines).toHaveLength(3);
  expect(all(one(one(group, "sp"), "ln"), "noFill")).toHaveLength(1);
  expect(lines.map((line) => lengths(one(line, "off"), ["x", "y"]))).toEqual([[102, 200], [100, 201], [100, 257]]);
  expect(lines.map((line) => lengths(one(line, "ext"), ["cx", "cy"]))).toEqual([[0, 60], [240, 0], [240, 0]]);
  expect(lines.map((line) => attr(one(line, "prstDash"), "val"))).toEqual(["dash", "solid", "sysDot"]);
  expect(lines.map((line) => attr(one(line, "headEnd"), "type"))).toEqual(["none", "none", "none"]);
});

test("[SLIDE-44] uniform borders stay on the object while a right-hand divider stays inside its rotated group", async () => {
  const solid = "2px solid #006655";
  const allEdges = { ...style, "border-top": solid, "border-bottom": solid, "border-left": solid, "border-right": solid };
  const group: SlideElement = { ...label, id: "row", kind: "group", children: [{ ...label, style: allEdges }],
    style: { ...style, "border-right": solid, transform: "rotate(30deg)" } };
  const { page } = await render([group], new Map());
  expect(all(page, "grpSp")).toHaveLength(1);
  expect(attr(one(page, "xfrm"), "rot")).toBe("1800000");
  expect(all(page, "cxnSp")).toHaveLength(1);
  expect(lengths(one(one(page, "cxnSp"), "off"), ["x", "y"])).toEqual([339, 200]);
  expect(attr(one(one(page, "sp"), "ln"), "w")).toBe("19050");
});

test("[SLIDE-44] case and signed character spacing apply to the styled letters of each run", async () => {
  const words = [
    { text: "Été", look: { ...style, "text-transform": "uppercase", "letter-spacing": "2.6px", "font-weight": "600", "font-family": "Avenir Next" } },
    { text: " API ", look: { ...style, "text-transform": "lowercase", "letter-spacing": "-0.8px" } },
    { text: "it's monday", look: { ...style, "text-transform": "capitalize" } },
  ];
  const { page, notices } = await render([label], new Map([["label", { words }]]));
  expect(all(page, "t").map((t) => t.textContent)).toEqual(["ÉTÉ", " api ", "It's Monday"]);
  expect(all(page, "rPr").map((run) => attr(run, "spc"))).toEqual(["195", "-60", "0"]);
  expect(attr(one(page, "latin"), "typeface")).toBe("Avenir Next Demi Bold");
  expect(attr(one(page, "rPr"), "b")).toBe("false");
  expect(notices).toEqual([]);
});

const cell = (vertical: string) => ({ header: false, words: [{ text: vertical }], classes: [], style: {
    ...style, "padding-left": "28px", "padding-right": "16px", "padding-top": "30px", "padding-bottom": "18px",
    "vertical-align": vertical, "border-bottom": "3px solid #006655",
  } });

test("[SLIDE-44] table rows preserve height, internal margins, cell anchoring and zero-width absent edges", async () => {
  const table: SlideElement = { ...label, attributes: { tag: "table" } };
  vi.spyOn(HTMLTableRowElement.prototype, "getBoundingClientRect").mockImplementation(function row(this: HTMLTableRowElement) {
    return new DOMRect(0, 0, 240, 50 + 10 * this.rowIndex);
  });
  const { page } = await render([table], new Map([["label", { rows: [[cell("middle")], [cell("bottom")], [cell("top")]] }]]));
  const cells = all(page, "tcPr");
  expect(cells.map((props) => attr(props, "anchor"))).toEqual(["ctr", "b", "t"]);
  expect(lengths(one(page, "tcPr"), ["marL", "marR", "marT", "marB"])).toEqual([28, 16, 30, 18]);
  expect(lengths(one(page, "lnB"), ["w"])).toEqual([3]);
  for (const key of ["lnL", "lnR", "lnT"]) {
    expect(attr(one(page, key), "w")).toBe("0");
    expect(all(one(page, key), "noFill")).toHaveLength(1);
  }
  expect(all(page, "tr").map((row) => Number(attr(row, "h")) / 9525)).toEqual([50, 60, 70]);
});

test("[SLIDE-44] visible effects without a PowerPoint equivalent identify the affected text", async () => {
  const decorated: SlideElement = { ...label, style: {
    ...style, "font-variant-numeric": "tabular-nums", "writing-mode": "vertical-rl", "font-weight": "500",
    "mix-blend-mode": "multiply", "border-top-left-radius": "15px", filter: "blur(3px)",
    "text-shadow": "0px 1px 2px #123456", "box-shadow": "0px 1px 2px #123456",
  } };
  const { notices } = await render([decorated], new Map([["label", { words: [{ text: "Price" }] }]]));
  const losses = ["font-variant-numeric", "writing-mode", "font-weight 500", "mix-blend-mode", "Custom corner radius", "filter", "box-shadow", "text-shadow"];
  expect(notices).toHaveLength(losses.length);
  expect(notices).toEqual(expect.arrayContaining(losses.map((loss) => ({ slide: "report", element: "label", loss }))));
});

test("[SLIDE-44] a smaller inline label and the next words keep their measured gap and shared baseline", async () => {
  inlineMetrics();
  const words = [{ text: "Action", look: { ...style, "font-size": "12px", "margin-right": "12px", "text-transform": "uppercase" } }, { text: "Call" }];
  const { page, notices } = await render([label], new Map([["label", { words }]]));
  expect(notices).toEqual([]);
  const text = all(one(page, "grpSp"), "sp");
  expect(text.map((sp) => one(sp, "t").textContent)).toEqual(["ACTION", "Call"]);
  expect(text.map((sp) => lengths(one(sp, "off"), ["x", "y"]))).toEqual([[100, 200], [172, 198]]);
  expect(text.map((sp) => lengths(one(sp, "ext"), ["cx", "cy"]))).toEqual([[60, 32], [50, 32]]);
  expect(text.map((sp) => attr(one(sp, "bodyPr"), "anchor"))).toEqual(["ctr", "ctr"]);
  expect(text.map((sp) => attr(one(sp, "rPr"), "sz"))).toEqual(["900", "1500"]);
});

test("[SLIDE-44] a wrapped title fixes the first line and each following line at the text measured inside its box", async () => {
  wrappedMetrics();
  const { page } = await render([label], new Map([["label", { words: [{ text: "One Two" }] }]]));
  const text = all(one(page, "grpSp"), "sp");
  expect(text.map((sp) => one(sp, "t").textContent)).toEqual(["One ", "Two"]);
  expect(text.map((sp) => lengths(one(sp, "off"), ["x", "y"]))).toEqual([[108, 203], [108, 235]]);
  expect(text.map((sp) => attr(one(sp, "spcPts"), "val"))).toEqual(["2400", "2400"]);
  expect(text.map((sp) => attr(one(sp, "bodyPr"), "wrap"))).toEqual(["none", "none"]);
});

test("[SLIDE-44] contiguous mixed sizes stay in one paragraph whose largest run fixes the first baseline", async () => {
  inlineMetrics(0);
  const words = [{ text: "Action", look: { ...style, "font-size": "12px" } }, { text: "Call" }];
  const { page } = await render([label], new Map([["label", { words }]]));
  expect(all(page, "sp")).toHaveLength(1);
  expect(all(page, "rPr").map((run) => attr(run, "sz"))).toEqual(["900", "1500"]);
  const frame = one(page, "bodyPr");
  expect(attr(frame, "anchor")).toBe("ctr");
  expect(lengths(frame, ["lIns", "rIns", "tIns", "bIns"])).toEqual([0, 130, 0, 32]);
  expect(attr(one(page, "spcPts"), "val")).toBe("2400");
});

test("[SLIDE-44] inline decoration and slide effects name the part that loses them", async () => {
  const words = [{ text: "Title", look: { ...style, background: "#fedcba", "border-right": "2px solid #006655" } }];
  const sheet: Slide = { ...slide, style: { ...slide.style, "border-left": "1px solid #006655" } };
  const { notices } = await pptxOf({ ...source, slide: () => ({ slide: sheet, contents: new Map([["label", { words }]]) }) });
  expect(notices).toEqual([
    { slide: "report", element: "label", loss: "Inline background" },
    { slide: "report", element: "label", loss: "Inline border" },
    { slide: "report", element: null, loss: "Slide border" },
  ]);
});
