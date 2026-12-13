import { isKind } from "@agentpages/prose";
import type { EditorView } from "prosemirror-view";
import { align, duplicate, move, removeBlocks, startAt } from "../keys/arrange.js";
import { commandOf, type Edit } from "../keys/edits.js";
import { attrsOf, type Placed, selectedBlocks } from "../schema/blocks.js";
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

const isHeading = (_button: HTMLElement, at: number): boolean => KIND_CHOICES[at]?.label.startsWith("Heading") === true;

const kindsOf = (block: Placed, pressed: Pressed): HTMLElement[] => {
  const buttons = KIND_CHOICES.map((choice) => {
    const { edit, ...rest } = choice;
    const makeButton = choice.label.startsWith("Heading") ? iconButton : lineButton;
    const button = makeButton({ ...rest, act: () => { pressed(edit); } });
    press(button, isOfKind(block, choice));
    return button;
  });
  const headings = make("div", { attributes: { class: "tools headings" }, children: buttons.filter(isHeading) });
  const [text, ...others] = buttons.filter((button, at) => !isHeading(button, at));
  return [...(text === undefined ? [] : [text]), headings, ...others];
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

const fill = (view: EditorView, floating: Floating): void => {
  const [block] = selectedBlocks(view.state);
  if (block === undefined) return;
  const pressed: Pressed = (edit) => {
    floating.hide();
    view.focus();
    commandOf(edit)(view.state, view.dispatch);
  };
  floating.element.replaceChildren(...partsOf(block, pressed));
};

/** Makes the menu of the selected blocks. */
export const createBlockMenu = (view: EditorView): BlockMenu => {
  const floating = createFloating({ editor: view.dom, attributes: { role: "dialog", "aria-label": "Block", class: "floating lines" }, leave: () => { view.focus(); } });
  const stop = onOutside([floating.element], () => { floating.hide(); });
  return {
    open: (beside) => {
      fill(view, floating);
      floating.show(beside, "below");
      floating.element.querySelector("button")?.focus();
    },
    remove: () => {
      stop();
      floating.remove();
    },
  };
};
