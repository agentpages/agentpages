import { LINK_PATTERN } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { type EditorState, TextSelection } from "prosemirror-state";
import { schema } from "../schema/schema.js";
import type { Edit } from "./edits.js";

/** A link, and where it is. */
export interface LinkPlace {
  href: string;
  from: number;
  to: number;
}

const hrefOf = (node: Node): string | undefined => {
  const mark = schema.marks.link.isInSet(node.marks);
  return mark === undefined ? undefined : String(mark.attrs.href);
};

/** The link in a block that covers a range, merging adjacent spans with the same address. */
const linkIn = (block: Node, { start, from, to }: { start: number; from: number; to: number }): LinkPlace | undefined => {
  let current: LinkPlace | undefined;
  let found: LinkPlace | undefined;
  block.forEach((words, offset) => {
    const href = hrefOf(words);
    const [at, end] = [start + offset, start + offset + words.nodeSize];
    if (href === undefined) return;
    if (current?.href === href && current.to === at) current.to = end;
    else current = { href, from: at, to: end };
    if (current.from <= from && to <= current.to) found = current;
  });
  return found;
};

/** The link that the caret is in, or that is around the selection. */
export const linkAt = ({ selection: { $from, from, to } }: EditorState): LinkPlace | undefined =>
  linkIn($from.parent, { start: $from.start(), from, to });

const MAIL = /^[^\s@/:]+@[^\s@/]+\.\w+$/u;

const SITE = /^[\w-]+(?:\.[\w-]+)+(?:[/?#:]\S*)?$/u;

/** The address of a link as a person types it. Undefined when it is none. */
export const addressOf = (typed: string): string | undefined => {
  const text = typed.trim();
  const address = MAIL.test(text) ? `mailto:${text}` : text.replace(SITE, "https://$&");
  return LINK_PATTERN.test(address) ? address : undefined;
};

/** Makes the selected words a link, or gives the link at the caret another address. Without either it inserts `words`. */
export const linkWords =
  ({ href, words }: { href: string; words: string }): Edit =>
  (state) => {
    const { tr, selection } = state;
    const mark = schema.marks.link.create({ href });
    const { from, to } = selection.empty ? (linkAt(state) ?? selection) : selection;
    if (from === to) return tr.replaceSelectionWith(schema.text(words, [mark]), false);
    return tr.addMark(from, to, mark).setSelection(TextSelection.create(tr.doc, to));
  };

/** Takes away the link at the caret, or those of the selected words. */
export const unlinkWords: Edit = (state) => {
  const { from, to } = state.selection.empty ? (linkAt(state) ?? state.selection) : state.selection;
  return state.tr.removeMark(from, to, schema.marks.link);
};
