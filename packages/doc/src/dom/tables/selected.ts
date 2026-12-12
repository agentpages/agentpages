import type { Node, ResolvedPos } from "prosemirror-model";
import { type EditorState, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import { CellSelection, inSameTable, TableMap } from "prosemirror-tables";

const isInEven = ($cell: ResolvedPos): boolean => TableMap.get($cell.node(-1)).problems === null;

/** Whether some cells cannot be selected as a rectangle: their table lacks cells where someone else changed it, until the Store repairs it. */
export const isUneven = ({ $anchorCell }: CellSelection): boolean => !isInEven($anchorCell);

const isAtCell = ({ parent, nodeAfter }: ResolvedPos): boolean => parent.type.name === "row" && nodeAfter !== null;

/** Selected cells in a document that others changed, or the text where they end when they are no rectangle there. */
const selectedIn = (doc: Node, { cells, edit }: { cells: CellSelection; edit: Transaction }): Selection => {
  const [$anchor, $head] = [cells.$anchorCell, cells.$headCell].map(({ pos }) => doc.resolve(edit.mapping.map(pos)));
  if ($anchor === undefined || $head === undefined) return TextSelection.atStart(doc);
  const isWhole = isAtCell($anchor) && isAtCell($head) && inSameTable($anchor, $head) && isInEven($anchor);
  return isWhole ? cells.map(doc, edit.mapping) : TextSelection.near($head);
};

/** Keeps cells selected while others change their table, as long as it is even. */
export const cellsFollowed = (edit: Transaction, { selection }: EditorState): Transaction =>
  selection instanceof CellSelection && edit.docChanged ? edit.setSelection(selectedIn(edit.doc, { cells: selection, edit })) : edit;
