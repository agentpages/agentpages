import { posix } from "node:path";
import { writePptx, type LaidOutElement } from "@agentpages/pptx";
import JSZip from "jszip";
import { assert, expect, test } from "vitest";
import { landscape, sample } from "../support/pptx.ts";
import { all, attr, example, one, order, xml } from "../support/pptx-xml.ts";

const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const content = async (zip: JSZip): Promise<Map<string, string>> => {
  const doc = await xml(zip, "[Content_Types].xml");
  expect(doc.documentElement.namespaceURI).toBe("http://schemas.openxmlformats.org/package/2006/content-types");
  const result = new Map<string, string>();
  for (const part of all(doc, "Override")) {
    const path = attr(part, "PartName").slice(1);
    expect(zip.file(path)).not.toBeNull();
    result.set(path, attr(part, "ContentType"));
  }
  expect(attr(one(doc, "Default"), "Extension")).toBe("rels");
  expect(attr(one(doc, "Default"), "ContentType")).toBe("application/vnd.openxmlformats-package.relationships+xml");
  return result;
};

const mime = (kind: string, target: string): string => {
  if (kind === "image") return "image/png";
  const suffix = new Map([
    ["officeDocument", target.startsWith("xl/") ? "spreadsheetml.sheet.main+xml" : "presentationml.presentation.main+xml"],
    ["package", "spreadsheetml.sheet"], ["worksheet", "spreadsheetml.worksheet+xml"],
    ["chart", "drawingml.chart+xml"], ["theme", "theme+xml"],
  ]);
  return "application/vnd.openxmlformats-officedocument." + (suffix.get(kind) ?? `presentationml.${kind}+xml`);
};

const related = async (zip: JSZip, { path, types }: { path: string; types: ReadonlyMap<string, string> }): Promise<string[]> => {
  const doc = await xml(zip, path);
  expect(doc.documentElement.namespaceURI).toBe("http://schemas.openxmlformats.org/package/2006/relationships");
  const owner = path.replace("_rels/", "").slice(0, -5);
  const entries = all(doc, "Relationship");
  const ids = new Set(entries.map((entry) => attr(entry, "Id")));
  expect(ids.size).toBe(entries.length);
  if (owner !== "") {
    const source = await xml(zip, owner);
    const attributes = all(source, "*").flatMap((node) => Array.from(node.attributes));
    for (const field of attributes.filter(({ namespaceURI }) => namespaceURI === rel)) expect(ids.has(field.value)).toBe(true);
  }
  return entries.flatMap((entry) => {
    const target = attr(entry, "Target");
    expect(attr(entry, "Type")).toMatch(/^http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships\/\w+$/u);
    if (entry.getAttribute("TargetMode") === "External") {
      expect(target).toMatch(/^(?:https?:\/\/|mailto:)/u);
      return [];
    }
    const part = posix.join(posix.dirname(owner), target);
    expect(types.get(part)).toBe(mime(attr(entry, "Type").slice(rel.length + 1), part));
    return [part];
  });
};

const verify = async (zip: JSZip): Promise<Map<string, string>> => {
  const types = await content(zip);
  const paths = Object.keys(zip.files);
  const targets = await Promise.all(paths.filter((path) => path.endsWith(".rels")).map((path) => related(zip, { path, types })));
  const parts = paths.filter((path) => !path.endsWith(".rels") && path !== "[Content_Types].xml");
  expect(new Set(targets.flat())).toEqual(new Set(parts));
  expect(new Set(types.keys())).toEqual(new Set(parts));
  const docs = await Promise.all(parts.filter((part) => part.endsWith(".xml")).map((path) => xml(zip, path)));
  for (const doc of docs) {
    const ids = all(doc, "cNvPr").map((node) => attr(node, "id"));
    expect(new Set(ids).size).toBe(ids.length);
  }
  return types;
};

const { deck, slide, second } = await example();

