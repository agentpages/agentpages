import { blocksIn, insertBlocks, runsIn, schema, TEXT } from "@agentpages/prose";
import { fromBase64, toBase64 } from "@agentpages/protocol";
import * as Y from "yjs";

/** The text of a document. */
export type Body = Y.Text;

type Maybe = Y.Text | null | undefined;

/** The text of every block of a document. */
export const linesIn = (body: Maybe): string[] => (body === null || body === undefined ? [] : blocksIn(body).map((block) => block.textContent));

/** The text of every block of a document, by its id. */
export const wordsIn = (body: Y.Text): Record<string, string> => Object.fromEntries(blocksIn(body).map((block) => [String(block.attrs.id), block.textContent]));

/** The letters of a block, as a person types them. */
export interface Letters {
  insert(at: number, words: string): void;
  delete(at: number, length: number): void;
  length: number;
}

/** Where the letters of a block begin in the text, and how many there are. */
const lettersAt = (body: Y.Text, at: number): { start: number; length: number } => {
  const [runs, blocks] = [runsIn(body), blocksIn(body)];
  const [run, block] = [runs[at], blocks[at]];
  if (run === undefined || block === undefined) throw new TypeError(`There is no block ${at}.`);
  return { start: run.start + (run.marker === null ? 0 : 1), length: block.content.size };
};

/** The letters of a block, to type in. */
export const textAt = (body: Maybe, at: number): Letters => {
  if (body === null || body === undefined) throw new TypeError("There is no document.");
  const { start, length } = lettersAt(body, at);
  return {
    insert: (offset, words) => {
      body.insert(start + offset, words);
    },
    delete: (offset, count) => {
      body.delete(start + offset, count);
    },
    length,
  };
};

/** What a paragraph says: words, or words that are a link. */
export type Said = string | { text: string; link: string };

const attributesOf = (said: Said): Record<string, unknown> => ({ link: typeof said === "string" ? null : { href: said.link } });

const wordsOf = (said: Said): string => (typeof said === "string" ? said : said.text);

/** Writes the paragraph of an id: at the end of the document, or in place of what it says. */
export const writeIn = (body: Maybe, [id, said]: [string, Said]): void => {
  if (body === null || body === undefined) return;
  const at = blocksIn(body).findIndex((block) => block.attrs.id === id);
  body.doc?.transact(() => {
    if (at === -1) insertBlocks(body, [body.length, [schema.node("textblock", { id })]]);
    const { start, length } = lettersAt(body, at === -1 ? blocksIn(body).length - 1 : at);
    body.delete(start, length);
    body.insert(start, wordsOf(said), attributesOf(said));
  });
};

/** The text of a live document. */
export const textIn = (doc: Y.Doc): Body => doc.getText(TEXT);

/** The document of a state, as the Store answers it. */
export const bodyOf = (state: string | undefined): Y.Text => {
  const doc = new Y.Doc();
  if (state !== undefined) Y.applyUpdate(doc, fromBase64(state));
  return textIn(doc);
};

/** What an act on a document changes, as a `merge` takes it. */
export const updateBy = (body: Y.Text, act: () => void): string => {
  const { doc } = body;
  if (doc === null) throw new Error("The text is in no document.");
  const before = Y.encodeStateVector(doc);
  act();
  return toBase64(Y.encodeStateAsUpdate(doc, before));
};
