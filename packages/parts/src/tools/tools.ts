import { make, makeSvg } from "../dom/make.js";

/** A button of a row of tools. */
export interface ToolButton<Name extends string> {
  name: Name;
  label: string;
  /** The keys that do the same, as they are said to a person and to what reads the screen. */
  keys?: string;
  /** What its picture is drawn with, in a box of 20. */
  icon: string;
}

/** Whether a person has the keys of a Mac. */
const isMac = (): boolean => navigator.userAgent.includes("Mac");

const SIGNS: Readonly<Record<string, string>> = { Meta: "⌘", Shift: "⇧", Alt: "⌥" };

/** Keys as a person reads them: `⌘⇧Z`, or `Ctrl+Shift+Z`. */
const shown = (keys: string): string => (isMac() ? keys.split("+").map((key) => SIGNS[key === "Mod" ? "Meta" : key] ?? key).join("") : keys.replace("Mod", "Ctrl"));

const buttonOf = <Name extends string>({ name, label, keys, icon }: ToolButton<Name>): HTMLButtonElement => {
  const picture = makeSvg("svg", { attributes: { viewBox: "0 0 20 20", "aria-hidden": "true" }, children: [makeSvg("path", { attributes: { d: icon } })] });
  const said = { "aria-label": label, "aria-keyshortcuts": keys?.replace("Mod", isMac() ? "Meta" : "Control") };
  return make("button", { attributes: { type: "button", class: name, title: keys === undefined ? label : `${label} (${shown(keys)})`, ...said }, children: [picture] });
};

/** A row of buttons that each do one thing. */
export class Tools<Name extends string> {
  readonly element: HTMLElement;
  readonly #buttons: Map<Name, HTMLButtonElement>;

  constructor(label: string, { tools, does }: { tools: readonly ToolButton<Name>[]; does: (name: Name) => void }) {
    this.#buttons = new Map(tools.map((tool) => [tool.name, buttonOf(tool)]));
    this.element = make("div", { attributes: { class: "tools", role: "group", "aria-label": label }, children: [...this.#buttons.values()] });
    for (const [name, button] of this.#buttons) {
      button.addEventListener("click", () => {
        does(name);
      });
    }
  }

  /** Lets a person press only what would do something. */
  allow(can: (name: Name) => boolean): void {
    for (const [name, button] of this.#buttons) button.disabled = !can(name);
  }

  /** Says whether what a button turns on is on. */
  press(name: Name, isOn: boolean): void {
    this.#buttons.get(name)?.setAttribute("aria-pressed", String(isOn));
  }
}
