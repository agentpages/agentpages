import { depthOf, LINK_PATTERN, MAX_DEPTH } from "@agentpages/prose";
import { Fragment, type Node, Slice } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorProps } from "prosemirror-view";
import { isCode, selectedBlock } from "../schema/blocks.js";
import { schema } from "../schema/schema.js";
import { tabbedTable } from "../tables/paste.js";
import { tidyHtml } from "./html.js";
import { clipboardParser } from "./parser.js";

/** The text of a block. Code has no style. */
const contentOf = (block: Node): Fragment => (isCode(block) && block.childCount > 0 ? Fragment.from(schema.text(block.textContent)) : block.content);

/** Blocks nested among themselves as they were, in what the block they go to is in. */
const beside = (block: Node, { content, openStart, openEnd }: Slice): Slice => {
  const by = depthOf(block) - Math.min(...content.content.map(depthOf));
  const moved = content.content.map((one) => (one.isBlock ? one.type.create({ ...one.attrs, depth: Math.min(MAX_DEPTH, depthOf(one) + by) }, contentOf(one)) : one));
  return new Slice(Fragment.from(moved), openStart, openEnd);
};

/** Makes the selected text a link. Without any, inserts the address as one. */
const linkTo = ({ tr, selection: { empty, from, to } }: EditorState, href: string): Transaction => {
  const link = schema.mark("link", { href });
  return empty ? tr.replaceSelectionWith(schema.text(href, [link]), false) : tr.addMark(from, to, link);
};

const linking = (state: EditorState, { content }: Slice): Transaction | undefined => {
  const text = content.textBetween(0, content.size, "\n").trim();
  return LINK_PATTERN.test(text) && !text.startsWith("#") && selectedBlock(state).inlineContent ? linkTo(state, text) : undefined;
};

/** Into code only text is pasted, as it is. */
const coding = ({ tr, selection: { $from, $to } }: EditorState, { clipboardData }: ClipboardEvent): Transaction | undefined =>
  isCode($from.parent) && $from.sameParent($to) && clipboardData !== null
    ? tr.insertText(clipboardData.getData("text/plain").replaceAll(/\r\n?/gu, "\n"))
    : undefined;

/** Text from a spreadsheet, when nothing else came with it, is a table. */
const tabbed = (state: EditorState, { clipboardData }: ClipboardEvent): Transaction | undefined =>
  clipboardData === null || clipboardData.getData("text/html") !== "" ? undefined : tabbedTable(state, clipboardData.getData("text/plain"));

/** How the editor pastes, and what it copies as text. */
export const pasting: Pick<EditorProps, "clipboardParser" | "clipboardTextSerializer" | "transformPastedHTML" | "transformPasted" | "handlePaste"> = {
  clipboardParser,
  clipboardTextSerializer: ({ content }) => content.textBetween(0, content.size, "\n"),
  transformPastedHTML: (html) => tidyHtml(html),
  transformPasted: (slice, { state }) => beside(selectedBlock(state), slice),
  handlePaste: (view, ...[event, slice]) => {
    const edit = coding(view.state, event) ?? tabbed(view.state, event) ?? linking(view.state, slice);
    if (edit !== undefined) view.dispatch(edit.scrollIntoView());
    return edit !== undefined || slice.size === 0;
  },
};
