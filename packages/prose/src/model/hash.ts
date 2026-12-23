import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { Fragment, type Node } from "prosemirror-model";
import { type Block, wholeOf } from "./places.js";
import { SPANS } from "./names.js";
import { NAMES } from "./schema.js";

/** What is in a block of text, but for the threads on it: a comment changes no words. */
const wordsOf = (node: Node): unknown => Fragment.from(node.children.map((words) => words.mark(words.marks.filter(({ type }) => type.name !== "comment")))).toJSON();

const contentsOf = (node: Node): unknown => [
  node.type.name,
  Object.fromEntries(Object.entries(node.attrs).filter(([name]) => name !== SPANS).map(([name, value]) => [name, NAMES.has(name) ? null : value])),
  node.isTextblock ? wordsOf(node) : node.children.map(contentsOf),
];

/** The hash `h` of some blocks: eight digits of what is in them, ids, columns and threads aside. */
export const hashOf = (nodes: readonly Node[]): string => bytesToHex(sha256(utf8ToBytes(JSON.stringify(nodes.map(contentsOf))))).slice(0, 8);

/** The hash of a block and of what it holds, so that one hash sees every change in an item. */
export const hashIn = (blocks: readonly Block[], block: Block): string => hashOf(wholeOf(blocks, block).map(({ node }) => node));
