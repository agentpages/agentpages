import type { DocLetters } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { idsAt, lettersIn } from "../model/again.js";
import { hasMarker, startOf } from "../model/flat.js";
import { Refused } from "../model/refusal.js";
import { rootsOf } from "../model/roots.js";
import type { Commented } from "../review/comment.js";
import { textOf } from "./fold.js";

/** A letter or an atom of a block of text, or a marker, by the position right before it or its node. */
interface Place {
  pos: number;
  isMarker: boolean;
}

const gone = (printed: string): Refused =>
  new Refused("char_gone", { message: `Letter ${printed} is not in the document any more: someone removed it. Choose the words again.` });

const idOf = (printed: string): Y.ID => {
  const dot = printed.indexOf(".");
  return Y.createID(Number.parseInt(printed.slice(0, dot), 36), Number(printed.slice(dot + 1)));
};

/** Where a letter is in the text, or the one that was written again of it. */
const placeOf = (yjs: Y.Doc, printed: string): number => {
  const rootOf = rootsOf(yjs);
  const root = rootOf(idOf(printed));
  const letter = lettersIn(textOf(yjs)).find(({ id }) => Y.compareIDs(rootOf(id), root));
  if (letter === undefined) throw gone(printed);
  return letter.at;
};

/** What stands at a place of what a node holds, which begins at a position. */
const standingIn = (parent: Node, [at, start]: [number, number]): Place => {
  const index = parent.children.findIndex((_, end) => startOf(parent.children.slice(0, end + 1)) > at);
  const [node, before] = [parent.child(index), parent.children.slice(0, index)];
  const [left, pos] = [at - startOf(before), before.reduce((sum, { nodeSize }) => sum + nodeSize, start)];
  if (node.isTextblock) return left < node.content.size ? { pos: pos + 1 + left, isMarker: false } : { pos, isMarker: true };
  const inside = left - Number(hasMarker(node));
  return inside >= 0 && inside < startOf(node.children) ? standingIn(node, [inside, pos + 1]) : { pos, isMarker: true };
};

/** Whether two places are letters of one block, in their order. No marker is in a block of text. */
const isRun = (doc: Node, [start, end]: [Place, Place]): boolean => !start.isMarker && end.pos >= start.pos && doc.resolve(start.pos).sameParent(doc.resolve(end.pos));

/** What the first and the last of `chars` name: letters of one block, or twice the marker of a block or a cell. */
export const lettersAt = (yjs: Y.Doc, { doc, chars: [first, last] }: { doc: Node } & DocLetters): Commented => {
  const [start, end] = [standingIn(doc, [placeOf(yjs, first), 0]), standingIn(doc, [placeOf(yjs, last), 0])];
  if (start.isMarker && start.pos === end.pos) return { pos: start.pos };
  if (!isRun(doc, [start, end])) throw new Refused("not_inline", { message: "A comment is on letters of one block, the first before the last, or on one block or cell." });
  return { from: start.pos, to: end.pos + 1 };
};

/** How far into the text a position of a document is: that of a letter, or that of what stands there, by its marker. */
const placeAt = (doc: Node, pos: number): number => {
  const $pos = doc.resolve(pos);
  const inside = Array.from({ length: $pos.depth + 1 }, (_, depth) => {
    const node = $pos.node(depth);
    return node.isTextblock ? $pos.parentOffset : Number(depth > 0 && hasMarker(node)) + startOf(node.children.slice(0, $pos.index(depth)));
  });
  const standing = $pos.parent.isTextblock ? null : $pos.nodeAfter;
  return inside.reduce((sum, places) => sum + places, standing?.isTextblock === true ? standing.content.size : 0);
};

const printed = ({ client, clock }: Y.ID): string => `${client.toString(36)}.${String(clock)}`;

/** How a person's browser names what they comment on: by its first and its last letter, or twice by its marker. */
export const lettersOn = (text: Y.Text, { doc, on }: { doc: Node; on: Commented }): DocLetters["chars"] => {
  const [first, last] = "pos" in on ? [on.pos, on.pos] : [on.from, on.to - 1];
  const named = (pos: number): string => idsAt(text, [placeAt(doc, pos), 1]).map(printed).join("");
  return [named(first), named(last)];
};
