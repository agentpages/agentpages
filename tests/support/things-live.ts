import type { LiveAsked, LiveChange } from "@agentpages/protocol";
import type { LiveThings, ThingOp } from "@agentpages/things";
import { expect } from "vitest";
import * as Y from "yjs";
import { docFrom, type Kept, MAX_UPDATE_BYTES, save, worked } from "./prose-live.ts";
import { seeded } from "./random.ts";

/** A kind of live document, with what reads one. */
export interface Reads<T> extends LiveThings {
  read: (yjs: Y.Doc) => T;
}

/** A live document with what makes sense of it. */
export interface Open<T> extends Kept {
  of: Reads<T>;
}

/** What an agent asks of a live model, with a default author and byte limit. */
export const withEdit = (edit: unknown): LiveAsked => ({ edit, by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES });

/** What an agent does, saved. */
export const agentDoes = <T>(document: Open<T>, ...ops: unknown[]): LiveChange | null => {
  const { change } = worked(document.of.model.edit(document, withEdit(ops)));
  save(document, change);
  return change;
};

/** A thing to insert: its id, its kind, what it has, and what it holds. */
export const thing = (id: string, { kind = "text", set = {}, holds = [] }: { kind?: string; set?: Record<string, unknown>; holds?: object[] } = {}): object => ({ id, kind, set, holds });

export const insertAt = (root: string, ...things: object[]): object => ({ op: "insert", root, things, at: { side: "end" } });

/** Makes a document what it was after so many of its changes, saved. */
export const restoring = <T>(document: Open<T>, count: number): LiveChange | null => {
  const change = document.of.model.restore(document, document.parts.slice(0, count));
  save(document, change);
  return change;
};

/** A person's copy of a document, as it is now. */
export const opened = <T>(document: Open<T>): Y.Doc => docFrom(document.of.model.state(document));

/** What a person does to a copy of their own, as one update. */
export const updateOf = (yjs: Y.Doc, act: (yjs: Y.Doc) => void): Uint8Array => {
  const known = Y.encodeStateVector(yjs);
  act(yjs);
  return Y.encodeStateAsUpdate(yjs, known);
};

/** What a person who sees a document as it is now does to it with ops, as an update. It is not merged. */
export const personDoes = <T>(document: Open<T>, ...ops: ThingOp[]): Uint8Array =>
  updateOf(opened(document), (yjs) => { worked(document.of.edit(yjs, { ops, random: seeded(yjs.clientID) })); });

/** What a person writes into a root by hand, as an update. It is not merged. */
export const personWrites = <T>(document: Open<T>, written: Record<string, Record<string, unknown>>): Uint8Array =>
  updateOf(opened(document), (yjs) => {
    Object.entries(written).forEach(([root, entries]) => { Object.entries(entries).forEach(([key, value]) => { yjs.getMap(root).set(key, value); }); });
  });

/** The same into the root `elements`. */
export const personPuts = <T>(document: Open<T>, elements: Record<string, unknown>): Uint8Array => personWrites(document, { elements });

/** Merges updates, saved, and returns what was mended. */
export const merging = <T>(document: Open<T>, ...updates: Uint8Array[]): (string[] | undefined)[] =>
  updates.map((update) => {
    const change = worked(document.of.model.merge(document, { update, by: { id: "agent" } }));
    save(document, change);
    return change?.notices;
  });

export const readingOf = <T>(document: Open<T>): T => document.of.read(opened(document));

/** Every entry of a root, as the document holds it. */
export const entriesOf = <T>(document: Open<T>, root: string): Record<string, unknown> => opened(document).getMap(root).toJSON();

/** A text that a pattern finds something in. */
export const saying = (pattern: RegExp): unknown => expect.stringMatching(pattern);

/** A refusal of what was asked for. */
export const invalid = (code: string, message: unknown): object => ({ error: "InvalidParams", code, message });
