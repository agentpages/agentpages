import type { Command } from "prosemirror-state";
import { schema } from "../../model/schema.js";
import { placeOf } from "../blocks.js";

/** At the start of a block that is not a paragraph, makes it one. */
export const makePlain: Command = ({ tr, selection: { empty, $from } }, dispatch) => {
  const { parent, parentOffset, pos } = $from;
  if (!empty || parentOffset > 0 || parent.type === schema.nodes.paragraph) return false;
  dispatch?.(tr.setBlockType(pos, pos, schema.nodes.paragraph, placeOf(parent)));
  return true;
};
