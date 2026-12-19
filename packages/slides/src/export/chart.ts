import type { ElementAttributes, Theme } from "@agentpages/deck";
import type { ChartSeries, LaidOutChart } from "@agentpages/pptx";
import { roomOf } from "../draw/chart/chart.js";
import { plotOf } from "../draw/chart/plot.js";
import type { Series } from "../draw/chart/series.js";
import type { Paint } from "./paint.js";

interface ChartInput extends Paint {
  theme: Theme;
  attributes: ElementAttributes;
  csv: string;
}

export const chartOf = (element: Element, { theme, attributes, csv, palette, losses }: ChartInput): LaidOutChart | undefined => {
  const plot = plotOf(csv, { attributes, theme, room: roomOf(element) });
  if (plot === undefined) return undefined;
  const series = ({ bars, colour, name }: Series): ChartSeries => {
    const values: (number | null)[] = plot.names.map(() => null);
    for (const bar of bars) values[bar.row] = bar.value;
    return { name, color: palette.ink(colour), values };
  };
  const { title, range, mark = "bar", axis, stacked, labels, unit, highlight } = attributes;
  if (unit !== undefined) losses.push("Chart units");
  if (highlight !== undefined) losses.push("Chart highlight");
  return { kind: "chart", mark, title, range, axis, stacked, labels, category: plot.category, categories: plot.names, series: plot.series.map(series) };
};
