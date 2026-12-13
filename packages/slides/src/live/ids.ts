import { freeId } from "@agentpages/deck";

/** Makes new ids, each other than all that are taken. */
export const createIds = (taken: Iterable<string>, random: () => number): (() => string) => {
  const known = new Set(taken);
  return () => {
    const id = freeId(known, random);
    known.add(id);
    return id;
  };
};
