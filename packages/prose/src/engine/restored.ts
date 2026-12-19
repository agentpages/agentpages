import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { spansWritten } from "../model/spanned.js";
import type { Housed } from "../model/homes.js";
import { allWritten, AT_ONCE } from "../model/writing.js";
import { documentIn, textOf } from "./fold.js";
import { laterIn } from "./housed.js";
import { decisionsLifted } from "./outlived.js";
import { sayingAgain } from "./rewritten.js";
import { written } from "./write.js";

/**
 * Makes a document what an earlier one was, and says of the letters it writes again which they are, and which spans they
 * have. A thread that began later stays on its words. Returns those on blocks, with what each was on.
 */
export const restoreWritten = (yjs: Y.Doc, [now, past]: [Node, Y.Doc]): Housed[] => {
  const [then, text] = [documentIn(past), textOf(yjs)];
  const { isLater, housed } = laterIn(text, then);
  sayingAgain(text, { past: textOf(past), write: () => { written(yjs, { was: now, now: then }); } });
  allWritten(yjs, [spansWritten(text, { was: now, now: then, lost: (gone) => gone.filter(([cover]) => !isLater(cover)) }), AT_ONCE]);
  decisionsLifted(text);
  return housed;
};
