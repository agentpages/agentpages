import { createDeckDocument, createSlideDocument, type LiveThings, type ThingOp } from "@agentpages/deck";
import { TEXT } from "@agentpages/prose";
import { type Commit, fromBase64, toBase64, TOOL_SCHEMAS, WORDS } from "@agentpages/protocol";
import * as Y from "yjs";
import { called } from "./app.ts";
import { updateOf } from "./things-live.ts";
import type { AgentDeck } from "./deck-tools.ts";
import { worked } from "./prose-live.ts";
import { type Random, seeded } from "./random.ts";
import { PAGE, resultOf } from "./store.ts";

interface Named {
  collection: string;
  id: string;
}

/** Words that a person has open, with what they typed and did not send yet. */
export interface OpenWords extends Named {
  yjs: Y.Doc;
  unsent: Uint8Array[];
}

/** The same of a document of things. */
export interface Copy extends OpenWords {
  of: LiveThings;
}

const OF = { deck: createDeckDocument({ maxSlides: 500, maxStyles: 200 }), slides: createSlideDocument({ maxElements: 500 }) };

export const stateOf = async ({ server }: AgentDeck, { collection, id, revision }: Named & { revision?: number }): Promise<Uint8Array> => {
  const result = await called(server, ["state_get", { pageId: PAGE, scope: "page", collection, id, ...(revision !== undefined && { revision }) }]);
  return fromBase64(resultOf(TOOL_SCHEMAS.state_get.result, { kind: "result", result }).state ?? "");
};

/** A slide as a person opens it, or what the slides share when none is named. */
export const opening = async (deck: AgentDeck, slide?: string): Promise<Copy> => {
  const [named, of] = slide === undefined ? [{ collection: "deck", id: "main" }, OF.deck] : [{ collection: "slides", id: slide }, OF.slides];
  const yjs = new Y.Doc();
  Y.applyUpdate(yjs, await stateOf(deck, named));
  return { ...named, of, yjs, unsent: [] };
};

/** What an element says, or the notes of a slide, as a person opens it. */
export const openingWords = async (deck: AgentDeck, id: string): Promise<OpenWords> => {
  const [named, yjs] = [{ collection: WORDS, id }, new Y.Doc()];
  Y.applyUpdate(yjs, await stateOf(deck, named));
  return { ...named, yjs, unsent: [] };
};

const deltaOf = (text: { toDelta: () => { insert: unknown }[] }): { insert: unknown }[] => text.toDelta();

/** The letters of a text as Yjs counts them, with a space for each thing that is none. */
const lettersOf = (text: Y.Text): string => deltaOf(text).map(({ insert }) => (typeof insert === "string" ? insert : " ")).join("");

/** Types letters right after some words, which nobody sees until they are sent. */
export const typing = ({ yjs, unsent }: OpenWords, { after, letters }: { after: string; letters: string }): void => {
  const text = yjs.getText(TEXT);
  unsent.push(updateOf(yjs, () => { text.insert(lettersOf(text).indexOf(after) + after.length, letters); }));
};

/** What a person does to their own copy, which nobody sees until it is sent. */
export const doing = ({ of, yjs, unsent }: Copy, { ops, random = seeded(1) }: { ops: ThingOp[]; random?: Random }): void => {
  unsent.push(updateOf(yjs, () => { worked(of.edit(yjs, { ops, random })); }));
};

/** Sends what a person did to some documents, in one commit. Resolves with what the Store answers. */
export const sent = ({ server }: AgentDeck, { copies, opId }: { copies: readonly OpenWords[]; opId: string }): Promise<unknown> => {
  const ops = copies.map(({ collection, id, unsent }) => ({ op: "merge", collection, id, update: toBase64(Y.mergeUpdates(unsent)) }));
  for (const copy of copies) copy.unsent = [];
  return called(server, ["state_commit", { pageId: PAGE, scope: "page", opId, ops }]);
};

/** The commit of an answer to one. */
export const commitIn = (result: unknown): Commit => resultOf(TOOL_SCHEMAS.state_commit.result, { kind: "result", result }).commit;

/** What a person does to what the slides share, sent at once. */
export const personShares = async (deck: AgentDeck, { ops, opId }: { ops: ThingOp[]; opId: string }): Promise<Commit> => {
  const copy = await opening(deck);
  doing(copy, { ops });
  return commitIn(await sent(deck, { copies: [copy], opId }));
};

/** All that a commit says of what it mended, and of what shows nowhere. */
export const noticesIn = ({ changes }: Commit): string[] => changes.flatMap(({ notices = [] }) => notices);
