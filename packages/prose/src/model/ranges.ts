import * as Y from "yjs";

/** Some letters of a client, by their clocks from `from` up to `to`. */
export interface IdRun {
  client: number;
  from: number;
  to: number;
}

/** The run of one letter. */
/** Runs of letters, at least one. */
export type Runs = readonly [IdRun, ...IdRun[]];

export const runOf = ({ client, clock }: Y.ID): IdRun => ({ client, from: clock, to: clock + 1 });

/** The run of all letters of an item. */
export const runOfItem = ({ id: { client, clock }, length }: Pick<Y.Item, "id" | "length">): IdRun => ({ client, from: clock, to: clock + length });

/** The letters of a run. */
export const idsIn = ({ client, from, to }: IdRun): Y.ID[] => Array.from({ length: to - from }, (_, at) => Y.createID(client, from + at));

/** The last of some things in order that begins at a clock or before it. */
export const lastUpTo = <T>(things: readonly T[], [clock, startOf]: [number, (thing: T) => number]): T | undefined => {
  let [low, high] = [0, things.length];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    for (const thing of things.slice(middle, middle + 1)) [low, high] = startOf(thing) <= clock ? [middle + 1, high] : [low, middle];
  }
  return things[low - 1];
};

/** Things by what each is found by, in their order. */
export const byKey = <K, T>(things: readonly T[], keyOf: (thing: T) => K): Map<K, T[]> => {
  const found = new Map<K, T[]>();
  for (const thing of things) {
    const key = keyOf(thing);
    const others = found.get(key);
    if (others === undefined) found.set(key, [thing]);
    else others.push(thing);
  }
  return found;
};

/** Finds things by what each is found by, in their order: none for what nothing is found by. */
export const finding = <K, T>(things: readonly T[], keyOf: (thing: T) => K): ((key: K) => T[]) => {
  const found = byKey(things, keyOf);
  return (key) => found.get(key) ?? [];
};

/** Runs in order, those that touch as one. */
const joined = (runs: readonly IdRun[]): IdRun[] =>
  runs.toSorted((one, other) => one.from - other.from).reduce<IdRun[]>((all, run) => {
    const last = all.at(-1);
    if (last !== undefined && run.from <= last.to) last.to = Math.max(last.to, run.to);
    else all.push({ ...run });
    return all;
  }, []);

/** The letters of some runs, each once, by their clients. */
export const joinedBy = (runs: readonly IdRun[]): Map<number, IdRun[]> =>
  new Map([...byKey(runs, ({ client }) => client)].map(([client, own]) => [client, joined(own)]));

/** Tells whether a letter is in one of some runs. */
export const isWithin = (runs: readonly IdRun[]): ((id: Y.ID) => boolean) => {
  const all = joinedBy(runs);
  return ({ client, clock }) => {
    const own = all.get(client);
    return own !== undefined && clock < (lastUpTo(own, [clock, ({ from }) => from])?.to ?? 0);
  };
};

/** Letters of a client that lead to others in a row, and the first of those. */
export interface Lead extends IdRun {
  first: Y.ID;
}

/** Finds which letter each letter leads to. */
export const leadingTo = (leadOf: (id: Y.ID) => Lead): ((id: Y.ID) => Y.ID) => (id) => {
  const lead = leadOf(id);
  return Y.createID(lead.first.client, lead.first.clock + id.clock - lead.from);
};
