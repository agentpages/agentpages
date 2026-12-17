import { COLUMN_WIDTHS, gridOf } from "@agentpages/prose";
import { BLOCK_ATTRIBUTE } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { proposalsOf } from "../schema/proposals.js";
import type { NodeView, ViewMutationRecord } from "prosemirror-view";

/** How wide a column is that has no width of its own, once another has one. */
const USUAL_WIDTH = 160;

/** The width of each column of a table, where it has one. */
const widthsOf = (table: Node): (number | null)[] => {
  const { width, slots } = gridOf(table);
  return Array.from({ length: width }, (_, col) => {
    const found = slots.find((slot) => slot.col === col && slot.colspan === 1 && slot.node.attrs.width !== null);
    return found === undefined ? null : Math.max(COLUMN_WIDTHS[0], Number(found.node.attrs.width));
  });
};

/** A table in a box of its own that scrolls when the table is wider than the page. */
export class TableView implements NodeView {
  readonly dom: HTMLElement;
  readonly contentDOM: HTMLElement;
  readonly #table: HTMLTableElement;
  readonly #columns: HTMLTableColElement;
  #node: Node;
  #said: string[] = [];

  constructor(node: Node) {
    this.#node = node;
    this.dom = document.createElement("div");
    this.dom.className = "table";
    this.#table = document.createElement("table");
    this.#columns = document.createElement("colgroup");
    this.contentDOM = document.createElement("tbody");
    this.#table.append(this.#columns, this.contentDOM);
    this.dom.append(this.#table);
    this.#draw();
  }

  update(node: Node): boolean {
    this.#node = node;
    this.#draw();
    return true;
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    return mutation.type === "attributes" && !this.contentDOM.contains(mutation.target);
  }

  #draw(): void {
    const { id, depth, header } = this.#node.attrs;
    const widths = widthsOf(this.#node);
    const isSized = widths.some((width) => width !== null);
    this.dom.setAttribute(BLOCK_ATTRIBUTE, String(id));
    this.dom.dataset.depth = String(depth);
    for (const name of this.#said) this.dom.removeAttribute(name);
    const said = Object.entries<string>(proposalsOf(this.#node));
    for (const [name, value] of said) this.dom.setAttribute(name, value);
    this.#said = said.map(([name]) => name);
    this.#table.toggleAttribute("data-header", header === true);
    this.#table.style.width = isSized ? `${String(widths.reduce<number>((sum, width) => sum + (width ?? USUAL_WIDTH), 0))}px` : "";
    this.#table.classList.toggle("sized", isSized);
    this.#columns.replaceChildren(
      ...widths.map((width) => {
        const column = document.createElement("col");
        if (isSized) column.style.width = `${String(width ?? USUAL_WIDTH)}px`;
        return column;
      }),
    );
  }
}
