import { type LaidOutElement, writePptx } from "@agentpages/pptx";
import JSZip from "jszip";
import { assert, expect, test } from "vitest";
import { all, attr, example, one, order, pageWith, xml } from "../support/pptx-xml.ts";
import { beach, box, sample, stroke, survey } from "../support/pptx.ts";

const { deck, slide, second } = await example();

const partsOf = (zip: JSZip): Promise<Document[]> => Promise.all(zip.file(/\.(?:xml|rels)$/u).map(({ name }) => xml(zip, name)));

const booksOf = (zip: JSZip): Promise<JSZip[]> => Promise.all(zip.file(/\.xlsx$/u).map(async (book) => JSZip.loadAsync(await book.async("uint8array"))));

/** The elements that OOXML gives words, and no others. */
const WORDS = new Set(["t", "v", "f", "tableStyleId"]);

/** The elements of a file that hold words which no program reads. */
const strayIn = async (zip: JSZip): Promise<string[]> => {
  const parts = (await Promise.all([zip, ...(await booksOf(zip))].map(partsOf))).flat();
  const elements = parts.flatMap((part) => all(part, "*")).filter(({ localName }) => !WORDS.has(localName));
  return elements.filter((element) => [...element.childNodes].some((node) => node instanceof Text)).map(({ localName }) => localName);
};

/** One of everything that leaves something out. */
const bare: LaidOutElement[] = [
  { id: "shape", kind: "shape", shape: "rect", box },
  { id: "lines", kind: "text", box, paragraphs: [{ runs: [{ text: "One\n\nTwo\n", size: 20 }, { text: "here", size: 20, href: "javascript:alert(1)" }] }] },
  { id: "line", kind: "line", box, route: "straight", head: "none", stroke, from: { element: "gone", site: 0 } },
  { id: "plot", kind: "chart", box, mark: "line", category: "Month", categories: survey.categories, series: [beach] },
];

test("[SLIDE-43] words are only where a program reads them, in every part of a file and of the workbooks in it", async () => {
  expect(await strayIn(deck)).toStrictEqual([]);
  expect(await strayIn((await pageWith(bare)).zip)).toStrictEqual([]);
});

test("[SLIDE-43] a chart refers to names as text and to values as numbers, and fills its markers", async () => {
  const charts = await Promise.all(deck.file(/^ppt\/charts\/chart.*\.xml$/u).map(({ name }) => xml(deck, name)));
  for (const chart of charts) {
    const series = one(chart, "ser");
    expect(["tx", "cat", "val"].map((name) => order(one(series, name)))).toStrictEqual(["strRef", "strRef", "numRef"]);
    expect([order(one(chart, "strRef")), order(one(chart, "numRef"))]).toStrictEqual(["f strCache", "f numCache"]);
  }
  const marked = charts.filter((chart) => all(chart, "marker").length > 0);

  expect(marked.map((chart) => order(one(one(chart, "marker"), "spPr")))).toStrictEqual(["solidFill", "solidFill"]);
});

/** The object of the first slide that has this name. */
const named = (name: string): Element => {
  const found = all(slide, "cNvPr").find((props) => attr(props, "name") === name)?.parentElement?.parentElement;
  assert(found);
  return found;
};

test("[SLIDE-43] only a group says where its children begin, and only lines are mirrored", () => {
  const transforms = ["flow", "title", "dry", "path", "picture"].map((name) => one(named(name), "xfrm"));

  expect(transforms.map(order)).toStrictEqual(["off ext chOff chExt", "off ext", "off ext", "off ext", "off ext"]);
  expect(transforms.every((transform) => transform.prefix === "a")).toBe(true);
  expect(all(second, "graphicFrame").map((frame) => one(frame, "xfrm").prefix)).toStrictEqual(["p", "p"]);
});

test("[SLIDE-43] every object has its name, the properties of its kind and those of PowerPoint, in that order", () => {
  expect(all(second, "nvGraphicFramePr").map(order)).toStrictEqual(Array.from({ length: 2 }, () => "cNvPr cNvGraphicFramePr nvPr"));
  expect(all(slide, "nvPicPr").map(order)).toStrictEqual(Array.from({ length: 4 }, () => "cNvPr cNvPicPr nvPr"));
  expect(all(slide, "nvGrpSpPr").map(order)).toStrictEqual(Array.from({ length: 2 }, () => "cNvPr cNvGrpSpPr nvPr"));
});

test("[SLIDE-43] words and pictures are in rectangles, and what has no description has an empty one", async () => {
  const { page } = await pageWith(bare);
  const [, , words] = all(page, "cNvPr");
  assert(words);

  expect(attr(one(slide, "prstGeom"), "prst")).toBe("rect");
  expect(all(slide, "pic").map((picture) => attr(one(picture, "prstGeom"), "prst"))).toStrictEqual(["rect", "rect", "rect", "rect"]);
  expect([attr(words, "name"), attr(words, "descr")]).toStrictEqual(["lines", ""]);
});

test("[SLIDE-43] a cell that says nothing of its words has them at the top", () => {
  expect(new Set(all(second, "tcPr").map((cell) => attr(cell, "anchor")))).toStrictEqual(new Set(["t"]));
});

