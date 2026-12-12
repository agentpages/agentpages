import { makeSvg } from "../../dom/make.js";
import { heightOf, middleAt, type ChartPlot, said, widthOf } from "./plot.js";

interface Words {
  at: [x: number, y: number];
  anchor: "start" | "middle" | "end";
  weight?: number;
  opacity?: number;
  fill?: string;
}

/** Words of a chart, in the font and the colour of the chart. */
export const wordsAt = (text: string, { at: [x, y], anchor, weight, opacity, fill = "currentColor" }: Words): SVGElement =>
  makeSvg("text", { attributes: { x, y, "text-anchor": anchor, fill, "font-weight": weight, opacity }, children: [text] });

const titleOf = ({ attributes: { title }, font }: ChartPlot): SVGElement[] => (title === undefined ? [] : [wordsAt(title, { at: [0, font], anchor: "start", weight: 600 })]);

/** The name of each column beside its colour, when there is more than one. */
const legendOf = ({ series, attributes, font, left }: ChartPlot): SVGElement[] => {
  if (series.length < 2) return [];
  const y = (attributes.title === undefined ? 0 : font * 1.9) + font;
  let x = left;
  return series.flatMap(({ name, colour }) => {
    const start = x;
    x += font * 2.2 + widthOf(name, font);
    return [
      makeSvg("rect", { attributes: { x: start, y: y - font * 0.75, width: font * 0.8, height: font * 0.8, rx: 3, fill: colour } }),
      wordsAt(name, { at: [start + font * 1.1, y], anchor: "start" }),
    ];
  });
};

const sideOf = (plot: ChartPlot): SVGElement[] => {
  const { attributes, scale, left, width, font } = plot;
  if (attributes.axis === false) return [];
  return scale.ticks.flatMap((tick) => {
    const y = heightOf(plot, tick);
    const line = { x1: left, x2: width, y1: y, y2: y, stroke: "currentColor", "stroke-opacity": tick === 0 ? 0.6 : 0.18, "stroke-width": tick === 0 ? 2 : 1 };
    return [makeSvg("line", { attributes: line }), wordsAt(said(tick, attributes), { at: [left - font * 0.5, y + font * 0.35], anchor: "end", opacity: 0.75 })];
  });
};

/** The names along the bottom, as many as there is room for. */
const bottomOf = (plot: ChartPlot): SVGElement[] => {
  const { names, band, font, height } = plot;
  const every = Math.ceil(Math.max(band, ...names.map((name) => widthOf(name, font))) / band);
  return names.flatMap((name, row) => (row % every === 0 ? [wordsAt(name, { at: [middleAt(plot, row), height - font * 0.4], anchor: "middle", opacity: 0.85 })] : []));
};

/** All of a chart but its numbers. */
export const aroundOf = (plot: ChartPlot): SVGElement[] => [...titleOf(plot), ...legendOf(plot), ...sideOf(plot), ...bottomOf(plot)];
