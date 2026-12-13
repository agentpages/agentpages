import { writePptx, type LaidOutElement } from "@agentpages/pptx";
import JSZip from "jszip";
import { expect, test } from "vitest";
import { sample, stroke, survey } from "./support/pptx.ts";

const write = (elements: LaidOutElement[]) => writePptx({ ...sample, slides: [{ id: "test", elements }] });

test("[SLIDE-43] repeated writes are byte identical down to the embedded workbooks", async () => {
  const { bytes, notices } = await writePptx(sample);
  expect(bytes).toEqual((await writePptx(sample)).bytes);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  expect(new Set(Object.values(zip.files).map(({ date }) => date.toISOString()))).toEqual(new Set(["1980-01-01T00:00:00.000Z"]));
  expect(notices).toEqual(["drawing", "frame", "video"].map((element) => ({ slide: "Fieldwork", element, loss: `${element} exported as a static picture` })));
});

const box = { x: 10, y: 20, width: 100, height: 50 };
const basic = { kind: "shape", id: "a", shape: "rect", box } satisfies LaidOutElement;

test("[SLIDE-43] losses identify the affected slide and element including unsupported presentation effects", async () => {
  const { notices } = await writePptx({ ...sample, slides: [{
    id: "A", transition: "move", unsupported: ["slide blur"], notes: "one\0two",
    elements: [
      { ...basic, fill: { gradient: "radial", stops: ["dk1", "lt1", "dk2"] }, unsupported: ["shadow", "reveal"] },
      { id: "b", kind: "line", box, head: "start", route: "curve", stroke, from: { element: "gone", site: 0 } },
      { id: "c", kind: "text", box, paragraphs: [{ runs: [], list: { depth: 9, kind: "number" } }] },
    ],
  }] });
  expect(notices.map(({ slide, element, loss }) => [slide, element, loss])).toEqual(expect.arrayContaining([
    ["A", null, "Move transition omitted"], ["A", null, "slide blur"], ["A", null, "Replaced characters forbidden in XML"],
    ["A", "a", "Gradient with more than two stops reduced to its first color"], ["A", "a", "shadow"], ["A", "a", "reveal"],
    ["A", "b", "Missing start connection to gone"], ["A", "c", "List depth limited to nine levels"],
  ]));
  expect(notices).toHaveLength(8);
});

test("[SLIDE-43] invalid measurements, ambiguous ids, impossible spans and inconsistent chart columns cannot make a broken file", async () => {
  const slide = { id: "one", elements: [] };
  await expect(writePptx({ ...sample, slides: [slide, slide] })).rejects.toThrow("Duplicate slide");
  await expect(write([basic, { kind: "group", box, id: "nested", children: [basic] }])).rejects.toThrow("Duplicate element");
  await expect(write([{ ...basic, box: { ...box, width: -1 } }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, rotation: Number.NaN }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, fill: "#invalid" }])).rejects.toThrow(TypeError);
  await expect(write([{ ...survey, box, id: "d", categories: ["only one"] }])).rejects.toThrow("Invalid series");
  await expect(write([{ kind: "table", id: "e", box, widths: [100], rows: [{ height: 50, cells: [{ paragraphs: [], rowspan: 2 }] }] }])).rejects.toThrow("span");
});

test("[SLIDE-43] only slide dimensions from one to 56 inches and nonnegative extents can be encoded", async () => {
  await expect(writePptx({ ...sample, width: 95 })).rejects.toThrow("904875 outside 914400…51206400");
  await expect(writePptx({ ...sample, height: 5377 })).rejects.toThrow(RangeError);
  await expect(writePptx({ ...sample, width: 96, height: 5376, slides: [] })).resolves.toMatchObject({ notices: [] });
  await expect(write([{ ...basic, stroke: { ...stroke, width: 2113 } }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, box: { ...box, height: -1 } }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, box: { ...box, x: Infinity } }])).rejects.toThrow("x");
});

test("[SLIDE-43] partial or malformed RGB and RGBA values are refused", async () => {
  const colors = ["#123", "#0123456", "#123456789", "#0A1B2Czz", "#0A1B2G", "#11111/", "#11111:", "#11111`"] as const;
  await Promise.all(colors.map(async (fill) => {
    await expect(write([{ ...basic, fill }])).rejects.toThrow(fill);
  }));
});

test("[SLIDE-43] an empty crop or a side outside the image cannot be exported", async () => {
  const photo = { box, kind: "picture", id: "crop", bytes: new Uint8Array([1]), alt: "", mediaType: "image/png" } as const;
  const crop = { left: 0, top: 0, right: 0, bottom: 0 };
  await expect(write([{ ...photo, crop: { ...crop, left: -0.1 } }])).rejects.toThrow(RangeError);
  await expect(write([{ ...photo, crop: { ...crop, bottom: 1.1 } }])).rejects.toThrow(RangeError);
  await expect(write([{ ...photo, crop: { ...crop, left: 0.4, right: 0.6 } }])).rejects.toThrow("Empty crop");
  await expect(write([{ ...photo, crop: { ...crop, top: 0.5, bottom: 0.5 } }])).rejects.toThrow("Empty crop");
  await expect(write([{ ...photo, crop: { ...crop, right: 0.8, left: 0.3 } }])).rejects.toThrow("Empty crop");
});

