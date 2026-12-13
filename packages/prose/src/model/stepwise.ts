import type { Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import type { Moves } from "./held.js";
import { isWhole, wholeWrites } from "./moves.js";
import { stepWrites } from "./steps.js";
import type { TextWrite } from "./writing.js";

/** Some edits, each on the document that the one before it left, and how to write them. */
export interface Editing {
  edits: readonly Transform[];
  moves: Moves;
  /** The most bytes that one change is to take. */
  most: number;
}

/** What writes some edits step by step. */
export const stepsWrites = (text: Y.Text, { edits, moves, most }: Editing): TextWrite[] =>
  edits.flatMap(({ steps, docs, doc }) =>
    steps.flatMap((step, at) => {
      const [was, now] = [docs[at] ?? doc, docs[at + 1] ?? doc];
      return isWhole(step, was) ? wholeWrites(text, { step, doc: was, moves }) : stepWrites(text, { was, now, map: step.getMap(), moves, most });
    }));

/** What writes each of some edits step by step. */
export const writesOfEach = (text: Y.Text, editing: Editing): TextWrite[][] => editing.edits.map((edit) => stepsWrites(text, { ...editing, edits: [edit] }));
