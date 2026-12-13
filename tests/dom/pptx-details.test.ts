import { writePptx, type LaidOutElement } from "@agentpages/pptx";
import JSZip from "jszip";
import { assert, expect, test } from "vitest";
import { sample, survey } from "../support/pptx.ts";
import { all, attr, example, one, order, xml } from "../support/pptx-xml.ts";

const { deck, slide, second } = await example();
const box = { x: 8, y: 20, width: 125, height: 35 };

const exported = async (elements: LaidOutElement[]) => {
  const result = await writePptx({ ...sample, slides: [{ id: "page", elements }] });
  const zip = await JSZip.loadAsync(result.bytes);
  return { zip, page: await xml(zip, "ppt/slides/slide1.xml"), notices: result.notices };
};

test("[SLIDE-43] masters use a preserved blank layout and separate placeholders for the slide and its notes", async () => {
  const main = await xml(deck, "ppt/presentation.xml");
  expect(attr(one(main, "sldMasterId"), "id")).toBe("2147483648");
  expect(all(main, "sldId").map((item) => attr(item, "id"))).toEqual(["256", "257", "258"]);
  expect(["cx", "cy"].map((key) => attr(one(main, "notesSz"), key))).toEqual(["6858000", "9144000"]);
  const master = await xml(deck, "ppt/slideMasters/slideMaster1.xml");
  expect(attr(one(master, "sldLayoutId"), "id")).toBe("2147483649");
  const map = one(master, "clrMap");
  expect(["bg1", "tx1", "bg2", "tx2"].map((key) => attr(map, key))).toEqual(["lt1", "dk1", "lt2", "dk2"]);
  const layout = await xml(deck, "ppt/slideLayouts/slideLayout1.xml");
  expect(attr(layout.documentElement, "type")).toBe("blank");
  expect(attr(layout.documentElement, "preserve")).toBe("true");
  expect(order(one(slide, "clrMapOvr"))).toBe("masterClrMapping");
  expect(order(one(second, "cSld"))).toBe("spTree");
  expect(attr(slide.documentElement, "show")).toBe("true");
  const notes = await xml(deck, "ppt/notesMasters/notesMaster1.xml");
  expect(all(notes, "ph").map((ph) => attr(ph, "idx"))).toEqual(["0", "1"]);
  expect(all(notes, "off").map((node) => [attr(node, "x"), attr(node, "y")])).toEqual([["457200", "457200"], ["457200", "4572000"]]);
  expect(all(notes, "ext").map((node) => [attr(node, "cx"), attr(node, "cy")])).toEqual([["5943600", "3657600"], ["5943600", "4114800"]]);
  expect(all(notes, "txBody")).toHaveLength(0);
  expect(deck.file(/^ppt\/notesSlides\/notesSlide\d+.xml$/u)).toHaveLength(1);
});

test("[SLIDE-43] theme format lists contain three usable styles and the fonts cover all script groups", async () => {
  const doc = await xml(deck, "ppt/theme/theme1.xml");
  expect(doc.documentElement.namespaceURI).toBe("http://schemas.openxmlformats.org/drawingml/2006/main");
  expect(attr(doc.documentElement, "name")).toBe("Deck");
  expect(order(one(doc, "fontScheme"))).toBe("majorFont minorFont");
  expect(["majorFont", "minorFont"].map((name) => order(one(doc, name)))).toEqual(["latin ea cs", "latin ea cs"]);
  expect(order(one(doc, "fmtScheme"))).toBe("fillStyleLst lnStyleLst effectStyleLst bgFillStyleLst");
  expect(all(doc, "ln").map((node) => attr(node, "w"))).toEqual(["6350", "12700", "19050"]);
  expect(all(doc, "effectLst")).toHaveLength(3);
  expect(["fillStyleLst", "bgFillStyleLst"].map((name) => all(one(doc, name), "solidFill").length)).toEqual([3, 3]);
  expect(all(doc, "schemeClr").map((color) => attr(color, "val"))).toEqual(Array.from({ length: 9 }, () => "phClr"));
  const colors = Array.from(one(doc, "clrScheme").children, (slot) => [slot.localName, attr(one(slot, "srgbClr"), "val")]);
  expect(colors).toEqual(Object.entries(sample.theme.colors).map(([key, value]) => [key, value.slice(1)]));
});

