import type { MarkName } from "@agentpages/prose";
import { DOC_COLORS } from "@agentpages/protocol";
import { type EditorState, Plugin, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { commandOf } from "../keys/edits.js";
import { colorWords, markOn, toggleWords } from "../keys/styles.js";
import { isCode } from "../schema/blocks.js";
import { createFloating, type Floating, listen, rectBetween } from "./floating.js";
import { iconButton, make, press } from "./make.js";

const STYLES: { name: MarkName; label: string; sign: string; keys: string }[] = [
  { name: "bold", label: "Bold", sign: "B", keys: "Mod-B" },
  { name: "italic", label: "Italic", sign: "I", keys: "Mod-I" },
  { name: "underline", label: "Underline", sign: "U", keys: "Mod-U" },
  { name: "strike", label: "Strikethrough", sign: "S", keys: "Shift-Mod-X" },
  { name: "code", label: "Code", sign: "<>", keys: "Mod-E" },
];

/** The buttons of the bubble, and what they say of the selected words. */
interface BubbleTool {
  element: HTMLElement;
  update: (state: EditorState) => void;
}

/** Makes a button of the bubble that something beside the styles adds. */
export type MoreTool = (view: EditorView) => BubbleTool;

const styleTools = (view: EditorView): BubbleTool[] =>
  STYLES.map(({ name, ...choice }) => {
    const button = iconButton({ ...choice, act: () => toggleWords(name)(view.state, view.dispatch) });
    button.dataset.style = name;
    return {
      element: button,
      update: (state) => {
        press(button, markOn(state, name) !== undefined);
      },
    };
  });

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

const TITLES = { color: "Text", highlight: "Highlight" };

/** A row of colours, the first of which is none. */
const colorRow = (view: EditorView, name: "color" | "highlight"): BubbleTool => {
  const swatches = [null, ...DOC_COLORS].map((color) => {
    const label = color === null ? `No ${name === "color" ? "text colour" : "highlight"}` : `${capital(color)} ${TITLES[name].toLowerCase()}`;
    const button = iconButton({ label, sign: "A", act: () => commandOf(colorWords(name, color))(view.state, view.dispatch) });
    if (color !== null) button.dataset[name] = color;
    return { color, button };
  });
  return {
    element: make("div", { attributes: { role: "group", "aria-label": TITLES[name], class: "swatches" }, children: [make("small", { children: [TITLES[name]] }), ...swatches.map(({ button }) => button)] }),
    update: (state) => {
      const shown: unknown = markOn(state, name)?.attrs.color ?? null;
      for (const { color, button } of swatches) press(button, color === shown);
    },
  };
};

const colorTools = (view: EditorView): { button: HTMLElement; colors: HTMLElement; update: BubbleTool["update"] } => {
  const rows = [colorRow(view, "color"), colorRow(view, "highlight")];
  const colors = make("div", { attributes: { class: "colors" }, children: rows.map(({ element }) => element) });
  colors.hidden = true;
  const button = iconButton({
    label: "Colour",
    sign: "A",
    act: () => {
      button.setAttribute("aria-expanded", String(!colors.toggleAttribute("hidden")));
    },
  });
  button.classList.add("color-button");
  button.setAttribute("aria-expanded", "false");
  return {
    button,
    colors,
    update: (state) => {
      for (const row of rows) row.update(state);
    },
  };
};

const toolsIn = (view: EditorView, { element, editLink, more }: { element: HTMLElement; editLink: () => void; more: MoreTool }): BubbleTool["update"] => {
  const styles = [...styleTools(view), more(view)];
  const { button, colors, update } = colorTools(view);
  const link = iconButton({
    label: "Link",
    icon: "link",
    keys: "Mod-K",
    act: editLink,
  });
  element.append(make("div", { attributes: { class: "tools" }, children: [...styles.map((tool) => tool.element), button, link] }), colors);
  return (state) => {
    for (const tool of styles) tool.update(state);
    press(link, markOn(state, "link") !== undefined);
    update(state);
  };
};

/** Whether there are words to style. */
const hasWords = ({ selection, doc }: EditorState): boolean =>
  selection instanceof TextSelection && doc.textBetween(selection.from, selection.to).trim() !== "" && !(selection.$from.sameParent(selection.$to) && isCode(selection.$from.parent));

const isTouch = (): boolean => matchMedia("(pointer: coarse)").matches;

const selectionRect = (view: EditorView): ReturnType<typeof rectBetween> => {
  const { from, to } = view.state.selection;
  return rectBetween(view.coordsAtPos(from, 1), view.coordsAtPos(to, -1));
};

/** The bubble over some selected words. */
interface Bubble {
  view: EditorView;
  floating: Floating;
  show: BubbleTool["update"];
  isDragging: boolean;
}

const update = ({ view, floating, show, isDragging }: Bubble): void => {
  const isHere = view.hasFocus() || floating.element.contains(document.activeElement);
  if (isDragging || !isHere || !view.editable || !hasWords(view.state)) {
    floating.hide();
    return;
  }
  show(view.state);
  floating.show(selectionRect(view), isTouch() ? undefined : "above");
};

/** Shows the bubble once the person is done selecting. */
const watched = (bubble: Bubble): (() => void) => {
  const later = (): void => {
    setTimeout(() => {
      update(bubble);
    });
  };
  const released = (): void => {
    bubble.isDragging = false;
    later();
  };
  const pressed = (): void => {
    bubble.isDragging = true;
  };
  const stops = [listen(bubble.view.dom, { pointerdown: pressed, blur: later }), listen(document, { pointerup: released, pointercancel: released })];
  return () => {
    for (const stop of stops) stop();
  };
};

/** What can be done to selected words, above them. On a phone it is below them, where the phone's own menu is not. */
export const bubble = (editLink: () => void, more: MoreTool): Plugin =>
  new Plugin({
    view: (view) => {
      const floating = createFloating({ editor: view.dom, attributes: { role: "toolbar", "aria-label": "Style" }, leave: () => { view.focus(); } });
      const made: Bubble = { view, floating, show: toolsIn(view, { element: floating.element, editLink, more }), isDragging: false };
      const keydown = (event: KeyboardEvent): void => {
        if (!event.altKey || event.key !== "F10" || !floating.isShown()) return;
        event.preventDefault();
        for (const button of floating.element.querySelectorAll("button")) {
          button.focus();
          break;
        }
      };
      view.dom.addEventListener("keydown", keydown);
      const stop = watched(made);
      return {
        update: () => {
          update(made);
        },
        destroy: () => {
          view.dom.removeEventListener("keydown", keydown);
          stop();
          floating.remove();
        },
      };
    },
  });
