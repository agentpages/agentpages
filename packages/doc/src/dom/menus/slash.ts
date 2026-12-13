import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { commandOf } from "../keys/edits.js";
import { isOwn } from "../live/binding.js";
import { isCode } from "../schema/blocks.js";
import { type EditChoice, insertChoices, matching } from "./choices.js";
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

const key: PluginKey<Slash | null> = new PluginKey("slash");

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

/** What a key asked of the menu. */
const askedIn = (transaction: Transaction): Partial<Slash> | undefined => {
  const asked: unknown = transaction.getMeta(key);
  return asked instanceof Object ? asked : undefined;
};

/** The menu after some typing, which goes on with the one before when the slash is the same. */
const typing = (state: EditorState, { before, transaction, choices }: { before: Slash | null; transaction: Transaction; choices: readonly EditChoice[] }): Slash | null => {
  const typed = typedIn(state);
  const goesOn = before !== null && before.from === typed?.from;
  if (typed === undefined || (!goesOn && !isOwn(transaction))) return null;
  const found = matching(choices, typed.words);
  return goesOn ? { ...before, found, at: transaction.docChanged ? 0 : before.at } : { from: typed.from, found, at: 0, isDismissed: false };
};

const next = (state: EditorState, change: { before: Slash | null; transaction: Transaction; choices: readonly EditChoice[] }): Slash | null => {
  const asked = askedIn(change.transaction);
  return change.before !== null && asked !== undefined ? { ...change.before, ...asked } : typing(state, change);
};

/** The menu, when there is one to show. */
const openIn = (state: EditorState): (Slash & { choice: EditChoice }) | undefined => {
  const slash = key.getState(state) ?? null;
  const choice = slash?.found[slash.at];
  return slash === null || slash.isDismissed || choice === undefined ? undefined : { ...slash, choice };
};

const set = (view: EditorView, change: Partial<Slash>): boolean => {
  view.dispatch(view.state.tr.setMeta(key, change));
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
  ArrowDown: (view, { at, found }) => set(view, { at: (at + 1) % found.length }),
  ArrowUp: (view, { at, found }) => set(view, { at: (at - 1 + found.length) % found.length }),
  Enter: choose,
  Tab: choose,
  Escape: (view) => set(view, { isDismissed: true }),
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

/** A menu of what to insert, where a person types a slash. */
export const slash = (random: () => number): Plugin => {
  const choices = insertChoices(random);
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
