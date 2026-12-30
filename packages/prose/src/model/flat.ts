import { type Attrs, Mark, type Node, type NodeType } from "prosemirror-model";
import * as Y from "yjs";
import { idsAt, yjsOf } from "./again.js";
import { KIND, SPANS } from "./names.js";
import { ATOM_NAMES, type AtomName, type BlockName, type DocSchema, isRecord, type LookMarkName, type MarkName, schema, type SpanMark, type SpanName, type TablePart } from "./schema.js";
import { isSpanName, type Spanned, stretchesIn } from "./spans.js";
import { unreadable, valid } from "./unreadable.js";

/** The key of a marker that names its block. */
const TYPE = "type";

/**
 * The name of what reads as there but has no marker: letters that no marker of a block of text ends, and the row and
 * the cell of what stands in a table before the first of them. Everything else has a marker.
 */
export const LOOSE = "";

/** Some of a text: letters or an atom, with their attributes as Yjs gives them, and their spans, or a marker. */
interface Op {
  insert: unknown;
  attributes?: Record<string, unknown> | undefined;
  spans: Spanned;
}

type Delta = Omit<Op, "spans">;

/** What Yjs gives of a text, which it leaves without a type. */
const deltaOf = (text: { toDelta(): Delta[] }): Delta[] => text.toDelta();

/** A marker, or none for letters that no marker of a block of text ends, and the letters before it. */
export type Run = Loose | Marked;

/** Letters that no marker ends. */
interface Loose {
  marker: null;
  ops: Op[];
  /** Where the run begins in the text. */
  start: number;
}

/** A marker and the letters before it. */
interface Marked extends Omit<Loose, "marker"> {
  marker: Y.Map<unknown>;
  /** The spans of the marker. */
  spans: Spanned;
}

/** Whether a mark is an attribute of letters in a Yjs text. */
const isFormat = (name: string): name is Exclude<MarkName | LookMarkName, SpanMark> => Object.hasOwn(schema.marks, name) && !isSpanName(name);

const isSpanMark = (name: SpanName): name is SpanMark => Object.hasOwn(schema.marks, name);

/** What a marker can be of. `end` is that of a table. */
export type MarkerName = BlockName | TablePart;

const isMarkerName = (name: unknown): name is MarkerName => typeof name === "string" && name !== "doc" && schema.nodes[name]?.isBlock === true;

const ATOM_SET: ReadonlySet<unknown> = new Set(ATOM_NAMES);

const isAtomName = (name: unknown): name is AtomName => ATOM_SET.has(name);

const markIn =
  (into: DocSchema) =>
  ([name, attrs]: [string, unknown]): Mark => {
    if (!isFormat(name) || !isRecord(attrs)) throw unreadable(`mark ${name}`);
    return into.mark(name, attrs);
  };

/** The marks of some letters. */
export const marksIn = (attributes: Record<string, unknown> = {}, into: DocSchema = schema): Mark[] =>
  Object.entries(attributes).map(markIn(into));

const sizeOfOp = ({ insert }: Delta): number => (typeof insert === "string" ? insert.length : 1);

/** What a marker is of. */
const typeNameOf = (marker: Y.Map<unknown>): MarkerName => {
  const name = marker.get(TYPE);
  if (!isMarkerName(name)) throw unreadable(`block ${String(name)}`);
  return name;
};

const typeOf = (marker: Y.Map<unknown>): NodeType => schema.nodes[typeNameOf(marker)];

/** Whether something is the marker of a block of text. */
export const isTextMarker = (type: unknown): boolean => type instanceof Y.Map && typeOf(type).isTextblock;

/** How many places some letters and atoms take. */
export const lengthOf = (ops: readonly Op[]): number => ops.reduce((sum, op) => sum + sizeOfOp(op), 0);

/** The runs that a marker ends: its block with the letters before it, or letters of their own before a block that holds none. */
const endedBy = ([marker, spans]: [Y.Map<unknown>, Spanned], [ops, start]: [Op[], number]): Run[] => {
  if (typeOf(marker).isTextblock) return [{ marker, ops, spans, start }];
  const own = { marker, ops: [], spans, start: start + lengthOf(ops) };
  return ops.length === 0 ? [own] : [{ marker: null, ops, start }, own];
};

/** The part of letters or an atom that begins at a place, up to another, with some spans. */
const partOf = ({ insert, attributes }: Delta, { from, to, spans }: { from: number; to: number; spans: Spanned }): Op => ({
  insert: typeof insert === "string" ? insert.slice(from, to) : insert,
  attributes,
  spans,
});

/** What a text holds, in parts that each have the same spans. */
const opsIn = (text: Y.Text): Op[] => {
  const ops = deltaOf(text);
  const stretches = stretchesIn(text);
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
    at += sizeOfOp(op);
    if (op.insert instanceof Y.Map) {
      runs.push(endedBy([op.insert, op.spans], [ops, start]));
      [ops, start] = [[], at];
    } else ops.push(op);
  }
  return [...runs.flat(), ...(ops.length === 0 ? [] : [{ marker: null, ops, start }])];
};

/** Every marker of a text, and where it is. */
export const markersIn = (text: Y.Text): { marker: Y.Map<unknown>; at: number }[] => {
  const markers: { marker: Y.Map<unknown>; at: number }[] = [];
  let at = 0;
  for (const op of deltaOf(text)) {
    if (op.insert instanceof Y.Map) markers.push({ marker: op.insert, at });
    at += sizeOfOp(op);
  }
  return markers;
};

