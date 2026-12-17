import { isKind, type Kind } from "@agentpages/prose";
import type { Attrs, Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { type Placed, reshape, selectedBlocks, shape } from "../schema/blocks.js";
import { flip } from "../structure/toggles.js";
import type { Edit } from "./edits.js";

const isLike = (block: Node, attrs: Attrs): boolean => Object.entries(attrs).every(([name, value]) => block.attrs[name] === value);

const selectedTexts = (state: EditorState): Placed[] => selectedBlocks(state).filter(({ node }) => node.isTextblock);

/** Makes the selected blocks of a kind. */
export const become =
  (kind: Kind, attrs: Attrs = {}): ((state: EditorState) => Transaction) =>
  (state) =>
    selectedTexts(state).reduce((edit, block) => reshape(edit, { ...block, attrs: shape(kind, attrs) }), state.tr);

/** Makes the selected blocks of a kind, or paragraphs when all of them are. */
export const toggleKind =
  (kind: Kind, attrs: Attrs = {}): Edit =>
  (state) =>
    selectedTexts(state).every(({ node }) => isLike(node, { kind, ...attrs })) ? become("paragraph")(state) : become(kind, attrs)(state);

/** Ticks the selected tasks, or unticks them when all of them are. */
export const tick: Edit = (state) => {
  const tasks = selectedTexts(state).filter(({ node }) => isKind(node, "check"));
  const checked = !tasks.every(({ node }) => isLike(node, { checked: true }));
  return tasks.length === 0 ? undefined : tasks.reduce((edit, { pos }) => edit.setNodeAttribute(pos, "checked", checked), state.tr);
};

/** Opens or closes the toggle of the caret. */
export const flipToggle: Edit = (state) => {
  const [first] = selectedTexts(state);
  return first !== undefined && isKind(first.node, "toggle") ? flip(state, first) : undefined;
};
