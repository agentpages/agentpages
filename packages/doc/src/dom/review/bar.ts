import type { Author } from "@agentpages/prose";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { make, press } from "../menus/make.js";
import { countOf, decided } from "./decisions.js";
import { reviewing, reviewOf } from "./state.js";

type Identify = () => Promise<Author | undefined>;

const button = (label: string, act: () => void): HTMLButtonElement => {
  const made = make("button", { attributes: { type: "button" }, children: [label] });
  made.addEventListener("click", act);
  return made;
};

const plural = (count: number): string => `${String(count)} ${count === 1 ? "suggestion" : "suggestions"}`;

/** Turns suggesting on or off. The first time, it learns who the person is: one who is not signed in cannot suggest. */
const toggling = (view: EditorView, { toggle, identify }: { toggle: HTMLButtonElement; identify: Identify }) => async (): Promise<void> => {
  const { author: known, suggesting: isOn } = reviewOf(view.state);
  const author = known ?? (await identify());
  if (author === undefined) {
    toggle.disabled = true;
    toggle.title = "Sign in to suggest";
    return;
  }
  view.dispatch(reviewing(view.state.tr, { author, suggesting: isOn === undefined ? author : undefined }));
};

/** The button that turns suggesting on or off, for a host that can say who the person is. */
const toggleOf = (view: EditorView, identify: Identify): HTMLButtonElement => {
  const toggle = button("Suggesting", () => { void toggling(view, { toggle, identify })(); });
  toggle.title = "Your edits become suggestions that others accept or reject";
  return toggle;
};

/** The bar above the document: whether the person suggests, and what is suggested, to accept or reject at once. */
const barOf = (view: EditorView, identify: Identify | undefined): { element: HTMLElement; update: () => void } => {
  const all = (accept: boolean) => (): void => { view.dispatch(decided(view.state, { suggestion: "all", accept })); };
  const toggles = identify === undefined ? [] : [toggleOf(view, identify)];
  const count = make("span", { attributes: { "aria-live": "polite" } });
  const decisions = make("span", { children: [count, button("Accept all", all(true)), button("Reject all", all(false))] });
  const element = make("div", { attributes: { class: "review", role: "toolbar", "aria-label": "Review" }, children: [...toggles, decisions] });
  return {
    element,
    update: () => {
      const isSuggesting = reviewOf(view.state).suggesting !== undefined;
      const suggestions = countOf(view.state.doc);
      for (const toggle of toggles) {
        press(toggle, isSuggesting);
        toggle.hidden = !view.editable;
      }
      count.textContent = plural(suggestions);
      decisions.hidden = suggestions === 0 || !view.editable;
      element.hidden = toggles.every(({ hidden }) => hidden === true) && decisions.hidden;
      view.dom.classList.toggle("suggesting", isSuggesting);
    },
  };
};

export const reviewBar = (identify: Identify | undefined): Plugin =>
  new Plugin({
    view: (view) => {
      const bar = barOf(view, identify);
      view.dom.before(bar.element);
      bar.update();
      return { update: bar.update, destroy: () => { bar.element.remove(); } };
    },
  });
