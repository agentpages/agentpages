import type { LiveDocument } from "@agentpages/protocol";
import * as Y from "yjs";
import { againOf, isOfWords, onceEach } from "../model/again.js";
import { isTextMarker, runsIn } from "../model/flat.js";
import { broughtBy, type Merged } from "./admit.js";
import { clientOf, randomFrom } from "./digest.js";
import { textOf } from "./fold.js";
import { home } from "./home.js";
import { identify, namingOf } from "./identify.js";
import { tablesMended } from "./tables.js";

/** Ids for new blocks, the same whenever the same document is changed. */
export const randomIn = (yjs: Y.Doc, { session }: LiveDocument): (() => number) => randomFrom(`${session}/${Y.encodeStateVector(yjs).join(",")}`);

/** Writes into a live document in the name of the Store. */
export const writing = (yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => void]): void => {
  yjs.clientID = clientOf(session);
  yjs.transact(write);
};

/** The countable item after another one in the text, past the ones that are gone. */
const rightOf = ({ right }: Y.Item): Y.Item | null => (right === null || (!right.deleted && right.countable) ? right : rightOf(right));

/** Whether letters are ended by no marker of a block of text. */
const isHomeless = (item: Y.Item): boolean => {
  const right = rightOf(item);
  return right === null || (right.content instanceof Y.ContentType && !isTextMarker(right.content.type));
};

const isMarking = (text: Y.Text, { parent, content }: Y.Item): boolean => parent !== text || content instanceof Y.ContentType;

/** Whether a merge brought or removed a marker or its attributes, or letters that may follow none: all that a repair mends. */
const isRepairing = ({ transaction, unmarks }: Merged): boolean => {
  const text = textOf(transaction.doc);
  const brought = broughtBy(transaction).filter((struct): struct is Y.Item => struct instanceof Y.Item && !struct.deleted);
  return unmarks || brought.some((item) => isMarking(text, item) || (isOfWords(item.content) && isHomeless(item)));
};

/** Whether a merge brought letters that say which letters they are written again of. */
const bringsAgain = ({ transaction }: Merged): boolean =>
  broughtBy(transaction).some((struct) => struct instanceof Y.Item && struct.parent === againOf(transaction.doc));

/** Gives every block an id of its own, and letters that no block holds a paragraph, makes every table whole, and says what it did. */
export const mended = (yjs: Y.Doc, { document, isNew }: { document: LiveDocument; isNew: (id: Y.ID) => boolean }): string[] => {
  const text = textOf(yjs);
  const runs = runsIn(text);
  const naming = namingOf(runs, randomIn(yjs, document));
  const given = identify(runs, naming);
  return [...home(text, [runs, naming]), ...given, ...tablesMended(yjs, { naming, isNew })];
};

/**
 * Repairs a live document after a merge, and says what was repaired: one of letters that are the same letter, an id of
 * its own on every block, a block for every letter, and a cell in every place of a table. A marker that goes may leave
 * letters that no block holds.
 */
export const repaired = (yjs: Y.Doc, { document, merged }: { document: LiveDocument; merged: Merged }): string[] => {
  const copies = bringsAgain(merged);
  const { beforeState: before } = merged.transaction;
  let notices: string[] = [];
  if (copies || isRepairing(merged)) {
    writing(yjs, [
      document,
      () => {
        if (copies) onceEach(textOf(yjs));
        notices = mended(yjs, { document, isNew: ({ client, clock }) => clock >= (before.get(client) ?? 0) });
      },
    ]);
  }
  return notices;
};
