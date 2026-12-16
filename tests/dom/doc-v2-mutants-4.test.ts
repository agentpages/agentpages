import { expect, test } from "vitest";
import { agentAt, aloneStoring, seeded } from "../support/doc-company.ts";
import { atEnd, fence } from "../support/markdown.ts";

const drawCharts = async (...sources: string[]): Promise<SVGElement[]> => {
  const doc = await aloneStoring(seeded(41));
  const person = doc.people[0]?.opened;
  if (person === undefined) throw new Error("No editor.");
  const agent = agentAt(doc, 800);
  await agent.edit(atEnd(sources.map((source) => fence("chart", source)).join("\n\n")));
  await doc.rest();
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  return [...person.element.querySelectorAll<SVGElement>("svg.chart")];
};

const pick = (svg: SVGElement | undefined, selector: string): Element[] =>
  svg === undefined ? [] : [...svg.querySelectorAll(selector)];

const attrsOf = (elements: Element[], names: string[]): (string | null)[][] =>
  elements.map((element) => names.map((name) => element.getAttribute(name)));

const textsOf = (elements: Element[]): (string | null)[] => elements.map(({ textContent }) => textContent);

const allElements = (svg: SVGElement | undefined): boolean =>
  svg !== undefined && [...svg.childNodes].every((node) => node.nodeType === 1);

const svgAttrs = (svg: SVGElement | undefined, names: string[]): (string | null)[] =>
  names.map((name) => svg?.getAttribute(name) ?? null);

test("[DOC-47] single-series untitled bar chart renders exact frame, axes, bars, and no title or legend", async () => {
  const [svg] = await drawCharts('{"mark": "bar", "x": "Q", "y": ["N"]}\n\nQ,N\nA,10\nB,100');

  expect(svgAttrs(svg, ["viewBox", "role", "class", "aria-label"])).toStrictEqual(["0 0 640 320", "img", "chart", "N by Q"]);
  expect(allElements(svg)).toBe(true);
  expect(pick(svg, "text.title, rect.swatch, circle, path")).toStrictEqual([]);
  expect(attrsOf(pick(svg, "line"), ["x1", "x2", "y1", "y2", "class"])).toStrictEqual([
    ["52", "624", "292", "292", "axis"],
    ["52", "624", "236", "236", "grid"],
    ["52", "624", "180", "180", "grid"],
    ["52", "624", "124", "124", "grid"],
    ["52", "624", "68", "68", "grid"],
    ["52", "624", "12", "12", "grid"],
  ]);
  expect(textsOf(pick(svg, 'text[text-anchor="end"]'))).toStrictEqual(["0", "20", "40", "60", "80", "100"]);
  expect(attrsOf(pick(svg, 'text[text-anchor="end"]'), ["x", "y"])).toStrictEqual([["46", "296"], ["46", "240"], ["46", "184"], ["46", "128"], ["46", "72"], ["46", "16"]]);
  expect(textsOf(pick(svg, 'text[text-anchor="middle"]'))).toStrictEqual(["A", "B"]);
  expect(attrsOf(pick(svg, 'text[text-anchor="middle"]'), ["x", "y"])).toStrictEqual([["195", "310"], ["481", "310"]]);
  expect(attrsOf(pick(svg, "rect.mark"), ["x", "y", "width", "height", "class", "data-row", "data-series"])).toStrictEqual([
    ["80.6", "264", "227.8", "28", "mark series-0", "1", "N"],
    ["366.6", "12", "227.8", "280", "mark series-0", "2", "N"],
  ]);
  expect(textsOf(pick(svg, "rect.mark > title"))).toStrictEqual(["A · N: 10", "B · N: 100"]);
});

test("[DOC-47] multi-series titled unstacked and untitled stacked bar charts position bars and legends", async () => {
  const [grouped, stacked] = await drawCharts(
    '{"mark": "bar", "x": "Q", "y": ["A", "B"], "title": "Rev", "stacked": false}\n\nQ,A,B\nX,20,40\nY,10,30',
    '{"mark": "bar", "x": "Q", "y": ["A", "B"], "stacked": true}\n\nQ,A,B\nX,20,30\nY,10,40',
  );

  expect(grouped?.getAttribute("aria-label")).toBe("Rev");
  expect(textsOf(pick(grouped, "text.title"))).toStrictEqual(["Rev"]);
  expect(attrsOf(pick(grouped, "text.title"), ["x", "y"])).toStrictEqual([["52", "18"]]);
  expect(attrsOf(pick(grouped, "line"), ["y1"])).toStrictEqual([["274"], ["214.5"], ["155"], ["95.5"], ["36"]]);
  expect(attrsOf(pick(grouped, "rect.mark"), ["x", "y", "width", "height", "class"])).toStrictEqual([
    ["80.6", "155", "113.4", "119", "mark series-0"],
    ["366.6", "214.5", "113.4", "59.5", "mark series-0"],
    ["195", "36", "113.4", "238", "mark series-1"],
    ["481", "95.5", "113.4", "178.5", "mark series-1"],
  ]);
  expect(attrsOf(pick(grouped, "rect.swatch"), ["x", "y", "width", "height", "class"])).toStrictEqual([
    ["52", "308", "10", "10", "swatch series-0"],
    ["172", "308", "10", "10", "swatch series-1"],
  ]);
  expect(textsOf(pick(grouped, 'text:not([text-anchor]):not(.title)'))).toStrictEqual(["A", "B"]);
  expect(attrsOf(pick(grouped, 'text:not([text-anchor]):not(.title)'), ["x", "y"])).toStrictEqual([["66", "317"], ["186", "317"]]);
  expect(stacked?.getAttribute("aria-label")).toBe("A, B by Q");
  expect(attrsOf(pick(stacked, "rect.mark"), ["x", "y", "width", "height", "class"])).toStrictEqual([
    ["80.6", "169.2", "227.8", "104.80000000000001", "mark series-0"],
    ["366.6", "221.6", "227.8", "52.400000000000006", "mark series-0"],
    ["80.6", "12", "227.8", "157.2", "mark series-1"],
    ["366.6", "12", "227.8", "209.6", "mark series-1"],
  ]);
});

