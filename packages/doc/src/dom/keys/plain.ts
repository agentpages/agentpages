import { depthOf, isParagraph, reshape, shape } from "../schema/blocks.js";
import type { Edit } from "./edits.js";

/** At the start of a block, makes it a paragraph, and a paragraph that is in another block less deep. */
export const makePlain: Edit = ({ tr, selection: { empty, $from } }) => {
  const { parent, parentOffset } = $from;
  if (!empty || parentOffset > 0 || !parent.isTextblock) return undefined;
  const pos = $from.before();
  if (!isParagraph(parent)) return reshape(tr, { pos, attrs: shape("paragraph") });
  return depthOf(parent) === 0 ? undefined : reshape(tr, { pos, attrs: { depth: depthOf(parent) - 1 } });
};
