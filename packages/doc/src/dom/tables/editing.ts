import { namedCells } from "@agentpages/prose";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import { keymap } from "prosemirror-keymap";
import { type Command, type EditorState, Plugin, TextSelection, type Transaction } from "prosemirror-state";
import { CellSelection, cellAround, goToNextCell, inSameTable, tableEditing } from "prosemirror-tables";
import { commandOf } from "../keys/edits.js";
import { aroundIn } from "./around.js";
import { addRowAfter } from "./commands.js";
import { controls } from "./controls.js";
import { resizing } from "./resize.js";
import { TableView } from "./view.js";

const isOwn = (transaction: Transaction): boolean => transaction.docChanged && transaction.getMeta(ySyncPluginKey) === undefined;

/** Gives the cells that the person makes their columns, and an empty cell a line to type in. The Store repairs the rest. */
const naming = (random: () => number): Plugin =>
  new Plugin({
    appendTransaction: (transactions, ...[, { tr }]) => {
      if (!transactions.some(isOwn)) return null;
      namedCells(tr, random);
      return tr.docChanged ? tr : null;
    },
  });

/** Cells from one to another, when a selection of text runs from one cell into another of the same table. */
const cellsSelected = (state: EditorState): Transaction | null => {
  const { selection } = state;
  if (!(selection instanceof TextSelection) || selection.empty) return null;
  const [anchor, head] = [cellAround(selection.$anchor), cellAround(selection.$head)];
  if (anchor === null || head === null || anchor.pos === head.pos || !inSameTable(anchor, head)) return null;
  return state.tr.setSelection(new CellSelection(anchor, head));
};

/** Selecting cells, and what `prosemirror-tables` does with keys and pasted cells, without the repair it makes of tables: the Store makes that. */
const selecting = (): Plugin => new Plugin({ ...tableEditing().spec, appendTransaction: (...[, , state]) => cellsSelected(state) });

/** Tab in the last cell adds a row. */
const nextOrNew: Command = (state, dispatch) => {
  if (goToNextCell(1)(state, dispatch)) return true;
  const around = aroundIn(state);
  return around !== undefined && commandOf(addRowAfter)(state, dispatch);
};

/** Tables: their views, their keys, selecting cells, controls at their edges, and borders to drag. */
export const tables = (random: () => number): Plugin[] => [
  new Plugin({ props: { nodeViews: { table: (node) => new TableView(node) } } }),
  keymap({ Tab: nextOrNew, "Shift-Tab": goToNextCell(-1) }),
  selecting(),
  naming(random),
  resizing(),
  controls(),
];