test("[SLIDE-43] script, emphasis, alignment, hard breaks and the ninth list level remain editable", async () => {
  const { notices, page } = await exported([{ id: "type", kind: "text", box, paragraphs: [
    { align: "justify", runs: [{ text: "a\r\nb\rc", size: 16, bold: true, italic: true, underline: true, strike: true, script: "super" }] },
    { align: "right", list: { kind: "bullet", depth: 8 }, lineSpacing: { multiple: 132 }, runs: [{ text: "d", size: 12, script: "sub" }] },
    { align: "center", list: { kind: "number", depth: 10 }, runs: [] },
    { lineSpacing: { px: 2112 }, runs: [{ text: "e", size: 20, href: "HTTPS://EXAMPLE.COM", underline: false }] },
  ] }]);
  expect(notices).toEqual([{ slide: "page", element: "type", loss: "List depth limited to nine levels" }]);
  expect(order(page.documentElement)).toBe("cSld clrMapOvr");
  expect(order(one(page, "bodyPr"))).toBe("noAutofit");
  expect(["lIns", "tIns", "rIns", "bIns"].map((key) => attr(one(page, "bodyPr"), key))).toEqual(["0", "0", "0", "0"]);
  expect(attr(one(page, "cNvSpPr"), "txBox")).toBe("true");
  const props = all(page, "pPr");
  expect(props.map(order)).toEqual(["buNone", "lnSpc buChar", "buAutoNum", "lnSpc buNone"]);
  expect(props.map((node) => attr(node, "algn"))).toEqual(["just", "r", "ctr", "l"]);
  expect(props.slice(1, 3).map((node) => ["lvl", "marL", "indent"].map((key) => attr(node, key)))).toEqual([["8", "2057400", "-228600"], ["8", "2057400", "-228600"]]);
  expect(attr(one(page, "spcPts"), "val")).toBe("158400");
  expect(attr(one(page, "spcPct"), "val")).toBe("13200000");
  expect(order(one(page, "p"))).toBe("pPr r br r br r");
  expect(all(page, "t").map((node) => node.textContent)).toEqual(["a", "b", "c", "d", "e"]);
  expect(["b", "i", "u", "strike"].map((key) => attr(one(page, "rPr"), key))).toEqual(["true", "true", "sng", "sngStrike"]);
  expect(all(page, "rPr").map((node) => node.getAttribute("baseline"))).toEqual(["30000", "30000", "30000", "-25000", null]);
  expect(all(page, "rPr").map((node) => attr(node, "u"))).toEqual(["sng", "sng", "sng", "none", "none"]);
  expect(attr(one(page, "latin"), "typeface")).toBe("+mn-lt");
  expect(attr(one(page, "schemeClr"), "val")).toBe("dk1");
  const link = one(slide, "hlinkClick").parentElement;
  assert(link);
  expect(attr(link, "u")).toBe("sng");
  expect(attr(link, "strike")).toBe("noStrike");
});

test("[SLIDE-43] XML preserves legal Unicode and whitespace in attributes and reports forbidden characters at their source", async () => {
  const body = "A\nB\tC\rD'\"<>&";
  const text = "\t \uD7FF\uE000\uFFFD\u{10000}\u{10FFFF}";
  const { bytes, notices } = await writePptx({ ...sample, theme: { ...sample.theme, fonts: { heading: "\u0000", body } },
    slides: [{ id: "one", notes: "first\r\nsecond\rthird", elements: [
      { id: "txt", kind: "text", alt: "\u0001", box, paragraphs: [{ runs: [{ text, size: 14, font: body }] }] },
    ] }, { id: "two", elements: [] }] });
  const zip = await JSZip.loadAsync(bytes);
  const page = await xml(zip, "ppt/slides/slide1.xml");
  expect(attr(one(page, "latin"), "typeface")).toBe(body);
  expect(one(page, "t").textContent).toBe(text);
  expect(attr(one(one(page, "sp"), "cNvPr"), "descr")).toBe("�");
  expect(await zip.file("ppt/theme/theme1.xml")?.async("string")).toContain("A&#10;B&#9;C&#13;D&apos;&quot;&lt;&gt;&amp;");
  const notes = await xml(zip, "ppt/notesSlides/notesSlide1.xml");
  expect(all(notes, "t").map((node) => node.textContent)).toEqual(["first", "second", "third"]);
  const loss = "Replaced characters forbidden in XML";
  expect(notices).toEqual([{ slide: "one", element: null, loss }, { slide: "two", element: null, loss }, { slide: "one", element: "txt", loss }]);
});

