import type { LiveDocument } from "@agentpages/protocol";
import * as Y from "yjs";
import { freshId, type Random } from "../model/ids.js";
import { quoted } from "../model/text.js";
import { broughtBy } from "./admit.js";
import { clientOf, randomFrom } from "./digest.js";
import { elementsIn, fragmentOf } from "./fold.js";
import type { Lost } from "./lost.js";
import { saysWhence } from "./splits.js";

/** Ids for new blocks, the same whenever the same document is changed. */
export const randomIn = (yjs: Y.Doc, { session }: LiveDocument): Random => randomFrom(`${session}/${Y.encodeStateVector(yjs).join(",")}`);

/** Writes into a live document in the name of the Store. */
export const writing = (yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => void]): void => {
  yjs.clientID = clientOf(session);
  yjs.transact(write);
};

const restored = (text: string): string => `Words typed into a block that someone else removed or moved were put back at the end: ${quoted(text)}`;

const identified = (count: number): string => `Blocks without an id of their own got one: ${String(count)}.`;

/** The ids blocks have, and where new ones come from. */
interface Naming {
  taken: Set<unknown>;
  random: Random;
}

const named = (naming: Naming): string => {
  const id = freshId(naming.taken, naming.random);
  naming.taken.add(id);
  return id;
};

/** A paragraph that puts lost letters back, and says where they came from. */
const putBack = (fragment: Y.XmlFragment, [{ text, letters }, id]: [Lost, string]): void => {
  const block = new Y.XmlElement("textblock");
  block.setAttribute("id", id);
  block.insert(0, [new Y.XmlText(text)]);
  fragment.push([block]);
  saysWhence(block, letters);
};

/**
 * Gives an id to every block that has none, or one that an earlier block has, and returns how many it gave. A block
 * with the id of another is a copy, whose letters came from nowhere: it loses its `split`.
 */
const identify = (blocks: readonly Y.XmlElement[], naming: Naming): number => {
  const seen = new Set<unknown>();
  const copies = blocks.filter((block) => {
    const id: unknown = block.getAttribute("id");
    const isCopy = typeof id !== "string" || seen.has(id);
    seen.add(id);
    return isCopy;
  });
  for (const block of copies) {
    block.setAttribute("id", named(naming));
    block.removeAttribute("split");
  }
  return copies.length;
};

/** Whether a transaction brought a block or an id, the only things that can leave a block without an id of its own. */
const bringsIds = (transaction: Y.Transaction): boolean =>
  broughtBy(transaction).some((struct) => struct instanceof Y.Item && (struct.parentSub === "id" || (struct.content instanceof Y.ContentType && struct.parent === fragmentOf(transaction.doc))));

/** Repairs a live document after a merge, and says what was repaired: an id of its own on every block, and lost texts at its end. */
export const repaired = (yjs: Y.Doc, { document, lost, transaction }: { document: LiveDocument; lost: readonly Lost[]; transaction: Y.Transaction }): string[] => {
  let given = 0;
  if (lost.length === 0 && !bringsIds(transaction)) return [];
  writing(yjs, [
    document,
    () => {
      const blocks = elementsIn(yjs);
      const naming = { taken: new Set<unknown>(blocks.map((block) => block.getAttribute("id"))), random: randomIn(yjs, document) };
      given = identify(blocks, naming);
      for (const each of lost) putBack(fragmentOf(yjs), [each, named(naming)]);
    },
  ]);
  return [...lost.map(({ text }) => restored(text)), ...(given > 0 ? [identified(given)] : [])];
};
