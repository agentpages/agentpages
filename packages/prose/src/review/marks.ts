import type { LiveAuthor } from "@agentpages/protocol";
import type { MarkType, Node } from "prosemirror-model";
import { type Cover, isRecord, type SpanMark, type SpanName } from "../model/schema.js";
import { coversOf, type Spanned, spansOn } from "../model/spans.js";

/** The node that begins at a place of a document. */
export const nodeFrom = (doc: Node, pos: number): Node => {
  const $pos = doc.resolve(pos);
  return $pos.parent.child($pos.index());
};

/** Who suggests. */
export type Author = LiveAuthor;

/** A suggestion and its author. */
export interface AuthoredSuggestion extends Author {
  s: string;
}

/** A mark in the schema of a node, which may be an editor's own copy of the schema. */
export const markOf = (node: Node, name: SpanMark): MarkType => {
  const type = node.type.schema.marks[name];
  if (type === undefined) throw new TypeError(`The schema has no mark ${name}.`);
  return type;
};

/** Whether a span is of a suggestion. */
export const isSuggesting = ({ kind }: Cover): boolean => kind !== "link" && kind !== "comment";

/** Whether a span says that its letter or marker comes or goes. */
export const isComingOrGoing = ({ kind }: Cover): boolean => kind === "ins" || kind === "del";

/** The spans of a letter, an atom, or whatever has a marker. */
export const coversIn = (node: Node): Spanned => (node.isInline ? spansOn(node.marks) : coversOf(node));

/** What a suggestion says of something: that it comes or goes, that it becomes something else, or where it goes. */
export const coverOf = ({ s, id, name }: AuthoredSuggestion, { kind, more = {} }: { kind: Exclude<SpanName, "link" | "comment">; more?: Cover["fields"] }): Cover => ({
  kind,
  fields: { s, by: id, name: name ?? null, ...more },
});

/** The attributes that a span of the kind `set` says something would have, or none. */
export const becomingOf = ({ fields }: Cover): [string, unknown][] => (isRecord(fields.to) ? Object.entries(fields.to) : []);

/** Whether a span is of a suggestion that someone makes. */
export const isBy =
  ({ id }: Author) =>
  ({ fields }: Cover): boolean =>
    fields.by === id;

/** The spans of everything in a document, in its order. */
const allSpans = (doc: Node): Cover[] => {
  const all: Cover[] = [];
  doc.descendants((node) => {
    for (const cover of coversIn(node)) all.push(cover);
  });
  return all;
};

const authoredIn = ({ fields: { s, by, name } }: Cover): AuthoredSuggestion => ({ s: String(s), id: String(by), ...(typeof name === "string" ? { name } : {}) });

/** The suggestions in a document by their ids, and who made each. */
export const suggestionsIn = (doc: Node): Map<string, AuthoredSuggestion> =>
  new Map(allSpans(doc).filter(isSuggesting).map((cover) => [String(cover.fields.s), authoredIn(cover)]));

/** The threads on a letter, an atom, or whatever has a marker. */
export const threadsOf = (node: Node): string[] => coversIn(node).filter(({ kind }) => kind === "comment").map(({ fields }) => String(fields.thread));

/** The threads that something in a document carries. */
export const anchorsIn = (doc: Node): Set<string> => {
  const threads = new Set<string>();
  doc.descendants((node) => {
    for (const thread of threadsOf(node)) threads.add(thread);
  });
  return threads;
};

/** The words of a block as they stand without those that come, or without those that go. */
export const wordsWithout = (node: Node, name: "ins" | "del"): string =>
  node.children.filter((letters) => !coversIn(letters).some(({ kind }) => kind === name)).map(({ textContent }) => textContent).join("");
