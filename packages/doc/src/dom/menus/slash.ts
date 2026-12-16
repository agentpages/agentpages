import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { commandOf } from "../keys/edits.js";
import { isOwn } from "../live/binding.js";
import { isCode } from "../schema/blocks.js";
import type { ChipSetup } from "../chips/chips.js";
import { chipChoices } from "../chips/insert.js";
import { type EditChoice, type Insertable, type InsertChoice, insertChoices, matching } from "./choices.js";
import { createFloating } from "./floating.js";
import { lineButton } from "./make.js";

/** What was typed to find something to insert, and what is found. */
interface Slash {
  /** Where the slash is. */
  from: number;
  found: EditChoice[];
  /** Which of them Enter takes. */
  at: number;
  isDismissed: boolean;
}

const key: PluginKey<Slash | null> = new PluginKey();

const LIST = "slash-list";

const optionId = (at: number): string => `${LIST}-${at}`;

const TYPED = /(?:^|\s)\/([\p{L}\p{N} ]{0,20})$/u;

/** The words typed after a slash right before the caret. */
const typedIn = ({ selection: { empty, $from } }: EditorState): { from: number; words: string } | undefined => {
  const { parent, parentOffset, pos } = $from;
  if (!empty || !parent.isTextblock || isCode(parent)) return undefined;
  const words = TYPED.exec(parent.textContent.slice(0, parentOffset))?.[1];
  return words === undefined ? undefined : { from: pos - words.length - 1, words };
};

const asked = new WeakMap<Transaction, Slash>();

/** The menu after some typing, which goes on with the one before when the slash is the same. */
const typing = (state: EditorState, { before, transaction, choices }: { before: Slash | null; transaction: Transaction; choices: readonly InsertChoice[] }): Slash | null => {
  const typed = typedIn(state);
  const goesOn = before !== null && before.from === typed?.from;
  if (typed === undefined || (!goesOn && !isOwn(transaction))) return null;
  const found = matching(choices, typed.words);
  return goesOn ? { ...before, found, at: transaction.docChanged ? 0 : before.at } : { from: typed.from, found, at: 0, isDismissed: false };
};

const next = (state: EditorState, change: { before: Slash | null; transaction: Transaction; choices: readonly InsertChoice[] }): Slash | null =>
  asked.get(change.transaction) ?? typing(state, change);

/** The menu, when there is one to show. */
const openIn = (state: EditorState): (Slash & { choice: EditChoice }) | undefined => {
  const slash = key.getState(state) ?? null;
  const choice = slash?.found[slash.at];
  return slash === null || slash.isDismissed || choice === undefined ? undefined : { ...slash, choice };
};

const set = (view: EditorView, nextSlash: Slash): boolean => {
  const { tr } = view.state;
  asked.set(tr, nextSlash);
  view.dispatch(tr);
  return true;
};

/** Takes what was typed away, and does what was chosen. */
const choose = (view: EditorView, { from, choice }: { from: number; choice: EditChoice }): boolean => {
  view.dispatch(view.state.tr.delete(from, view.state.selection.from));
  commandOf(choice.edit)(view.state, view.dispatch);
  view.focus();
  return true;
};

const KEYS: Record<string, (view: EditorView, slash: Slash & { choice: EditChoice }) => boolean> = {
  ArrowDown: (view, slash) => set(view, { ...slash, at: (slash.at + 1) % slash.found.length }),
  ArrowUp: (view, slash) => set(view, { ...slash, at: (slash.at - 1 + slash.found.length) % slash.found.length }),
  Enter: choose,
  Tab: choose,
  Escape: (view, slash) => set(view, { ...slash, isDismissed: true }),
};

const optionsOf = (view: EditorView, { from, found, at }: Slash): HTMLElement[] =>
  found.map((choice, place) => {
    const option = lineButton({ ...choice, act: () => choose(view, { from, choice }) });
    option.id = optionId(place);
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(place === at));
    return option;
  });

const menuView = (view: EditorView): { update: () => void; destroy: () => void } => {
  const floating = createFloating({ editor: view.dom, attributes: { id: LIST, role: "listbox", "aria-label": "Insert", class: "floating lines" }, leave: () => { view.focus(); } });
  const hide = (): void => {
    floating.hide();
  };
  view.dom.addEventListener("blur", hide);
  return {
    update: () => {
      const slash = openIn(view.state);
      if (slash === undefined || !view.hasFocus()) {
        hide();
        return;
      }
      floating.element.replaceChildren(...optionsOf(view, slash));
      floating.show(view.coordsAtPos(slash.from));
      for (const option of floating.element.querySelectorAll("[aria-selected=true]")) option.scrollIntoView({ block: "nearest" });
    },
    destroy: () => {
      view.dom.removeEventListener("blur", hide);
      floating.remove();
    },
  };
};

/** A menu of what to insert, where a person types a slash: blocks, and chips of what lives beside the text. */
export const slash = (setup: ChipSetup & Insertable): Plugin => {
  const choices = [...insertChoices(setup), ...chipChoices(setup)];
  return new Plugin<Slash | null>({
    key,
    state: {
      init: () => null,
      apply: (transaction, ...[before, , state]) => next(state, { before, transaction, choices }),
    },
    props: {
      attributes: (state): Record<string, string> => {
        const open = openIn(state);
        return open === undefined ? {} : { "aria-controls": LIST, "aria-activedescendant": optionId(open.at) };
      },
      handleKeyDown: (view, event) => {
        const open = openIn(view.state);
        return open !== undefined && KEYS[event.key]?.(view, open) === true;
      },
    },
    view: menuView,
  });
};
