import { keymap } from "prosemirror-keymap";
import { type EditorState, Plugin, TextSelection, type Transaction } from "prosemirror-state";
import { CellSelection, cellAround, goToNextCell, inSameTable, TableMap, tableEditing } from "prosemirror-tables";
import { commandOf } from "../keys/edits.js";
import { nextOrNew, typedOver } from "./commands.js";
import { controls } from "./controls.js";
import { resizing } from "./resize.js";
import { TableView } from "./view.js";

/** Whether some cells cannot be selected as a rectangle: their table lacks cells where someone else changed it, until the Store repairs it. */
const isUneven = ({ $anchorCell }: CellSelection): boolean => TableMap.get($anchorCell.node(-1)).problems !== null;

/** The cells that a selection of text runs across, from one cell into another of the same table. */
const acrossCells = ({ tr }: EditorState, { $anchor, $head }: TextSelection): Transaction | null => {
  const [anchor, head] = [cellAround($anchor), cellAround($head)];
  if (anchor === null || head === null || anchor.pos === head.pos || !inSameTable(anchor, head)) return null;
  return tr.setSelection(new CellSelection(anchor, head));
};

/**
 * Cells from one to another, when a selection of text runs from one cell into another of the same table. Of a table that
 * is uneven for a moment, no cells are selected, but the text where the selection ends.
 */
const cellsSelected = (state: EditorState): Transaction | null => {
  const { selection } = state;
  if (selection instanceof CellSelection && isUneven(selection)) return state.tr.setSelection(TextSelection.near(selection.$headCell));
  return selection instanceof TextSelection && !selection.empty ? acrossCells(state, selection) : null;
};

/** Selecting cells, and what `prosemirror-tables` does with keys and pasted cells, without the repair it makes of tables: the Store makes that. */
const selecting = (): Plugin => {
  const { spec } = tableEditing();
  return new Plugin({
    ...spec,
    props: { ...spec.props, handleTextInput: (view, ...[, , text]) => view.state.selection instanceof CellSelection && commandOf(typedOver(text))(view.state, view.dispatch) },
    appendTransaction: (...[, , state]) => cellsSelected(state),
  });
};

/** Tables: their views, their keys, selecting cells, controls at their edges, and borders to drag. */
export const tables = (): Plugin[] => [
  new Plugin({ props: { nodeViews: { table: (node) => new TableView(node) } } }),
  keymap({ Tab: nextOrNew, "Shift-Tab": goToNextCell(-1) }),
  selecting(),
  resizing(),
  controls(),
];
