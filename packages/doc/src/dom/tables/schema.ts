import type { TablePart } from "@agentpages/prose";
import type { Attrs, DOMOutputSpec, Node, NodeSpec } from "prosemirror-model";
import { proposalsOf } from "../schema/proposals.js";

const cellOf = (cell: Node): DOMOutputSpec => {
  const { colspan, rowspan, color, align }: Record<string, unknown> = cell.attrs;
  const shown: Attrs = {
    ...(colspan === 1 ? {} : { colspan }),
    ...(rowspan === 1 ? {} : { rowspan }),
    "data-color": color,
    "data-align": align,
    ...proposalsOf(cell),
  };
  return ["td", shown, 0];
};

/** How a table, its rows and its cells are shown, and what `prosemirror-tables` knows them by. The table has a view of its own. */
export const TABLE_SHOWN: Record<"table" | TablePart, Pick<NodeSpec, "toDOM" | "tableRole" | "isolating">> = {
  table: { tableRole: "table", isolating: true, toDOM: () => ["div", { class: "table" }, ["table", ["tbody", 0]]] },
  row: { tableRole: "row", toDOM: (row) => ["tr", proposalsOf(row), 0] },
  cell: { tableRole: "cell", isolating: true, toDOM: cellOf },
};
