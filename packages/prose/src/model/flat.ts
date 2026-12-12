import type { Attrs, Mark, Node, NodeType, Schema } from "prosemirror-model";
import * as Y from "yjs";
import { KIND } from "./names.js";
import { type AtomName, type BlockName, type MarkName, schema, type SpanName } from "./schema.js";
import { isSpanName, type Spanned, stretchesIn } from "./spans.js";
import { unreadable, Unreadable } from "./unreadable.js";

/** The key of a marker that names its block. */
const TYPE = "type";

/** The id of letters that no marker of a block of text ends, as they read. Every other block has a marker. */
export const LOOSE = "";

/** Some of a text: letters or an atom, with their attributes as Yjs gives them, and their spans, or a marker. */
interface Op {
  insert: unknown;
  attributes?: Record<string, unknown>;
  spans?: Spanned;
}

/** What Yjs gives of a text, which it leaves without a type. */
const deltaOf = (text: { toDelta(): Op[] }): Op[] => text.toDelta();

/** The marker of a block, or none for letters that no marker of a block of text ends, and the letters before it. */
export interface Run {
  marker: Y.Map<unknown> | null;
  ops: Op[];
  /** Where the run begins in the text. */
  start: number;
}

/** Whether a mark is an attribute of letters in a Yjs text. */
const isFormat = (name: string): name is Exclude<MarkName, SpanName> => Object.hasOwn(schema.marks, name) && !isSpanName(name);

const isBlock = (name: unknown): name is BlockName => typeof name === "string" && schema.nodes[name]?.isInGroup("block") === true;

const isAtomName = (name: unknown): name is AtomName => typeof name === "string" && schema.nodes[name]?.isInline === true && name !== "text";

const isRecord = (value: unknown): value is Attrs => typeof value === "object" && value !== null && !Array.isArray(value);

/** The schema a document is read into: that of this package, or one that shows it the same. */
type Into = Schema<BlockName | AtomName | "doc" | "text", MarkName>;

const markIn =
  (into: Into) =>
  ([name, attrs]: [string, unknown]): Mark => {
    if (!isFormat(name) || !isRecord(attrs)) throw unreadable(`mark ${name}`);
    return into.mark(name, attrs);
  };

/** The marks of some letters. */
export const marksIn = (attributes: Record<string, unknown> = {}, into: Into = schema): Mark[] =>
  Object.entries(attributes).map(markIn(into));

const sizeOfOp = ({ insert }: Op): number => (typeof insert === "string" ? insert.length : 1);

/** The name of the block a marker ends. */
const nameOf = (marker: Y.Map<unknown>): BlockName => {
  const name = marker.get(TYPE);
  if (!isBlock(name)) throw unreadable(`block ${String(name)}`);
  return name;
};

const typeOf = (marker: Y.Map<unknown>): NodeType => schema.nodes[nameOf(marker)];

const markerIn = (insert: unknown): Y.Map<unknown> | null => {
  if (insert instanceof Y.Map) return insert;
  if (typeof insert === "string" || isRecord(insert)) return null;
  throw unreadable("list in a text");
};

/** Whether something is the marker of a block of text. */
export const isTextMarker = (type: unknown): boolean => type instanceof Y.Map && isBlock(type.get(TYPE)) && typeOf(type).isTextblock;

/** How many places some letters and atoms take. */
export const lengthOf = (ops: readonly Op[]): number => ops.reduce((sum, op) => sum + sizeOfOp(op), 0);

/** The runs that a marker ends: its block with the letters before it, or letters of their own before a block that holds none. */
const endedBy = (marker: Y.Map<unknown>, [ops, start]: [Op[], number]): Run[] => {
  if (typeOf(marker).isTextblock) return [{ marker, ops, start }];
  const own = { marker, ops: [], start: start + lengthOf(ops) };
  return ops.length === 0 ? [own] : [{ marker: null, ops, start }, own];
};

/** The part of letters or an atom that begins at a place, up to another, with some spans. */
const partOf = ({ insert, attributes }: Op, { from, to, spans }: { from: number; to: number; spans: Spanned }): Op => ({
  insert: typeof insert === "string" ? insert.slice(from, to) : insert,
  ...(attributes === undefined ? {} : { attributes }),
  spans,
});

