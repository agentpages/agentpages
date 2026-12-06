import { redoDepth, undoDepth } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import { docOf } from "../model/blocks.js";
import { blocksIn, merge } from "./merge.js";
import type { Run } from "./run.js";
import { madeAnew, showing } from "./show.js";
import { tidy, withoutCopies } from "./tidy.js";

/** How many edits can be undone. Each has a number: the first one is 1. */
const undoable = (editor: EditorState): number => Number(undoDepth(editor));

/** Sees to it that no edit up to now is undone or redone on these blocks. */
export const guard = ({ editor, guarded }: Run, ids: readonly string[]): void => {
  const events = undoable(editor) + Number(redoDepth(editor));
  ids.forEach((id) => {
    guarded.set(id, events);
  });
};

/** Notes that the edits that could be redone are gone, and that the next one is not guarded against. */
export const startAnew = ({ editor, guarded }: Run): void => {
  const depth = undoable(editor);
  guarded.forEach((events, id) => {
    guarded.set(id, Math.min(events, depth));
  });
};

/** What an undo or a redo leaves of a document: every guarded block stays as it was, or gone, and no block is deleted that is not the person's own. */
const guardedDoc = (run: Run, { after, guarded }: { after: Node; guarded: ReadonlySet<string> }): Node => {
  const before = run.editor.doc;
  const edit = new Transform(withoutCopies(after, guarded));
  tidy({ edit, before }, run.ports);
  const [theirs, mine] = [blocksIn(before), blocksIn(edit.doc)];
  const was = new Map([...theirs, ...mine].filter(([id, block]) => (guarded.has(id) || !(mine.has(id) || run.own.has(id)) ? mine : theirs).get(id) === block));
  return docOf(merge({ was, theirs, mine }, run.ports.limits.maxTreeDepth));
};

/**
 * Undoes or redoes an edit, except on the blocks guarded against it. Those are put back by what is no edit of its own,
 * which moves all that is left to undo and to redo.
 */
export const travel = (run: Run, transaction: Transaction): void => {
  const after = run.editor.apply(transaction);
  const event = Math.max(undoable(run.editor), undoable(after));
  const guarded = new Set([...run.guarded].filter(([, events]) => events >= event).map(([id]) => id));
  const doc = guardedDoc(run, { after: after.doc, guarded });
  run.editor = after.apply(showing(after, doc));
  guard(run, madeAnew(after.doc, doc));
};
