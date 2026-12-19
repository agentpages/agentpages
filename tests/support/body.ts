import { blocksIn, commented, runsIn, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { fromBase64, toBase64 } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { NAMES } from "./prose.ts";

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
  return { start: run.start, length: block.content.size };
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

const blockOf = (id: string, said: Said): Node => {
  const [words, marks] = typeof said === "string" ? [said, []] : [said.text, [schema.mark("link", { href: said.link })]];
  return schema.node("textblock", { id }, words === "" ? [] : [schema.text(words, marks)]);
};

/** Writes an edit into a text as one change. */
export const writeEdit = (text: Y.Text, edit: Transform): void => {
  stepsWritten(text, [[edit], { most: Infinity }]);
};

/** Writes the paragraph of an id: at the end of the document, or in place of what it says. */
export const writeIn = (body: Maybe, [id, said]: [string, Said]): void => {
  if (body === null || body === undefined) return;
  const edit = new Transform(schema.node("doc", null, blocksIn(body)));
  const at = edit.doc.children.findIndex((block) => block.attrs.id === id);
  const from = edit.doc.children.slice(0, at === -1 ? undefined : at).reduce((pos, { nodeSize }) => pos + nodeSize, 0);
  edit.replaceWith(from, from + (edit.doc.children[at]?.nodeSize ?? 0), blockOf(id, said));
  body.doc?.transact(() => { writeEdit(body, edit); });
};

/** Puts the comment of a thread on some letters, as the Store writes it. */
export const commentIn = (body: Body, [thread, from, to]: [string, number, number]): void => {
  const doc = schema.node("doc", null, blocksIn(body));
  writeEdit(body, commented(doc, { thread, on: { from, to }, names: NAMES }).transform);
};

/** Puts the comment of a thread on the block or the cell at a position, as a whole. */
export const commentOnAt = (body: Body, [thread, pos]: [string, number]): void => {
  writeEdit(body, commented(schema.node("doc", null, blocksIn(body)), { thread, on: { pos }, names: NAMES }).transform);
};

/** Puts the comment of a thread on the first block as a whole. */
export const commentOnFirst = (body: Body, thread: string): void => {
  commentOnAt(body, [thread, 0]);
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
