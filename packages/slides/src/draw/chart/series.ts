import type { ElementAttributes, Theme } from "@agentpages/deck";
import type { Table } from "./table.js";

const COLOURS = ["#3366cc", "#e07a3f", "#3a9a6b", "#a24fa3", "#c9a227", "#5b6770"] as const;

/** One number of a chart: from where to where it is drawn, and how it was written. */
export interface Bar {
  row: number;
  from: number;
  to: number;
  value: number;
}

/** One column of numbers. A cell that is no number is left out. */
export interface Series {
  name: string;
  colour: string;
  bars: Bar[];
}

const namedColour = (colour: string, { colors }: Theme): string => colors[colour.slice("var(--".length, -1)] ?? colour;

/** The colours of a chart, as hex. They go round when there are more columns than colours. */
export const coloursOf = ({ colors }: ElementAttributes, theme: Theme): ((at: number) => string) => {
  const all = colors === undefined || colors.length === 0 ? COLOURS : colors.map((colour) => namedColour(colour, theme));
  return (at) => all[at % all.length] ?? COLOURS[0];
};

/** The columns of numbers of a chart, each on top of the ones before it when they are stacked. */
export const seriesOf = ({ header, rows }: Table, { names, isStacked, colourAt }: { names: readonly string[]; isStacked: boolean; colourAt: (at: number) => string }): Series[] => {
  const tops = rows.map(() => 0);
  return names.map((name, at) => {
    const column = header.indexOf(name);
    const bars = rows.flatMap((cells, row): Bar[] => {
      const written = cells[column];
      const value = Number(written);
      if (written === undefined || written === "" || !Number.isFinite(value)) return [];
      const from = isStacked ? (tops[row] ?? 0) : 0;
      tops[row] = from + value;
      return [{ row, from, to: from + value, value }];
    });
    return { name, colour: colourAt(at), bars };
  });
};
