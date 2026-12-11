import type { LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { type Random, repairIds } from "../model/ids.js";
import { isTable, lettersOf, textblock } from "../model/places.js";
import { repaired as tablesRepaired } from "../edit/tables/repair.js";
import { cut } from "../model/text.js";
import { elementsIn } from "./blocks.js";
import { clientOf, randomFrom } from "./digest.js";
import { documentIn, fragmentOf } from "./fold.js";
import { written } from "./write.js";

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

/** Gives elements the ids of the nodes they are, nothing moving. It returns how many it gave. */
const renamed = (parent: Y.XmlFragment, [was, now]: [Node, Node]): number =>
  elementsIn(parent).reduce((count, element, at) => {
    const [one, other] = [was.child(at), now.child(at)];
    if (one.attrs.id !== other.attrs.id) element.setAttribute("id", String(other.attrs.id));
    return count + Number(one.attrs.id !== other.attrs.id) + (other.isTextblock ? 0 : renamed(element, [one, other]));
  }, 0);

/** What is merged, and what a repair knows of it. */
interface Merging {
  document: LiveDocument;
  lost: string[];
  /** The document before the merge. */
  before: Node;
}

/** Repairs a live document after a merge, and says what was repaired: lost texts go to its end, tables are made whole, and every block gets an id of its own. */
export const repaired = (yjs: Y.Doc, { document, lost, before }: Merging): string[] => {
  const random = randomIn(yjs, document);
  const was = documentIn(yjs);
  const named = new Transform(was);
  repairIds(named, random);
  const edit = new Transform(named.doc);
  edit.insert(was.content.size, lost.map((text) => textblock({}, lettersOf(text, []))));
  tablesRepaired(edit, { before, random });
  const count = { ids: 0 };
  writing(yjs, [
    document,
    () => {
      count.ids = renamed(fragmentOf(yjs), [was, named.doc]);
      written(yjs, [named.doc, edit.doc]);
    },
  ]);
  const tables = edit.doc.children.filter(isTable).some((table) => !before.children.some((other) => other.eq(table)) && !named.doc.children.some((other) => other.eq(table)));
  return [...lost.map(restored), ...(count.ids > 0 ? [identified(count.ids)] : []), ...(tables ? [tablesMended] : [])];
};
