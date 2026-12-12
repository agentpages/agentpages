import type { LiveChange, LiveDocument, LiveModel, LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { applied } from "../edit/apply.js";
import { opsFrom, type ThingOp } from "../edit/ops.js";
import { verdictOf } from "../edit/refusal.js";
import { entriesIn, type Entries, writeEntries } from "../entries/entries.js";
import { type DocumentLayout, rootsOf } from "../things/things.js";
import { merged } from "./merge.js";
import { asStore, chance, heldIn, updateBy } from "./store.js";
import { writersIn } from "./update.js";

/** A kind of live document: what a Store asks of it, and the same for whoever has one open. */
export interface DeckDocument<T> {
  model: LiveModel;
  /** What a document holds. */
  read: (yjs: Y.Doc) => T;
  /** Does some edits to a document, all or none, in one transaction. */
  edit: (yjs: Y.Doc, edit: { ops: readonly ThingOp[]; random: () => number }) => LiveVerdict<null>;
}

/** What something does to a document. Null when it does nothing. */
const changeBy = (yjs: Y.Doc, act: () => string[]): LiveChange | null => {
  const notices: string[] = [];
  const update = updateBy(yjs, () => { notices.push(...act()); });
  return update === null ? null : { update, notices };
};

const modelOf = (layout: DocumentLayout, readEntries: (entries: Entries) => unknown): LiveModel => {
  const roots = rootsOf(layout);
  const held = ({ parts }: LiveDocument): Y.Doc => heldIn(parts, roots);
  const made = (yjs: Y.Doc, [document, entries]: [LiveDocument, Entries]): LiveChange | null =>
    changeBy(yjs, () => {
      asStore(yjs, [document, () => { writeEntries(yjs, [entriesIn(yjs, roots), entries]); }]);
      return [];
    });
  return {
    state: (document) => Y.encodeStateAsUpdate(held(document)),
    writers: (document, update) => writersIn(held(document), update),
    merge: (document, update) =>
      verdictOf(() => {
        const yjs = held(document);
        return changeBy(yjs, () => merged(yjs, [layout, document, update]));
      }),
    restore: (document, earlier) => made(held(document), [document, entriesIn(heldIn(earlier, roots), roots)]),
    edit: (document, asked) =>
      verdictOf(() => {
        const yjs = held(document);
        const entries = applied({ layout, entries: entriesIn(yjs, roots), random: chance(yjs, document) }, opsFrom(asked));
        return { change: made(yjs, [document, entries]), answer: readEntries(entries) };
      }),
    read: (document) => ({ ok: true, value: readEntries(entriesIn(held(document), roots)) }),
  };
};

/** The live documents of a layout, each of which reads as something. */
export const liveDocument = <T>(layout: DocumentLayout, readEntries: (entries: Entries) => T): DeckDocument<T> => {
  const roots = rootsOf(layout);
  return {
    model: modelOf(layout, readEntries),
    read: (yjs) => readEntries(entriesIn(yjs, roots)),
    edit: (yjs, { ops, random }) =>
      verdictOf(() => {
        const was = entriesIn(yjs, roots);
        const now = applied({ layout, entries: was, random }, ops);
        yjs.transact(() => { writeEntries(yjs, [was, now]); });
        return null;
      }),
  };
};
