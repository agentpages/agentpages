import type { ChartSeries, LaidOutChart } from "../model/deck.js";
import { solid } from "../drawing/paint.js";
import { type Archive } from "../office/archive.js";
import { Relationships } from "../office/relationships.js";
import { A, C, clean, escapeXml, type Loss, R, tag } from "../office/xml.js";
import { column, workbook } from "./workbook.js";

const reference = (range: string, data: { str: readonly string[] } | { num: readonly (number | null)[] }): string => {
  const kind = "str" in data ? "str" : "num";
  const values = "str" in data ? data.str : data.num;
  const points = values.map((value, idx) => value === null ? "" : tag("c:pt", { idx, $: tag("c:v", { $: escapeXml(String(value)) }) }));
  const cache = tag(`c:${kind}Cache`, { $: tag("c:ptCount", { val: values.length }) + points.join("") });
  return tag(`c:${kind}Ref`, { $: tag("c:f", { $: `Data!${range}` }) + cache });
};

const look = (mark: LaidOutChart["mark"], { color }: ChartSeries): string => {
  const fill = solid(color);
  if (mark === "bar" || mark === "area") return tag("c:spPr", { $: fill });
  const line = tag("a:ln", { $: mark === "point" ? "<a:noFill/>" : fill });
  const marker = '<c:symbol val="circle"/><c:size val="7"/>' + tag("c:spPr", { $: fill });
  return tag("c:spPr", { $: line }) + tag("c:marker", { $: marker });
};

const seriesOf = ({ mark, series, categories }: LaidOutChart): string => {
  const range = (letter: string): string => `$${letter}$2:$${letter}$${String(categories.length + 1)}`;
  const names = tag("c:cat", { $: reference(range("A"), { str: categories }) });
  return series.map((one, val) => {
    const letter = column(val + 1);
    const title = tag("c:tx", { $: reference(`$${letter}$1`, { str: [one.name] }) });
    const values = tag("c:val", { $: reference(range(letter), { num: one.values }) });
    return tag("c:ser", { $: tag("c:idx", { val }) + tag("c:order", { val }) + title + look(mark, one) + names + values });
  }).join("");
};

const axis = (kind: "cat" | "val", { range, axis: visible }: LaidOutChart): string => {
  const category = kind === "cat";
  const ends = category || range === undefined ? "" : tag("c:max", { val: range[1] }) + tag("c:min", { val: range[0] });
  const scaling = tag("c:scaling", { $: '<c:orientation val="minMax"/>' + ends });
  const position = tag("c:delete", { val: !category && visible === false }) + tag("c:axPos", { val: category ? "b" : "l" });
  return tag(`c:${kind}Ax`, { $: tag("c:axId", { val: category ? 1 : 2 }) + scaling + position + tag("c:crossAx", { val: category ? 2 : 1 }) });
};

const groupingOf = (bar: boolean, stacked: boolean): string => tag("c:grouping", { val: stacked ? "stacked" : bar ? "clustered" : "standard" });

const plot = (chart: LaidOutChart): string => {
  const { mark, stacked = false, labels = false } = chart;
  const bar = mark === "bar";
  const direction = bar ? '<c:barDir val="col"/>' : "";
  const grouping = groupingOf(bar, stacked);
  const numbers = labels ? '<c:dLbls><c:showVal val="1"/></c:dLbls>' : "";
  const overlap = bar && stacked ? '<c:overlap val="100"/>' : "";
  const ids = '<c:axId val="1"/><c:axId val="2"/>';
  const marks = tag(`c:${mark === "point" ? "line" : mark}Chart`, { $: direction + grouping + seriesOf(chart) + numbers + overlap + ids });
  return tag("c:plotArea", { $: marks + axis("cat", chart) + axis("val", chart) });
};

const chartXml = (chart: LaidOutChart, id: string): string => {
  const title = chart.title === undefined ? "" : tag("c:title", {
    $: `<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escapeXml(chart.title)}</a:t></a:r></a:p></c:rich></c:tx>`,
  });
  const legend = chart.series.length > 1 ? '<c:legend><c:legendPos val="t"/></c:legend>' : "";
  const body = tag("c:chart", { $: title + tag("c:autoTitleDeleted", { val: chart.title === undefined }) + plot(chart) + legend });
  const data = tag("c:externalData", { "r:id": id, $: '<c:autoUpdate val="0"/>' });
  return tag("c:chartSpace", { "xmlns:c": C, "xmlns:a": A, "xmlns:r": R, $: body + data });
};

const dataOf = (input: LaidOutChart, loss: Loss): LaidOutChart => {
  const { range, categories, series, title } = input;
  if (range !== undefined && range[0] >= range[1]) throw new RangeError("Invalid axis range");
  for (const { values } of series) {
    if (values.length !== categories.length || values.some((v) => v !== null && !Number.isFinite(v))) throw new RangeError("Invalid series");
  }
  const named = (one: ChartSeries): ChartSeries => ({ ...one, name: clean(one.name, loss) });
  const label = (value: string): string => clean(value, loss);
  return {
    ...input, ...(title !== undefined && { title: label(title) }), category: label(input.category),
    categories: [label(categories[0]), ...categories.slice(1).map(label)],
    series: [named(series[0]), ...series.slice(1).map(named)],
  };
};

export const chartOf = (input: LaidOutChart, { archive, key, loss }: { archive: Archive; key: string; loss: Loss }): string => {
  const chart = dataOf(input, loss);
  const file = `embeddings/data${key}.xlsx`;
  const links = new Relationships();
  const data = chartXml(chart, links.add("package", `../${file}`));
  archive.part(`ppt/${file}`, { type: "spreadsheetml.sheet", data: workbook(chart) });
  const path = `charts/chart${key}.xml`;
  archive.part(`ppt/${path}`, { type: "drawingml.chart+xml", links, data });
  return `../${path}`;
};
