import type { LiveChange, LiveDocument, LiveModel, LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { applied, type EditBasis } from "../edit/apply.js";
import type { ThingOp } from "../edit/ops.js";
import { verdictOf } from "../edit/refusal.js";
import { entriesIn, type Entries, writeEntries } from "../entries/entries.js";
import { type DocumentLayout, rootsOf } from "../things/things.js";
import { merged } from "./merge.js";
import { asStore, chance, heldIn, updateBy } from "./store.js";
import { writersIn } from "./update.js";

/** A kind of live document: what a Store asks of it, and the same for whoever has one open. */
export interface LiveThings {
  model: LiveModel;
  /** Does some edits to a document, all or none, in one transaction. */
  edit: (yjs: Y.Doc, edit: { ops: readonly ThingOp[]; random: () => number }) => LiveVerdict<null>;
}

/** What an agent asks for, as ops, and what it is told when they are done. */
export interface Planned {
  ops: ThingOp[];
  answer: (after: Entries) => unknown;
}

/** What a kind of document makes of what an agent asks. */
export interface ThingsModel {
  read: (entries: Entries, view: unknown) => unknown;
  /** Throws an `EditRefused` when what was asked for cannot be done. */
  plan: (asked: unknown, basis: EditBasis) => Planned;
}

/** What something does to a document. Null when it does nothing. */
const changeBy = (yjs: Y.Doc, act: () => string[]): LiveChange | null => {
  const notices: string[] = [];
  const update = updateBy(yjs, () => { notices.push(...act()); });
  return update === null ? null : { update, notices };
};

const modelOf = (layout: DocumentLayout, { read, plan }: ThingsModel): LiveModel => {
  const roots = rootsOf(layout);
  const made = (yjs: Y.Doc, [document, entries]: [LiveDocument, Entries]): LiveChange | null =>
    changeBy(yjs, () => {
      asStore(yjs, [document, () => { writeEntries(yjs, [entriesIn(yjs, roots), entries]); }]);
      return [];
    });
  return {
    state: (document) => Y.encodeStateAsUpdate(heldIn(document.parts)),
    writers: (document, update) => writersIn(heldIn(document.parts), update),
    merge: (document, update) =>
      verdictOf(() => {
        const yjs = heldIn(document.parts);
        return changeBy(yjs, () => merged(yjs, [layout, document, update]));
      }),
    restore: (document, earlier) => made(heldIn(document.parts), [document, entriesIn(heldIn(earlier), roots)]),
    edit: (document, asked) =>
      verdictOf(() => {
        const yjs = heldIn(document.parts);
        const basis = { layout, entries: entriesIn(yjs, roots), random: chance(yjs, document) };
        const { ops, answer } = plan(asked, basis);
        const entries = applied(basis, ops);
        return { change: made(yjs, [document, entries]), answer: answer(entries) };
      }),
    read: (document, view) => verdictOf(() => read(entriesIn(heldIn(document.parts), roots), view)),
  };
};

/** The live documents of a layout, and what an agent may ask of them. */
export const liveThings = (layout: DocumentLayout, model: ThingsModel): LiveThings => {
  const roots = rootsOf(layout);
  return {
    model: modelOf(layout, model),
    edit: (yjs, { ops, random }) =>
      verdictOf(() => {
        const was = entriesIn(yjs, roots);
        const now = applied({ layout, entries: was, random }, ops);
        yjs.transact(() => { writeEntries(yjs, [was, now]); });
        return null;
      }),
  };
};
