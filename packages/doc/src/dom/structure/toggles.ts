import { depthOf } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { attrsOf, blocksOf, endOf, isToggle, type Placed } from "../schema/blocks.js";

type Ids = ReadonlySet<unknown>;

/** Which toggles the reader opened, by the ids of their blocks. It is the reader's own, and not in the document. */
interface Toggles {
  open: Ids;
  shown: DecorationSet;
}

const key: PluginKey<Toggles> = new PluginKey("toggles");

const idOf = ({ node }: Placed): unknown => attrsOf(node).id;

/** The toggles that a block is in. */
const togglesAround = (blocks: readonly Placed[], at: number): Placed[] => {
  const around: Placed[] = [];
  let depth = blocks[at] === undefined ? 0 : depthOf(blocks[at].node);
  for (const block of blocks.slice(0, at).toReversed()) {
    if (depthOf(block.node) < depth) {
      depth = depthOf(block.node);
      around.push(block);
    }
  }
  return around.filter(({ node }) => isToggle(node));
};

/** Whether each block is in a toggle that is closed. */
const hiddenIn = (blocks: readonly Placed[], open: Ids): boolean[] => {
  let closedAt = Infinity;
  return blocks.map((block) => {
    const isHidden = depthOf(block.node) > closedAt;
    if (!isHidden) closedAt = isToggle(block.node) && !open.has(idOf(block)) ? depthOf(block.node) : Infinity;
    return isHidden;
  });
};

const shownIn = (doc: Node, open: Ids): DecorationSet => {
  const blocks = blocksOf(doc);
  const hidden = hiddenIn(blocks, open);
  const decorations = blocks.flatMap((block, at) => {
    const state = isToggle(block.node) ? [{ "data-open": String(open.has(idOf(block))) }] : [];
    return [...state, ...(hidden[at] === true ? [{ "data-hidden": "true" }] : [])].map((attrs) => Decoration.node(block.pos, endOf(block), attrs));
  });
  return DecorationSet.create(doc, decorations);
};

const togglesOf = (doc: Node, open: Ids): Toggles => ({ open, shown: shownIn(doc, open) });

/** The caret opens what it is in. */
const openedBy = ({ doc, selection: { $head } }: EditorState, open: Ids): Ids => {
  const around = $head.depth === 0 ? [] : togglesAround(blocksOf(doc), $head.index(0)).map(idOf);
  return around.every((id) => open.has(id)) ? open : new Set([...open, ...around]);
};

const flipped = (open: Ids, id: unknown): Ids => {
  const ids = new Set(open);
  if (!ids.delete(id)) ids.add(id);
  return ids;
};

/** The toggles a reader has open. */
export const openIn = (state: EditorState): Ids => key.getState(state)?.open ?? new Set();

/** Hides what is in a toggle until it is opened. `open` are those that are open already. */
export const toggles = (open: Ids): Plugin =>
  new Plugin({
    key,
    state: {
      init: (...[, { doc }]) => togglesOf(doc, open),
      apply: (transaction, ...[before, was, state]) => {
        const id: unknown = transaction.getMeta(key);
        const asked = id === undefined ? before.open : flipped(before.open, id);
        const now = transaction.docChanged || transaction.selectionSet ? openedBy(state, asked) : asked;
        return now === before.open && state.doc === was.doc ? before : togglesOf(state.doc, now);
      },
    },
    props: { decorations: (state) => key.getState(state)?.shown },
  });

/** Opens a toggle, or closes it. A caret in what it hides goes to the end of its line. */
export const flip = (state: EditorState, toggle: Placed): Transaction => {
  const edit = state.tr.setMeta(key, idOf(toggle));
  const isWithin = togglesAround(blocksOf(state.doc), state.selection.$head.index(0)).some(({ pos }) => pos === toggle.pos);
  return isWithin && openIn(state).has(idOf(toggle)) ? edit.setSelection(TextSelection.create(state.doc, endOf(toggle) - 1)) : edit;
};

/** Opens the toggles that a block is in. */
export const reveal = (view: EditorView, at: number): void => {
  const closed = togglesAround(blocksOf(view.state.doc), at).filter((toggle) => !openIn(view.state).has(idOf(toggle)));
  for (const toggle of closed) view.dispatch(flip(view.state, toggle));
};
