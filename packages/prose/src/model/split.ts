/**
 * Some letters that a block carried away from another one: `length` letters of `client` from `clock`, which its own
 * text holds as copies, written by whoever made the block, from clock `copy`. Yjs copies the letters that move.
 */
export interface Carried {
  client: number;
  clock: number;
  copy: number;
  length: number;
}

/** The form of the `split` of a block: a group of four numbers for each run of letters it carried away. */
export const SPLIT_PATTERN: RegExp = /^\d{1,10}\.\d{1,10}\.\d{1,10}\.[1-9]\d{0,9}(?: \d{1,10}\.\d{1,10}\.\d{1,10}\.[1-9]\d{0,9})*$/u;

/** The `split` of a block that carried some letters away. */
export const splitOf = (carried: readonly Carried[]): string => carried.map(({ client, clock, copy, length }) => [client, clock, copy, length].join(".")).join(" ");

const carriedIn = (group: string): Carried => {
  const [client = 0, clock = 0, copy = 0, length = 0] = group.split(".").map(Number);
  return { client, clock, copy, length };
};

/** What a `split` says a block carried away. */
export const carriedBy = (split: string): Carried[] => split.split(" ").map(carriedIn);

/** The id of a letter: the client that wrote it, and when. */
export interface LetterId {
  client: number;
  clock: number;
}

/** What a block carried away, from letters and their copies in the same order: runs of those that follow each other in both. */
export const carriedOf = (origins: readonly LetterId[], copies: readonly LetterId[]): Carried[] => {
  const runs: Carried[] = [];
  for (const [at, { client, clock }] of origins.entries()) {
    const copy = copies[at]?.clock ?? 0;
    const last = runs.at(-1);
    if (last?.client === client && last.clock + last.length === clock && last.copy + last.length === copy) last.length += 1;
    else runs.push({ client, clock, copy, length: 1 });
  }
  return runs;
};
