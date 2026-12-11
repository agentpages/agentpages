import { ySyncPluginKey } from "@tiptap/y-tiptap";
import * as Y from "yjs";

const isBare = (block: unknown): block is Y.XmlElement => block instanceof Y.XmlElement && block.nodeName === "textblock" && block.length === 0;

/**
 * Gives every block of text that the editor makes its `XmlText` at once. Without it, two people who type first in one
 * empty block would each make one, and see their words twice.
 */
export const giveTexts = (body: Y.XmlFragment): void => {
  body.observe(({ changes, transaction }) => {
    if (transaction.origin !== ySyncPluginKey) return;
    const bare = [...changes.added].map(({ content }) => (content instanceof Y.ContentType ? content.type : undefined)).filter(isBare);
    if (bare.length === 0) return;
    transaction.doc.transact(() => {
      bare.forEach((block) => {
        block.insert(0, [new Y.XmlText()]);
      });
    }, ySyncPluginKey);
  });
};
