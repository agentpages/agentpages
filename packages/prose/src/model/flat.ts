import type { Attrs, Mark, Node, NodeType, Schema } from "prosemirror-model";
import * as Y from "yjs";
import { type BlockName, type MarkName, schema } from "./schema.js";

/** What Yjs holds that is no part of a document. */
export class Unreadable extends Error {}

/** The key of a marker that names its block. */
const TYPE = "type";

/** The id of letters that no marker of a block of text ends, as they read. Every other block has a marker. */
export const LOOSE = "";

/** Some of a text as Yjs gives it: letters with their attributes, or a marker. */
interface Op {
  insert: unknown;
  attributes?: Record<string, unknown>;
}

/** A Yjs text, whose delta Yjs leaves without a type. */
interface Ops {
  toDelta(): Op[];
}

/** The marker of a block, or none for letters that no marker of a block of text ends, and the letters before it. */
export interface Run {
  marker: Y.Map<unknown> | null;
  ops: Op[];
  /** Where the run begins in the text. */
  start: number;
}

const unreadable = (what: string): Unreadable => new Unreadable(`A document has no ${what}.`);

const isMark = (name: string): name is MarkName => Object.hasOwn(schema.marks, name);

const isBlock = (name: unknown): name is BlockName => typeof name === "string" && schema.nodes[name]?.isInGroup("block") === true;

const isRecord = (value: unknown): value is Attrs => typeof value === "object" && value !== null && !Array.isArray(value);

/** The schema a document is read into: that of this package, or one that shows it the same. */
type Into = Schema<BlockName | "doc" | "text", MarkName>;

const markIn =
  (into: Into) =>
  ([name, attrs]: [string, unknown]): Mark => {
    if (!isMark(name) || !isRecord(attrs)) throw unreadable(`mark ${name}`);
    return into.mark(name, attrs);
  };

/** The marks of some letters. */
export const marksIn = (attributes: Record<string, unknown> = {}, into: Into = schema): Mark[] =>
  Object.entries(attributes).map(markIn(into));

const lengthOf = ({ insert }: Op): number => (typeof insert === "string" ? insert.length : 1);

/** The name of the block a marker ends. */
const nameOf = (marker: Y.Map<unknown>): BlockName => {
  const name = marker.get(TYPE);
  if (!isBlock(name)) throw unreadable(`block ${String(name)}`);
  return name;
};

const typeOf = (marker: Y.Map<unknown>): NodeType => schema.nodes[nameOf(marker)];

const markerIn = (insert: unknown): Y.Map<unknown> | null => {
  if (typeof insert === "string") return null;
  if (insert instanceof Y.Map) return insert;
  throw unreadable("object in a text");
};

/** Whether something is the marker of a block of text. */
export const isTextMarker = (type: unknown): boolean => type instanceof Y.Map && isBlock(type.get(TYPE)) && typeOf(type).isTextblock;

const lettersLength = (ops: readonly Op[]): number => ops.reduce((sum, op) => sum + lengthOf(op), 0);

/** The runs that a marker ends: its block with the letters before it, or letters of their own before a block that holds none. */
const endedBy = (marker: Y.Map<unknown>, [ops, start]: [Op[], number]): Run[] => {
  if (typeOf(marker).isTextblock) return [{ marker, ops, start }];
  const own = { marker, ops: [], start: start + lettersLength(ops) };
  return ops.length === 0 ? [own] : [{ marker: null, ops, start }, own];
};

/**
 * The runs of a text: a run for each marker, with the letters since the one before. Letters that no marker of a block
 * of text ends, at the end or before a block that holds none, are a run without a marker.
 */
export const runsIn = (text: Ops): Run[] => {
  const runs: Run[][] = [];
  let [ops, start, at]: [Op[], number, number] = [[], 0, 0];
  for (const op of text.toDelta()) {
    const marker = markerIn(op.insert);
    at += lengthOf(op);
    if (marker === null) ops.push(op);
    else {
      runs.push(endedBy(marker, [ops, start]));
      [ops, start] = [[], at];
    }
  }
  return [...runs.flat(), ...(ops.length === 0 ? [] : [{ marker: null, ops, start }])];
};

