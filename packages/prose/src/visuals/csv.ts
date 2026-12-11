/** Rows of comma-separated text, or why it is not. */
export type Csv = { rows: string[][] } | { error: string };

const FIELD = /"((?:[^"]|"")*)"|([^,"\n]*)/uy;

interface Reading {
  text: string;
  at: number;
  line: number;
}

const fieldOf = (reading: Reading): string | undefined => {
  FIELD.lastIndex = reading.at;
  const found = FIELD.exec(reading.text);
  if (found === null) return undefined;
  reading.at = FIELD.lastIndex;
  const [whole, quoted, plain = ""] = found;
  reading.line += whole.split("\n").length - 1;
  return quoted === undefined ? plain.trim() : quoted.replaceAll('""', '"');
};

const rowOf = (reading: Reading): string[] | string => {
  const row: string[] = [];
  for (;;) {
    const field = fieldOf(reading);
    const next = reading.text[reading.at];
    if (field === undefined || (next !== undefined && next !== "," && next !== "\n")) return `Line ${String(reading.line)}: a quote is not closed, or text follows one.`;
    row.push(field);
    reading.at += 1;
    if (next !== ",") return row;
  }
};

/** Reads comma-separated text: a row a line, a field in double quotes when it holds a comma, a quote or a line break. */
export const csvOf = (text: string): Csv => {
  const reading = { text: text.replaceAll("\r\n", "\n").replace(/\n+$/u, ""), at: 0, line: 1 };
  const rows: string[][] = [];
  while (reading.at <= reading.text.length) {
    const row = rowOf(reading);
    if (typeof row === "string") return { error: row };
    rows.push(row);
    reading.line += 1;
  }
  return { rows };
};
