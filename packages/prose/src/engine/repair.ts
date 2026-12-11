import type { LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { type Random, repairIds } from "../model/ids.js";
import { idOf, lettersOf, textblock } from "../model/places.js";
import { cut } from "../model/text.js";
import { elementOf } from "./blocks.js";
import { clientOf, randomFrom } from "./digest.js";
import { documentIn, elementsIn, fragmentOf } from "./fold.js";

const SHOWN = 80;

/** Ids for new blocks, the same whenever the same document is changed. */
export const randomIn = (yjs: Y.Doc, { session }: LiveDocument): Random => randomFrom(`${session}/${Y.encodeStateVector(yjs).join(",")}`);

/** Writes into a live document in the name of the Store. */
export const writing = (yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => void]): void => {
  yjs.clientID = clientOf(session);
  yjs.transact(write);
};

const restored = (text: string): string => `Words typed into a block that someone else removed or moved were put back at the end: "${cut(text, SHOWN)}"`;

const identified = (count: number): string => `Blocks without an id of their own got one: ${String(count)}.`;

/** What a document becomes: with lost texts at its end, and an id of its own on every block. */
const mended = (doc: Node, { lost, random }: { lost: string[]; random: Random }): Node => {
  const edit = new Transform(doc);
  edit.insert(doc.content.size, lost.map((text) => textblock({}, lettersOf(text, []))));
  repairIds(edit, random);
  return edit.doc;
};

/** Repairs a live document after a merge, and says what was repaired. */
export const repaired = (yjs: Y.Doc, { document, lost }: { document: LiveDocument; lost: string[] }): string[] => {
  const was = documentIn(yjs);
  const now = mended(was, { lost, random: randomIn(yjs, document) });
  const renamed = elementsIn(yjs)
    .map((element, at) => ({ element, before: idOf(was.child(at)), id: idOf(now.child(at)) }))
    .filter(({ before, id }) => id !== before);
  writing(yjs, [
    document,
    () => {
      for (const { element, id } of renamed) element.setAttribute("id", id);
      fragmentOf(yjs).push(now.children.slice(was.childCount).map(elementOf));
    },
  ]);
  return [...lost.map(restored), ...(renamed.length > 0 ? [identified(renamed.length)] : [])];
};
