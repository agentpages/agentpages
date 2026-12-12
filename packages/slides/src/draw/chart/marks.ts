import { makeSvg } from "../../dom/make.js";
import { wordsAt } from "./around.js";
import { heightOf, middleAt, type Plot, said } from "./plot.js";
import type { Bar, Series } from "./series.js";

/** How much of the place of a row its bars fill. */
const FILLED = 0.72;

/** A column of numbers, and which one it is. */
interface Nth {
  series: Series;
  at: number;
}

const barOf = ({ series, attributes: { stacked }, left, band }: Plot, { row, at }: { row: number; at: number }): { x: number; width: number } => {
  const beside = stacked === true ? 1 : series.length;
  const width = (band * FILLED) / beside;
  return { x: left + band * (row + (1 - FILLED) / 2) + (stacked === true ? 0 : at * width), width };
};

const barsOf = (plot: Plot, { series, at }: Nth): SVGElement[] =>
  series.bars.map(({ row, from, to }) => {
    const { x, width } = barOf(plot, { row, at });
    const [start, end] = [heightOf(plot, from), heightOf(plot, to)];
    const { highlight } = plot.attributes;
    const fill = highlight === undefined || highlight === plot.names[row] ? series.colour : plot.colourAt(1);
    return makeSvg("rect", { attributes: { x, y: Math.min(start, end), width: Math.max(1, width - 3), height: Math.abs(end - start), fill } });
  });

const along = (plot: Plot, points: readonly [row: number, value: number][]): string => points.map(([row, value]) => `${String(middleAt(plot, row))} ${String(heightOf(plot, value))}`).join("L");

const areaOf = (plot: Plot, { bars, colour }: Series): SVGElement => {
  const edge = [...bars.map(({ row, to }): [number, number] => [row, to]), ...bars.toReversed().map(({ row, from }): [number, number] => [row, from])];
  return makeSvg("path", { attributes: { d: `M${along(plot, edge)}Z`, fill: colour, "fill-opacity": 0.35 } });
};

const lineOf = (plot: Plot, { bars, colour }: Series): SVGElement =>
  makeSvg("path", { attributes: { d: `M${along(plot, bars.map(({ row, to }) => [row, to]))}`, fill: "none", stroke: colour, "stroke-width": 5, "stroke-linejoin": "round" } });

const pointsOf = (plot: Plot, { bars, colour }: Series): SVGElement[] =>
  bars.map(({ row, to }) => makeSvg("circle", { attributes: { cx: middleAt(plot, row), cy: heightOf(plot, to), r: 7, fill: colour } }));

/** Black or white, whichever reads better on a colour that is hex. */
const inkOn = (colour: string): string => {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16));
  return red * 0.3 + green * 0.59 + blue * 0.11 > 150 ? "#111111" : "#ffffff";
};

const inBar = (plot: Plot, { bar: { row, from, to, value }, colour }: { bar: Bar; colour: string }): SVGElement =>
  wordsAt(said(value, plot.attributes), { at: [middleAt(plot, row), (heightOf(plot, from) + heightOf(plot, to)) / 2 + plot.font * 0.35], anchor: "middle", fill: inkOn(colour) });

const above = (plot: Plot, { x, value, shown }: { x: number; value: number; shown: number }): SVGElement =>
  wordsAt(said(shown, plot.attributes), { at: [x, heightOf(plot, value) - plot.font * 0.5], anchor: "middle", weight: 600 });

/** The numbers on a chart: over what shows each, or in it with the sum over all when they are stacked. */
const labelsOf = (plot: Plot, { series, at }: Nth): SVGElement[] => {
  const { mark = "bar", stacked } = plot.attributes;
  if (stacked === true) {
    const isLast = at === plot.series.length - 1;
    return series.bars.flatMap((bar) => [inBar(plot, { bar, colour: series.colour }), ...(isLast ? [above(plot, { x: middleAt(plot, bar.row), value: bar.to, shown: bar.to })] : [])]);
  }
  return series.bars.map(({ row, to, value }) => {
    const { x, width } = barOf(plot, { row, at });
    return above(plot, { x: mark === "bar" ? x + width / 2 : middleAt(plot, row), value: to, shown: value });
  });
};

const shownAs = (plot: Plot, nth: Nth): SVGElement[] => {
  const { mark = "bar" } = plot.attributes;
  if (mark === "bar") return barsOf(plot, nth);
  return [...(mark === "area" ? [areaOf(plot, nth.series)] : []), ...(mark === "point" ? [] : [lineOf(plot, nth.series)]), ...pointsOf(plot, nth.series)];
};

/** The numbers of a chart as it shows them. */
export const marksOf = (plot: Plot): SVGElement[] => {
  const all = plot.series.map((series, at): Nth => ({ series, at }));
  return [...all.flatMap((nth) => shownAs(plot, nth)), ...(plot.attributes.labels === true ? all.flatMap((nth) => labelsOf(plot, nth)) : [])];
};
