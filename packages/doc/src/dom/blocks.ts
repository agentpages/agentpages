import type { Attrs, Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { schema } from "../model/schema.js";

/** What a block keeps when it becomes one of another kind: without it, it would be a new block. */
export const placeOf = ({ attrs: { id, depth, index } }: Node): Attrs => ({ id, depth, index });

/** An empty paragraph that is as deep as another block. */
export const emptyBeside = ({ attrs: { depth } }: Node): Node => schema.node("paragraph", { depth });

/** The block that a selection begins in, or that it selects. */
export const selectedBlock = ({ doc, selection }: EditorState): Node => doc.child(selection.$from.index(0));
