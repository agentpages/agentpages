import { diffArrays } from "diff";
import type { Attrs, Node } from "prosemirror-model";
import * as Y from "yjs";
import { hunksBetween } from "../edit/letters.js";
import type { Range } from "../edit/change.js";
import { idOf } from "../model/places.js";
import { schema } from "../model/schema.js";
import { attributesOf, blockIn, elementOf, setAttribute, valuesOf } from "./blocks.js";
import { fragmentOf } from "./fold.js";

/** One text of a block, and which of the block's letters it holds. */
interface Part extends Range {
  text: Y.XmlText;
}

/** The texts of a block: one, but for people who wrote into an empty block at once. */
const partsOf = (element: Y.XmlElement): Part[] => {
  let from = 0;
  return element.toArray().flatMap((text) => {
    if (!(text instanceof Y.XmlText)) return [];
    const part = { text, from, to: from + text.length };
    from = part.to;
    return [part];
  });
};

interface Act extends Range {
  act: (text: Y.XmlText, letters: { at: number; length: number }) => void;
}

/** Does something to some letters of a block, from the last to the first. */
const onLetters = (element: Y.XmlElement, { from, to, act }: Act): void => {
  for (const part of partsOf(element).toReversed()) {
    const at = Math.max(from, part.from);
    const length = Math.min(to, part.to) - at;
    if (length > 0) act(part.text, { at: at - part.from, length });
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
    if (come !== "") insertLetters(element, { at, letters: come });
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

const attributesIn = (element: Y.XmlElement, [was, now]: [Node, Node]): void => {
  const before = valuesOf(was);
  const changed = Object.entries(valuesOf(now)).filter(([name, value]) => value !== before[name]);
  for (const attribute of changed) setAttribute(element, attribute);
};

/** Makes a block another one. What both have stays the same to Yjs, letter by letter. */
const blockWritten = (element: Y.XmlElement, [was, now]: [Node, Node]): void => {
  attributesIn(element, [was, now]);
  if (!now.isTextblock) return;
  rewordedIn(element, [was.textContent, now.textContent]);
  if (!blockIn(element).eq(now)) styledIn(element, now);
};

/** Blocks are the same when they have one id. One of another type is another element to Yjs. */
const keyOf = (node: Node): string => `${node.type.name} ${idOf(node)}`;

/** Writes what is different in a document into Yjs, so that whatever is the same merges with what others do. */
export const written = (yjs: Y.Doc, [was, now]: [Node, Node]): void => {
  const fragment = fragmentOf(yjs);
  let [from, at] = [0, 0];
  for (const { count, added, removed } of diffArrays(was.children.map(keyOf), now.children.map(keyOf))) {
    const nodes = now.children.slice(at, at + count);
    if (removed) fragment.delete(at, count);
    else if (added) fragment.insert(at, nodes.map(elementOf));
    else keptIn(fragment.slice(at, at + count), [was.children.slice(from, from + count), nodes]);
    from += added ? 0 : count;
    at += removed ? 0 : count;
  }
};

const keptIn = (elements: ReturnType<Y.XmlFragment["toArray"]>, [was, now]: [Node[], Node[]]): void => {
  elements.forEach((element, at) => {
    const [before, after] = [was[at], now[at]];
    if (element instanceof Y.XmlElement && before && after) blockWritten(element, [before, after]);
  });
};
