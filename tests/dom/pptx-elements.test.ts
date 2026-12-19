import type { SlideElement } from "@agentpages/deck";
import { beforeEach, expect, test } from "vitest";
import { all, attr, one, order } from "../support/pptx-xml.ts";
import { label, lengths, render, setup, style } from "../support/pptx-layout.ts";
import { browserWith, still } from "../support/pptx-pictures.ts";

beforeEach(setup);

const words = new Map([["label", { words: [{ text: "Words" }] }]]);
const shape = (children: SlideElement[]): SlideElement => ({ ...label, id: "shape", kind: "shape", attributes: { shape: "ellipse" }, children });

const at = (id: string, level: string): SlideElement => ({ ...label, id, style: { ...style, "z-index": level } });

const namesIn = (page: Document): string[] => all(page, "cNvPr").slice(1).map((node) => attr(node, "name"));

test("[SLIDE-44] a shape is one object with at most one text in it, and a group with anything else", async () => {
  const other: SlideElement = { ...label, id: "other" };
  const table: SlideElement = { ...label, attributes: { tag: "table" } };
  const dot: SlideElement = { ...label, id: "dot", kind: "shape", attributes: { shape: "rect" } };
  const pages = await Promise.all([[], [label], [label, other], [table], [dot]].map(async (children) => (await render([shape(children)], new Map())).page));

  expect(pages.map(namesIn)).toStrictEqual([["shape"], ["shape"], ["shape", "shape:back", "label", "other"], ["shape", "shape:back"], ["shape", "shape:back", "dot"]]);
});

const styledChild = (look: SlideElement["style"]) => render([shape([{ ...label, style: { ...style, ...look } }])], words);

test("[SLIDE-44] a shape keeps an independently styled sole text child in a group and reports its effects by child id", async () => {
  const [filled, bordered, faded, turned] = await Promise.all([
    styledChild({ background: "#123456" }),
    styledChild({ "border-top": "2px solid #006655" }),
    styledChild({ opacity: "0.5" }),
    styledChild({ transform: "rotate(15deg)" }),
  ]);

  expect(namesIn(filled.page)).toStrictEqual(["shape", "shape:back", "label"]);
  expect(all(filled.page, "spPr").flatMap((node) => all(node, "schemeClr")).map((node) => attr(node, "val"))).toStrictEqual(["dk1"]);
  expect(namesIn(bordered.page)).toStrictEqual(["shape", "shape:back", "label", "label:body", "label:top"]);
  expect(namesIn(faded.page)).toStrictEqual(["shape", "shape:back", "label"]);
  expect(faded.notices).toStrictEqual([{ slide: "report", element: "label", loss: "Element opacity" }]);
  expect(namesIn(turned.page)).toStrictEqual(["shape", "shape:back", "label"]);
  expect(all(turned.page, "xfrm").map((node) => attr(node, "rot"))).toStrictEqual(["0", "0", "900000"]);
});

test("[SLIDE-44] a shape keeps its form, and is a rectangle when it says none", async () => {
  const { page } = await render([shape([label]), { ...shape([]), id: "plain", attributes: {} }], words);

  expect(all(page, "prstGeom").map((node) => attr(node, "prst"))).toStrictEqual(["ellipse", "rect"]);
  expect(one(page, "t").textContent).toBe("Words");
});

test("[SLIDE-44] elements lie over each other by their level, where one that says none is at zero", async () => {
  const { page } = await render([at("above", "1"), at("plain", "auto"), at("below", "-1"), at("zero", "0")], new Map());

  expect(namesIn(page)).toStrictEqual(["below", "plain", "zero", "above"]);
});

test("[SLIDE-44] what an element is described with stays with it, and one without a description has none", async () => {
  browserWith();
  const described: SlideElement[] = [{ ...label, attributes: { alt: "A label" } }, { ...still("drawing", { alt: "A plan" }), id: "plan" }, { ...still("drawing"), id: "bare" }, { ...label, id: "silent" }];
  const { page } = await render(described, new Map([["plan", { svg: "<path/>" }], ["bare", { svg: "<path/>" }]]));

  expect(all(page, "cNvPr").slice(1).map((node) => attr(node, "descr"))).toStrictEqual(["A label", "A plan", "", ""]);
});

