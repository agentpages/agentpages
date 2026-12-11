import type { Node } from "prosemirror-model";
import type { ViewMutationRecord } from "prosemirror-view";
import { ShownBlock } from "./shown.js";

/** A block with no text, drawn wholly by itself, which stays itself while its node keeps its type. */
export abstract class AtomBlock extends ShownBlock {
  ignoreMutation(_mutation: ViewMutationRecord): boolean {
    return true;
  }

  protected isShown(node: Node): boolean {
    return node.type === this.node.type;
  }
}