test("[SLIDE-43] every part has a content type and every relationship resolves in the deck and each workbook", async () => {
  const types = await verify(deck);
  expect(types.get("ppt/presentation.xml")).toBe("application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml");
  const books = deck.file(/\.xlsx$/u);
  expect(books).toHaveLength(4);
  await Promise.all(books.map(async (book) => {
    expect(types.get(book.name)).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const inner = await verify(await JSZip.loadAsync(await book.async("uint8array")));
    expect(inner.get("xl/workbook.xml")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml");
  }));
});

test("[SLIDE-43] slide order, dimensions, notes, visibility and transitions survive export in schema order", async () => {
  const main = await xml(deck, "ppt/presentation.xml");
  expect(order(main.documentElement)).toBe("sldMasterIdLst notesMasterIdLst sldIdLst sldSz notesSz");
  expect(main.documentElement.namespaceURI).toBe("http://schemas.openxmlformats.org/presentationml/2006/main");
  expect(attr(one(main, "sldSz"), "type")).toBe("custom");
  expect(attr(one(main, "sldSz"), "cx")).toBe("9144000");
  expect(attr(one(main, "sldSz"), "cy")).toBe("5143500");
  expect(order((await xml(deck, "ppt/slideMasters/slideMaster1.xml")).documentElement)).toBe("cSld clrMap sldLayoutIdLst");
  expect(order((await xml(deck, "ppt/slideLayouts/slideLayout1.xml")).documentElement)).toBe("cSld clrMapOvr");
  expect(order((await xml(deck, "ppt/notesMasters/notesMaster1.xml")).documentElement)).toBe("cSld clrMap");
  const links = await xml(deck, "ppt/_rels/presentation.xml.rels");
  const names = new Map(all(links, "Relationship").map((item) => [attr(item, "Id"), attr(item, "Target")]));
  expect(all(main, "sldId").map((node) => names.get(attr(node, "r:id")))).toEqual(["slides/slide1.xml", "slides/slide2.xml", "slides/slide3.xml"]);
  const last = await xml(deck, "ppt/slides/slide3.xml");
  expect(attr(last.documentElement, "show")).toBe("false");
  expect([slide, second, last].map((doc) => attr(one(doc, "cSld"), "name"))).toEqual(["Fieldwork", "Counts", "Alternatives"]);
  expect(order(slide.documentElement)).toBe("cSld clrMapOvr transition");
  expect(order(one(slide, "cSld"))).toBe("bg spTree");
  expect(order(one(slide, "transition"))).toBe("fade");
  expect(attr(one(second, "push"), "dir")).toBe("l");
  const notes = await xml(deck, "ppt/notesSlides/notesSlide1.xml");
  expect(all(notes, "t").map((t) => t.textContent)).toEqual(["Start at low tide.", "Check wind & waves."]);
  expect(all(notes, "ph").map((ph) => attr(ph, "type"))).toEqual(["sldImg", "body"]);
});

test("[SLIDE-43] theme slots remain editable and the two kinds of gradient keep color, opacity and angle", async () => {
  const theme = await xml(deck, "ppt/theme/theme1.xml");
  expect(order(one(theme, "themeElements"))).toBe("clrScheme fontScheme fmtScheme");
  expect(order(one(theme, "clrScheme"))).toBe("dk1 lt1 dk2 lt2 accent1 accent2 accent3 accent4 accent5 accent6 hlink folHlink");
  expect(attr(one(one(theme, "accent1"), "srgbClr"), "val")).toBe("087470");
  expect(all(theme, "latin").map((font) => attr(font, "typeface"))).toEqual(["Georgia", "Arial"]);
  expect(attr(one(slide, "latin"), "typeface")).toBe("+mj-lt");
  expect(order(one(slide, "gradFill"))).toBe("gsLst lin");
  expect(attr(one(slide, "lin"), "scaled")).toBe("false");
  expect(attr(one(slide, "lin"), "ang")).toBe("5400000");
  expect(all(slide, "gs").map((stop) => attr(stop, "pos"))).toEqual(["0", "100000"]);
  expect(order(one(second, "gradFill"))).toBe("gsLst path");
  expect(attr(one(second, "path"), "path")).toBe("circle");
  expect(["l", "t", "r", "b"].map((key) => attr(one(second, "fillToRect"), key))).toEqual(Array.from({ length: 4 }, () => "50000"));
  expect(attr(one(second, "alpha"), "val")).toBe("50196");
});

test("[SLIDE-43] text is editable as runs, line breaks and lists with point and percentage leading", () => {
  expect(order(one(slide, "sp"))).toBe("nvSpPr spPr txBody");
  expect(order(one(slide, "txBody"))).toBe("bodyPr lstStyle p");
  expect(attr(one(slide, "rPr"), "sz")).toBe("3600");
  expect(attr(one(slide, "spcPts"), "val")).toBe("2400");
  expect(attr(one(slide, "spcPct"), "val")).toBe("125000");
  expect(attr(one(slide, "buAutoNum"), "type")).toBe("arabicPeriod");
  expect(attr(one(slide, "buChar"), "char")).toBe("•");
  expect(all(slide, "pPr").map(order)).toContain("lnSpc buAutoNum");
  expect(all(slide, "p").map(order)).toContain("pPr r br r");
  expect(all(slide, "rPr").map(order)).toContain("solidFill latin hlinkClick");
  expect(all(slide, "rPr").some((run) => run.getAttribute("b") === "true")).toBe(true);
});

test("[SLIDE-43] group order and coordinates are preserved and connectors reference both shapes even when painted first", () => {
  expect(order(one(slide, "spTree"))).toBe("nvGrpSpPr grpSpPr sp sp grpSp pic pic pic pic");
  const group = one(slide, "grpSp");
  expect(order(group)).toBe("nvGrpSpPr grpSpPr sp cxnSp sp");
  expect(order(one(group, "xfrm"))).toBe("off ext chOff chExt");
  expect(attr(one(group, "chOff"), "x")).toBe(String(545 * 9525));
  const ids = new Map(all(group, "cNvPr").map((node) => [attr(node, "name"), attr(node, "id")]));
  const line = one(group, "cxnSp");
  expect(attr(one(line, "stCxn"), "id")).toBe(ids.get("dry"));
  expect(attr(one(line, "endCxn"), "id")).toBe(ids.get("wet"));
  expect(attr(one(line, "endCxn"), "idx")).toBe("1");
  expect(attr(one(line, "headEnd"), "type")).toBe("triangle");
  expect(attr(one(line, "stCxn"), "idx")).toBe("3");
  expect(attr(one(line, "prstGeom"), "prst")).toBe("bentConnector3");
  expect(attr(one(line, "ln"), "w")).toBe("19050");
  expect(order(one(line, "ln"))).toBe("solidFill prstDash headEnd tailEnd");
  expect(attr(one(line, "tailEnd"), "type")).toBe("triangle");
  expect(all(group, "prstGeom").map((node) => attr(node, "prst"))).toEqual(["roundRect", "bentConnector3", "rect"]);
  expect(all(group, "t").map((node) => node.textContent)).toEqual(["Beach", "Reef"]);
  expect(all(second, "xfrm").map((node) => attr(node, "rot"))).toContain("-750000");
});

test("[SLIDE-43] picture bytes, crop and descriptions survive, including static drawings and frames", async () => {
  const pictures = all(slide, "pic");
  expect(pictures).toHaveLength(4);
  for (const picture of pictures) {
    expect(order(picture)).toBe("nvPicPr blipFill spPr");
    expect(order(one(picture, "blipFill"))).toBe("blip srcRect stretch");
    expect(attr(one(picture, "cNvPr"), "descr")).toBe('Sunrise & "surf"');
    expect(["l", "t", "r", "b"].map((side) => attr(one(picture, "srcRect"), side))).toEqual(["12500", "0", "6250", "25000"]);
  }
  const images = await Promise.all(deck.file(/\.png$/u).map((image) => image.async("uint8array")));
  expect(images).toHaveLength(1);
  for (const image of images) expect(image).toEqual(new Uint8Array(landscape));
});

test("[SLIDE-43] merged table cells occupy every slot and keep their widths, heights, borders and fill", () => {
  expect(order(one(second, "graphicFrame"))).toBe("nvGraphicFramePr xfrm graphic");
  const table = one(second, "tbl");
  expect(order(table)).toBe("tblPr tblGrid tr tr tr");
  expect(all(table, "gridCol").map((col) => attr(col, "w"))).toEqual(["876300", "933450", "1047750"]);
  expect(attr(one(table, "tr"), "h")).toBe("438150");
  expect(order(one(table, "tc"))).toBe("txBody tcPr");
  expect(order(one(table, "tcPr"))).toBe("lnL lnR lnT lnB solidFill");
  expect(["marL", "marT", "marR", "marB"].map((key) => attr(one(table, "tcPr"), key))).toEqual(["0", "0", "0", "0"]);
  expect(attr(one(table, "lnB"), "w")).toBe("19050");
  expect(all(table, "tc").map((cell) => cell.getAttribute("gridSpan"))).toEqual(["2", null, null, "2", null, null, null, null, null]);
  expect(all(table, "tc").map((cell) => cell.getAttribute("rowSpan"))).toEqual(["2", "2", null, null, null, null, null, null, null]);
  expect(attr(one(table, "tc"), "gridSpan")).toBe("2");
  expect(attr(one(table, "tc"), "rowSpan")).toBe("2");
  expect(all(table, "tc").map((cell) => [attr(cell, "hMerge"), attr(cell, "vMerge")])).toEqual([
    ["false", "false"], ["true", "false"], ["false", "false"],
    ["false", "true"], ["true", "true"], ["false", "false"],
    ["false", "false"], ["false", "false"], ["false", "false"],
  ]);
  expect(all(table, "t").map((t) => t.textContent)).toEqual(["Visits", "12", "15", "May", "June", "July"]);
});

test("[SLIDE-43] native chart marks reference real cells with the same labels, values and gaps as their caches", async () => {
  const charts = await Promise.all(deck.file(/^ppt\/charts\/chart.*\.xml$/u).map((part) => xml(deck, part.name)));
  expect(charts.map((chart) => order(one(chart, "plotArea")))).toEqual(["barChart catAx valAx", "lineChart catAx valAx", "lineChart catAx valAx", "areaChart catAx valAx"]);
  const chart = charts.find((doc) => all(doc, "barChart").length === 1);
  assert(chart);
  expect(order(chart.documentElement)).toBe("chart externalData");
  expect(order(one(chart, "barChart"))).toBe("barDir grouping ser ser dLbls overlap axId axId");
  expect(order(one(chart, "ser"))).toBe("idx order tx spPr cat val");
  expect(attr(one(chart, "grouping"), "val")).toBe("stacked");
  expect(order(one(one(chart, "valAx"), "scaling"))).toBe("orientation max min");
  expect(order(one(chart, "chart"))).toBe("title autoTitleDeleted plotArea legend");
  expect(one(chart, "title").textContent).toBe("Birds by habitat");
  expect(["autoTitleDeleted", "legendPos", "barDir", "showVal", "overlap", "min", "max", "autoUpdate"].map((name) => attr(one(chart, name), "val"))).toEqual(["false", "t", "col", "1", "100", "0", "40", "0"]);
  expect(charts.flatMap((doc) => all(doc, "noFill"))).toHaveLength(2);
  expect(all(chart, "f").map((f) => f.textContent)).toEqual(["Data!$B$1", "Data!$A$2:$A$4", "Data!$B$2:$B$4", "Data!$C$1", "Data!$A$2:$A$4", "Data!$C$2:$C$4"]);
  expect(all(chart, "numCache").map((cache) => all(cache, "v").map((v) => v.textContent))).toEqual([["12", "15", "28"], ["15", "8"]]);
  const book = deck.file(/\.xlsx$/u)[0];
  assert(book);
  const data = await JSZip.loadAsync(await book.async("uint8array"));
  expect(attr(one(await xml(data, "xl/workbook.xml"), "sheet"), "name")).toBe("Data");
  const sheet = await xml(data, "xl/worksheets/sheet1.xml");
  expect(all(sheet, "c").map((c) => [attr(c, "r"), c.textContent])).toEqual([
    ["A1", "Month"], ["B1", "Beach"], ["C1", "Reef"], ["A2", "May"], ["B2", "12"], ["C2", "15"],
    ["A3", "June"], ["B3", "15"], ["A4", "July"], ["B4", "28"], ["C4", "8"],
  ]);
});

test("[SLIDE-43] hostile text stays text and only valid web and mail links are external relationships", async () => {
  const unsafe = ["mailto:", "http:example.org", "https://bad.test/a b", "https://[bad", "xxmailto:x", "http://bad.test/\u007F", "file:///etc/passwd", "javascript:alert(1)", "data:,bad", "//evil.test", "https://", "https://host/\0"];
  const safe = ["https://a.test/?one=1&two=2", "http://b.test/", "mailto:a@example.org"];
  const runs = [...safe, ...unsafe].map((href) => ({ text: "go", href, size: 16 }));
  const id = '"><intruder/>&';
  const { bytes, notices } = await writePptx({ ...sample, slides: [{ id: "S", elements: [{
    kind: "text", id, box: { x: 0, y: 0, width: 100, height: 20 },
    paragraphs: [{ runs: [{ text: "<&> ' \"\0\u000B\uFFFF\uD800🌊", font: id, size: 14 }, ...runs] }],
  }] }] });
  const zip = await JSZip.loadAsync(bytes);
  const page = await xml(zip, "ppt/slides/slide1.xml");
  expect(all(page, "intruder")).toHaveLength(0);
  expect(attr(one(page, "latin"), "typeface")).toBe(id);
  expect(one(page, "t").textContent).toBe("<&> ' \"����🌊");
  const links = await xml(zip, "ppt/slides/_rels/slide1.xml.rels");
  expect(all(links, "Relationship").filter((node) => node.getAttribute("TargetMode") === "External").map((node) => attr(node, "Target"))).toEqual(safe);
  expect(all(page, "hlinkClick")).toHaveLength(3);
  expect(notices).toEqual([
    { slide: "S", element: id, loss: "Replaced characters forbidden in XML" },
    ...unsafe.map(() => ({ slide: "S", element: id, loss: "Removed unsafe or invalid link" })),
  ]);
});

test("[SLIDE-43] native presets, line direction and arrowheads survive fractional and negative coordinates", async () => {
  const box = { x: -4, y: 2.5, width: 12, height: 24 };
  const presets = ["ellipse", "diamond", "triangle", "arrow", "star", "callout"] as const;
  const shapes = presets.map((shape): LaidOutElement => ({ id: shape, box, kind: "shape", shape }));
  const lines = (["curve", "straight"] as const).map((route): LaidOutElement => ({
    kind: "line", id: route, box, route, flipX: true, flipY: false, head: "end", stroke: { color: "accent2", width: 1, style: "dotted" },
  }));
  const result = await writePptx({ ...sample, slides: [{ id: "presets", elements: [...shapes, ...lines] }] });
  const page = await xml(await JSZip.loadAsync(result.bytes), "ppt/slides/slide1.xml");
  expect(result.notices).toEqual([]);
  expect(all(page, "prstGeom").map((node) => attr(node, "prst"))).toEqual([
    "ellipse", "diamond", "triangle", "rightArrow", "star5", "wedgeRectCallout", "curvedConnector3", "straightConnector1",
  ]);
  const line = one(page, "cxnSp");
  expect(attr(one(line, "xfrm"), "flipH")).toBe("true");
  expect(attr(one(line, "off"), "x")).toBe("-38100");
  expect(attr(one(line, "off"), "y")).toBe("23813");
  expect(attr(one(line, "headEnd"), "type")).toBe("none");
  expect(attr(one(line, "tailEnd"), "type")).toBe("triangle");
  expect(attr(one(line, "ln"), "cap")).toBe("rnd");
  expect(attr(one(line, "prstDash"), "val")).toBe("sysDot");
});
