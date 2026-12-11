import { namedCells } from "@agentpages/prose";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import { keymap } from "prosemirror-keymap";
import { type Command, Plugin, type Transaction } from "prosemirror-state";
import { goToNextCell, tableEditing } from "prosemirror-tables";
import { commandOf } from "../keys/edits.js";
import { aroundIn } from "./around.js";
import { addLine } from "./commands.js";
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

/** Selecting cells, and what `prosemirror-tables` does with keys and pasted cells, without the repair it makes of tables: the Store makes that. */
const selecting = (): Plugin => new Plugin({ ...tableEditing().spec, appendTransaction: () => null });

/** Tab in the last cell adds a row. */
const nextOrNew: Command = (state, dispatch) => {
  if (goToNextCell(1)(state, dispatch)) return true;
  const around = aroundIn(state);
  return around !== undefined && commandOf(addLine("row", "after"))(state, dispatch);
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
