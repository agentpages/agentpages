import { FRAGMENT } from "@agentpages/prose";
import { fromBase64, toBase64 } from "@agentpages/protocol";
import * as Y from "yjs";

/** The text of a document. */
export type Body = Y.XmlFragment;

const isBlock = (block: unknown): block is Y.XmlElement => block instanceof Y.XmlElement;

/** The text of a block. */
export const wordsOf = (block: Y.XmlElement): string => block.toJSON().replaceAll(/<[^>]*>/gu, "");

/** The text of every block of a document. */
export const linesIn = (body: Y.XmlFragment | null | undefined): string[] => body?.toArray().filter(isBlock).map(wordsOf) ?? [];

/** The text of every block of a document, by its id. */
export const wordsIn = (body: Y.XmlFragment): Record<string, string> =>
  Object.fromEntries(body.toArray().filter(isBlock).map((block) => [String(block.getAttribute("id")), wordsOf(block)]));

/** The text of a block, to type in. */
export const textAt = (body: Y.XmlFragment | null | undefined, at: number): Y.XmlText => {
  const block = body?.get(at);
  const text = isBlock(block) ? block.get(0) : undefined;
  if (!(text instanceof Y.XmlText)) throw new TypeError(`Block ${at} has no text.`);
  return text;
};

/** What a paragraph says: words, or words that are a link. */
export type Said = string | { text: string; link: string };

const delta = (said: Said): { insert: string; attributes?: Record<string, { href: string }> }[] =>
  typeof said === "string" ? [{ insert: said }] : [{ insert: said.text, attributes: { link: { href: said.link } } }];

/** Writes the paragraph of an id: at the end of the document, or in place of what it says. */
export const writeIn = (body: Y.XmlFragment | null | undefined, [id, said]: [string, Said]): void => {
  const at = body?.toArray().findIndex((block) => isBlock(block) && block.getAttribute("id") === id) ?? -1;
  if (at !== -1) {
    const text = textAt(body, at);
    text.delete(0, text.length);
    text.applyDelta(delta(said));
    return;
  }
  body?.doc?.transact(() => {
    const block = new Y.XmlElement("textblock");
    const text = new Y.XmlText();
    text.applyDelta(delta(said));
    block.setAttribute("id", id);
    block.insert(0, [text]);
    body.push([block]);
  });
};

/** The text of a live document. */
export const textIn = (doc: Y.Doc): Body => doc.getXmlFragment(FRAGMENT);

/** The document of a state, as the Store answers it. */
export const bodyOf = (state: string | undefined): Y.XmlFragment => {
  const doc = new Y.Doc();
  if (state !== undefined) Y.applyUpdate(doc, fromBase64(state));
  return textIn(doc);
};

/** What an act on a document changes, as a `merge` takes it. */
export const updateBy = (body: Y.XmlFragment, act: () => void): string => {
  const { doc } = body;
  if (doc === null) throw new Error("The text is in no document.");
  const before = Y.encodeStateVector(doc);
  act();
  return toBase64(Y.encodeStateAsUpdate(doc, before));
};
