import type { ElementAttributes, Theme } from "@agentpages/deck";
import { type Scale, scaleOf } from "./scale.js";
import { coloursOf, type Series, seriesOf } from "./series.js";
import { tableOf } from "./table.js";

/** The room that a chart has, in px, and the size of its words. */
export interface Room {
  width: number;
  height: number;
  font: number;
}

/** A chart as it is drawn: what it says, and where that goes. */
export interface ChartPlot extends Room {
  attributes: ElementAttributes;
  series: Series[];
  /** What stands along the bottom. */
  names: string[];
  category: string;
  scale: Scale;
  left: number;
  top: number;
  bottom: number;
  /** The width of the place of one row. */
  band: number;
}

/** A number as it is read, with what stands before and after it. */
export const said = (value: number, { unit: [before, after] = ["", ""] }: ElementAttributes): string => {
  const written = value.toLocaleString("en-US", { maximumFractionDigits: 4, signDisplay: "negative" });
  return written.startsWith("-") ? `-${before}${written.slice(1)}${after}` : `${before}${written}${after}`;
};

/** About how wide some words are. */
export const widthOf = (words: string, font: number): number => words.length * font * 0.6;

const sideWidth = ({ ticks }: Scale, { attributes, font }: { attributes: ElementAttributes; font: number }): number =>
  attributes.axis === false ? 0 : Math.max(...ticks.map((tick) => widthOf(said(tick, attributes), font))) + font * 0.6;

const topOf = ({ title, labels }: ElementAttributes, { font, isMany }: { font: number; isMany: boolean }): number =>
  font * ((title === undefined ? 0.7 : 1.9) + (isMany ? 1.7 : 0) + (labels === true ? 1 : 0));

/** Lays a chart out. Undefined when it has no numbers to show. */
export const plotOf = (csv: string, { attributes, theme, room }: { attributes: ElementAttributes; theme: Theme; room: Room }): ChartPlot | undefined => {
  const table = tableOf(csv);
  const { x, stacked = false, range } = attributes;
  const named = x === undefined ? 0 : table.header.indexOf(x);
  const y = attributes.y ?? table.header.filter((_, column) => column !== named);
  const series = seriesOf(table, { names: y, isStacked: stacked, colourAt: coloursOf(attributes, theme) });
  const ends = series.flatMap(({ bars }) => bars.map(({ to }) => to));
  if (ends.length === 0) return undefined;
  const scale = scaleOf(ends, range);
  const left = sideWidth(scale, { attributes, font: room.font });
  return {
    ...room,
    attributes,
    series,
    category: table.header[named] ?? "",
    names: table.rows.map((cells) => cells[named] ?? ""),
    scale,
    left,
    top: topOf(attributes, { font: room.font, isMany: y.length > 1 }),
    bottom: room.height - room.font * 1.8,
    band: (room.width - left) / table.rows.length,
  };
};

/** Where a number is, from the top. One outside the scale is at its edge. */
export const heightOf = ({ scale: { low, high }, top, bottom }: ChartPlot, value: number): number => bottom - ((Math.min(high, Math.max(low, value)) - low) / (high - low)) * (bottom - top);

/** The middle of the place of a row. */
export const middleAt = ({ left, band }: ChartPlot, row: number): number => left + band * (row + 0.5);
