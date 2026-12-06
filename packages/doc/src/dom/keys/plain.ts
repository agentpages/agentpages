import { schema } from "../../model/schema.js";
import { placeOf } from "../blocks.js";
import type { Edit } from "./edits.js";

/** At the start of a block that is not a paragraph, makes it one. */
export const makePlain: Edit = ({ tr, selection: { empty, $from } }) => {
  const { parent, parentOffset, pos } = $from;
  const canBePlain = empty && parentOffset === 0 && parent.type !== schema.nodes.paragraph;
  return canBePlain ? tr.setBlockType(pos, pos, schema.nodes.paragraph, placeOf(parent)) : undefined;
};