/** The attributes of the block of a marker. */
const attrsOf = (marker: Y.Map<unknown>, type: NodeType): Attrs => {
  const attrs = Object.fromEntries([...marker.entries()].filter(([name]) => name !== TYPE));
  const stray = Object.keys(attrs).find((name) => !Object.hasOwn(type.spec.attrs ?? {}, name));
  if (stray !== undefined) throw unreadable(`attribute ${stray} on a ${type.name}`);
  return attrs;
};

const lettersIn =
  (into: Into) =>
  ({ insert, attributes }: Op): Node =>
    into.text(String(insert), marksIn(attributes, into));

const made = ({ marker, ops }: Run, into: Into): Node => {
  const type = into.nodes[marker === null ? "textblock" : nameOf(marker)];
  const node = type.create(marker === null ? { id: LOOSE } : attrsOf(marker, type), ops.map(lettersIn(into)));
  node.check();
  return node;
};

/** The block that a run is. It changes nothing. An attribute or a mark that is not valid cannot be read. */
export const blockOf = (run: Run, into: Into = schema): Node => {
  try {
    return made(run, into);
  } catch (error) {
    throw error instanceof RangeError ? new Unreadable(error.message) : error;
  }
};

/** The blocks of a text. It changes nothing: what cannot be read is an error, and never removed. */
export const blocksIn = (text: Ops, into: Into = schema): Node[] => runsIn(text).map((run) => blockOf(run, into));

/** Whether a block has a marker in the text: all but letters that no marker ends. */
export const hasMarker = ({ isTextblock, attrs }: Node): boolean => !isTextblock || attrs.id !== LOOSE;

/** How many places of the text a block takes: its letters, and its marker. */
export const sizeOf = (node: Node): number => Number(hasMarker(node)) + node.content.size;

/** Where some blocks begin in the text: the places that the blocks before them take. */
export const startOf = (nodes: readonly Node[]): number => nodes.reduce((at, node) => at + sizeOf(node), 0);

type Value = string | number | boolean;

/** The entries of the marker of a block: its name, and its attributes that are not null. */
export const entriesOf = (node: Node): [string, Value][] => [
  [TYPE, node.type.name],
  ...Object.entries<Value | null>(node.attrs).filter((entry): entry is [string, Value] => entry[1] !== null),
];

const NO_MARKS: Record<string, null> = Object.fromEntries(Object.keys(schema.marks).map((name) => [name, null]));

/** The attributes of Yjs that are some marks, and no others. */
export const attributesOf = (marks: readonly Mark[]): Record<string, Attrs | null> => ({ ...NO_MARKS, ...Object.fromEntries(marks.map(({ type, attrs }) => [type.name, attrs])) });

/** Writes a block into a text at a place, its letters and its marker, and returns the place after it. */
const insertBlock = (text: Y.Text, [at, node]: [number, Node]): number => {
  let place = at;
  for (const { text: letters = "", marks } of node.children) {
    text.insert(place, letters, attributesOf(marks));
    place += letters.length;
  }
  if (hasMarker(node)) text.insertEmbed(place, new Y.Map(entriesOf(node)));
  return place + Number(hasMarker(node));
};

/** Writes blocks into a text at a place. */
export const insertBlocks = (text: Y.Text, [at, nodes]: [number, readonly Node[]]): void => {
  nodes.reduce((place, node) => insertBlock(text, [place, node]), at);
};

/** The marker at a place of the text. */
export const markerAt = (text: Y.Text, at: number): Y.Map<unknown> => {
  const { item } = Y.createRelativePositionFromTypeIndex(text, at);
  const found = item === null || text.doc === null ? null : Y.getItem(text.doc.store, item);
  if (found instanceof Y.Item && found.content instanceof Y.ContentType && found.content.type instanceof Y.Map) return found.content.type;
  throw new RangeError(`The text has no marker at ${at}.`);
};

/** Writes the attributes of a block that changed into its marker, or those of a document into its look. */
export const setAttrs = (marker: Y.Map<unknown>, [was, now]: [Node, Node]): void => {
  for (const [name, value] of Object.entries<unknown>(now.attrs)) {
    if (value === was.attrs[name]) continue;
    if (value === null) marker.delete(name);
    else marker.set(name, value);
  }
};
