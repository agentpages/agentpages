import type { Chart } from "@agentpages/prose";
import { svgElement, svgHolding } from "./svg.js";

const [WIDTH, HEIGHT, LEFT, RIGHT, BOTTOM] = [640, 320, 52, 16, 28];

/** How many colours the series of a chart take in turn. */
const COLOURS = 6;

/** Where a chart draws, and how its numbers map to heights. */
interface Frame {
  chart: Chart;
  top: number;
  bottom: number;
  band: number;
  low: number;
  high: number;
}

interface Span {
  name: string;
  from: number;
  to: number;
  cells: (string | number)[];
}

/** The value of each series under each row: where its mark starts and ends. */
const spansOf = (frame: Frame): Span[][] => {
  const base: number[] = [];
  return frame.chart.spec.y.map((name) => {
    const col = frame.chart.header.indexOf(name);
    return frame.chart.rows.map((cells, row) => {
      const value = Number(cells[col]);
      const from = frame.chart.spec.stacked === true ? (base[row] ?? 0) : 0;
      base[row] = from + value;
      return { name, from, to: from + value, cells };
    });
  });
};

const niceStep = (span: number): number => {
  const power = 10 ** Math.floor(Math.log10(span / 4));
  return [1, 2, 5].map((step) => step * power).find((step) => span / step <= 5) ?? power * 10;
};

const rangeOf = (chart: Chart, spans: Span[][]): [number, number] => {
  if (chart.spec.range !== undefined) return chart.spec.range;
  const values = spans.flatMap((column) => column.flatMap(({ from, to }) => [from, to]));
  const [low, high] = [Math.min(0, ...values), Math.max(...values)];
  const step = niceStep(high > low ? high - low : 1);
  return [Math.floor(low / step) * step, Math.max(Math.ceil(high / step) * step, low + step)];
};

const yOf = ({ top, bottom, low, high }: Frame, value: number): number => bottom - ((Math.min(high, Math.max(low, value)) - low) / (high - low)) * (bottom - top);

const xOf = ({ band }: Frame, row: number): number => LEFT + band * (row + 0.5);

/** What a person sees over a mark: its row, its series and its value. */
const marked = (mark: SVGElement, { frame, series, row, name, cells }: { frame: Frame; series: number; row: number; name: string; cells: (string | number)[] }): SVGElement => {
  const value = cells[frame.chart.header.indexOf(name)];
  mark.classList.add("mark", `series-${String(series % COLOURS)}`);
  mark.dataset.row = String(row + 1);
  mark.dataset.series = name;
  mark.append(svgHolding("title", { children: [`${String(cells[frame.chart.header.indexOf(frame.chart.spec.x)])} · ${name}: ${String(value)}`] }));
  return mark;
};

const barsOf = (frame: Frame, spans: Span[][]): SVGElement[] => {
  const groups = frame.chart.spec.stacked === true ? 1 : spans.length;
  const width = (frame.band * 0.8) / groups;
  return spans.flatMap((column, series) =>
    column.map(({ name, from, to, cells }, row) => {
      const x = LEFT + frame.band * (row + 0.1) + (groups === 1 ? 0 : series * width);
      const [y, end] = [yOf(frame, Math.max(from, to)), yOf(frame, Math.min(from, to))];
      return marked(svgElement("rect", { x, y, width: Math.max(1, width - 1), height: Math.max(0, end - y) }), { frame, series, row, name, cells });
    }),
  );
};

const pointsOf = (frame: Frame, spans: Span[][]): SVGElement[] =>
  spans.flatMap((column, series) => column.map(({ name, to, cells }, row) => marked(svgElement("circle", { cx: xOf(frame, row), cy: yOf(frame, to), r: 4 }), { frame, series, row, name, cells })));

const pathOf = (frame: Frame, points: [number, number][]): string => points.map(([row, value], at) => `${at === 0 ? "M" : "L"}${String(xOf(frame, row))},${String(yOf(frame, value))}`).join("");