test("[SLIDE-43] native axes cross each other and marker-only series have no connecting line", async () => {
  const charts = await Promise.all(deck.file(/^ppt\/charts\/chart.*\.xml$/u).map((file) => xml(deck, file.name)));
  const [bar, line, points, area] = charts;
  assert(bar);
  assert(line);
  assert(points);
  assert(area);
  expect(charts.map((doc) => attr(one(doc, "grouping"), "val"))).toEqual(["stacked", "standard", "standard", "standard"]);
  expect(charts.map((doc) => order(one(doc, "ser")))).toEqual([
    "idx order tx spPr cat val", "idx order tx spPr marker cat val", "idx order tx spPr marker cat val", "idx order tx spPr cat val",
  ]);
  expect(order(one(line, "ln"))).toBe("solidFill");
  expect(order(one(points, "ln"))).toBe("noFill");
  expect(order(one(area, "spPr"))).toBe("solidFill");
  expect(order(one(points, "marker"))).toBe("symbol size spPr");
  expect(attr(one(points, "symbol"), "val")).toBe("circle");
  expect(attr(one(points, "size"), "val")).toBe("7");
  for (const chart of charts) {
    expect(chart.documentElement.namespaceURI).toBe("http://schemas.openxmlformats.org/drawingml/2006/chart");
    const values = (key: string) => all(chart, key).map((node) => attr(node, "val"));
    expect(values("axId")).toEqual(["1", "2", "1", "2"]);
    expect(values("crossAx")).toEqual(["2", "1"]);
    expect(values("axPos")).toEqual(["b", "l"]);
    expect(values("orientation")).toEqual(["minMax", "minMax"]);
    expect(values("delete")).toEqual(["false", "false"]);
    expect(values("order")).toEqual(["0", "1"]);
    expect(values("idx")).toEqual(["0", "1"]);
    expect(values("ptCount")).toEqual(["1", "3", "3", "1", "3", "3"]);
    expect(all(chart, "numCache").map((cache) => all(cache, "pt").map((point) => attr(point, "idx")))).toEqual([["0", "1", "2"], ["0", "2"]]);
    expect(order(one(chart, "catAx"))).toBe("axId scaling delete axPos crossAx");
    expect(order(one(one(chart, "catAx"), "scaling"))).toBe("orientation");
  }
});

const chartIn = (zip: JSZip) => {
  const [part] = zip.file(/^ppt\/charts\/chart.*\.xml$/u);
  assert(part);
  return xml(zip, part.name);
};

test("[SLIDE-43] a single unnamed plot can hide the value axis without adding labels, range or legend", async () => {
  const { zip, page } = await exported([{ kind: "chart", id: "plot", box, axis: false, mark: "bar", category: "X", categories: survey.categories, series: [survey.series[0]] }]);
  expect(attr(one(page, "graphicData"), "uri")).toBe("http://schemas.openxmlformats.org/drawingml/2006/chart");
  expect(attr(one(second, "graphicData"), "uri")).toBe("http://schemas.openxmlformats.org/drawingml/2006/table");
  const doc = await chartIn(zip);
  expect(order(one(doc, "chart"))).toBe("autoTitleDeleted plotArea");
  expect(attr(one(doc, "autoTitleDeleted"), "val")).toBe("true");
  expect(order(one(doc, "barChart"))).toBe("barDir grouping ser axId axId");
  expect(attr(one(doc, "grouping"), "val")).toBe("clustered");
  expect(all(doc, "delete").map((node) => attr(node, "val"))).toEqual(["false", "true"]);
  expect(all(doc, "scaling").map(order)).toEqual(["orientation", "orientation"]);
});

test("[SLIDE-43] wide charts keep absolute references and store user labels as literal spreadsheet strings", async () => {
  const extra = Array.from({ length: 26 }, (_, at) => ({ name: String(at), color: "accent2", values: [-0.25] } as const));
  const { notices, zip } = await exported([{
    kind: "chart", id: "wide", box, mark: "line", category: " A\0 ", categories: ["=1+1 _x0041_ _xFaCe_ _xzzzz_"],
    title: "<counts>&\0", series: [{ name: "x\0y", color: "#ABCDEF", values: [null] }, ...extra],
  }]);
  expect(notices).toEqual(Array.from({ length: 3 }, () => ({ slide: "page", element: "wide", loss: "Replaced characters forbidden in XML" })));
  const chart = await chartIn(zip);
  expect(one(chart, "title").textContent).toBe("<counts>&�");
  expect(all(chart, "f").slice(-6).map((node) => node.textContent)).toEqual([
    "Data!$AA$1", "Data!$A$2:$A$2", "Data!$AA$2:$AA$2", "Data!$AB$1", "Data!$A$2:$A$2", "Data!$AB$2:$AB$2",
  ]);
  const [book] = zip.file(/\.xlsx$/u);
  assert(book);
  const sheet = await xml(await JSZip.loadAsync(await book.async("uint8array")), "xl/worksheets/sheet1.xml");
  expect(sheet.documentElement.namespaceURI).toBe("http://schemas.openxmlformats.org/spreadsheetml/2006/main");
  expect(all(sheet, "row").map((row) => attr(row, "r"))).toEqual(["1", "2"]);
  expect(attr(one(sheet, "c"), "t")).toBe("inlineStr");
  expect(attr(one(sheet, "t"), "xml:space")).toBe("preserve");
  expect(all(sheet, "f")).toHaveLength(0);
  const cells = new Map(all(sheet, "c").map((cell) => [attr(cell, "r"), cell.textContent]));
  expect(cells.get("A1")).toBe(" A� ");
  expect(cells.get("B1")).toBe("x�y");
  expect(cells.get("A2")).toBe("=1+1 _x005F_x0041_ _x005F_xFaCe_ _xzzzz_");
  expect(cells.has("B2")).toBe(false);
  expect(cells.get("AB2")).toBe("-0.25");
});

