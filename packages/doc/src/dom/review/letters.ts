import { type Commented, lettersOn, lettersRead, wholeRead } from "@agentpages/prose";
import type { CommentsCompose, DocNames } from "@agentpages/protocol";
import { type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import type * as Y from "yjs";
import { selectedBlocks } from "../schema/blocks.js";
import { aroundIn } from "../tables/around.js";

/** The longest quote that a thread keeps of what it is on. */
const MAX_QUOTE = 1024;

/** The place of the cell of the caret, or of the one that is selected, if it is one. */
const chosenCell = (state: EditorState): number | undefined => {
  const around = aroundIn(state);
  if (around === undefined || around.cell.at === undefined) return undefined;
  const { area, cell, pos } = around;
  const isOne = area.rowspan === cell.rowspan && area.colspan === cell.colspan;
  return isOne ? pos + 1 + around.cell.at : undefined;
};

/** The block that is selected, or the first of those that are. */
export const blockChosen = (state: EditorState): Commented | undefined => {
  const [block] = selectedBlocks(state);
  return block && { pos: block.pos };
};

/** What a person comments on: the words they selected in one block, the block they selected, or the cell that they are in. */
const chosenOn = (state: EditorState): Commented | undefined => {
  const { selection, doc } = state;
  const { from, to, $from, $to } = selection;
  if (selection instanceof TextSelection && !selection.empty) return $from.sameParent($to) && doc.textBetween(from, to).trim() !== "" ? { from, to } : undefined;
  if (selection instanceof NodeSelection && selection.node.isBlock) return { pos: from };
  const pos = chosenCell(state);
  return pos === undefined ? undefined : { pos };
};

const quoteOf = ({ doc }: EditorState, { on, names }: { on: Commented; names: Omit<DocNames, "me"> }): string =>
  "from" in on ? lettersRead(doc, { ...on, names }) : wholeRead(doc.nodeAt(on.pos) ?? doc, names);

/** The text of an editor, what its chips name, and what to comment on when that is not what is selected. */
interface Choosing {
  text: Y.Text;
  names: Omit<DocNames, "me">;
  on?: Commented | undefined;
}

/** What a person comments on, as the host is told: by the ids of its first and its last letter, or twice the one of its block or cell. */
export const chosenLetters = (state: EditorState, { text, names, on = chosenOn(state) }: Choosing): CommentsCompose | undefined =>
  on && { anchor: { chars: lettersOn(text, { doc: state.doc, on }) }, quote: quoteOf(state, { on, names }).slice(0, MAX_QUOTE) };