test("[SLIDE-44] an element that says it is not turned is as straight as one that says nothing", async () => {
  const { page } = await render([{ ...label, style: { ...style, transform: "none" } }, { ...label, id: "other" }, { ...label, id: "turned", style: { ...style, transform: "rotate(12.5deg)" } }], new Map());

  expect(all(page, "xfrm").map((node) => attr(node, "rot"))).toStrictEqual(["0", "0", "750000"]);
});

const spot = { x: 700, y: 400 };
const box: SlideElement = { ...label, id: "box", kind: "shape", attributes: { shape: "rect" } };
const disc: SlideElement = { ...box, id: "disc", attributes: { shape: "ellipse" } };
const line = (id: string, attributes: SlideElement["attributes"]): SlideElement => ({ ...label, id, kind: "line", attributes, style: { "border-top": "2px solid #006655" } });
const sides = ["top", "left", "bottom", "right"] as const;

const sitesAt = async (target: SlideElement): Promise<string[]> => {
  const { page } = await render([target, ...sides.map((side) => line(side, { from: { element: target.id, side }, to: spot }))], new Map());
  return all(page, "stCxn").map((node) => attr(node, "idx"));
};

test("[SLIDE-44] a line is tied to the side of what it ends at, as PowerPoint counts the sides", async () => {
  expect(await sitesAt(box)).toStrictEqual(["0", "1", "2", "3"]);
  expect(await sitesAt(disc)).toStrictEqual(["0", "2", "4", "6"]);
  expect(await sitesAt({ ...label, style: { ...style, "border-top-left-radius": "50%" } })).toStrictEqual(["0", "1", "2", "3"]);
});

test("[SLIDE-44] only the round shape that a line ends at has the sites of one", async () => {
  const { page } = await render([disc, box, line("line", { from: { element: "box", side: "left" }, to: { element: "disc", side: "left" } })], new Map());

  expect([attr(one(page, "stCxn"), "idx"), attr(one(page, "endCxn"), "idx")]).toStrictEqual(["1", "2"]);
});

test("[SLIDE-44] a line between two spots is tied to nothing, and goes from the first to the second", async () => {
  const { page, losses } = await render([line("down", { from: { x: 20, y: 30 }, to: { x: 120, y: 90 } }), line("up", { from: { x: 120, y: 90 }, to: { x: 20, y: 30 } }), line("flat", { from: spot, to: spot })], new Map());
  const frames = all(page, "xfrm");

  expect(losses).toStrictEqual([]);
  expect(all(page, "cNvCxnSpPr").map(order)).toStrictEqual(["", "", ""]);
  expect(frames.map((node) => [attr(node, "flipH"), attr(node, "flipV")])).toStrictEqual([["false", "false"], ["true", "true"], ["false", "false"]]);
  expect(frames.map((node) => lengths(one(node, "off"), ["x", "y"]))).toStrictEqual([[20, 30], [20, 30], [700, 400]]);
  expect(frames.map((node) => lengths(one(node, "ext"), ["cx", "cy"]))).toStrictEqual([[100, 60], [100, 60], [0, 0]]);
});

test("[SLIDE-44] a line keeps its route and its heads, and is straight with a head at its end when it says neither", async () => {
  const ends = { from: { x: 20, y: 30 }, to: spot };
  const { page } = await render([line("plain", ends), line("curve", { ...ends, route: "curve", head: "start" }), line("elbow", { ...ends, route: "elbow", head: "none" })], new Map());

  expect(all(page, "prstGeom").map((node) => attr(node, "prst"))).toStrictEqual(["straightConnector1", "curvedConnector3", "bentConnector3"]);
  expect(all(page, "headEnd").map((node) => attr(node, "type"))).toStrictEqual(["none", "triangle", "none"]);
  expect(all(page, "tailEnd").map((node) => attr(node, "type"))).toStrictEqual(["triangle", "none", "none"]);
});

test("[SLIDE-44] a line that is not drawn, or that ends at nothing, is reported", async () => {
  const { page, notices } = await render([{ ...line("bare", { from: { x: 20, y: 30 }, to: spot }), style: {} }, line("loose", { from: { element: "gone" }, to: spot })], new Map());

  expect(namesIn(page)).toStrictEqual([]);
  expect(notices.map(({ element, loss }) => [element, loss])).toStrictEqual([["bare", "Could not export line"], ["loose", "Could not export line"]]);
});