/** The attributes of a block or an atom, all of which it must have in the schema. */
const attrsOf = (entries: Iterable<[string, unknown]>, type: NodeType): Attrs => {
  const attrs = Object.fromEntries(entries);
  const stray = Object.keys(attrs).find((name) => !Object.hasOwn(type.spec.attrs ?? {}, name));
  if (stray !== undefined) throw unreadable(`attribute ${stray} on a ${type.name}`);
  return attrs;
};

const atomIn = (embed: unknown, { into, marks }: { into: DocSchema; marks: readonly Mark[] }): Node => {
  const { [KIND]: kind, ...fields } = isRecord(embed) ? embed : {};
  if (!isAtomName(kind)) throw unreadable(`atom ${String(kind)}`);
  const type = into.nodes[kind];
  return type.create(attrsOf(Object.entries(fields), type), null, marks);
};

/** Reads an atom that an update brings. */
export const readAtom = (embed: unknown): Node => atomIn(embed, { into: schema, marks: Mark.none });

/** Letters or an atom, with their marks. */
const wordsIn =
  (into: DocSchema) =>
  ({ insert, attributes, spans }: Op): Node => {
    const marks = spans.reduce<readonly Mark[]>((all, { kind, fields }) => (isSpanMark(kind) ? into.mark(kind, fields).addToSet(all) : all), marksIn(attributes, into));
    return typeof insert === "string" ? into.text(insert, marks) : atomIn(insert, { into, marks });
  };

/** What a run is of: letters without a marker are a block of text. */
export const typeIn = ({ marker }: Run): MarkerName => (marker === null ? "textblock" : typeNameOf(marker));

/** The attributes of what a marker is of. Its spans are said beside the text, and never in it. */
const markedBy = ([marker, spans]: [Y.Map<unknown>, Spanned], type: NodeType): Attrs => {
  if (marker.has(SPANS)) throw unreadable(`attribute ${SPANS} in a text`);
  const attrs = attrsOf([...marker.entries()].filter(([name]) => name !== TYPE), type);
  const covers = spans.filter(({ kind }) => kind !== "link");
  return covers.length === 0 ? attrs : { ...attrs, [SPANS]: covers };
};

const made = (run: Run, into: DocSchema): Node => {
  const type = into.nodes[typeIn(run)];
  const node = type.create(run.marker === null ? { id: LOOSE } : markedBy([run.marker, run.spans], type), run.ops.map(wordsIn(into)));
  node.check();
  return node;
};

/** What a run is: a block, or a table, a row or a cell with nothing in it. It changes nothing. An attribute or a mark that is not valid cannot be read. */
export const nodeOf = (run: Run, into: DocSchema = schema): Node => valid(() => made(run, into));

/** What a block or a row is called, or the column of a cell. */
export const nameOf = ({ attrs }: Node): unknown => attrs.column ?? attrs.id;

/** Whether something has a marker in the text. */
export const hasMarker = (node: Node): boolean => node.isLeaf || nameOf(node) !== LOOSE;

/** How many places of the text something takes: its letters or what it holds, its marker, and the one that ends a table. */
export const sizeOf = (node: Node): number => {
  const held = node.isTextblock ? node.content.size : startOf(node.children);
  return Number(hasMarker(node)) + held + Number(node.type.name === "table");
};

/** Where some blocks begin in the text: the places that the blocks before them take. */
export const startOf = (nodes: readonly Node[]): number => nodes.reduce((at, node) => at + sizeOf(node), 0);

type Value = string | number | boolean;

/** The entries of a marker: what it is of, and the attributes of that which are not null, its spans aside. */
export const entriesOf = (node: Node): [string, Value][] => [
  [TYPE, node.type.name],
  ...Object.entries<Value | null>(node.attrs).filter((entry): entry is [string, Value] => entry[0] !== SPANS && entry[1] !== null),
];

const NO_MARKS: Record<string, null> = Object.fromEntries(Object.keys(schema.marks).filter(isFormat).map((name) => [name, null]));

/** The attributes of Yjs that are some marks, and no others. A span is no attribute. */
export const attributesOf = (marks: readonly Mark[]): Record<string, Attrs | null> => ({ ...NO_MARKS, ...Object.fromEntries(marks.filter(({ type }) => isFormat(type.name)).map(({ type, attrs }) => [type.name, attrs])) });

/** What an embed holds that is an atom. */
export const embedOf = ({ type, attrs }: Node): Attrs => ({ [KIND]: type.name, ...attrs });

const contentOf = (content: { getContent(): Y.Map<unknown>[] }): Y.Map<unknown>[] => content.getContent();

/** The marker at a place of the text. */
export const markerAt = (text: Y.Text, at: number): Y.Map<unknown>[] =>
  idsAt(text, [at, 1]).flatMap((id) => contentOf(Y.getItem(yjsOf(text).store, id).content));

/** Writes the attributes of a block that changed into its marker, but for its spans, or those of a document into its look. */
export const setAttrs = (marker: Y.Map<unknown>, [was, now]: [Node, Node]): void => {
  for (const [name, value] of Object.entries<unknown>(now.attrs)) {
    if (name === SPANS || value === was.attrs[name]) continue;
    if (value === null) marker.delete(name);
    else marker.set(name, value);
  }
};
