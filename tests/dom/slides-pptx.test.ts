import type { ElementContent, Slide, SlideElement } from "@agentpages/deck";
import { pptxOf, type PptxDeck } from "@agentpages/slides";
import JSZip from "jszip";
import { beforeEach, expect, test } from "vitest";
import { NO_THEME } from "../support/deck-html.ts";
import { all, attr, one, xml } from "../support/pptx-xml.ts";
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
