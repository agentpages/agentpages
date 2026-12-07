import { isHistoryTransaction } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { rowsOf } from "../model/outline.js";
import type { Run } from "./run.js";
import { tidy } from "./tidy.js";
import { startAnew, travel } from "./travel.js";

const idsIn = (doc: Node): Set<string> => new Set(rowsOf(doc).map(({ id }) => id));

/** Notes the blocks that an edit made or deleted as the person's own. */
const claim = ({ editor, own }: Run, now: Node): void => {
  const [before, after] = [idsIn(editor.doc), idsIn(now)];
  [...before, ...after].filter((id) => !before.has(id) || !after.has(id)).forEach((id) => {
    own.add(id);
  });
};

/** Makes an edit of the person's. What ends the edit is undone along with it. */
const change = (run: Run, transaction: Transaction): void => {
  const after = run.editor.apply(transaction);
  const ending = after.tr.setMeta("appendedTransaction", transaction);
  tidy({ edit: ending, before: run.editor.doc }, run.ports);
  claim(run, ending.doc);
  startAnew(run);
  run.editor = after.apply(ending);
};

/** Makes a transaction of the person's that changes the document. */
export const edit = (run: Run, transaction: Transaction): void => {
  if (isHistoryTransaction(transaction)) travel(run, transaction);
  else change(run, transaction);
};
