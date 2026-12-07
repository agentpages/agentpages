import { Fragment, type Node, Slice } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorProps } from "prosemirror-view";
import { LINK_PATTERN } from "../../kinds.js";
import { schema } from "../../model/schema.js";
import { depthOf, selectedBlock } from "../blocks.js";
import { tidyHtml } from "./html.js";
import { clipboardParser } from "./parser.js";

/** Blocks nested among themselves as they were, under what the block they go to is under. */
const beside = (block: Node, { content, openStart, openEnd }: Slice): Slice => {
  const by = depthOf(block) - Math.min(...content.content.map(depthOf));
  const moved = content.content.map((one) => (one.isBlock ? one.type.create({ ...one.attrs, depth: depthOf(one) + by }, one.content) : one));
  return new Slice(Fragment.from(moved), openStart, openEnd);
};

const isAddress = (text: string): boolean => LINK_PATTERN.test(text) && !/\s/u.test(text);

/** Makes the selected text a link. Without any, inserts the address as one. */
const linkTo = ({ tr, selection: { empty, from, to } }: EditorState, href: string): Transaction => {
  const link = schema.mark("link", { href });
  return empty ? tr.replaceSelectionWith(schema.text(href, [link]), false) : tr.addMark(from, to, link);
};

const linking = (state: EditorState, { content }: Slice): Transaction | undefined => {
  const text = content.textBetween(0, content.size, "\n").trim();
  return isAddress(text) && selectedBlock(state).inlineContent && selectedBlock(state).type.spec.code !== true ? linkTo(state, text) : undefined;
};

/** How the editor pastes. */
export const pasting: Pick<EditorProps, "clipboardParser" | "transformPastedHTML" | "transformPasted" | "handlePaste"> = {
  clipboardParser,
  transformPastedHTML: (html) => tidyHtml(html),
  transformPasted: (slice, { state }) => beside(selectedBlock(state), slice),
  handlePaste: (view, ...[, slice]) => {
    const edit = linking(view.state, slice);
    if (edit !== undefined) view.dispatch(edit.scrollIntoView());
    return edit !== undefined || slice.size === 0;
  },
};