test("[SLIDE-43] a cell cannot go on beyond the last column or the last row", async () => {
  const cell = { paragraphs: [] };
  const table = { id: "grid", kind: "table", box, widths: [1, 1] } as const;
  const wide = { ...table, rows: [{ height: 1, cells: [cell, { ...cell, colspan: 2 }] }] } as const;
  const high = { ...table, rows: [{ height: 1, cells: [cell, cell] }, { height: 1, cells: [cell, { ...cell, rowspan: 2 }] }] } as const;

  await expect(pageWith([wide])).rejects.toThrow("Invalid table span");
  await expect(pageWith([high])).rejects.toThrow("Invalid table span");
});

test("[SLIDE-43] a colour is refused that only ends as one", async () => {
  await expect(pageWith([{ id: "shape", kind: "shape", shape: "rect", box, fill: "##123456" }])).rejects.toThrow(new TypeError("##123456"));
});

test("[SLIDE-43] the notes of a slide take their places from the master, which has no words of its own", async () => {
  const notes = await xml(deck, "ppt/notesSlides/notesSlide1.xml");
  const master = await xml(deck, "ppt/notesMasters/notesMaster1.xml");

  expect(all(notes, "sp").map(order)).toStrictEqual(["nvSpPr spPr", "nvSpPr spPr txBody"]);
  expect(all(notes, "spPr").map(order)).toStrictEqual(["", ""]);
  expect(order(one(notes, "txBody"))).toBe("bodyPr lstStyle p p");
  expect(all(master, "sp").map(order)).toStrictEqual(["nvSpPr spPr", "nvSpPr spPr"]);
  expect(all(master, "spPr").map(order)).toStrictEqual(["xfrm prstGeom", "xfrm prstGeom"]);
  expect([...all(notes, "nvSpPr"), ...all(master, "nvSpPr")].map(order)).toStrictEqual(Array.from({ length: 4 }, () => "cNvPr cNvSpPr nvPr"));
});

test("[SLIDE-43] the presentation names both of its masters, and an empty slide is a master with nothing on it", async () => {
  const main = await xml(deck, "ppt/presentation.xml");
  const links = await xml(deck, "ppt/_rels/presentation.xml.rels");
  const targets = new Map(all(links, "Relationship").map((link) => [attr(link, "Id"), attr(link, "Target")]));

  expect(["sldMasterId", "notesMasterId"].map((name) => targets.get(attr(one(main, name), "r:id")))).toStrictEqual(["slideMasters/slideMaster1.xml", "notesMasters/notesMaster1.xml"]);
  expect(order(one(await xml(deck, "ppt/slideMasters/slideMaster1.xml"), "cSld"))).toBe("spTree");
});

test("[SLIDE-43] the theme has the names that PowerPoint lists its colours, fonts and effects by", async () => {
  const theme = await xml(deck, "ppt/theme/theme1.xml");

  expect(["clrScheme", "fontScheme", "fmtScheme"].map((name) => attr(one(theme, name), "name"))).toStrictEqual(["Deck", "Deck", "Office"]);
});

const pictureOf = (id: string, { bytes, mediaType = "image/png" }: { bytes: Uint8Array; mediaType?: "image/png" | "image/jpeg" }): LaidOutElement => ({ id, kind: "picture", box, bytes, mediaType });

const shapeOf = (id: string, { width, height, shape = "rounded" }: { width: number; height: number; shape?: "rounded" | "rect" }): LaidOutElement => ({ id, kind: "shape", shape, box: { x: 0, y: 0, width, height } });

test("[SLIDE-43] repeated picture bytes with the same type are stored once across slides", async () => {
  const shared = new Uint8Array([137, 80, 78, 71]);
  const copy = new Uint8Array(shared);
  const { bytes } = await writePptx({
    ...sample,
    slides: [
      { id: "first", elements: [pictureOf("a", { bytes: shared }), pictureOf("b", { bytes: shared, mediaType: "image/jpeg" })] },
      { id: "second", elements: [pictureOf("c", { bytes: shared }), pictureOf("d", { bytes: copy })] },
    ],
  });
  const zip = await JSZip.loadAsync(bytes);
  const firstRels = all(await xml(zip, "ppt/slides/_rels/slide1.xml.rels"), "Relationship").filter((entry) => attr(entry, "Type").endsWith("/image"));
  const secondRels = all(await xml(zip, "ppt/slides/_rels/slide2.xml.rels"), "Relationship").filter((entry) => attr(entry, "Type").endsWith("/image"));

  expect(zip.file(/^ppt\/media\//u).map(({ name }) => name).toSorted()).toStrictEqual(["ppt/media/image1-2.png", "ppt/media/image1-3.jpeg", "ppt/media/image2-3.png"]);
  expect([firstRels, secondRels].map((rels) => rels.map((entry) => attr(entry, "Target")))).toStrictEqual([
    ["../media/image1-2.png", "../media/image1-3.jpeg"],
    ["../media/image1-2.png", "../media/image2-3.png"],
  ]);
});

test("[SLIDE-43] rounded shapes write the viewer corner radius as an adj guide", async () => {
  const { page } = await pageWith([
    shapeOf("wide", { width: 1200, height: 800 }),
    shapeOf("tall", { width: 200, height: 800 }),
    shapeOf("chip", { width: 125, height: 38 }),
    shapeOf("flat", { width: 0, height: 100 }),
    shapeOf("box", { width: 200, height: 200, shape: "rect" }),
  ]);
  const guides = all(page, "prstGeom").map((node) => all(node, "gd").map((gd) => [attr(gd, "name"), attr(gd, "fmla")]));

  expect(guides).toStrictEqual([[["adj", "val 3000"]], [["adj", "val 12000"]], [["adj", "val 50000"]], [["adj", "val 50000"]], []]);
});
