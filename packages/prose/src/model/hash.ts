import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import type { Node } from "prosemirror-model";
import { type Block, wholeOf } from "./places.js";

/** What a block holds that is no part of what it says: its id, and where its letters came from. */
const PLACE_ONLY = new Set(["id", "split"]);

const contentsOf = (node: Node): unknown => [
  node.type.name,
  Object.fromEntries(Object.entries(node.attrs).map(([name, value]) => [name, PLACE_ONLY.has(name) ? null : value])),
  node.content.toJSON(),
];

/** The hash `h` of some blocks: eight digits of what is in them, ids and splits aside. */
export const hashOf = (nodes: readonly Node[]): string => bytesToHex(sha256(utf8ToBytes(JSON.stringify(nodes.map(contentsOf))))).slice(0, 8);

/** The hash of a block and of what it holds, so that one hash sees every change in an item. */
export const hashIn = (blocks: readonly Block[], block: Block): string => hashOf(wholeOf(blocks, block).map(({ node }) => node));
