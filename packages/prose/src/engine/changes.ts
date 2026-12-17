import type { DocChange, DocCommenting, DocEditing, LiveAuthor } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { edit } from "../edit/edit.js";
import type { EditMade } from "../edit/types.js";
import { orRefusal, type ProseRefusal } from "../model/refusal.js";
import { commented } from "../review/comment.js";
import { commentedAt } from "./anchor.js";

/** What a change makes of a document, and what to answer; or why it is refused. */
export type ChangeMade = (Pick<EditMade, "transform" | "says" | "files"> & { answer: unknown }) | { refusal: ProseRefusal };

/** A thread on what an agent names or a viewer selected. */
const anchored = (yjs: Y.Doc, { doc, change: { thread, anchor, names } }: { doc: Node; change: DocCommenting }): ChangeMade =>
  orRefusal(() => {
    const { transform, quote } = commented(doc, { thread, names, on: commentedAt(yjs, { doc, anchor }) });
    return { transform, says: "letters", answer: { quote }, files: [] };
  });

/** What an author's ops make of a document. */
const opsMade = (doc: Node, { change, by, random }: { change: DocEditing; by: LiveAuthor; random: () => number }): ChangeMade => {
  const result = edit(doc, { ...change, by, random });
  if ("refusal" in result) return result;
  const { text, notices, ...made } = result;
  return { ...made, answer: { text, notices } };
};

/** What a change of a Store makes of a document that Yjs holds. */
export const asked = (yjs: Y.Doc, { doc, change, by, random }: { doc: Node; change: DocChange; by: LiveAuthor; random: () => number }): ChangeMade =>
  "thread" in change ? anchored(yjs, { doc, change }) : opsMade(doc, { change, by, random });
