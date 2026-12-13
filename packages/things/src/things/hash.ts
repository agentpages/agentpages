import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { byKey } from "../entries/entries.js";
import type { Tree } from "./tree.js";

/** Where a thing is, which is not what it is. */
const PLACE = "place";

/** Eight digits that stand for some contents. */
export const hashOf = (contents: unknown): string => bytesToHex(sha256(utf8ToBytes(JSON.stringify(contents)))).slice(0, 8);

const contentsOf = (tree: Tree, [held, id]: [ReadonlyMap<string, unknown>, string | null]): unknown => [
  byKey(held).filter(([name]) => name !== PLACE),
  tree.childrenOf(id).map(({ thing }) => contentsOf(tree, [thing.properties, thing.id])),
];

/** The hash of something that holds all that stands in no other thing. */
export const hashOfAll = (tree: Tree, held: ReadonlyMap<string, unknown>): string => hashOf(contentsOf(tree, [held, null]));

/** The hash of a thing: eight digits of what it has and what it holds, in order. */
export const hashOfThing = (tree: Tree, { id, properties }: { id: string; properties: ReadonlyMap<string, unknown> }): string => hashOf(contentsOf(tree, [properties, id]));

/** The hash of each thing that is there, by its id. */
export const hashesIn = (tree: Tree): Record<string, string> => Object.fromEntries([...tree.standing.values()].map(({ thing }) => [thing.id, hashOfThing(tree, thing)]));