const linesOf = (frame: Frame, { spans, isArea }: { spans: Span[][]; isArea: boolean }): SVGElement[] =>
  spans.map((column, series) => {
    const top = pathOf(frame, column.map(({ to }, row) => [row, to]));
    const bottom = pathOf(frame, column.map(({ from }, row): [number, number] => [row, from]).toReversed()).replace("M", "L");
    const line = svgElement("path", { d: isArea ? `${top}${bottom}Z` : top, class: isArea ? "area" : "line" });
    line.classList.add(`series-${String(series % COLOURS)}`);
    return line;
  });

const marksOf = (frame: Frame): SVGElement[] => {
  const spans = spansOf(frame);
  const { mark } = frame.chart.spec;
  if (mark === "bar") return barsOf(frame, spans);
  if (mark === "point") return pointsOf(frame, spans);
  return [...linesOf(frame, { spans, isArea: mark === "area" }), ...pointsOf(frame, spans)];
};

const textAt = (words: string, attrs: Record<string, string | number>): SVGElement => svgHolding("text", { attrs, children: [words] });

const axesOf = (frame: Frame): SVGElement[] => {
  const step = niceStep(frame.high - frame.low);
  const ticks = Array.from({ length: Math.round((frame.high - frame.low) / step) + 1 }, (_, at) => frame.low + at * step);
  const every = Math.ceil(frame.chart.rows.length / 12);
  return [
    ...ticks.flatMap((tick) => [
      svgElement("line", { x1: LEFT, x2: WIDTH - RIGHT, y1: yOf(frame, tick), y2: yOf(frame, tick), class: tick === 0 ? "axis" : "grid" }),
      textAt(String(Number(tick.toPrecision(6))), { x: LEFT - 6, y: yOf(frame, tick) + 4, "text-anchor": "end" }),
    ]),
    ...frame.chart.rows
      .map((row, at) => ({ row, at }))
      .filter(({ at }) => at % every === 0)
      .map(({ row, at }) => textAt(String(row[frame.chart.header.indexOf(frame.chart.spec.x)]), { x: xOf(frame, at), y: frame.bottom + 18, "text-anchor": "middle" })),
  ];
};

const legendOf = (chart: Chart): SVGElement[] =>
  chart.spec.y.length < 2
    ? []
    : chart.spec.y.flatMap((name, series) => {
        const x = LEFT + series * 120;
        return [svgElement("rect", { x, y: HEIGHT - 12, width: 10, height: 10, class: `swatch series-${String(series % COLOURS)}` }), textAt(name, { x: x + 14, y: HEIGHT - 3 })];
      });

const frameOf = (chart: Chart): Frame => {
  const top = chart.spec.title === undefined ? 12 : 36;
  const bottom = HEIGHT - BOTTOM - (chart.spec.y.length < 2 ? 0 : 18);
  const [low, high] = rangeOf(chart, spansOf({ chart, top, bottom, band: 1, low: 0, high: 1 }));
  return { chart, top, bottom, band: (WIDTH - LEFT - RIGHT) / Math.max(1, chart.rows.length), low, high };
};

/** Draws a chart as SVG, in the colours of the page's theme, with each mark saying its row, its series and its value. */
export const chartOf = (chart: Chart): SVGElement => {
  const frame = frameOf(chart);
  const { title } = chart.spec;
  const svg = svgHolding("svg", {
    attrs: { viewBox: `0 0 ${String(WIDTH)} ${String(HEIGHT)}`, role: "img", class: "chart", "aria-label": title ?? `${chart.spec.y.join(", ")} by ${chart.spec.x}` },
    children: [...(title === undefined ? [] : [textAt(title, { x: LEFT, y: 18, class: "title" })]), ...axesOf(frame), ...marksOf(frame), ...legendOf(chart)],
  });
  return svg;
};