test("[SLIDE-43] explicit stroke styles, wrapped angles and a missing end preserve the remaining geometry", async () => {
  const { page, notices } = await exported([
    { kind: "shape", id: "a", shape: "ellipse", box, rotation: 390, fill: { gradient: "linear", angle: -450, stops: ["#11223300", "#445566ff"] } },
    { kind: "shape", id: "b", shape: "rect", box, fill: { gradient: "linear", angle: 20, stops: ["accent3", "lt1", "dk1"] } },
    { kind: "line", id: "c", box, flipY: true, head: "start", route: "straight", stroke: { color: "accent5", width: 0 },
      from: { element: "a", site: 0 }, to: { element: "gone", site: 1 } },
    { kind: "line", id: "d", box, head: "none", route: "curve", stroke: { color: "dk1", width: 2112, style: "solid" } },
  ]);
  expect(notices.map((n) => n.loss)).toEqual(["Gradient with more than two stops reduced to its first color", "Missing end connection to gone"]);
  expect(attr(one(page, "xfrm"), "rot")).toBe("1800000");
  expect(attr(one(page, "lin"), "ang")).toBe("16200000");
  expect(all(page, "srgbClr").map((node) => attr(node, "val"))).toEqual(["112233", "445566"]);
  expect(all(page, "alpha").map((node) => attr(node, "val"))).toEqual(["0", "100000"]);
  expect(all(page, "schemeClr").map((node) => attr(node, "val"))).toEqual(["accent3", "accent5", "dk1"]);
  expect(all(page, "sp").map(order)).toEqual(["nvSpPr spPr", "nvSpPr spPr"]);
  expect(attr(one(page, "cNvSpPr"), "txBox")).toBe("false");
  expect(attr(one(page, "stCxn"), "idx")).toBe("0");
  expect(all(page, "endCxn")).toHaveLength(0);
  expect(attr(one(one(page, "cxnSp"), "xfrm"), "flipV")).toBe("true");
  expect(all(page, "headEnd").map((node) => attr(node, "type"))).toEqual(["triangle", "none"]);
  expect(all(page, "tailEnd").map((node) => attr(node, "type"))).toEqual(["none", "none"]);
  expect(all(page, "cxnSp").map((node) => attr(one(node, "ln"), "w"))).toEqual(["0", "20116800"]);
  expect(attr(one(one(page, "cxnSp"), "ln"), "cap")).toBe("flat");
  expect(attr(one(page, "prstDash"), "val")).toBe("solid");
});

const edge = (width: number) => ({ width, color: "dk1" } as const);

test("[SLIDE-43] a table preserves the four independent pens, including the absence of a fill", async () => {
  const borders = { left: edge(1), right: edge(2), top: edge(3), bottom: edge(4) };
  const { page } = await exported([{ kind: "table", id: "border", box, widths: [125], rows: [{ height: 35, cells: [{ paragraphs: [], borders }] }] }]);
  const props = one(page, "tcPr");
  expect(order(props)).toBe("lnL lnR lnT lnB noFill");
  expect(["lnL", "lnR", "lnT", "lnB"].map((key) => attr(one(props, key), "w"))).toEqual(["9525", "19050", "28575", "38100"]);
  expect(order(one(page, "txBody"))).toBe("bodyPr lstStyle p");
  expect(order(one(page, "p"))).toBe("");
  expect(one(page, "xfrm").prefix).toBe("p");
});

