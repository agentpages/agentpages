import type { Files } from "@agentpages/client";
import { type Chart, chartOf, chartRows, csvOf, drawingOf, type VisualLanguage, visualErrors } from "@agentpages/prose";
import { chartOf as chartDrawn } from "./chart.js";
import { drawingFrom, type Labelling } from "./drawing.js";
import { exhibitOf } from "./exhibit.js";
import { gridOf } from "./grid.js";
import { diagramOf, formulaOf } from "./loaded.js";
import type { ScriptSource } from "./scripts.js";

/** What drawing a visual needs from around it. */
export interface DrawPorts extends Labelling, ScriptSource {
  files?: Files;
  /** The element the drawing goes in, where a box to type a label in goes too. */
  within: HTMLElement;
  /** What every id of a drawing begins with: the drawing's own. */
  scope: string;
}

const checked = <T>(read: { ok: T } | { errors: string[] }): T => {
  if ("errors" in read) throw new Error(read.errors.join("\n"));
  return read.ok;
};

const fileText = async (files: Files | undefined, id: string): Promise<string> => {
  const got = await files?.get(id);
  if (got?.ok !== true) throw new Error(`The file ${id} of the page could not be read.`);
  return new TextDecoder().decode(got.value.bytes);
};

/** A chart, and a table of its rows that a person opens to see the data. */
const chartWithData = (chart: Chart): Node => {
  const data = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Data";
  data.append(summary, gridOf([chart.header, ...chart.rows]));
  const both = document.createElement("div");
  both.append(chartDrawn(chart), data);
  return both;
};

const chartFrom = async (source: string, { files }: DrawPorts): Promise<Node> => {
  const chart = checked(chartOf(source));
  const { file } = chart.spec;
  return chartWithData(file === undefined ? chart : checked(chartRows(chart.spec, await fileText(files, file))));
};

const check = (language: VisualLanguage, source: string): void => {
  const errors = visualErrors(language, source);
  if (errors.length > 0) throw new Error(errors.join("\n"));
};

const gridFrom = (source: string): Node => {
  const read = csvOf(source);
  if ("error" in read) throw new Error(read.error);
  const [width] = read.rows.map((row) => row.length);
  if (read.rows.some((row) => row.length !== width)) throw new Error(visualErrors("csv", source).join("\n"));
  return gridOf(read.rows);
};

const DRAWN: Record<VisualLanguage, (source: string, around: DrawPorts) => Node | Promise<Node>> = {
  chart: chartFrom,
  svg: (source, around) => drawingFrom(checked(drawingOf(source)), around),
  csv: gridFrom,
  latex: (source, around) => {
    check("latex", source);
    return formulaOf(source, around);
  },
  mermaid: (source, around) => {
    check("mermaid", source);
    return diagramOf(source, around);
  },
  markdown: exhibitOf,
};

/** Draws the source of a visual, or throws an error that says why it cannot. */
export const drawnOf = async (language: VisualLanguage, { source, around }: { source: string; around: DrawPorts }): Promise<Node> => {
  const drawn = await DRAWN[language](source, around);
  return drawn;
};
