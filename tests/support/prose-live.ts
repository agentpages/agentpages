import type { LiveChange, LiveDocument, LiveEdited, LiveVerdict } from "@agentpages/protocol";
import { proseModel, runsIn, TEXT } from "@agentpages/prose";
import { vi } from "vitest";
import * as Y from "yjs";
import { type Letters, textAt } from "./body.ts";

/** What a verdict holds, of a request that must work. */
export const worked = <T>(verdict: LiveVerdict<T>): T => {
  if (!verdict.ok) throw new Error(verdict.refusal.message);
  return verdict.value;
};

const isText = (value: unknown): value is { text: string } => typeof value === "object" && value !== null && "text" in value;

/** A live document as a Store keeps it, over the model. */
export interface Kept extends LiveDocument {
  parts: Uint8Array[];
}

export const kept = (): Kept => ({ session: "session", parts: [] });

/** Saves a change as a Store does, and returns its update. */
export const save = (document: Kept, change: LiveChange | null): Uint8Array[] => {
  if (change === null) return [];
  document.parts.push(change.update);
  return [change.update];
};

/** The text of a live document, as an agent reads all of it. */
export const readText = (document: LiveDocument, kind = "document"): string => {
  const shown = worked(proseModel.read(document, { kind }));
  return isText(shown) ? shown.text : "";
};

/** A Yjs document that holds a state. */
export const docFrom = (state: Uint8Array): Y.Doc => {
  const yjs = new Y.Doc();
  Y.applyUpdate(yjs, state);
  return yjs;
};

/** A live document that an agent wrote as Markdown. */
export const writtenAs = (markdown: string): Kept => {
  const document = kept();
  const edit = { op: "insert", at: { root: true }, side: "end", content: { markdown } };
  save(document, worked(proseModel.edit(document, [edit])).change);
  return document;
};

/** What a person does to the text of a document, as an update. They have not seen what comes later. */
export const doneBy = (document: LiveDocument, change: (text: Y.Text, yjs: Y.Doc) => void): Uint8Array => {
  const yjs = docFrom(proseModel.state(document));
  const made: { update: Uint8Array } = { update: new Uint8Array() };
  yjs.once("update", (update: Uint8Array) => {
    made.update = update;
  });
  yjs.transact(() => {
    change(yjs.getText(TEXT), yjs);
  });
  return made.update;
};

/** A change that a person's update makes. It is saved. */
export const mergedInto = (document: Kept, update: Uint8Array): LiveChange | null => {
  const change = worked(proseModel.merge(document, update));
  save(document, change);
  return change;
};

/** Merges updates, and returns what was repaired after each. */
export const noticesOf = (document: Kept, ...updates: Uint8Array[]): (string[] | undefined)[] => updates.map((update) => mergedInto(document, update)?.notices);

/** What a person does to the text of a block. */
export const typedIn = (document: LiveDocument, [block, type]: [number, (letters: Letters) => void]): Uint8Array =>
  doneBy(document, (text) => {
    type(textAt(text, block));
  });

/** A marker of a block with some attributes, `type` among them. */
export const markerOf = (attributes: Record<string, unknown>): Y.Map<unknown> => new Y.Map(Object.entries(attributes));

/** Removes a block, its marker and its letters. */
export const removeBlock = (text: Y.Text, block: number): void => {
  const runs = runsIn(text);
  const start = runs[block]?.start ?? 0;
  text.delete(start, (runs[block + 1]?.start ?? text.length) - start);
};

/** The update and the state of an edit that changed something. */
export const changeIn = ({ change }: LiveEdited): LiveChange => {
  if (change === null) throw new Error("It changed nothing.");
  return change;
};

export const refusalOf = (verdict: LiveVerdict<unknown>): unknown => (verdict.ok ? "done" : verdict.refusal);

/** An agent's edit, saved. */
export const editedIn = (document: Kept, ...ops: unknown[]): LiveEdited => {
  const made = worked(proseModel.edit(document, ops));
  save(document, made.change);
  return made;
};

/** The id of the letter or the marker at a place of a text. */
export const idAt = (text: Y.Text, at: number): Y.ID => Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0);

/** A letter as `again` names it. */
export const keyOf = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;

/** The ids Yjs gave the letters of a block. */
export const letterIds = (document: LiveDocument, block: number): string[] => {
  const text = docFrom(proseModel.state(document)).getText(TEXT);
  const run = runsIn(text)[block];
  const start = run?.start ?? 0;
  const length = run?.ops.reduce((sum, { insert }) => sum + String(insert).length, 0) ?? 0;
  return Array.from({ length }, (_, at) => JSON.stringify(Y.createRelativePositionFromTypeIndex(text, start + at).item));
};

/** The blocks of a document, without their ids and hashes. */
export const blocksOf = (document: LiveDocument): string[] =>
  readText(document, "outline").split("\n").slice(1).map((line) => line.replace(/^@\w+ [0-9a-f]{8} ?/u, ""));

export const idsOf = (document: LiveDocument): string[] => [...readText(document, "outline").matchAll(/^@(\w+)/gmu)].map(([, id = ""]) => id).slice(1);

/** How many documents Yjs holds while something is done. */
export const heldIn = (act: () => void): number => {
  const get = vi.spyOn(Y.Doc.prototype, "get");
  act();
  const held = new Set(get.mock.contexts).size;
  get.mockRestore();
  return held;
};

/** What a document reads as, and what its state reads as when it is all a document holds. */
export const readings = (document: Kept): string[] => [readText(document), readText({ session: document.session, parts: [proseModel.state(document)] })];

/** What a person whose Yjs client has this number writes in a new document. */
export const writtenFirst = (client: number, write: (text: Y.Text) => void): Uint8Array => {
  const yjs = new Y.Doc();
  yjs.clientID = client;
  write(yjs.getText(TEXT));
  return Y.encodeStateAsUpdate(yjs);
};

/** A document of one block: the letter `l` of client 1, then `z` of client 2. */
export const startedByTwo = (): Kept => {
  const document = kept();
  const block = writtenFirst(2, (text) => {
    text.insert(0, "z");
    text.insertEmbed(1, markerOf({ type: "textblock", id: "a" }));
  });
  mergedInto(document, Y.mergeUpdates([writtenFirst(1, (text) => { text.insert(0, "l"); }), block]));
  return document;
};
