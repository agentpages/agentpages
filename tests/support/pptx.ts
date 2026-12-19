import type { ChartSeries, LaidOutChart, LaidOutDeck, LaidOutElement, LaidOutImage, LaidOutTable, Paragraph, Pen } from "@agentpages/pptx";

const theme: LaidOutDeck["theme"] = {
  fonts: { heading: "Georgia", body: "Arial" },
  colors: {
    dk1: "#103332", lt1: "#ffffff", dk2: "#445965", lt2: "#d9f0e9",
    accent1: "#087470", accent2: "#ee8e34", accent3: "#ffcf5e", accent4: "#614acd", accent5: "#2475c2", accent6: "#b75229",
    hlink: "#2475c2", folHlink: "#614acd",
  },
};

export const landscape = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAICAIAAAB/FOjAAAAAMUlEQVR4nGO4+eElSYiBmhr+n4+DIKI0cJQUEKuBo6QAgrBrgMhhqsZEKBqIRyRrAADj9wEAcuOekQAAAABJRU5ErkJggg==", "base64");

const image = (kind: LaidOutImage["kind"], x: number): LaidOutElement => ({
  id: kind, kind, box: { x, y: 325, width: 210, height: 110 }, alt: 'Sunrise & "surf"', bytes: landscape, mediaType: "image/png",
  crop: { left: 0.125, top: 0, right: 0.0625, bottom: 0.25 },
});

export const stroke: Pen = { color: "accent1", width: 2, style: "dashed" };

const centered = (text: string): Paragraph[] => [{ align: "center", runs: [{ text, size: 24, bold: true }] }];

const processGroup: LaidOutElement = {
  kind: "group", id: "flow", box: { x: 545, y: 145, width: 350, height: 38 },
  children: [
    { kind: "shape", shape: "rounded", id: "dry", box: { x: 545, y: 145, width: 125, height: 38 }, fill: "lt2", paragraphs: centered("Beach") },
    { kind: "line", id: "path", box: { x: 670, y: 164, width: 100, height: 0 }, route: "elbow", stroke, head: "both",
      from: { element: "dry", site: 3 }, to: { element: "wet", site: 1 } },
    { kind: "shape", shape: "rect", id: "wet", box: { x: 770, y: 145, width: 125, height: 38 }, fill: "accent3", paragraphs: centered("Reef") },
  ],
};

const heading = (text: string): LaidOutElement => ({
  kind: "text", id: "title", box: { x: 40, y: 25, width: 900, height: 72 },
  paragraphs: [{ runs: [{ font: "+mj-lt", size: 48, text }] }],
});

const checklist: LaidOutElement = {
  kind: "text", id: "steps", box: { x: 40, y: 120, width: 480, height: 160 },
  paragraphs: [
    { list: { isOrdered: true, depth: 0 }, lineSpacing: { multiple: 1.25 },
      runs: [{ text: "Count ", size: 24, bold: true }, { text: "shorebirds", size: 24, italic: true, href: "https://example.org/?a=1&b=2" }] },
    { list: { isOrdered: false, depth: 1 }, lineSpacing: { px: 32 }, runs: [{ text: "Record each sighting\non the survey map", size: 20 }] },
  ],
};

const observations: LaidOutTable = {
  kind: "table", widths: [92, 98, 110],
  rows: [
    { height: 46, cells: [{ colspan: 2, rowspan: 2, paragraphs: centered("Visits"), fill: "lt2", borders: { bottom: stroke } }, { paragraphs: centered("12") }] },
    { height: 46, cells: [{ paragraphs: centered("15") }] },
    { height: 48, cells: [{ paragraphs: centered("May") }, { paragraphs: centered("June") }, { paragraphs: centered("July") }] },
  ],
};

export const box = { x: 8, y: 20, width: 125, height: 35 };

export const beach: ChartSeries = { name: "Beach", values: [12, 15, 28], color: "accent1" };

export const survey: LaidOutChart = {
  kind: "chart", mark: "bar", stacked: true, labels: true, title: "Birds by habitat", range: [0, 40],
  category: "Month", categories: ["May", "June", "July"],
  series: [beach, { name: "Reef", values: [15, null, 8], color: "accent2" }],
};

const alternative = (mark: "line" | "point" | "area", at: number): LaidOutElement => ({
  ...survey, mark, id: mark, title: mark, stacked: false, labels: false, box: { x: 24 + 310 * at, y: 140, width: 290, height: 310 },
});

const charts = (["line", "point", "area"] as const).map(alternative);

export const sample: LaidOutDeck = {
  width: 960, height: 540, theme,
  slides: [
    {
      id: "Fieldwork", notes: "Start at low tide.\nCheck wind & waves.", transition: "fade",
      background: { angle: 90, stops: ["lt1", "lt2"] },
      elements: [heading("The summer shorebird survey"), checklist, processGroup, image("picture", 30), image("drawing", 260), image("frame", 490), image("video", 720)],
    },
    {
      id: "Counts", transition: "push",
      elements: [
        heading("Three months on the coast"),
        { ...observations, id: "visits", box: { x: 40, y: 180, width: 300, height: 140 } },
        { ...survey, id: "counts", box: { x: 380, y: 110, width: 540, height: 390 } },
        { id: "badge", kind: "shape", shape: "star", box: { x: 160, y: 355, width: 60, height: 60 }, rotation: -12.5,
          fill: { stops: ["accent3", "#ee8e3480"] }, stroke },
      ],
    },
    { id: "Alternatives", skipped: true, elements: [heading("Other views"), ...charts] },
  ],
};
