import type { Draft, DraftTarget, Shell } from "../../types.js";
import type { Part } from "../part.js";
import { type Make, makeButton } from "../make.js";
import { createLive } from "../live.js";

export interface Drafting {
  shell: Shell;
  target: DraftTarget;
  /** What the viewer writes, which also says what it is for. */
  label: string;
  /** What the button that sends it says. */
  action: string;
}

export interface DraftPart extends Part<Draft> {
  /** Puts the viewer in the box. */
  focus: () => void;
}

/** The box a viewer writes in, which sends what they wrote, or sends it to the agent as well. */
export const createDraft = (make: Make, { shell, target, label, action }: Drafting): DraftPart => {
  const text = make("textarea", { attributes: { "aria-label": label, placeholder: label, rows: "1" } });
  text.required = true;
  const problem = createLive(make, "alert");
  const button = make("button", { children: [action] });
  const ask = makeButton(make, ["Ask the agent", () => { if (text.reportValidity()) shell.send(target, true); }]);
  ask.title = "Sends this, and asks the agent to act on it";
  const form = make("form", { children: [text, problem.element, button, ask] });
  text.addEventListener("input", () => {
    shell.write(target, text.value);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    shell.send(target);
  });
  return {
    element: form,
    show: (draft) => {
      text.value = draft.text;
      text.readOnly = draft.sending;
      form.setAttribute("aria-busy", String(draft.sending));
      problem.show(draft.problem);
    },
    focus: () => {
      text.focus();
    },
  };
};
