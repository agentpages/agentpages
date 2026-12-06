import { type Document, type JsonObject, type TreeNode, TreeNodeSchema, validate } from "@agentpages/protocol";
import { Mark, type Node } from "prosemirror-model";
import { precedes } from "./order.js";
import { groupedBy, nested, type NestedRow, rowsOf } from "./outline.js";
import { PLACE, schema } from "./schema.js";

/** A document of the collection `blocks`, as a Store has it. */
export type Stored = Pick<Document, "id" | "data">;

/** A document of the collection `blocks`, as the type `doc` describes it. */
export interface Block {
  id: string;
  data: TreeNode;
}

/** What an edit did: the blocks to put, in the order they are in, and the ids of those that are gone. */
export interface Edits {
  put: Block[];
  removed: string[];
}

interface Span {
  text: string;
  [mark: string]: unknown;
}

const isSpan = (value: unknown): value is Span =>
  typeof value === "object" && value !== null && "text" in value && typeof value.text === "string";

const isSpans = (value: unknown): value is Span[] => Array.isArray(value) && value.every(isSpan);

const spansIn = ({ kind, content, text }: JsonObject): unknown => {
  if (kind === "divider") return [];
  if (kind === "code") return text === "" ? [] : [{ text }];
  return content;
};

const textOf = ({ text, ...marks }: Span): Node =>
  schema.text(text, Object.entries(marks).map(([type, href]) => Mark.fromJSON(schema, { type, attrs: { href } })));

/** ProseMirror allows no mark and node of the same name, and `code` is a mark. */
const nodeName = (kind: unknown): string => (kind === "code" ? "code-block" : String(kind));

/** The node of a block that has `depth` ancestors. Throws `RangeError` for what is not a block. */
export const nodeOf = ({ id, data }: Stored, depth: number): Node => {
  const spans = spansIn(data);
  if (!isSpans(spans)) throw new RangeError(`The block ${id} has no text.`);
  return schema.node(nodeName(data.kind), { ...data, id, depth }, spans.map(textOf));
};

interface Placed {
  id: string;
  parent: string | null;
  index: string;
  block: Stored;
}

const placed = (block: Stored): Placed => {
  const checked = validate(TreeNodeSchema, block.data);
  if (!checked.ok) throw new RangeError(`The block ${block.id} has no place in a tree.`);
  const { parent, index } = checked.value;
  return { id: block.id, parent, index, block };
};

type Children = ReadonlyMap<string | null, Placed[]>;

/** The siblings of every block, the last one first. */
const childrenOf = (blocks: readonly Stored[]): Children => {
  const sorted = blocks.map(placed);
  sorted.sort((one, other) => (precedes(one, other) ? 1 : -1));
  return groupedBy(sorted, ({ parent }) => parent);
};

interface Below {
  parent: string | null;
  depth: number;
}

interface Waiting {
  placed: Placed;
  depth: number;
}

const below = (children: Children, { parent, depth }: Below): Waiting[] =>
  (children.get(parent) ?? []).map((child) => ({ placed: child, depth }));

const nodesOf = (children: Children): Node[] => {
  const nodes: Node[] = [];
  const waiting = below(children, { parent: null, depth: 0 });
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    const { placed: { block }, depth } = next;
    nodes.push(nodeOf(block, depth));
    waiting.push(...below(children, { parent: block.id, depth: depth + 1 }));
  }
  return nodes;
};

/**
 * The ProseMirror document of every block of a page. Without blocks it is one empty paragraph that has no id, and is
 * not a block until `settle` gives it one. Throws `RangeError` unless all of them are blocks, and one tree.
 */
export const docOf = (blocks: readonly Stored[]): Node => {
  const nodes = nodesOf(childrenOf(blocks));
  if (nodes.length < blocks.length) throw new RangeError("The blocks are not a tree.");
  return schema.node("doc", null, nodes.length === 0 ? [schema.node("paragraph")] : nodes);
};

const markField = ({ type, attrs }: Mark): [string, unknown] => [type.name, type === schema.marks.link ? attrs.href : true];

const spansOf = ({ children }: Node): JsonObject[] =>
  children.map(({ text, marks }) => ({ text, ...Object.fromEntries(marks.map(markField)) }));

/** The fields that only blocks of this kind have. */
const ownFields = ({ attrs }: Node): JsonObject => Object.fromEntries(Object.entries(attrs).filter(([name]) => !(name in PLACE)));

const fieldsOf = (node: Node): JsonObject => {
  if (node.type.spec.code === true) return { kind: "code", text: node.textContent };
  return { kind: node.type.name, ...ownFields(node), ...(node.isLeaf ? {} : { content: spansOf(node) }) };
};

const blockOf = ({ id, parent, index, node }: NestedRow): Block => ({ id, data: { parent, index, ...fieldsOf(node) } });

/** The blocks of a document that `docOf` or `settle` left, in order: a block comes after its parent. */
export const blocksOf = (doc: Node): Block[] =>
  nested(rowsOf(doc))
    .filter(({ id }) => id !== "")
    .map(blockOf);

const written = ({ id, data }: Block): [string, string] => [id, JSON.stringify(data)];

/** What differs between two documents that `docOf` or `settle` left. */
export const editsBetween = (before: Node, after: Node): Edits => {
  const was = new Map(blocksOf(before).map(written));
  const now = blocksOf(after);
  const kept = new Set(now.map(({ id }) => id));
  return {
    put: now.filter((block) => was.get(block.id) !== JSON.stringify(block.data)),
    removed: [...was.keys()].filter((id) => !kept.has(id)),
  };
};
