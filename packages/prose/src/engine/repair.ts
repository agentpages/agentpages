import type { LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { mendedAfterMerge } from "../edit/tables/repair.js";
import type { Random } from "../model/ids.js";
import { isTable } from "../model/places.js";
import { cut } from "../model/text.js";
import { clientOf, randomFrom } from "./digest.js";
import { documentIn, fragmentOf } from "./fold.js";
import { renamed, written } from "./write.js";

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

const tablesMended = "Rows and columns that people changed at once were made whole again.";

/** What is merged, and what a repair knows of it. */
interface Merging {
  document: LiveDocument;
  lost: string[];
  /** The document before the merge. */
  before: Node;
}

/** Repairs a live document after a merge, and says what was repaired: lost texts go to its end, tables are made whole, and every block gets an id of its own. */
export const repaired = (yjs: Y.Doc, { document, lost, before }: Merging): string[] => {
  const was = documentIn(yjs);
  const { named, now } = mendedAfterMerge(was, { lost, before, random: randomIn(yjs, document) });
  const count = { ids: 0 };
  writing(yjs, [
    document,
    () => {
      count.ids = renamed(fragmentOf(yjs), [was, named]);
      written(yjs, [named, now]);
    },
  ]);
  const tables = now.children.filter(isTable).some((table) => !before.children.some((other) => other.eq(table)) && !named.children.some((other) => other.eq(table)));
  return [...lost.map(restored), ...(count.ids > 0 ? [identified(count.ids)] : []), ...(tables ? [tablesMended] : [])];
};
