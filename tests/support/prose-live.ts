import type { LiveChange, LiveDocument, LiveEdited, LiveVerdict } from "@agentpages/protocol";
import { FRAGMENT, proseModel } from "@agentpages/prose";
import * as Y from "yjs";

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

/** What a person does to the blocks of a document, as an update. They have not seen what comes later. */
export const doneBy = (document: LiveDocument, change: (fragment: Y.XmlFragment, yjs: Y.Doc) => void): Uint8Array => {
  const yjs = docFrom(proseModel.state(document));
  const made: { update: Uint8Array } = { update: new Uint8Array() };
  yjs.once("update", (update: Uint8Array) => {
    made.update = update;
  });
  yjs.transact(() => {
    change(yjs.getXmlFragment(FRAGMENT), yjs);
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
export const typedIn = (document: LiveDocument, [block, type]: [number, (text: Y.XmlText) => void]): Uint8Array =>
  doneBy(document, (fragment) => {
    type(wordsIn(fragment, block));
  });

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

const elementIn = (fragment: Y.XmlFragment, block: number): Y.XmlElement => {
  const element = fragment.toArray()[block];
  if (!(element instanceof Y.XmlElement)) throw new TypeError(`There is no block ${block}.`);
  return element;
};

/** More texts in the first block, as of people who wrote into it while it was empty. */
export const addTexts = (fragment: Y.XmlFragment, ...texts: string[]): void => {
  elementIn(fragment, 0).insertAfter(wordsIn(fragment, 0), texts.map((text) => new Y.XmlText(text)));
};

/** The text of a block, as a person holds it. */
export const wordsIn = (fragment: Y.XmlFragment, block: number): Y.XmlText => {
  const text = elementIn(fragment, block).get(0);
  if (!(text instanceof Y.XmlText)) throw new TypeError(`Block ${block} has no text.`);
  return text;
};

/** The ids Yjs gave the letters of a block. */
export const letterIds = (document: LiveDocument, block: number): string[] => {
  const text = wordsIn(docFrom(proseModel.state(document)).getXmlFragment(FRAGMENT), block);
  return Array.from({ length: text.length }, (_, at) => JSON.stringify(Y.createRelativePositionFromTypeIndex(text, at).item));
};

/** The blocks of a document, without their ids and hashes. */
export const blocksOf = (document: LiveDocument): string[] =>
  readText(document, "outline").split("\n").slice(1).map((line) => line.replace(/^@\w+ [0-9a-f]{8} ?/u, ""));

export const idsOf = (document: LiveDocument): string[] => [...readText(document, "outline").matchAll(/^@(\w+)/gmu)].map(([, id = ""]) => id).slice(1);

type Struct = Y.Item | Y.GC | Y.Skip;

const movedTo = (id: Y.ID, [from, to]: [number, number]): Y.ID => (id.client === from ? Y.createID(to, id.clock) : id);

const moveStruct = (struct: Struct, clients: [number, number]): void => {
  struct.id = movedTo(struct.id, clients);
  if (!(struct instanceof Y.Item)) return;
  struct.origin = struct.origin && movedTo(struct.origin, clients);
  struct.rightOrigin = struct.rightOrigin && movedTo(struct.rightOrigin, clients);
  if (struct.parent instanceof Y.ID) struct.parent = movedTo(struct.parent, clients);
};

const writeStructs = (encoder: Y.UpdateEncoderV1, structs: readonly Struct[]): void => {
  const [first] = structs;
  if (first === undefined) {
    encoder.writeLen(0);
    return;
  }
  encoder.writeLen(1);
  encoder.writeLen(structs.length);
  encoder.writeClient(first.id.client);
  encoder.writeLen(first.id.clock);
  for (const struct of structs) struct.write(encoder, 0);
};

const writeDeletes = (encoder: Y.UpdateEncoderV1, clients: Map<number, { clock: number; len: number }[]>): void => {
  encoder.writeLen(clients.size);
  for (const [client, deletes] of clients) {
    encoder.writeClient(client);
    encoder.writeLen(deletes.length);
    for (const { clock, len } of deletes) {
      encoder.writeDsClock(clock);
      encoder.writeDsLen(len);
    }
  }
};

/** The Yjs client that wrote into a copy of a document and not into the document. */
export const clientIn = (copy: LiveDocument, document: LiveDocument): number => {
  const known = Y.decodeStateVector(Y.encodeStateVectorFromUpdate(proseModel.state(document)));
  return [...Y.decodeStateVector(Y.encodeStateVectorFromUpdate(proseModel.state(copy))).keys()].find((each) => !known.has(each)) ?? 0;
};

/** An update of a Store session's client, as an editor with a client of its own would have sent it. */
export const byEditor = (update: Uint8Array, clients: [number, number]): Uint8Array => {
  const { structs, ds } = Y.decodeUpdate(update);
  for (const struct of structs) moveStruct(struct, clients);
  const encoder = new Y.UpdateEncoderV1();
  writeStructs(encoder, structs);
  writeDeletes(encoder, new Map([...ds.clients].map(([at, deletes]) => [at === clients[0] ? clients[1] : at, deletes])));
  return encoder.toUint8Array();
};
