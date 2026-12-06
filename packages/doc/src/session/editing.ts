import { isHistoryTransaction } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { docOf } from "../model/blocks.js";
import { nested, parentsIn, rowsOf } from "../model/outline.js";
import { place, settle } from "../model/settle.js";
import { blocksIn, merge } from "./merge.js";
import type { Run } from "./run.js";
import { reshape } from "./show.js";

/** What ends an edit of a document that was `before`. */
interface Ending {
  edit: Transaction;
  before: Node;
}

const idsIn = (doc: Node): Set<string> => new Set(rowsOf(doc).map(({ id }) => id));

/** Raises each block that the edit placed deeper than the Store takes. */
const capDepth = ({ edit, before }: Ending, maxTreeDepth: number): void => {
  const parents = parentsIn(before);
  const placed = nested(rowsOf(edit.doc)).filter(({ id, parent }) => parents.get(id) !== parent);
  place(edit, placed.map((row) => Object.assign(row, { depth: Math.min(row.depth, maxTreeDepth) })));
};

/** Notes the blocks that an edit made or deleted as the person's own. */
const claim = ({ edit, before }: Ending, { own }: Run): void => {
  const [old, now] = [idsIn(before), idsIn(edit.doc)];
  [...old, ...now].filter((id) => !old.has(id) || !now.has(id)).forEach((id) => {
    own.add(id);
  });
};

/** Puts back the blocks that an undo or a redo deleted though they are not the person's own. */
const putBack = ({ edit, before }: Ending, { own, ports }: Run): void => {
  const theirs = blocksIn(before);
  const was = new Map([...theirs].filter(([id]) => own.has(id)));
  reshape(edit, docOf(merge({ was, theirs, mine: blocksIn(edit.doc) }, ports.limits.maxTreeDepth)));
};

const isEmptyPage = (doc: Node): boolean => docOf([]).eq(doc);

/** Makes the document one of blocks that the Store can take. An empty page has none. */
const tidy = ({ edit, before }: Ending, { ids, random, limits }: Run["ports"]): void => {
  if (isEmptyPage(edit.doc)) return;
  settle(edit, { before, ids, random });
  capDepth({ edit, before }, limits.maxTreeDepth);
  settle(edit, { before, ids, random });
};

/** The editor after an edit of the person's. What ends the edit is undone along with it. */
export const edited = (run: Run, transaction: Transaction): EditorState => {
  const after = run.editor.apply(transaction);
  const ending = { edit: after.tr.setMeta("appendedTransaction", transaction), before: run.editor.doc };
  tidy(ending, run.ports);
  if (isHistoryTransaction(transaction)) putBack(ending, run);
  else claim(ending, run);
  return after.apply(ending.edit);
};
