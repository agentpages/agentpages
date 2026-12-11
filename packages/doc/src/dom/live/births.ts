import { ySyncPluginKey } from "@tiptap/y-tiptap";
import * as Y from "yjs";

/** The blocks of text in what was added: itself, or those in a table, a row or a cell. */
const textsIn = (type: unknown): unknown[] => {
  if (!(type instanceof Y.XmlElement)) return [];
  return type.nodeName === "textblock" ? [type] : type.toArray().flatMap(textsIn);
};

const isBare = (block: unknown): block is Y.XmlElement => block instanceof Y.XmlElement && block.length === 0;

/**
 * Gives every block of text that the editor makes its `XmlText` at once, in a table too. Without it, two people who
 * type first in one empty block would each make one, and see their words twice.
 */
export const giveTexts = (body: Y.XmlFragment): void => {
  body.observeDeep((events, transaction) => {
    if (transaction.origin !== ySyncPluginKey) return;
    const added = events.flatMap(({ changes }) => [...changes.added]).map(({ content }) => (content instanceof Y.ContentType ? content.type : undefined));
    const bare = added.flatMap(textsIn).filter(isBare);
    if (bare.length === 0) return;
    transaction.doc.transact(() => {
      bare.forEach((block) => {
        block.insert(0, [new Y.XmlText()]);
      });
    }, ySyncPluginKey);
  });
};
