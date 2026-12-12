import { diffArrays } from "diff";
import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { hunksBetween } from "../edit/letters.js";
import { attributesOf, hasMarker, insertBlocks, insertWords, markerAt, setAttrs, sizeOf, startOf } from "../model/flat.js";
import { copiesWritten } from "../model/moved.js";
import { idOf, isAtom } from "../model/places.js";
import { stepWritten } from "../model/steps.js";
import { lookOf, textOf } from "./fold.js";

/** Puts every atom of a block where a letter or another atom stands in the text. */
const atomsWritten = (text: Y.Text, [at, was, now]: [number, readonly (Node | null)[], Node]): void => {
  now.forEach((atom, offset) => {
    if (!isAtom(atom) || was[offset]?.hasMarkup(atom.type, atom.attrs, was[offset].marks) === true) return;
    text.delete(at + offset, 1);
    insertWords(text, [at + offset, atom]);
  });
};

/** Makes the letters of a block that begin at a place of the text other letters. What both have stays the same to Yjs, letter by letter. */
const rewordedIn = (text: Y.Text, [at, was, now]: [number, Node, Node]): void => {
  let places: (Node | null)[] = was.children.flatMap((words) => Array.from({ length: words.nodeSize }, () => (words.isText ? null : words)));
  for (const { at: offset, gone, come } of hunksBetween(was.textContent, now.textContent).toReversed()) {
    text.delete(at + offset, gone.length);
    text.insert(at + offset, come);
    places = [...places.slice(0, offset), ...Array.from({ length: come.length }, () => null), ...places.slice(offset + gone.length)];
  }
  atomsWritten(text, [at, places, now]);
};

const styledIn = (text: Y.Text, [at, now]: [number, Node]): void => {
  now.forEach((letters, offset) => {
    text.format(at + offset, letters.nodeSize, attributesOf(letters.marks));
  });
};

/** Makes a block that begins at a place of the text another one. */
const blockWritten = (text: Y.Text, [at, was, now]: [number, Node, Node]): void => {
  rewordedIn(text, [at, was, now]);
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
  if (was === now) return;
  setAttrs(lookOf(yjs), [was, now]);
  const places: Places = { at: 0, was: 0, now: 0 };
  diffArrays(was.children.map(keyOf), now.children.map(keyOf)).forEach(partWritten([textOf(yjs), places, was, now]));
};

/** Whether a step splits a block or joins two: a marker comes or goes, and the letters around it stay. */
const isSeam = ({ from, to, slice }: ReplaceStep, doc: Node): boolean => slice.openStart > 0 || !doc.resolve(from).sameParent(doc.resolve(to));

/** Whether a step puts blocks that the document has somewhere else, before they go from where they were. */
const isCopying = ({ from, to, slice }: ReplaceStep, doc: Node): boolean => {
  const id: unknown = slice.content.firstChild?.attrs.id;
  return from === to && id !== undefined && doc.children.some(({ attrs }) => attrs.id === id);
};

/** How a step is written that says more than the documents before and after it, if it does. */
const writerOf = (step: Step, doc: Node): ((text: Y.Text, after: Node) => void) | undefined => {
  if (!(step instanceof ReplaceStep)) return undefined;
  if (isSeam(step, doc)) return (text, after) => { stepWritten(text, [doc, after]); };
  if (!isCopying(step, doc)) return undefined;
  return (text) => { copiesWritten(text, [doc, { nodes: step.slice.content.content, index: doc.resolve(step.from).index() }]); };
};

/** Writes an edit into Yjs. No letter is written again, but those of blocks that move. */
export const editWritten = (yjs: Y.Doc, { steps, docs, doc }: Transform): void => {
  const docAt = (at: number): Node => docs[at] ?? doc;
  let done = 0;
  for (const [at, step] of steps.entries()) {
    const write = writerOf(step, docAt(at));
    if (write === undefined) continue;
    written(yjs, [docAt(done), docAt(at)]);
    write(textOf(yjs), docAt(at + 1));
    done = at + 1;
  }
  written(yjs, [docAt(done), doc]);
};