test("[DOC-47] negative values, all-zero series, and explicit clamped range compute exact ticks and positions", async () => {
  const [signed, zeroed, clamped] = await drawCharts(
    '{"mark": "bar", "x": "Q", "y": ["N"]}\n\nQ,N\nA,-15\nB,25',
    '{"mark": "bar", "x": "Q", "y": ["N"]}\n\nQ,N\nA,0\nB,0',
    '{"mark": "point", "x": "Q", "y": ["N"], "range": [10, 50]}\n\nQ,N\nA,0\nB,30\nC,80',
  );

  expect(textsOf(pick(signed, 'text[text-anchor="end"]'))).toStrictEqual(["-20", "-10", "0", "10", "20", "30"]);
  expect(attrsOf(pick(signed, "line"), ["class"])).toStrictEqual([["grid"], ["grid"], ["axis"], ["grid"], ["grid"], ["grid"]]);
  expect(attrsOf(pick(signed, "rect.mark"), ["y", "height"])).toStrictEqual([["180", "84"], ["40", "140"]]);
  expect(textsOf(pick(zeroed, 'text[text-anchor="end"]'))).toStrictEqual(["0", "0.05", "0.1", "0.15", "0.2"]);
  expect(attrsOf(pick(zeroed, "rect.mark"), ["y", "height"])).toStrictEqual([["292", "0"], ["292", "0"]]);
  expect(textsOf(pick(clamped, 'text[text-anchor="end"]'))).toStrictEqual(["10", "20", "30", "40", "50"]);
  expect(pick(clamped, "rect.mark, path")).toStrictEqual([]);
  expect(attrsOf(pick(clamped, "circle.mark"), ["cy", "r", "class", "data-row"])).toStrictEqual([
    ["292", "4", "mark series-0", "1"],
    ["152", "4", "mark series-0", "2"],
    ["12", "4", "mark series-0", "3"],
  ]);
});

test("[DOC-47] line, stacked area, and dense rows render exact paths, points, and thinned x-axis labels", async () => {
  const many = Array.from({ length: 13 }, (_, at) => `R${String(at)},${String(at + 1)}`).join("\n");
  const [line, area, dense] = await drawCharts(
    '{"mark": "line", "x": "Q", "y": ["A", "B"]}\n\nQ,A,B\nX,10,20\nY,30,40',
    '{"mark": "area", "x": "Q", "y": ["A", "B"], "stacked": true}\n\nQ,A,B\nX,10,20\nY,20,30',
    `{"mark": "point", "x": "Q", "y": ["N"]}\n\nQ,N\n${many}`,
  );

  expect(pick(line, "rect.mark")).toStrictEqual([]);
  expect(attrsOf(pick(line, "path"), ["class", "d"])).toStrictEqual([
    ["line series-0", "M195,208.5L481,77.5"],
    ["line series-1", "M195,143L481,12"],
  ]);
  expect(attrsOf(pick(line, "circle.mark"), ["cx", "cy", "r", "class"])).toStrictEqual([
    ["195", "208.5", "4", "mark series-0"],
    ["481", "77.5", "4", "mark series-0"],
    ["195", "143", "4", "mark series-1"],
    ["481", "12", "4", "mark series-1"],
  ]);
  expect(attrsOf(pick(area, "path"), ["class", "d"])).toStrictEqual([
    ["area series-0", "M195,221.6L481,169.2L481,274L195,274Z"],
    ["area series-1", "M195,116.80000000000001L481,12L481,169.2L195,221.6Z"],
  ]);
  expect(pick(area, "circle.mark")).toHaveLength(4);
  expect(textsOf(pick(dense, 'text[text-anchor="middle"]'))).toStrictEqual(["R0", "R2", "R4", "R6", "R8", "R10", "R12"]);
});