test("[SLIDE-43] connection sites and list levels count from zero in whole steps", async () => {
  const line = { id: "line", kind: "line", stroke, head: "none", route: "straight", box } as const;
  await Promise.all([-1, 1.5].map(async (value) => {
    const from = { element: basic.id, site: value };
    await expect(write([basic, { ...line, from }])).rejects.toThrow("Invalid connection site");
    await expect(write([{ ...basic, paragraphs: [{ runs: [], list: { kind: "number", depth: value } }] }])).rejects.toThrow("Invalid list depth");
  }));
});

test("[SLIDE-43] line spacing and type size respect DrawingML point and percentage limits", async () => {
  const runs = [{ text: "a", size: 0 }];
  await expect(write([{ ...basic, paragraphs: [{ runs }] }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, paragraphs: [{ runs: [], lineSpacing: { multiple: 133 } }] }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, paragraphs: [{ runs: [], lineSpacing: { px: 2113 } }] }])).rejects.toThrow(RangeError);
});

test("[SLIDE-43] a table must tile its grid exactly once, including across earlier row spans", async () => {
  const cell = { paragraphs: [] };
  const table = { id: "grid", box, kind: "table", widths: [1, 1] } as const;
  await expect(write([{ ...table, rows: [{ height: 1, cells: [cell] }] }])).rejects.toThrow("Incomplete row");
  await expect(write([{ ...table, rows: [{ height: 1, cells: [cell, cell, cell] }] }])).rejects.toThrow("Too many cells");
  await expect(write([{ ...table, rows: [
    { height: 1, cells: [cell, { ...cell, rowspan: 2 }] }, { height: 1, cells: [{ ...cell, colspan: 2 }] },
  ] }])).rejects.toThrow("Overlapping cells");
  await Promise.all([0, 1.5, 3].map(async (colspan) => {
    await expect(write([{ ...table, rows: [{ height: 1, cells: [{ ...cell, colspan }] }] }])).rejects.toThrow("Invalid table span");
  }));
});

test("[SLIDE-43] a chart needs finite numbers and an increasing axis range", async () => {
  const chart = { ...survey, box, id: "chart" };
  await expect(write([{ ...chart, range: [1, 1] }])).rejects.toThrow("Invalid axis range");
  await expect(write([{ ...chart, range: [3, 1] }])).rejects.toThrow("Invalid axis range");
  await expect(write([{ ...chart, series: [{ ...chart.series[0], values: [3, null, Infinity] }] }])).rejects.toThrow("Invalid series");
});

test("[SLIDE-43] duplicate slide and shape identities are type errors that identify the duplicated name", async () => {
  const page = { id: "Agenda", elements: [basic] };
  await expect(writePptx({ ...sample, slides: [page, page] })).rejects.toThrow(new TypeError("Duplicate slide Agenda"));
  await expect(write([basic, basic])).rejects.toThrow(new TypeError("Duplicate element a"));
  await expect(write([{ ...basic, fill: "#bad" }])).rejects.toThrow(new TypeError("#bad"));
});

test("[SLIDE-43] dimensions, sizes and angles cannot put negative or nonfinite values into unsigned OOXML fields", async () => {
  const cells = [{ paragraphs: [] }];
  const table = { id: "box", box, kind: "table" } as const;
  await expect(write([{ ...table, widths: [-0.1], rows: [{ height: 20, cells }] }])).rejects.toThrow(RangeError);
  await expect(write([{ ...table, widths: [10], rows: [{ height: -1, cells }] }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, stroke: { ...stroke, width: -1 } }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, fill: { gradient: "linear", angle: Infinity, stops: ["dk2", "lt2"] } }])).rejects.toThrow(new RangeError("ang"));
  await expect(write([{ ...survey, box, id: "axis", range: [0, Infinity] }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, paragraphs: [{ runs: [{ text: "too large", size: 5334 }] }] }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, paragraphs: [{ runs: [], lineSpacing: { px: -1 } }] }])).rejects.toThrow(RangeError);
  await expect(write([{ ...basic, paragraphs: [{ runs: [], lineSpacing: { multiple: -1 } }] }])).rejects.toThrow(RangeError);
});

test("[SLIDE-43] legal boundary values include hairlines, exactly one point, zero leading and a zero-sized box", async () => {
  const result = await write([{ ...basic, box: { ...box, width: 0, height: 0 }, stroke: { ...stroke, width: 0 }, paragraphs: [
    { runs: [{ text: "small", size: 4 / 3 }], lineSpacing: { multiple: 0 } },
    { runs: [{ text: "large", size: 16000 / 3 }], lineSpacing: { px: 0 } },
  ] }]);
  expect(result.notices).toEqual([]);
});

test("[SLIDE-43] invalid character spacing and nonfinite text insets are refused", async () => {
  await Promise.all([Number.NaN, -5334, 5334].map(async (letterSpacing) => {
    const runs = [{ text: "price", size: 24, letterSpacing }];
    await expect(write([{ ...basic, paragraphs: [{ runs }] }])).rejects.toThrow(RangeError);
  }));
  await expect(write([{ ...basic, paragraphs: [], insets: { top: Infinity } }])).rejects.toThrow(new RangeError("tIns"));
});
