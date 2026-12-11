import { LOOK } from "@agentpages/prose";
import { DOC_FONTS, DOC_WIDTHS } from "@agentpages/protocol";
import type * as Y from "yjs";
import { createFloating, type Floating, onOutside } from "./floating.js";
import { iconButton, make, press } from "./make.js";

const ROWS: { name: string; label: string; values: readonly string[]; usual: string }[] = [
  { name: "font", label: "Text", values: DOC_FONTS, usual: "sans" },
  { name: "headingFont", label: "Headings", values: DOC_FONTS, usual: "" },
  { name: "width", label: "Page", values: DOC_WIDTHS, usual: "normal" },
];

const NAMES: Record<string, string> = { sans: "Sans", serif: "Serif", rounded: "Round", mono: "Mono", normal: "Normal", wide: "Wide" };

/** How a document looks, and the menu that changes it. */
export interface Look {
  /** Shows how a document looks from now on. */
  show: (body: Y.XmlFragment, editable: boolean) => void;
  close: () => void;
}

type LookMap = Y.Map<string>;

interface Row {
  name: string;
  element: HTMLElement;
  update: (look: LookMap) => void;
}

const rowOf = ({ name, label, values, usual }: (typeof ROWS)[number], set: (name: string, value: string) => void): Row => {
  const buttons = values.map((value) => {
    const button = iconButton({ label: NAMES[value] ?? value, act: () => { set(name, value); } });
    if (name !== "width") button.dataset.font = value;
    return { value, button };
  });
  return {
    name,
    element: make("div", { attributes: { role: "group", "aria-label": label }, children: [make("small", { children: [label] }), ...buttons.map(({ button }) => button)] }),
    update: (look) => {
      const shown = look.get(name) ?? (name === "headingFont" ? (look.get("font") ?? "sans") : usual);
      for (const { value, button } of buttons) press(button, value === shown);
    },
  };
};

/** Puts how a document looks on the element around its editor, where the styles find it. */
const drawn = (editor: HTMLElement, look: LookMap | undefined): void => {
  for (const { name } of ROWS) {
    const value = look?.get(name);
    const attribute = `data-${name.toLowerCase()}`;
    if (value === undefined) editor.parentElement?.removeAttribute(attribute);
    else editor.parentElement?.setAttribute(attribute, value);
  }
};

const lookButton = (editor: HTMLElement, floating: Floating): HTMLButtonElement => {
  const button = iconButton({
    label: "Page style",
    sign: "Aa",
    act: () => {
      if (floating.isShown()) floating.hide();
      else floating.show(button.getBoundingClientRect(), "below");
    },
  });
  button.className = "look-button";
  button.removeAttribute("tabindex");
  button.hidden = true;
  editor.after(button);
  return button;
};

/** Makes what shows how a document looks: the fonts of its editor, the width of its page, and a menu of both. */
export const createLook = (editor: HTMLElement, more: readonly HTMLElement[]): Look => {
  const shown: { look: LookMap | undefined } = { look: undefined };
  const floating = createFloating({ editor, attributes: { role: "dialog", "aria-label": "Page style", class: "floating look" }, leave: () => { button.focus(); } });
  const rows = ROWS.map((row) => rowOf(row, (name, value) => { shown.look?.set(name, value); }));
  const button = lookButton(editor, floating);
  floating.element.append(...rows.map(({ element }) => element), ...more);
  const stop = onOutside([floating.element, button], () => { floating.hide(); });
  const draw = (): void => {
    drawn(editor, shown.look);
    for (const row of rows) if (shown.look !== undefined) row.update(shown.look);
  };
  return {
    show: ({ doc }, editable) => {
      const look = doc?.getMap<string>(LOOK);
      button.hidden = !editable;
      if (look === shown.look) return;
      shown.look?.unobserve(draw);
      shown.look = look;
      look?.observe(draw);
      draw();
    },
    close: () => {
      shown.look?.unobserve(draw);
      stop();
      floating.remove();
      button.remove();
    },
  };
};
