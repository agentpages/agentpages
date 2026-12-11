import { type Carried, carriedBy, carriedOf, idOfType, splitOf } from "@agentpages/prose";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import * as Y from "yjs";

/** The origin of what the editor writes of where the letters of a block came from. */
const SPLITS: unique symbol = Symbol("splits");

const isLetters = (item: Y.Item): boolean => item.content instanceof Y.ContentString;

const wordsOf = (items: readonly Y.Item[]): string => items.map(({ content }) => (content instanceof Y.ContentString ? content.str : "")).join("");

const idsOf = (items: readonly Y.Item[]): Y.ID[] => items.flatMap(({ id, length }) => Array.from({ length }, (_, at) => Y.createID(id.client, id.clock + at)));

/** Some items of a list, in their order. */
const inOrder = (some: ReadonlySet<Y.Item>): Y.Item[] => {
  let [first] = some;
  while (first?.left) first = first.left;
  const all: Y.Item[] = [];
  for (let item = first ?? null; item !== null; item = item.right) if (some.has(item)) all.push(item);
  return all;
};

/** What a change deleted: the letters of each text, in their order, and the `split` of each block it removed. */
interface Deleted {
  letters: Map<Y.XmlText, Y.Item[]>;
  splits: Map<unknown, unknown>;
}

const isSplit = ({ parentSub, content }: Y.Item): boolean => parentSub === "split" && content instanceof Y.ContentAny;

const deletedIn = (transaction: Y.Transaction): Deleted => {
  const byText = new Map<Y.XmlText, Set<Y.Item>>();
  const splits = new Map<unknown, unknown>();
  Y.iterateDeletedStructs(transaction, transaction.deleteSet, (struct) => {
    if (struct instanceof Y.Item && isSplit(struct)) splits.set(struct.parent, struct.content.getContent().at(-1));
    if (!(struct instanceof Y.Item) || !isLetters(struct) || !(struct.parent instanceof Y.XmlText)) return;
    byText.set(struct.parent, (byText.get(struct.parent) ?? new Set()).add(struct));
  });
  return { letters: new Map([...byText].map(([text, items]) => [text, inOrder(items)])), splits };
};

/** Where a letter came from first: a letter its block holds as a copy came from where the block says. */
const firstOf =
  ({ creator, carried }: { creator: number | undefined; carried: readonly Carried[] }) =>
  (letter: Y.ID): Y.ID => {
    const run = carried.find(({ copy, length }) => letter.client === creator && letter.clock >= copy && letter.clock < copy + length);
    return run === undefined ? letter : Y.createID(run.client, run.clock + letter.clock - run.copy);
  };

/** The letters a block carried away from another, by where each came from first. A block that it moved is gone, with what it said. */
const originsIn = (text: Y.XmlText, { items, splits }: { items: readonly Y.Item[]; splits: Deleted["splits"] }): Y.ID[] => {
  const block = text.parent;
  const split: unknown = block instanceof Y.XmlElement ? (splits.get(block) ?? block.getAttribute("split")) : undefined;
  const carried = typeof split === "string" ? carriedBy(split) : [];
  return idsOf(items).map(firstOf({ creator: block instanceof Y.XmlElement ? idOfType(block)?.client : undefined, carried }));
};

/** The text that a struct is letters of, if it is. */
const textOfLetters = (struct: Y.Item | Y.GC | Y.Skip): Y.XmlText | undefined =>
  struct instanceof Y.Item && !struct.deleted && isLetters(struct) && struct.parent instanceof Y.XmlText ? struct.parent : undefined;

/** The letters that a transaction wrote into each text, in their order. */
const writtenIn = ({ doc, beforeState }: Y.Transaction): Map<Y.XmlText, Y.Item[]> => {
  const structs = doc.store.clients.get(doc.clientID) ?? [];
  const from = beforeState.get(doc.clientID) ?? 0;
  const byText = new Map<Y.XmlText, Set<Y.Item>>();
  for (const struct of from < Y.getState(doc.store, doc.clientID) ? structs.slice(Y.findIndexSS(structs, from)) : []) {
    const text = textOfLetters(struct);
    if (text !== undefined && struct instanceof Y.Item) byText.set(text, (byText.get(text) ?? new Set()).add(struct));
  }
  return new Map([...byText].map(([text, items]) => [text, inOrder(items)]));
};

/** Whether a transaction made a block. */
const isNew = (block: Y.XmlElement, { doc, beforeState }: Y.Transaction): boolean => {
  const id = idOfType(block);
  return id?.client === doc.clientID && id.clock >= (beforeState.get(doc.clientID) ?? 0);
};

/** Where the letters of a block that a change made came from: the letters it deleted from another text, if they are the same words. */
const splitIn = (transaction: Y.Transaction, [text, copies, { letters, splits }]: [Y.XmlText, Y.Item[], Deleted]): { block: Y.XmlElement; split: string }[] => {
  const words = wordsOf(copies);
  const [from, items = []] = [...letters].find(([moved, some]) => moved !== text && wordsOf(some) === words) ?? [];
  const parent: unknown = text.parent;
  const made = (parent instanceof Y.XmlElement ? [parent] : []).filter((block: Y.XmlElement) => isNew(block, transaction));
  return from === undefined ? [] : made.map((block) => ({ block, split: splitOf(carriedOf(originsIn(from, { items, splits }), idsOf(copies))) }));
};

/**
 * Writes in `split` where the letters of a block that the editor makes came from, when it moved them there from another
 * block, as a split or a move does: Yjs copies them. The Store leaves once what two blocks carried away at once (PROSE-19).
 * It writes after the change, as another change that is not undone, for the binding takes in no change while it makes one.
 */
export const recordSplits = (body: Y.XmlFragment): void => {
  body.observeDeep((_, transaction) => {
    if (transaction.origin !== ySyncPluginKey || transaction.deleteSet.clients.size === 0) return;
    const deleted = deletedIn(transaction);
    const splits = [...writtenIn(transaction)].flatMap(([text, copies]) => splitIn(transaction, [text, copies, deleted]));
    if (splits.length === 0) return;
    queueMicrotask(() => {
      transaction.doc.transact(() => {
        for (const { block, split } of splits) block.setAttribute("split", split);
      }, SPLITS);
    });
  });
};
