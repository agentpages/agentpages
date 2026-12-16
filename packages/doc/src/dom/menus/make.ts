import { ICONS, type IconName } from "./icons.js";

interface Parts {
  attributes?: Record<string, string>;
  children?: readonly (Node | string)[];
}

export const make = <T extends keyof HTMLElementTagNameMap>(tag: T, { attributes = {}, children = [] }: Parts = {}): HTMLElementTagNameMap[T] => {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
};

const SVG = "http://www.w3.org/2000/svg";

const iconOf = (name: IconName): SVGElement => {
  const icon = document.createElementNS(SVG, "svg");
  icon.classList.add("icon");
  icon.setAttribute("viewBox", "0 0 20 20");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", ICONS[name]);
  icon.append(path);
  return icon;
};

/** Something to press. */
export interface Choice {
  /** What it does, in words. They are shown unless there is something else to show. */
  label: string;
  /** The keys that do it too. */
  keys?: string;
  icon?: IconName;
  /** What is shown in place of an icon. */
  sign?: string;
  act: () => unknown;
}

const isMac = (): boolean => /Mac|iP/u.test(navigator.userAgent);

/** Keys as a keyboard has them. */
const keysOf = (keys: string): string => {
  const names: [string, string][] = isMac() ? [["Mod", "⌘"], ["Shift", "⇧"], ["Alt", "⌥"], ["-", ""]] : [["Mod", "Ctrl"], ["-", "+"]];
  return names.reduce((all, [name, sign]) => all.replaceAll(name, sign), keys);
};

const pressable = (choice: Choice, children: readonly (Node | string)[]): HTMLButtonElement => {
  const button = make("button", { attributes: { type: "button", tabindex: "-1" }, children });
  button.addEventListener("click", () => {
    choice.act();
  });
  return button;
};

/** A button that shows an icon. */
export const iconButton = (choice: Choice): HTMLButtonElement => {
  const { label, keys, icon, sign } = choice;
  const button = pressable(choice, [icon === undefined ? make("span", { attributes: { "aria-hidden": "true" }, children: [sign ?? label] }) : iconOf(icon)]);
  button.setAttribute("aria-label", label);
  button.title = keys === undefined ? label : `${label} (${keysOf(keys)})`;
  return button;
};

/** A button on a line of its own, with an icon and words. */
export const lineButton = (choice: Choice): HTMLButtonElement => {
  const { label, keys, icon, sign } = choice;
  const start = icon === undefined ? make("span", { attributes: { class: "sign", "aria-hidden": "true" }, children: [sign ?? label] }) : iconOf(icon);
  const end = keys === undefined ? [] : [make("kbd", { attributes: { "aria-hidden": "true" }, children: [keysOf(keys)] })];
  const button = pressable(choice, [start, make("span", { children: [label] }), ...end]);
  button.setAttribute("aria-label", label);
  return button;
};

/** Says whether a button is on. */
export const press = (button: Element, isOn: boolean): void => {
  button.setAttribute("aria-pressed", String(isOn));
};
