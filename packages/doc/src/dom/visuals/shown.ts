import { BLOCK_ATTRIBUTE } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { NodeView } from "prosemirror-view";
import { proposalsOf } from "../schema/proposals.js";

/** Where a block is, while it is in the document. */
export type PositionOf = () => number | undefined;

/** A block that draws itself from its node, again each time the node changes, with parts of its own that the editor leaves alone. */
export abstract class ShownBlock implements NodeView {
  abstract readonly dom: HTMLElement;
  protected node: Node;

  constructor(node: Node) {
    this.node = node;
  }

  update(node: Node): boolean {
    if (!this.isShown(node)) return false;
    const before = this.node;
    this.node = node;
    this.show(before);
    return true;
  }

  stopEvent({ target }: Event): boolean {
    return target instanceof globalThis.Node && this.ownParts().some((part) => part.contains(target));
  }

  /** Says on the element what the block is: its id, its depth, how it is aligned and what is suggested of it. */
  protected placed(more: Record<string, string>): void {
    const { id, depth, align } = this.node.attrs;
    delete this.dom.dataset.proposed;
    for (const [name, value] of Object.entries(proposalsOf(this.node))) this.dom.setAttribute(name, String(value));
    Object.assign(this.dom.dataset, { depth: String(depth), ...more });
    this.dom.setAttribute(BLOCK_ATTRIBUTE, String(id));
    if (align === null) delete this.dom.dataset.align;
    else this.dom.dataset.align = String(align);
  }

  protected isShown(_node: Node): boolean {
    return true;
  }

  protected abstract ownParts(): Element[];

  protected abstract show(before?: Node): void;
}
