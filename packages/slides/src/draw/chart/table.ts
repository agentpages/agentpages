/** The rows of a chart, each with the cells of the header. */
export interface Table {
  header: string[];
  rows: string[][];
}

const FIELD = /(?:"((?:[^"]|"")*)"|([^,\n]*))(,|\n|$)/guy;

/** Reads comma-separated text: a row a line, and a field in double quotes when it holds a comma, a quote or a line break. */
export const tableOf = (csv: string): Table => {
  const rows: string[][] = [[]];
  for (const [, quoted, plain = "", end] of csv.replaceAll("\r\n", "\n").trim().matchAll(FIELD)) {
    rows.at(-1)?.push(quoted === undefined ? plain.trim() : quoted.replaceAll('""', '"'));
    if (end === "") break;
    if (end === "\n") rows.push([]);
  }
  const [header = [], ...more] = rows;
  return { header, rows: more };
};
