import { diffArrays } from "diff";
import type { Attrs, Node } from "prosemirror-model";
import * as Y from "yjs";
import { hunksBetween } from "../edit/letters.js";
import type { LetterRange } from "../edit/change.js";
import { schema } from "../model/schema.js";
import { attributesOf, blockIn, elementOf, elementsIn, setChanged, textsIn } from "./blocks.js";
import { fragmentOf, lookOf } from "./fold.js";

/** One text of a block, and which of the block's letters it holds. */
interface Part extends LetterRange {
  text: Y.XmlText;
}

const partsOf = (element: Y.XmlElement): Part[] => {
  let from = 0;
  return textsIn(element).map((text) => {
    const part = { text, from, to: from + text.length };
    from = part.to;
    return part;
  });
};

interface Act extends LetterRange {
  act: (text: Y.XmlText, letters: { at: number; length: number }) => void;
}

/** Does something to some letters of a block, from the last to the first. */
const onLetters = (element: Y.XmlElement, { from, to, act }: Act): void => {
  for (const part of partsOf(element).toReversed()) {
    const at = Math.max(from, part.from);
    act(part.text, { at: at - part.from, length: Math.max(0, Math.min(to, part.to) - at) });
  }
};

const firstText = (element: Y.XmlElement): Part => {
  const text = new Y.XmlText();
  element.insert(0, [text]);
  return { text, from: 0, to: 0 };
};

const insertLetters = (element: Y.XmlElement, { at, letters }: { at: number; letters: string }): void => {
  const { text, from } = partsOf(element).find(({ to }) => at <= to) ?? firstText(element);
  text.insert(at - from, letters);
};

const rewordedIn = (element: Y.XmlElement, [was, now]: [string, string]): void => {
  for (const { at, gone, come } of hunksBetween(was, now).toReversed()) {
    onLetters(element, {
      from: at,
      to: at + gone.length,
      act: (text, letters) => {
        text.delete(letters.at, letters.length);
      },
    });
    insertLetters(element, { at, letters: come });
  }
};

const NO_MARKS: Attrs = Object.fromEntries(Object.keys(schema.marks).map((name) => [name, null]));

const styledIn = (element: Y.XmlElement, now: Node): void => {
  now.forEach((letters, from) => {
    onLetters(element, {
      from,
      to: from + letters.nodeSize,
      act: (text, { at, length }) => {
        text.format(at, length, { ...NO_MARKS, ...attributesOf(letters.marks) });
      },
    });
  });
};

/** Makes a block another one. What both have stays the same to Yjs, letter by letter. */
const blockWritten = (element: Y.XmlElement, now: Node): void => {
  const was = blockIn(element);
  setChanged(element, [was, now]);
  rewordedIn(element, [was.textContent, now.textContent]);
  styledIn(element, now);
};

/** Nodes are the same when they have one id, and cells when they are in one column. One of another type is another element to Yjs. */
const keyOf = (node: Node): string => `${node.type.name} ${String(node.attrs.column ?? node.attrs.id)}`;

/** Makes the elements in an element those of a node. */
const childrenWritten = (parent: Y.XmlFragment, [was, now]: [Node, Node]): void => {
  let at = 0;
  for (const { count, added, removed } of diffArrays(was.children.map(keyOf), now.children.map(keyOf))) {
    if (removed) parent.delete(at, count);
    if (added) parent.insert(at, now.children.slice(at, at + count).map(elementOf));
    at += removed ? 0 : count;
  }
  const same = new Set(was.children);
  elementsIn(parent).forEach((element, index) => {
    if (!same.has(now.child(index))) nodeWritten(element, now.child(index));
  });
};

/** Makes an element a node. What both have stays the same to Yjs, letter by letter. */
const nodeWritten = (element: Y.XmlElement, now: Node): void => {
  if (now.isTextblock) blockWritten(element, now);
  else {
    const was = blockIn(element);
    setChanged(element, [was, now]);
    childrenWritten(element, [was, now]);
  }
};

/** Writes what is different in a document into Yjs, so that whatever is the same merges with what others do. */
export const written = (yjs: Y.Doc, [was, now]: [Node, Node]): void => {
  const look = lookOf(yjs);
  setChanged({ setAttribute: (name, value) => { look.set(name, value); }, removeAttribute: (name) => { look.delete(name); } }, [was, now]);
  childrenWritten(fragmentOf(yjs), [was, now]);
};

/** Gives elements the ids of the nodes they are, nothing moving. It returns how many it gave. */
export const renamed = (parent: Y.XmlFragment, [was, now]: [Node, Node]): number => {
  let count = 0;
  for (const [at, element] of elementsIn(parent).entries()) {
    const [one, other] = [was.child(at), now.child(at)];
    if (one.attrs.id !== other.attrs.id) element.setAttribute("id", String(other.attrs.id));
    count += Number(one.attrs.id !== other.attrs.id) + (other.isTextblock ? 0 : renamed(element, [one, other]));
  }
  return count;
};
