import type { Cancel, Timers } from "@agentpages/protocol";
import { make } from "../menus/make.js";

/** How long a person has to take back what they did. */
const UNDO_MS = 10_000;

/** A line that says what was just done, with a button that takes it back for a while if it can be. */
export interface Toast {
  show: (words: string, undo?: { label: string; act: () => void }) => void;
  close: () => void;
}

const NOTHING: Cancel = () => {};

const undoButton = ({ label, act }: { label: string; act: () => void }, hide: () => void): HTMLButtonElement => {
  const button = make("button", { attributes: { type: "button" }, children: [label] });
  button.addEventListener("click", () => {
    hide();
    act();
  });
  return button;
};

export const createToast = (beside: Element, timers: Timers): Toast => {
  const element = make("div", { attributes: { class: "toast", "aria-live": "polite", hidden: "" } });
  beside.after(element);
  let stop = NOTHING;
  const hide = (): void => {
    stop();
    element.hidden = true;
  };
  return {
    show: (words, undo) => {
      const buttons = undo === undefined ? [] : [undoButton(undo, hide)];
      stop();
      element.replaceChildren(make("span", { children: [words] }), ...buttons);
      element.hidden = false;
      stop = timers.after(UNDO_MS, hide);
    },
    close: () => {
      hide();
      element.remove();
    },
  };
};
