import type * as Y from "yjs";
import type { EditMade } from "../edit/types.js";
import { decisionWritten } from "../model/decision.js";
import { stepsWritten } from "../model/moved.js";
import { AT_ONCE } from "../model/writing.js";
import { wordsWritten } from "./edited.js";
import { textOf } from "./fold.js";

/** Writes an edit into Yjs: step by step when each says which letters come and go, or else by what the words are then. */
export const editWritten = (yjs: Y.Doc, { transform, says }: Pick<EditMade, "transform" | "says">): void => {
  if (says === "words") wordsWritten(yjs, transform);
  else (says === "decision" ? decisionWritten : stepsWritten)(textOf(yjs), [[transform], AT_ONCE]);
};
