import type { LiveVerdict } from "@agentpages/protocol";
import type * as Y from "yjs";
import { applied } from "../edit/apply.js";
import type { ThingOp } from "../edit/ops.js";
import { verdictOf } from "../edit/refusal.js";
import { entriesIn, writeEntries } from "../entries/entries.js";
import { type DocumentLayout, rootsOf } from "../things/things.js";

/** Does some edits to a document, all or none, in one transaction. */
export type EditThings = (yjs: Y.Doc, edit: { ops: readonly ThingOp[]; random: () => number }) => LiveVerdict<null>;

/** Edits the live documents of a layout, for whoever has one open. It brings nothing of what a Store or an agent needs. */
export const editorOf = (layout: DocumentLayout): EditThings => {
  const roots = rootsOf(layout);
  return (yjs, { ops, random }) =>
    verdictOf(() => {
      const was = entriesIn(yjs, roots);
      const now = applied({ layout, entries: was, random }, ops);
      yjs.transact(() => { writeEntries(yjs, [was, now]); });
      return null;
    });
};
