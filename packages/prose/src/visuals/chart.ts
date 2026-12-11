import { csvOf } from "./csv.js";

/** How a chart draws its rows. */
export const CHART_MARKS = ["bar", "line", "area", "point"] as const;

export type ChartMark = (typeof CHART_MARKS)[number];

/** The first lines of a chart: what to draw, from which columns. */
export interface ChartSpec {
  mark: ChartMark;
  /** The column along the bottom. */
  x: string;
  /** The columns of numbers, a series each. */
  y: string[];
  title?: string;
  /** Series on top of each other, for bars and areas. */
  stacked?: boolean;
  /** The lowest and highest value of the axis of numbers. */
  range?: [number, number];
  /** A CSV file of the page that holds the rows, in place of rows in the chart. */
  file?: string;
}

/** What a chart shows: its spec, and the rows under their header, the numbers of `y` read. */
export interface Chart {
  spec: ChartSpec;
  header: string[];
  rows: (string | number)[][];
}

type Checked<T> = { ok: T } | { errors: string[] };

const KEYS = ["mark", "x", "y", "title", "stacked", "range", "file"];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string");

const isRange = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === "number") && Number(value[0]) < Number(value[1]);

const FIELDS: Record<string, [(value: unknown) => boolean, string]> = {
  mark: [(value) => CHART_MARKS.some((mark) => mark === value), `one of ${CHART_MARKS.join(", ")}`],
  x: [(value) => typeof value === "string", "the name of a column"],
  y: [isStrings, "a list of names of columns"],
  title: [(value) => typeof value === "string", "words"],
  stacked: [(value) => typeof value === "boolean", "true or false"],
  range: [isRange, "[lowest, highest]"],
  file: [(value) => typeof value === "string", "the id of a CSV file of the page"],
};

const fieldErrors = (spec: Record<string, unknown>): string[] => [
  ...Object.keys(spec).filter((key) => !KEYS.includes(key)).map((key) => `\`${key}\` is no field of a chart: ${KEYS.join(", ")}.`),
  ...["mark", "x", "y"].filter((key) => !(key in spec)).map((key) => `\`${key}\` is missing.`),
  ...Object.entries(FIELDS)
    .filter(([key, [isValid]]) => key in spec && !isValid(spec[key]))
    .map(([key, [, wanted]]) => `\`${key}\` is ${JSON.stringify(spec[key])}: it is ${wanted}.`),
];

const isSpec = (spec: Record<string, unknown>): spec is Record<string, unknown> & ChartSpec => fieldErrors(spec).length === 0;

const specOf = (json: string): Checked<ChartSpec> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    return { errors: [`The first lines are no JSON object: ${error instanceof Error ? error.message : String(error)}.`] };
  }
  if (!isRecord(parsed)) return { errors: ["The first lines are no JSON object."] };
  return isSpec(parsed) ? { ok: parsed } : { errors: fieldErrors(parsed) };
};

const missingColumns = (spec: ChartSpec, header: string[]): string[] =>
  [spec.x, ...spec.y].filter((name) => !header.includes(name)).map((name) => `No column is named \`${name}\`. The columns are ${header.join(", ")}.`);

const isNumber = (value: string | undefined): boolean => value !== undefined && value.trim() !== "" && Number.isFinite(Number(value));

const cellErrors = (spec: ChartSpec, [header = [], ...rows]: string[][]): string[] =>
  rows.flatMap((row, at) => {
    const line = `Row ${String(at + 1)}`;
    if (row.length !== header.length) return [`${line} has ${String(row.length)} values, the header ${String(header.length)}.`];
    return spec.y.filter((name) => !isNumber(row[header.indexOf(name)])).map((name) => `${line}, \`${name}\`: "${String(row[header.indexOf(name)])}" is no number.`);
  });

const numbered = (spec: ChartSpec, header: string[]) => (row: string[]): (string | number)[] =>
  row.map((value, at) => (spec.y.includes(String(header[at])) ? Number(value) : value));

/** The rows of a chart, from comma-separated text with a header line, checked against its spec. */
export const chartRows = (spec: ChartSpec, csv: string): Checked<Chart> => {
  const read = csvOf(csv);
  if ("error" in read) return { errors: [read.error] };
  const [header = [], ...rows] = read.rows;
  const errors = [...missingColumns(spec, header), ...(rows.length === 0 ? ["There is a header but no row."] : [])];
  if (errors.length > 0) return { errors };
  const cells = cellErrors(spec, read.rows);
  return cells.length > 0 ? { errors: cells } : { ok: { spec, header, rows: rows.map(numbered(spec, header)) } };
};

const NO_ROWS = "No rows: after the spec, an empty line, a header line and a line a row; or `file`, a CSV file of the page.";

/**
 * Reads the source of a chart: a JSON spec, then an empty line and its rows as comma-separated text with a header. A
 * chart whose spec names a `file` has no rows of its own, and the rows it shows are those of the file.
 */
export const chartOf = (source: string): Checked<Chart> => {
  const [json = "", ...rest] = source.trim().split(/\n\s*\n/u);
  const spec = specOf(json);
  if ("errors" in spec) return spec;
  const csv = rest.join("\n").trim();
  if (spec.ok.file !== undefined) return csv === "" ? { ok: { spec: spec.ok, header: [], rows: [] } } : { errors: ["Give rows or `file`, not both."] };
  return csv === "" ? { errors: [NO_ROWS] } : chartRows(spec.ok, csv);
};
