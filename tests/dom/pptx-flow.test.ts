import type { SlideElement } from "@agentpages/deck";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { all, attr, one, order } from "../support/pptx-xml.ts";
import { inlineMetrics, label, lengths, render, setup, style, textMetrics } from "../support/pptx-layout.ts";

beforeEach(setup);
afterEach(() => { vi.restoreAllMocks(); });

test("[SLIDE-44] a smaller inline label and the next words keep their measured gap and shared baseline", async () => {
  inlineMetrics();
  const words = [{ text: "Action", look: { ...style, "font-size": "12px", "margin-right": "12px", "text-transform": "uppercase" } }, { text: "Call" }];
  const { page, notices } = await render([label], new Map([["label", { words }]]));
  expect(notices).toEqual([]);
  expect(all(page, "sp")).toHaveLength(1);
  expect(all(page, "p")).toHaveLength(1);
  expect(all(page, "t").map((part) => part.textContent)).toEqual(["ACTIO", "N", "Call"]);
  expect(all(page, "rPr").map((part) => attr(part, "spc"))).toEqual(["0", "900", "0"]);
  expect(all(page, "rPr").map((part) => attr(part, "sz"))).toEqual(["900", "900", "1500"]);
  expect(lengths(one(page, "bodyPr"), ["tIns"])).toEqual([-2]);
  expect(attr(one(page, "spcPts"), "val")).toBe("2400");
});

test("[SLIDE-44] a browser wrap leaves one editable run with no hard break and the original box width", async () => {
  textMetrics(new DOMRect(158, 279, 50, 20), new DOMRect(158, 311, 40, 20));
  const { page } = await render([label], new Map([["label", { words: [{ text: "One Two" }] }]]));
  expect(all(page, "sp")).toHaveLength(1);
  expect(all(page, "p")).toHaveLength(1);
  expect(all(page, "br")).toHaveLength(0);
  expect(all(page, "t").map((part) => part.textContent)).toEqual(["One Two"]);
  expect(lengths(one(page, "bodyPr"), ["lIns", "tIns"])).toEqual([8, 3]);
  expect(lengths(one(page, "ext"), ["cx", "cy"])).toEqual([240, 60]);
  expect(attr(one(page, "spcPts"), "val")).toBe("2400");
  expect(attr(one(page, "bodyPr"), "wrap")).toBe("square");
});

test("[SLIDE-44] contiguous mixed sizes stay in one paragraph whose largest run fixes the first baseline", async () => {
  inlineMetrics(0);
  const words = [{ text: "Action", look: { ...style, "font-size": "12px" } }, { text: "Call" }];
  const { page } = await render([label], new Map([["label", { words }]]));
  expect(all(page, "sp")).toHaveLength(1);
  expect(all(page, "rPr").map((run) => attr(run, "sz"))).toEqual(["900", "1500"]);
  const frame = one(page, "bodyPr");
  expect(attr(frame, "anchor")).toBe("t");
  expect(lengths(frame, ["lIns", "rIns", "tIns", "bIns"])).toEqual([0, 0, -2, 0]);
  expect(attr(one(page, "spcPts"), "val")).toBe("2400");
});

test("[SLIDE-44] the board report's inline gap is an ordinary space in the same paragraph", async () => {
  inlineMetrics();
  const words = [
    { text: "Action", look: { ...style, "font-size": "26px", "margin-right": "8px", "padding-right": "4px", "text-transform": "uppercase" } },
    { text: "Call", look: { ...style, "font-size": "36px" } },
  ];
  const { page, notices } = await render([label], new Map([["label", { words }]]));
  expect(notices).toEqual([]);
  expect(order(one(page, "p"))).toBe("pPr r r");
  expect(all(page, "t").map((part) => part.textContent)).toEqual(["ACTION", " Call"]);
});

test.each(["block", "flex", "grid"])("[SLIDE-44] consecutive and trailing breaks stay in one paragraph with display %s", async (display) => {
  textMetrics(new DOMRect(150, 282, 80, 20));
  const element = { ...label, style: { ...style, display } };
  const { page } = await render([element], new Map([["label", { words: [{ text: "First\n\nThird\n" }] }]]));
  expect(all(page, "sp")).toHaveLength(1);
  expect(all(page, "p")).toHaveLength(1);
  expect(order(one(page, "p"))).toBe("pPr r br br r br");
  expect(all(page, "t").map((node) => node.textContent)).toEqual(["First", "Third"]);
  expect(lengths(one(page, "ext"), ["cx"])).toEqual([240]);
  expect(lengths(one(page, "bodyPr"), ["tIns"])).toEqual([6]);
});

