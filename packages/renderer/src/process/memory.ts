interface Row {
  pid: number;
  parent: number;
  bytes: number;
}

const BYTES_PER_KB = 1024;

const rowsOf = (table: string): Row[] =>
  [...table.matchAll(/(\d+) +(\d+) +(\d+)/gu)].map(([, id, parent, kilobytes]) => ({ pid: Number(id), parent: Number(parent), bytes: Number(kilobytes) * BYTES_PER_KB }));

const under = (rows: Row[], pid: number): Row[] => {
  const children = rows.filter(({ parent }) => parent === pid);
  return children.concat(children.flatMap((child) => under(rows, child.pid)));
};

const treeOf = (table: string, pid: number): Row[] => {
  const rows = rowsOf(table);
  return rows.filter((row) => row.pid === pid).concat(under(rows, pid));
};

const sum = (numbers: number[]): number => numbers.reduce((total, number) => total + number, 0);

/**
 * A process and every process under it, from what `ps` says of every process: a line each, of its id, the id of its
 * parent, and its resident memory in kilobytes.
 */
export const treePids = (table: string, pid: number): number[] => treeOf(table, pid).map((row) => row.pid);

/** The resident memory of a process and of every process under it, in bytes, from the same lines of `ps`. */
export const treeMemory = (table: string, pid: number): number => sum(treeOf(table, pid).map(({ bytes }) => bytes));

/** The memory of every process that a report of `footprint` in bytes is about, with what macOS compressed of it. */
export const footprintIn = (report: string): number => sum([...report.matchAll(/phys_footprint: (\d+) B/gu)].map(([, bytes]) => Number(bytes)));