test("[SLIDE-43] pictures without an explicit crop use the whole source and keep their original image types", async () => {
  const photo = { box, kind: "picture", alt: "Original", bytes: new Uint8Array([255, 216, 255, 217]) } as const;
  const { page, notices, zip } = await exported([
    { ...photo, id: "jpg", mediaType: "image/jpeg" },
    { ...photo, id: "gif", mediaType: "image/gif", bytes: new TextEncoder().encode("GIF89a") },
  ]);
  expect(notices).toEqual([]);
  expect(all(page, "srcRect").map((rect) => rect.attributes.length)).toEqual([0, 0]);
  expect(all(page, "fillRect")).toHaveLength(2);
  const types = await xml(zip, "[Content_Types].xml");
  const media = all(types, "Override").filter((part) => attr(part, "PartName").startsWith("/ppt/media/"));
  expect(media.map((node) => attr(node, "ContentType"))).toEqual(["image/jpeg", "image/gif"]);
  expect(media.map((node) => attr(node, "PartName").split(".").at(-1))).toEqual(["jpeg", "gif"]);
  expect(all(page, "blip").map((node) => attr(node, "r:embed"))).toEqual(["rId2", "rId3"]);
  expect(all(page, "pic").map((pic) => order(one(pic, "spPr")))).toEqual(["xfrm prstGeom ln", "xfrm prstGeom ln"]);
});

test("[SLIDE-43] an empty text box and a bare preset remain distinct, with no default outline or background", async () => {
  const { page } = await exported([
    { kind: "text", box, id: "empty", paragraphs: [] },
    { kind: "shape", shape: "rect", id: "bare", box },
  ]);
  expect(all(page, "txBody")).toHaveLength(1);
  expect(order(one(page, "txBody"))).toBe("bodyPr lstStyle p");
  expect(all(page, "spPr").map(order)).toEqual(["xfrm prstGeom noFill ln", "xfrm prstGeom noFill ln"]);
  expect(all(page, "ln").map(order)).toEqual(["noFill", "noFill"]);
  expect(all(page, "prstGeom").map(order)).toEqual(["avLst", "avLst"]);
  expect(all(page, "nvSpPr").map(order)).toEqual(["cNvPr cNvSpPr nvPr", "cNvPr cNvSpPr nvPr"]);
  expect(all(page, "cNvSpPr").map((props) => attr(props, "txBox"))).toEqual(["true", "false"]);
  expect(one(page, "xfrm").prefix).toBe("a");
  expect(all(page, "xfrm").map((transform) => attr(transform, "rot"))).toEqual(["0", "0"]);
});

test("[SLIDE-43] group child coordinates use the same origin and scale as their parent", () => {
  const group = one(slide, "grpSp");
  const transform = one(group, "xfrm");
  for (const name of ["off", "chOff"]) {
    expect(["x", "y"].map((key) => attr(one(transform, name), key))).toEqual(["5191125", "1381125"]);
  }
  for (const name of ["ext", "chExt"]) {
    expect(["cx", "cy"].map((key) => attr(one(transform, name), key))).toEqual(["3333750", "361950"]);
  }
  expect(order(one(group, "nvGrpSpPr"))).toBe("cNvPr cNvGrpSpPr nvPr");
  const connector = one(group, "cxnSp");
  expect(order(one(connector, "nvCxnSpPr"))).toBe("cNvPr cNvCxnSpPr nvPr");
  expect(order(one(connector, "cNvCxnSpPr"))).toBe("stCxn endCxn");
  expect(attr(one(connector, "prstDash"), "val")).toBe("dash");
});

test("[SLIDE-43] text frame margins use EMUs and signed spacing uses hundredths of a point even alongside a link", async () => {
  const { page } = await exported([{ kind: "text", id: "inset", box, anchor: "bottom", wrap: false,
    insets: { left: 1, right: 2, top: 3, bottom: 4 },
    paragraphs: [{ runs: [{ text: "X", size: 12, href: "https://example.com", letterSpacing: -0.5 }, { text: "Y", size: 24, letterSpacing: 1.25 }] }],
  }]);
  const body = one(page, "bodyPr");
  expect(["lIns", "rIns", "tIns", "bIns"].map((side) => attr(body, side))).toEqual(["9525", "19050", "28575", "38100"]);
  expect(attr(body, "anchor")).toBe("b");
  expect(attr(body, "wrap")).toBe("none");
  expect(order(body)).toBe("noAutofit");
  expect(all(page, "rPr").map((r) => attr(r, "spc"))).toEqual(["-37", "94"]);
  expect(order(one(page, "rPr"))).toBe("solidFill latin hlinkClick");
  expect(attr(one(slide, "bodyPr"), "wrap")).toBe("square");
  expect(attr(one(slide, "bodyPr"), "anchor")).toBe("t");
});
