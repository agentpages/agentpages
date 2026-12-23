import { isKind } from "@agentpages/prose";
import type { EditorView } from "prosemirror-view";
import { align, duplicate, move, removeBlocks, startAt } from "../keys/arrange.js";
import { commandOf, type Edit } from "../keys/edits.js";
import { attrsOf, type Placed, selectedBlocks } from "../schema/blocks.js";
import type { MoreLines } from "../tables/controls.js";
import { type EditChoice, KIND_CHOICES, type KindChoice } from "./choices.js";
import { createFloating, type Floating, onOutside } from "./floating.js";
import { iconButton, lineButton, make, press } from "./make.js";

const ALIGNS: { to: string; choice: EditChoice }[] = [
  { to: "left", choice: { label: "Align left", icon: "align-left", keys: "Shift-Mod-L", edit: align("left") } },
  { to: "center", choice: { label: "Align centre", icon: "align-center", keys: "Shift-Mod-E", edit: align("center") } },
  { to: "right", choice: { label: "Align right", icon: "align-right", keys: "Shift-Mod-R", edit: align("right") } },
  { to: "justify", choice: { label: "Justify", icon: "align-justify", edit: align("justify") } },
];

const ARRANGE: EditChoice[] = [
  { label: "Move up", icon: "up", keys: "Shift-Alt-↑", edit: move("up") },
  { label: "Move down", icon: "down", keys: "Shift-Alt-↓", edit: move("down") },
  { label: "Duplicate", icon: "duplicate", keys: "Mod-D", edit: duplicate },
  { label: "Delete", icon: "trash", edit: removeBlocks },
];

/** The menu of the selected blocks. */
export interface BlockMenu {
  open: (beside: DOMRect) => void;
  remove: () => void;
}

type Pressed = (edit: Edit) => void;

const isOfKind = ({ node }: Placed, { attrs }: KindChoice): boolean => Object.entries(attrs).every(([name, value]) => attrsOf(node)[name] === value);

const kindsOf = (block: Placed, pressed: Pressed): HTMLElement[] => {
  const makeOne = (choice: KindChoice): HTMLElement => {
    const { edit, ...rest } = choice;
    const button = (choice.label.startsWith("Heading") ? iconButton : lineButton)({ ...rest, act: () => { pressed(edit); } });
    press(button, isOfKind(block, choice));
    return button;
  };
  const headings = make("div", { attributes: { class: "tools headings" }, children: KIND_CHOICES.filter(({ label }) => label.startsWith("Heading")).map(makeOne) });
  const others = KIND_CHOICES.filter(({ label }) => !label.startsWith("Heading")).map(makeOne);
  others.splice(1, 0, headings);
  return others;
};

const alignsOf = ({ node }: Placed, pressed: Pressed): HTMLElement => {
  const buttons = ALIGNS.map(({ to, choice: { edit, ...choice } }) => {
    const button = iconButton({ ...choice, act: () => { pressed(edit); } });
    press(button, (attrsOf(node).align ?? "left") === to);
    return button;
  });
  return make("div", { attributes: { class: "tools" }, children: buttons });
};

/** The number that a list starts at. */
const startOf = ({ node }: Placed, pressed: Pressed): HTMLElement => {
  const input = make("input", { attributes: { type: "number", min: "0", max: "999999", "aria-label": "First number", value: String(Number(attrsOf(node).start ?? 1)) } });
  input.addEventListener("keydown", ({ key }) => {
    if (key === "Enter" && input.checkValidity() && input.value !== "") pressed(startAt(Number(input.value)));
  });
  return make("label", { attributes: { class: "start" }, children: ["Start at", input] });
};

const partsOf = (block: Placed, pressed: Pressed): HTMLElement[] => {
  const line = make("hr");
  const arrange = ARRANGE.map(({ edit, ...choice }) => lineButton({ ...choice, act: () => { pressed(edit); } }));
  if (!block.node.isTextblock) return arrange;
  return [...kindsOf(block, pressed), ...(isKind(block.node, "ordered") ? [startOf(block, pressed)] : []), line, alignsOf(block, pressed), make("hr"), ...arrange];
};

const fill = (view: EditorView, { floating, more }: { floating: Floating; more: MoreLines }): void => {
  const pressed: Pressed = (edit) => {
    floating.hide();
    view.focus();
    commandOf(edit)(view.state, view.dispatch);
  };
  for (const block of selectedBlocks(view.state)) {
    floating.element.replaceChildren(...more(view), ...partsOf(block, pressed));
    break;
  }
};

/** Makes the menu of the selected blocks, with more lines before its own. */
export const createBlockMenu = (view: EditorView, more: MoreLines): BlockMenu => {
  const floating = createFloating({ editor: view.dom, attributes: { role: "dialog", "aria-label": "Block", class: "floating lines" }, leave: () => { view.focus(); } });
  const stop = onOutside([floating.element], () => { floating.hide(); });
  return {
    open: (beside) => {
      fill(view, { floating, more });
      floating.show(beside);
      for (const button of floating.element.querySelectorAll("button")) {
        button.focus();
        break;
      }
    },
    remove: () => {
      stop();
      floating.remove();
    },
  };
};
