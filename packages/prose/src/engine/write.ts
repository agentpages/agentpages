import { diffArrays } from "diff";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { hunksBetween } from "../edit/letters.js";
import { attributesOf, hasMarker, insertBlocks, markerAt, setAttrs, sizeOf, startOf } from "../model/flat.js";
import { idOf } from "../model/places.js";
import { lookOf, textOf } from "./fold.js";

/** Makes the letters of a block that begin at a place of the text other letters. What both have stays the same to Yjs, letter by letter. */
const rewordedIn = (text: Y.Text, [at, was, now]: [number, string, string]): void => {
  for (const { at: offset, gone, come } of hunksBetween(was, now).toReversed()) {
    text.delete(at + offset, gone.length);
    text.insert(at + offset, come);
  }
};

const styledIn = (text: Y.Text, [at, now]: [number, Node]): void => {
  now.forEach((letters, offset) => {
    text.format(at + offset, letters.nodeSize, attributesOf(letters.marks));
  });
};

/** Makes a block that begins at a place of the text another one. */
const blockWritten = (text: Y.Text, [at, was, now]: [number, Node, Node]): void => {
  rewordedIn(text, [at, was.textContent, now.textContent]);
  styledIn(text, [at, now]);
  if (hasMarker(now) && !now.hasMarkup(now.type, was.attrs)) setAttrs(markerAt(text, at + now.content.size), [was, now]);
};

/** Blocks are the same when they have one id. One of another type is another marker to Yjs. */
const keyOf = (node: Node): string => `${node.type.name} ${idOf(node)}`;

/** Where a write is: in the text, and in the blocks before and after it. */
interface Places {
  at: number;
  was: number;
  now: number;
}

/** Writes blocks that both documents have, and moves past them. */
const keptIn = (text: Y.Text, [places, was, now]: [Places, Node, Node]): void => {
  const [before, after] = [was.child(places.was), now.child(places.now)];
  if (!before.eq(after)) blockWritten(text, [places.at, before, after]);
  places.at += sizeOf(after);
  places.was += 1;
  places.now += 1;
};

/** Some blocks that one document has and the other one not, or that both have. */
interface Part {
  count: number;
  added?: boolean;
  removed?: boolean;
}

type Writing = [text: Y.Text, places: Places, was: Node, now: Node];

const removedIn = ([text, places, was]: Writing, count: number): void => {
  text.delete(places.at, startOf(was.children.slice(places.was, places.was + count)));
  places.was += count;
};

const addedIn = ([text, places, , now]: Writing, count: number): void => {
  const come = now.children.slice(places.now, places.now + count);
  insertBlocks(text, [places.at, come]);
  places.at += startOf(come);
  places.now += count;
};

const keptAll = ([text, places, was, now]: Writing, count: number): void => {
  for (let left = count; left > 0; left -= 1) keptIn(text, [places, was, now]);
};

/** Writes one part of the difference of two documents, and moves past it. */
const partWritten =
  (writing: Writing) =>
  ({ count, added = false, removed = false }: Part): void => {
    if (removed) removedIn(writing, count);
    else if (added) addedIn(writing, count);
    else keptAll(writing, count);
  };

/** Writes what is different in a document into Yjs, so that whatever is the same merges with what others do. */
export const written = (yjs: Y.Doc, [was, now]: [Node, Node]): void => {
  setAttrs(lookOf(yjs), [was, now]);
  const places: Places = { at: 0, was: 0, now: 0 };
  diffArrays(was.children.map(keyOf), now.children.map(keyOf)).forEach(partWritten([textOf(yjs), places, was, now]));
};
