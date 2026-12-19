/** The rows of a chart, each with the cells of the header. */
export interface Table {
  header: string[];
  rows: string[][];
}

const FIELD = /("(?:[^"]|"")*"|[^,\n]*)(,|\n|$)/guy;

const valueOf = (field: string): string => (field.startsWith('"') && field.endsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field.trim());

/** Reads comma-separated text: a row a line, and a field in double quotes when it holds a comma, a quote or a line break. */
export const tableOf = (csv: string): Table => {
  const header: string[] = [];
  const rows: string[][] = [];
  let row = header;
  for (const [, field, end] of csv.replaceAll("\r\n", "\n").trim().matchAll(FIELD)) {
    row.push(valueOf(String(field)));
    if (end === "\n") {
      row = [];
      rows.push(row);
    }
  }
  return { header, rows };
};
