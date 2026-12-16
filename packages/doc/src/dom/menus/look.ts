import { LOOK, yjsOf } from "@agentpages/prose";
import { DOC_FONTS, DOC_WIDTHS } from "@agentpages/protocol";
import type * as Y from "yjs";
import { createFloating, type Floating, onOutside } from "./floating.js";
import { iconButton, make, press } from "./make.js";

type LookMap = Y.Map<string>;

const ROWS: { name: string; label: string; values: readonly string[]; usual: (look: LookMap) => string }[] = [
  { name: "font", label: "Text", values: DOC_FONTS, usual: () => "sans" },
  { name: "headingFont", label: "Headings", values: DOC_FONTS, usual: (look) => look.get("font") ?? "sans" },
  { name: "width", label: "Page", values: DOC_WIDTHS, usual: () => "normal" },
];

const NAMES: Record<string, string> = { sans: "Sans", serif: "Serif", rounded: "Round", mono: "Mono", normal: "Normal", wide: "Wide" };

/** A group of the menu of a document that readers have too. */
export interface MenuGroup {
  element: HTMLElement;
  /** Shows what a person may do, who may write or only read. */
  show: (editable: boolean) => void;
  close: () => void;
}

/** How a document looks, and the menu that changes it. */
export interface Look {
  /** Shows how a document looks from now on. */
  show: (body: Y.Text, editable: boolean) => void;
  close: () => void;
}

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
      const shown = look.get(name) ?? usual(look);
      for (const { value, button } of buttons) press(button, value === shown);
    },
  };
};

/** Puts how a document looks on the element around its editor, where the styles find it. */
const drawn = (editor: HTMLElement, look: LookMap): void => {
  for (const { name } of ROWS) {
    const value = look.get(name);
    const attribute = `data-${name}`;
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
      else floating.show(button.getBoundingClientRect());
    },
  });
  button.className = "look-button";
  button.removeAttribute("tabindex");
  button.hidden = true;
  editor.after(button);
  return button;
};

/** Makes what shows how a document looks: the fonts of its editor, the width of its page, and a menu of both with another group after them. */
export const createLook = (editor: HTMLElement, group?: MenuGroup): Look => {
  const shown: { look: LookMap | undefined; stop: () => void } = { look: undefined, stop: () => {} };
  const floating = createFloating({ editor, attributes: { role: "dialog", "aria-label": "Page style", class: "floating look" }, leave: () => { button.focus(); } });
  const rows = ROWS.map((row) => rowOf(row, (name, value) => { shown.look?.set(name, value); }));
  const button = lookButton(editor, floating);
  floating.element.append(...rows.map(({ element }) => element), ...(group === undefined ? [] : [group.element]));
  const stop = onOutside([floating.element, button], () => { floating.hide(); });
  const draw = (look: LookMap): void => {
    drawn(editor, look);
    for (const row of rows) row.update(look);
  };
  const allow = (editable: boolean): void => {
    button.hidden = !editable && group === undefined;
    for (const { element } of rows) element.hidden = !editable;
    group?.show(editable);
  };
  return {
    show: (body, editable) => {
      const look = yjsOf(body).getMap<string>(LOOK);
      allow(editable);
      if (look === shown.look) return;
      shown.stop();
      const redraw = (): void => { draw(look); };
      look.observe(redraw);
      shown.look = look;
      shown.stop = () => { look.unobserve(redraw); };
      draw(look);
    },
    close: () => {
      shown.stop();
      stop();
      group?.close();
      floating.remove();
      button.remove();
    },
  };
};
