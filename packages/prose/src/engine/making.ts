import type { Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import type { EditMade, EditSays } from "../edit/types.js";
import { decisionWritten } from "../model/decision.js";
import { stepsWritten } from "../model/moved.js";
import { AT_ONCE } from "../model/writing.js";
import { wordsWritten } from "./edited.js";
import { textOf } from "./fold.js";

type Writer = (yjs: Y.Doc, transform: Transform) => void;

const WRITERS: Record<EditSays, Writer> = {
  words: wordsWritten,
  letters: (yjs, transform) => {
    stepsWritten(textOf(yjs), [[transform], AT_ONCE]);
  },
  decision: (yjs, transform) => {
    decisionWritten(textOf(yjs), [[transform], AT_ONCE]);
  },
};

/** Writes an edit into Yjs: step by step when each says which letters come and go, or else by what the words are then. */
export const editWritten = (yjs: Y.Doc, { transform, says }: Pick<EditMade, "transform" | "says">): void => {
  WRITERS[says](yjs, transform);
};
