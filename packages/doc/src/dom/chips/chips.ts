import { type Chip, chipsIn } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Names, Shelf } from "../../shelf/shelf.js";
import { createFloating, type Floating, onOutside } from "../menus/floating.js";
import { shownAs } from "./labels.js";
import { menuOf } from "./menu.js";

/** What the chips of an editor work with. */
export interface ChipSetup {
  shelf: Shelf;
  random: () => number;
  /** Opens a tab in the editor. */
  openTab: (tab: string) => void;
}

const chipsKey: PluginKey<number | undefined> = new PluginKey();

/** The chip at a place, or right before it. */
const chipAt = (doc: Node, pos: number): Chip | undefined => chipsIn(doc).find(({ from }) => from === pos || from === pos - 1);

const decorated = (doc: Node, names: Names): DecorationSet =>
  DecorationSet.create(
    doc,
    chipsIn(doc).map(({ node, from }) => Decoration.inline(from, from + 1, shownAs(node, names))),
  );

const opened = (transaction: Transaction, before: number | undefined): number | undefined => {
  const asked: unknown = transaction.getMeta(chipsKey);
  if (typeof asked === "number") return asked;
  return asked === null || before === undefined ? undefined : transaction.mapping.map(before);
};

/** Opens the menu of the chip at a place, or closes the menu with null. */
export const openChip = (transaction: Transaction, pos: number | null): Transaction => transaction.setMeta(chipsKey, pos);

const menuView = (view: EditorView, setup: ChipSetup): { update: () => void; destroy: () => void } => {
  const floating: Floating = createFloating({ editor: view.dom, attributes: { role: "dialog", "aria-label": "Chip", class: "floating lines chip-menu" }, leave: () => { view.focus(); } });
  const close = (): void => {
    if (floating.isShown()) view.dispatch(openChip(view.state.tr, null));
  };
  const stop = onOutside([floating.element], close);
  return {
    update: () => {
      const open = chipsKey.getState(view.state);
      const chip = chipsIn(view.state.doc).find(({ from }) => from === open);
      if (chip === undefined) {
        floating.hide();
        return;
      }
      floating.element.replaceChildren(...menuOf({ view, chip, ...setup, close }));
      floating.show(view.coordsAtPos(chip.from));
    },
    destroy: () => {
      stop();
      floating.remove();
    },
  };
};

const clickedChip = (view: EditorView, { pos, event, openTab }: { pos: number; event: MouseEvent; openTab: ChipSetup["openTab"] }): boolean => {
  const isChip = event.target instanceof Element && event.target.closest(".chip") !== null;
  const chip = isChip ? chipAt(view.state.doc, pos) : undefined;
  if (chip === undefined) return false;
  if (view.editable) view.dispatch(openChip(view.state.tr, chip.from));
  else if (chip.node.type.name === "tab") openTab(String(chip.node.attrs.tab));
  return true;
};

/** Shows chips under the names they point to now, and opens the menu of one that is pressed. */
export const chips = (setup: ChipSetup): Plugin<number | undefined> =>
  new Plugin<number | undefined>({
    key: chipsKey,
    state: {
      init: () => {},
      apply: (transaction, before) => opened(transaction, before),
    },
    props: {
      decorations: (state) => decorated(state.doc, setup.shelf.names()),
      handleClick: (view, ...[pos, event]) => clickedChip(view, { pos, event, openTab: setup.openTab }),
    },
    view: (view) => menuView(view, setup),
  });
