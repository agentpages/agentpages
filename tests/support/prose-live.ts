import type { LiveBrought, LiveChange, LiveDocument, LiveEdited, LiveVerdict } from "@agentpages/protocol";
import { proseModel, runsIn, sayRedone, spansOf, TEXT } from "@agentpages/prose";
import { vi } from "vitest";
import * as Y from "yjs";
import { NAMES } from "./prose.ts";
import { type Letters, textAt } from "./body.ts";
import { isObject } from "./json.ts";

/** The most bytes of an update that a Store of the tests takes. */
export const MAX_UPDATE_BYTES = 100_000;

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
  const shown = worked(proseModel.read(document, { view: { kind }, names: NAMES }));
  return isText(shown) ? shown.text : "";
};

/** The lines of a document that say words. */
export const linesOf = (document: Kept): string[] => readText(document).split("\n").filter((line) => line !== "" && !line.startsWith("@"));

/** A Yjs document that holds a state. */
export const docFrom = (state: Uint8Array): Y.Doc => {
  const yjs = new Y.Doc();
  Y.applyUpdate(yjs, state);
  return yjs;
};

type Asked = Parameters<typeof proseModel.edit>[1];

const askedFor = (edit: object, maxUpdateBytes = MAX_UPDATE_BYTES): Asked => ({ edit: { ...edit, names: NAMES }, by: { id: "agent" }, maxUpdateBytes });

/** What the Store asks the model for an agent's ops. */
export const editing = (ops: unknown): Asked => askedFor({ ops });

/** What the model says when the Store asks it for a thread on letters, or for ops with how they are made. */
export const asking = (document: LiveDocument, ...[edit, maxUpdateBytes]: [object, number?]): LiveVerdict<LiveEdited> => proseModel.edit(document, askedFor(edit, maxUpdateBytes));

/** A live document that an agent wrote as Markdown. */
export const writtenAs = (markdown: string): Kept => {
  const document = kept();
  const edit = { op: "insert", at: { root: true }, side: "end", content: { markdown } };
  save(document, worked(proseModel.edit(document, editing([edit]))).change);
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

const AGENT: LiveBrought["by"] = { id: "agent" };

/** A person at a document, with undo as an editor has it, who sees nothing that others do meanwhile. */
export const personAt = (document: Kept, by = AGENT): { text: Y.Text; history: Y.UndoManager; save: () => void } => {
  const yjs = docFrom(proseModel.state(document));
  const text = yjs.getText(TEXT);
  const history = new Y.UndoManager([text, spansOf(yjs)]);
  history.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, { undone: stackItem, rest: [], most: Infinity }); });
  return { text, history, save: () => { mergedAs(document, { update: Y.encodeStateAsUpdate(yjs, Y.encodeStateVector(docFrom(proseModel.state(document)))), by }); } };
};

/** What the model says of an update of an agent's. */
export const merging = (document: LiveDocument, update: Uint8Array): LiveVerdict<LiveChange | null> => proseModel.merge(document, { update, by: AGENT });

/** A change that someone's update makes. It is saved. */
export const mergedAs = (document: Kept, brought: LiveBrought): LiveChange | null => {
  const change = worked(proseModel.merge(document, brought));
  save(document, change);
  return change;
};

/** A change that an update makes which says nothing of who wrote it. It is saved. */
export const mergedInto = (document: Kept, update: Uint8Array): LiveChange | null => mergedAs(document, { update, by: AGENT });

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
  const made = worked(proseModel.edit(document, editing(ops)));
  save(document, made.change);
  return made;
};

/** The id of the letter or the marker at a place of a text. */
export const idAt = (text: Y.Text, at: number): Y.ID => Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0);

/** A letter as `again` names it. */
export const keyOf = (id: Y.ID): string => [id.client, id.clock].join(".");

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

type Struct = Y.Item | Y.GC | Y.Skip;

const movedTo = (id: Y.ID, [from, to]: [number, number]): Y.ID => (id.client === from ? Y.createID(to, id.clock) : id);

/** What is said of letters written again names clients too. */
const moveSaid = (item: Y.Item, [from, to]: [number, number]): void => {
  const { content, parentSub } = item;
  if (!(content instanceof Y.ContentAny) || !/^\d+\.\d+$/u.test(parentSub ?? "")) return;
  item.parentSub = String(parentSub).replace(new RegExp(`^${String(from)}\\.`, "u"), `${String(to)}.`);
  content.arr = content.arr.map((value) => (isObject(value) ? value : String(value).replace(`.${String(from)}.`, `.${String(to)}.`)));
};

const moveStruct = (struct: Struct, clients: [number, number]): void => {
  struct.id = movedTo(struct.id, clients);
  if (!(struct instanceof Y.Item)) return;
  moveSaid(struct, clients);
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
