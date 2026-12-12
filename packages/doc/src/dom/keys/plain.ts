import { depthOf } from "@agentpages/prose";
import type { Attrs, Node } from "prosemirror-model";
import { isParagraph, reshape, shape } from "../schema/blocks.js";
import type { Edit } from "./edits.js";

const plainer = (block: Node): Attrs => (isParagraph(block) ? { depth: depthOf(block) - 1 } : shape("paragraph"));

/** At the start of a block, makes it a paragraph, and a paragraph that is in another block less deep. */
export const makePlain: Edit = ({ tr, selection: { empty, $from } }) => {
  const { parent, parentOffset } = $from;
  const isPlain = isParagraph(parent) && depthOf(parent) === 0;
  const canBePlain = empty && parentOffset === 0 && parent.isTextblock && !isPlain;
  return canBePlain ? reshape(tr, { pos: $from.before(), node: parent, attrs: plainer(parent) }) : undefined;
};
