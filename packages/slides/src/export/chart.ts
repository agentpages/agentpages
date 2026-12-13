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

const options = ({ title, range, mark = "bar", axis = true, stacked = false, labels = false }: ElementAttributes) => ({
  mark, axis, stacked, labels, ...(title !== undefined && { title }), ...(range && { range }),
});

export const chartOf = (element: Element, { theme, attributes, csv, palette, losses }: ChartInput): LaidOutChart | undefined => {
  const plot = plotOf(csv, { attributes, theme, room: roomOf(element) });
  if (plot === undefined) return undefined;
  const series = ({ bars, colour, name }: Series): ChartSeries => {
    const values: (number | null)[] = plot.names.map(() => null);
    for (const bar of bars) values[bar.row] = bar.value;
    return { name, color: palette.ink(colour), values };
  };
  const [first, ...rest] = plot.series.map(series);
  const [label, ...labels] = plot.names;
  if (first === undefined || label === undefined) throw new Error("Chart has no series");
  if (attributes.unit !== undefined) losses.push("Chart units");
  if (attributes.highlight !== undefined) losses.push("Chart highlight");
  return {
    kind: "chart", ...options(attributes),
    category: plot.category, categories: [label, ...labels], series: [first, ...rest],
  };
};
