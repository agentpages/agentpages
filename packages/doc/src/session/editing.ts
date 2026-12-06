import { isHistoryTransaction } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { Transform } from "prosemirror-transform";
import { docOf } from "../model/blocks.js";
import { nested, parentsIn, rowsOf } from "../model/outline.js";
import { settle } from "../model/settle.js";
import { blocksIn, merge } from "./merge.js";
import { isFromStore, reshape } from "./show.js";
import type { DocPorts } from "./types.js";

interface Editing extends Pick<DocPorts, "ids" | "random"> {
  maxTreeDepth: number;
  /** The ids of the blocks that the person made or deleted, and that no one else changed since. */
  own: Set<string>;
}

/** A change of a person's to a document. */
interface Change {
  edit: Transform;
  before: Node;
}

const idsIn = (doc: Node): Set<string> => new Set(rowsOf(doc).map(({ id }) => id));

/** Raises each block that the edit placed deeper than the Store takes. */
const capDepth = ({ edit, before }: Change, maxTreeDepth: number): void => {
  const parents = parentsIn(before);
  nested(rowsOf(edit.doc))
    .filter(({ id, parent, depth }) => depth > maxTreeDepth && parents.get(id) !== parent)
    .forEach(({ pos }) => {
      edit.setNodeAttribute(pos, "depth", maxTreeDepth);
    });
};

/** Adds to `own` the blocks that an edit made or deleted. */
const claim = ({ edit, before }: Change, own: Set<string>): void => {
  const [old, now] = [idsIn(before), idsIn(edit.doc)];
  [...old, ...now].filter((id) => !old.has(id) || !now.has(id)).forEach((id) => {
    own.add(id);
  });
};

/** Puts back the blocks that an undo or a redo deleted though they are not the person's own. */
const putBack = ({ edit, before }: Change, { own, maxTreeDepth }: Editing): void => {
  const theirs = blocksIn(before);
  const was = new Map([...theirs].filter(([id]) => own.has(id)));
  reshape(edit, docOf(merge({ was, theirs, mine: blocksIn(edit.doc) }, maxTreeDepth)));
};

const isEmptyPage = (doc: Node): boolean => docOf([]).eq(doc);

const finish = (editing: Editing, { edit, before }: Change): void => {
  if (isEmptyPage(edit.doc)) return;
  settle(edit, { before, ...editing });
  capDepth({ edit, before }, editing.maxTreeDepth);
  settle(edit, { before, ...editing });
};

/** Ends every edit of a person's as a document of blocks that the Store can take. */
export const editingPlugin = (editing: Editing): Plugin =>
  new Plugin({
    appendTransaction: (...[transactions, { doc: before }, after]) => {
      const edits = transactions.filter(({ docChanged }) => docChanged);
      if (edits.length === 0 || edits.some(isFromStore)) return null;
      const change = { edit: after.tr, before };
      finish(editing, change);
      if (transactions.some(isHistoryTransaction)) putBack(change, editing);
      else claim(change, editing.own);
      return change.edit.docChanged ? change.edit : null;
    },
  });
