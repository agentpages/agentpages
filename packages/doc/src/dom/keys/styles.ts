import type { MarkName } from "@agentpages/prose";
import { toggleMark } from "prosemirror-commands";
import type { Mark } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";
import { isCode, selectedBlock } from "../schema/blocks.js";
import { schema } from "../schema/schema.js";
import type { Edit } from "./edits.js";

/** Styles words. Code has no style. */
export const toggleWords =
  (name: MarkName): Command =>
  (state, dispatch) =>
    isCode(selectedBlock(state)) || toggleMark(schema.marks[name])(state, dispatch);

/** The mark that all of the selected words have, or else what is typed at the caret. */
export const markOn = ({ doc, selection: { empty, from, to, $from }, storedMarks }: EditorState, name: MarkName): Mark | undefined => {
  const type = schema.marks[name];
  if (empty) return type.isInSet(storedMarks ?? $from.marks());
  const marks: (Mark | undefined)[] = [];
  doc.nodesBetween(from, to, (node) => {
    if (node.isText) marks.push(type.isInSet(node.marks));
  });
  const [first] = marks;
  return first !== undefined && marks.every((mark) => mark?.eq(first) === true) ? first : undefined;
};

/** Colours the selected words, or takes their colour away. */
export const colorWords =
  (name: "highlight" | "color", color: string | null): Edit =>
  (state) => {
    const { tr, selection: { empty, from, to } } = state;
    const type = schema.marks[name];
    const isStyled = !empty && !isCode(selectedBlock(state));
    return isStyled ? (color === null ? tr.removeMark(from, to, type) : tr.addMark(from, to, type.create({ color }))) : undefined;
  };

/** Highlights the selected words, or not any more. */
export const toggleHighlight: Edit = (state) => colorWords("highlight", markOn(state, "highlight") === undefined ? "yellow" : null)(state);
