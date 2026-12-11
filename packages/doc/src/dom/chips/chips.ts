import { CHIPS } from "@agentpages/prose";
import type { Mark, Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Names, Shelf } from "../../shelf/shelf.js";
import { createFloating, type Floating, onOutside } from "../menus/floating.js";
import { labelOf } from "./labels.js";
import { menuOf } from "./menu.js";

/** A chip in a document: its mark, and where its letter is. */
export interface Chip {
  mark: Mark;
  from: number;
}

interface Chips {
  decorations: DecorationSet;
  /** The chip whose menu is open. */
  open: number | undefined;
}

/** What the chips of an editor work with. */
export interface ChipSetup {
  shelf: Shelf;
  random: () => number;
  /** Opens a tab in the editor. */
  openTab: (tab: string) => void;
}

export const chipsKey: PluginKey<Chips> = new PluginKey("chips");

const markOf = (node: Node): Mark | undefined => node.marks.find(({ type }) => CHIPS.some((name) => name === type.name));

export const chipsIn = (doc: Node): Chip[] => {
  const all: Chip[] = [];
  doc.descendants((node, from) => {
    const mark = markOf(node);
    if (mark !== undefined) all.push(...Array.from(node.textContent, (_, at) => ({ mark, from: from + at })));
  });
  return all;
};

/** The chip at a place, or right before it. */
export const chipAt = (doc: Node, pos: number): Chip | undefined => chipsIn(doc).find(({ from }) => from === pos || from === pos - 1);

const decorated = (doc: Node, names: Names): DecorationSet =>
  DecorationSet.create(
    doc,
    chipsIn(doc).map(({ mark, from }) => {
      const { words, color, isBroken } = labelOf(mark, names);
      const attrs = { class: "chip", "data-chip": mark.type.name, "data-label": words, ...(color === undefined ? {} : { "data-tint": color }), ...(isBroken ? { "data-broken": "true" } : {}) };
      return Decoration.inline(from, from + 1, attrs);
    }),
  );

const opened = (transaction: Transaction, before: Chips): number | undefined => {
  const asked: unknown = transaction.getMeta(chipsKey);
  if (typeof asked === "number") return asked;
  return asked === null || before.open === undefined ? undefined : transaction.mapping.map(before.open);
};

/** Opens the menu of the chip whose letter is at a place, or closes the menu with null. */
export const openChip = (transaction: Transaction, pos: number | null): Transaction => transaction.setMeta(chipsKey, pos);

/** Shows the chips under the names there are now. */
export const renamedChips = (transaction: Transaction): Transaction => transaction.setMeta(chipsKey, "names");

const menuView = (view: EditorView, setup: ChipSetup): { update: () => void; destroy: () => void } => {
  const floating: Floating = createFloating({ editor: view.dom, attributes: { role: "dialog", "aria-label": "Chip", class: "floating lines chip-menu" }, leave: () => { view.focus(); } });
  const close = (): void => {
    if (chipsKey.getState(view.state)?.open !== undefined) view.dispatch(openChip(view.state.tr, null));
  };
  const stop = onOutside([floating.element], close);
  return {
    update: () => {
      const open = chipsKey.getState(view.state)?.open;
      const chip = chipsIn(view.state.doc).find(({ from }) => from === open);
      if (chip === undefined) {
        floating.hide();
        return;
      }
      floating.element.replaceChildren(...menuOf({ view, chip, ...setup, close }));
      floating.show(view.coordsAtPos(chip.from), "below");
    },
    destroy: () => {
      stop();
      floating.remove();
    },
  };
};

const clickedChip = (view: EditorView, { pos, event }: { pos: number; event: MouseEvent }): boolean => {
  const isChip = event.target instanceof Element && event.target.closest(".chip") !== null;
  const chip = isChip ? chipAt(view.state.doc, pos) : undefined;
  if (chip === undefined) return false;
  view.dispatch(openChip(view.state.tr, chip.from));
  return true;
};

const nextState = (transaction: Transaction, { before, state, names }: { before: Chips; state: EditorState; names: () => Names }): Chips => {
  const isNamed = transaction.getMeta(chipsKey) !== undefined || transaction.docChanged;
  return { decorations: isNamed ? decorated(state.doc, names()) : before.decorations, open: opened(transaction, before) };
};

/** Shows chips under the names they point to now, and opens the menu of one that is pressed. */
export const chips = (setup: ChipSetup): Plugin<Chips> =>
  new Plugin<Chips>({
    key: chipsKey,
    state: {
      init: (...[, { doc }]) => ({ decorations: decorated(doc, setup.shelf.names()), open: undefined }),
      apply: (transaction, ...[before, , state]) => nextState(transaction, { before, state, names: setup.shelf.names }),
    },
    props: {
      decorations: (state) => chipsKey.getState(state)?.decorations,
      handleClick: (view, ...[pos, event]) => clickedChip(view, { pos, event }),
    },
    view: (view) => menuView(view, setup),
  });
