import type { Attrs, Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { PLACE, schema } from "../model/schema.js";

export const depthOf = ({ attrs }: Node): number => Number(attrs.depth);

/** What a block keeps when it becomes one of another kind: without it, it would be a new block. */
export const placeOf = ({ attrs }: Node): Attrs => Object.fromEntries(Object.keys(PLACE).map((name) => [name, attrs[name]]));

/** An empty paragraph that is as deep as another block. */
export const emptyBeside = (block: Node): Node => schema.node("paragraph", { depth: depthOf(block) });

/** The block that a selection begins in, or that it selects. */
export const selectedBlock = ({ doc, selection }: EditorState): Node => doc.child(selection.$from.index(0));