/** What a text holds, in parts that each have the same spans. */
const opsIn = (text: Y.Text): Op[] => {
  const ops = deltaOf(text);
  const stretches = stretchesIn(text);
  if (stretches.length === 0) return ops;
  let [at, next, spans]: [number, number, Spanned] = [0, 0, []];
  return ops.flatMap((op) => {
    const [parts, end]: [Op[], number] = [[], at + sizeOfOp(op)];
    const start = at;
    while (at < end) {
      const stretch = stretches[next];
      if (stretch !== undefined && stretch.at <= at) [spans, next] = [stretch.spans, next + 1];
      const until = Math.min(end, stretches[next]?.at ?? end);
      parts.push(partOf(op, { from: at - start, to: until - start, spans }));
      at = until;
    }
    return parts;
  });
};

/**
 * The runs of a text: a run for each marker, with the letters since the one before. Letters that no marker of a block
 * of text ends, at the end or before a block that holds none, are a run without a marker.
 */
export const runsIn = (text: Y.Text): Run[] => {
  const runs: Run[][] = [];
  let [ops, start, at]: [Op[], number, number] = [[], 0, 0];
  for (const op of opsIn(text)) {
    const marker = markerIn(op.insert);
    at += sizeOfOp(op);
    if (marker === null) ops.push(op);
    else {
      runs.push(endedBy(marker, [ops, start]));
      [ops, start] = [[], at];
    }
  }
  return [...runs.flat(), ...(ops.length === 0 ? [] : [{ marker: null, ops, start }])];
};

/** The attributes of a block or an atom, all of which it must have in the schema. */
const attrsOf = (entries: Iterable<[string, unknown]>, type: NodeType): Attrs => {
  const attrs = Object.fromEntries(entries);
  const stray = Object.keys(attrs).find((name) => !Object.hasOwn(type.spec.attrs ?? {}, name));
  if (stray !== undefined) throw unreadable(`attribute ${stray} on a ${type.name}`);
  return attrs;
};

const atomIn = ({ [KIND]: kind, ...fields }: Attrs, { into, marks }: { into: Into; marks: readonly Mark[] }): Node => {
  if (!isAtomName(kind)) throw unreadable(`atom ${String(kind)}`);
  const type = into.nodes[kind];
  return type.create(attrsOf(Object.entries(fields), type), null, marks);
};

/** Reads an atom that an update brings. */
export const checkAtom = (embed: unknown): void => {
  if (!isRecord(embed)) throw unreadable(`atom ${String(embed)}`);
  atomIn(embed, { into: schema, marks: [] }).check();
};

/** Letters or an atom, with their marks. */
const wordsIn =
  (into: Into) =>
  ({ insert, attributes, spans = [] }: Op): Node => {
    const marks = spans.reduce<readonly Mark[]>((all, { kind, fields }) => into.mark(kind, fields).addToSet(all), marksIn(attributes, into));
    return isRecord(insert) ? atomIn(insert, { into, marks }) : into.text(String(insert), marks);
  };

/** The attributes of the block of a marker. */
const markedBy = (marker: Y.Map<unknown>, type: NodeType): Attrs => attrsOf([...marker.entries()].filter(([name]) => name !== TYPE), type);

const made = ({ marker, ops }: Run, into: Into): Node => {
  const type = into.nodes[marker === null ? "textblock" : nameOf(marker)];
  const node = type.create(marker === null ? { id: LOOSE } : markedBy(marker, type), ops.map(wordsIn(into)));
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
export const blocksIn = (text: Y.Text, into: Into = schema): Node[] => runsIn(text).map((run) => blockOf(run, into));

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

const NO_MARKS: Record<string, null> = Object.fromEntries(Object.keys(schema.marks).filter(isFormat).map((name) => [name, null]));

/** The attributes of Yjs that are some marks, and no others. A span is no attribute. */
export const attributesOf = (marks: readonly Mark[]): Record<string, Attrs | null> => ({ ...NO_MARKS, ...Object.fromEntries(marks.filter(({ type }) => isFormat(type.name)).map(({ type, attrs }) => [type.name, attrs])) });

/** Writes letters or an atom into a text at a place, and returns the place after them. */
export const insertWords = (text: Y.Text, [at, words]: [number, Node]): number => {
  const { text: letters, marks, type, attrs, nodeSize } = words;
  if (letters === undefined) text.insertEmbed(at, { [KIND]: type.name, ...attrs }, attributesOf(marks));
  else text.insert(at, letters, attributesOf(marks));
  return at + nodeSize;
};

/** Writes a block into a text at a place, its letters and its marker, and returns the place after it. */
const insertBlock = (text: Y.Text, [at, node]: [number, Node]): number => {
  let place = at;
  for (const words of node.children) place = insertWords(text, [place, words]);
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
