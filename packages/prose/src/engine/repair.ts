import type { LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { freshId, type Random } from "../model/ids.js";
import { broughtBy } from "./admit.js";
import { blockElementsIn, fragmentOf } from "./fold.js";
import { type Lost, placesOf } from "./lost.js";
import { once, saysWhence } from "./splits.js";
import { changesTable, tablesMended } from "./tables.js";
import { identified, randomIn, restored, writing } from "./writing.js";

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
const putBack = (fragment: Y.XmlFragment, [lost, id]: [Lost, string]): void => {
  const block = new Y.XmlElement("textblock");
  block.setAttribute("id", id);
  block.insert(0, [new Y.XmlText(lost.text)]);
  fragment.push([block]);
  saysWhence(block, { letters: lost.letters, places: placesOf(lost) });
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

/** What is merged, and what a repair knows of it. */
interface Merging {
  document: LiveDocument;
  lost: readonly Lost[];
  transaction: Y.Transaction;
  /** The tables that the merge changed, as they were before it. */
  before: readonly Node[];
}

/** An id of its own on every block, and lost texts at the end of the document. */
const blocksRepaired = (yjs: Y.Doc, { document, lost, transaction }: Omit<Merging, "before">): string[] => {
  let given = 0;
  if (lost.length === 0 && !bringsIds(transaction)) return [];
  writing(yjs, [
    document,
    () => {
      const blocks = blockElementsIn(yjs);
      const naming = { taken: new Set<unknown>(blocks.map((block) => block.getAttribute("id"))), random: randomIn(yjs, document) };
      given = identify(blocks, naming);
      for (const each of lost) putBack(fragmentOf(yjs), [each, named(naming)]);
    },
  ]);
  return [...lost.map(({ text }) => restored(text)), ...(given > 0 ? [identified(given)] : [])];
};

/** Leaves once what is there twice, and says so. */
const leftOnce = (yjs: Y.Doc, { document, transaction }: Pick<Merging, "document" | "transaction">): string[] => {
  let notices: string[] = [];
  writing(yjs, [
    document,
    () => {
      notices = once(yjs, transaction);
    },
  ]);
  return notices;
};

/**
 * Repairs a live document after a merge, and says what was repaired: what is there twice is left once, every block has
 * an id of its own, lost texts go to its end, and tables are whole.
 */
export const repaired = (yjs: Y.Doc, merging: Merging): string[] => {
  const notices = [...leftOnce(yjs, merging), ...blocksRepaired(yjs, merging)];
  return merging.before.length > 0 || changesTable(merging.transaction) ? [...notices, ...tablesMended(yjs, merging)] : notices;
};