test("[SLIDE-44] mixed-size paragraphs that wrap retain the exact leading and disclose the shared spacing", async () => {
  textMetrics(new DOMRect(150, 277, 80, 12), new DOMRect(150, 309, 55, 12));
  const words = [{ text: "Over two lines", look: { ...style, "font-size": "12px" } }, { text: " Large" }];
  const { page, notices } = await render([label], new Map([["label", { words }]]));
  expect(notices).toEqual([{ slide: "report", element: "label", loss: "Mixed sizes share one line height per paragraph" }]);
  expect(all(page, "p")).toHaveLength(1);
  expect(attr(one(page, "spcPts"), "val")).toBe("2400");
  expect(all(page, "br")).toHaveLength(0);
  expect(lengths(one(page, "ext"), ["cx"])).toEqual([240]);
});

test.each([
  { alignment: "left", x: 100, left: 100, width: 244.8 },
  { alignment: "center", x: 100, left: 97.6, width: 244.8 },
  { alignment: "right", x: 100, left: 95.2, width: 244.8 },
  { alignment: "left", x: 1199, left: 1199, width: 241 },
  { alignment: "right", x: 2, left: 0, width: 242 },
  { alignment: "center", x: 1199, left: 1198, width: 242 },
  { alignment: "center", x: 0, left: 0, width: 240 },
  { alignment: "left", x: 1200, left: 1200, width: 240 },
  { alignment: "justify", x: 100, left: 100, width: 240 },
] as const)("[SLIDE-44] a single $alignment aligned line at x=$x gets at most two percent more width within the slide", async ({ alignment, x, left, width }) => {
  textMetrics(new DOMRect(x + 100, 276, 140, 20));
  const element: SlideElement = { ...label, style: { ...style, left: `${String(x)}px`, "text-align": alignment } };
  const { page } = await render([element], new Map([["label", { words: [{ text: "A label" }] }]]));
  expect(lengths(one(page, "off"), ["x", "y"])).toEqual([left, 200]);
  expect(lengths(one(page, "ext"), ["cx", "cy"])).toEqual([width, 60]);
  expect(attr(one(page, "bodyPr"), "wrap")).toBe("square");
});

test("[SLIDE-44] a wrapped shape label stays in the shape's own text body", async () => {
  textMetrics(new DOMRect(166, 285, 80, 20), new DOMRect(166, 317, 45, 20));
  const shape: SlideElement = { ...label, kind: "shape", id: "shape", attributes: { shape: "rounded" }, children: [{ ...label, style: { ...style, "text-align": "left" } }] };
  const { page } = await render([shape], new Map([["label", { words: [{ text: "Review later" }] }]]));
  expect(all(page, "sp")).toHaveLength(1);
  expect(attr(one(page, "cNvSpPr"), "txBox")).toBe("false");
  expect(all(page, "txBody")).toHaveLength(1);
  expect(order(one(page, "p"))).toBe("pPr r");
  expect(one(page, "t").textContent).toBe("Review later");
  expect(lengths(one(page, "bodyPr"), ["lIns", "tIns"])).toEqual([16, 9]);
});

test("[SLIDE-44] a list keeps one paragraph per item and a trailing break before a nested list", async () => {
  textMetrics(new DOMRect(160, 285, 50, 20));
  const element: SlideElement = { ...label, attributes: { tag: "ol" } };
  const items = [
    { ordered: true, depth: 0, look: style, words: [{ text: "First\n" }] },
    { ordered: false, depth: 1, look: { ...style, left: "28px" }, words: [{ text: "Child" }] },
  ];
  const { page } = await render([element], new Map([["label", { items }]]));
  expect(all(page, "sp")).toHaveLength(1);
  expect(all(page, "p").map(order)).toEqual(["pPr r br", "pPr r"]);
  expect(all(page, "pPr").map((part) => attr(part, "lvl"))).toEqual(["0", "1"]);
  expect(all(page, "pPr").map((part) => lengths(part, ["marL"]))).toEqual([[0], [28]]);
  expect(lengths(one(page, "bodyPr"), ["lIns", "tIns"])).toEqual([10, 9]);
  expect(lengths(one(page, "ext"), ["cx"])).toEqual([240]);
});
