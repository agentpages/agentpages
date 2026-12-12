import { isKind } from "@agentpages/prose";
import type { Kind, MarkName } from "@agentpages/prose";
import { toggleMark } from "prosemirror-commands";
import type { Attrs, Node } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";
import { isCode, type Placed, reshape, selectedBlock, selectedBlocks, shape } from "../schema/blocks.js";
import { schema } from "../schema/schema.js";
import type { Edit } from "./edits.js";

const isLike = (block: Node, attrs: Attrs): boolean => Object.entries(attrs).every(([name, value]) => block.attrs[name] === value);

const selectedTexts = (state: EditorState): Placed[] => selectedBlocks(state).filter(({ node }) => node.isTextblock);

/** Makes the selected blocks of a kind, or paragraphs when all of them are. */
export const toggleKind =
  (kind: Kind, attrs: Attrs = {}): Edit =>
  (state) => {
    const blocks = selectedTexts(state);
    const isOn = blocks.every(({ node }) => isLike(node, { kind, ...attrs }));
    const to = isOn ? shape("paragraph") : shape(kind, attrs);
    return blocks.reduce((edit, block) => reshape(edit, { ...block, attrs: to }), state.tr);
  };

/** Ticks the selected tasks, or unticks them when all of them are. */
export const tick: Edit = (state) => {
  const tasks = selectedTexts(state).filter(({ node }) => isKind(node, "check"));
  const checked = !tasks.every(({ node }) => isLike(node, { checked: true }));
  return tasks.length === 0 ? undefined : tasks.reduce((edit, { pos }) => edit.setNodeAttribute(pos, "checked", checked), state.tr);
};

/** Styles words. Code has no style. */
export const toggleWords =
  (name: MarkName): Command =>
  (state, dispatch) =>
    isCode(selectedBlock(state)) || toggleMark(schema.marks[name])(state, dispatch);
