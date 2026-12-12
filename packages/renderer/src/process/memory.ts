interface Row {
  pid: number;
  parent: number;
  bytes: number;
}

const BYTES_PER_KB = 1024;

const under = (rows: Row[], pid: number): number =>
  rows.filter(({ parent }) => parent === pid).reduce((sum, row) => sum + row.bytes + under(rows, row.pid), 0);

/**
 * The resident memory of a process and of every process under it, in bytes, from what `ps` says of every process: a
 * line each, of its id, the id of its parent, and its memory in kilobytes.
 */
export const treeMemory = (table: string, pid: number): number => {
  const rows = [...table.matchAll(/(\d+) +(\d+) +(\d+)/gu)].map(([, id, parent, kilobytes]) => ({ pid: Number(id), parent: Number(parent), bytes: Number(kilobytes) * BYTES_PER_KB }));
  const own = rows.filter((row) => row.pid === pid).reduce((sum, { bytes }) => sum + bytes, 0);
  return own + under(rows, pid);
};
