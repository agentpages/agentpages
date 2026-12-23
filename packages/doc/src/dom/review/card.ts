import { AGENT } from "@agentpages/protocol";
import { NodeSelection, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createFloating, type Floating } from "../menus/floating.js";
import { make } from "../menus/make.js";
import { decided, type Suggestion, suggestionAt } from "./decisions.js";
import { reviewOf } from "./state.js";

/** What a suggestion proposes for the block of the caret, which the page does not show. */
const saidOf = (value: unknown): string => {
  if (value === null) return "none";
  return typeof value === "string" ? `“${value}”` : JSON.stringify(value);
};

const proposedBy = ({ kind, to }: Suggestion): string => {
  if (kind === "move") return " to move this";
  if (kind !== "set") return "";
  return "kind" in to ? " another kind of block" : ` ${Object.entries(to).map(([name, value]) => `${name} ${saidOf(value)}`).join(", ")}`;
};

const authorOf = ({ by, name }: Suggestion, me: string | undefined): string => {
  if (by === me) return "You";
  return by === AGENT.id ? "Agent" : name;
};

const isTouch = (): boolean => matchMedia("(pointer: coarse)").matches;

/** The suggestion to show a card of: at the caret of a person who can change the document and is in it or in the card. */
const shownAt = (view: EditorView, floating: Floating): Suggestion | undefined => {
  const isHere = view.hasFocus() || floating.element.contains(document.activeElement);
  return isHere && view.editable && (view.state.selection.empty || view.state.selection instanceof NodeSelection) ? suggestionAt(view.state) : undefined;
};

/** The card of the suggestion at the caret: who made it, and buttons to accept it or reject it, or to withdraw one's own. */
const cardOf = (view: EditorView, floating: Floating): (() => void) => {
  const who = make("span", {});
  const decide = (accept: boolean) => (): void => {
    const shown = suggestionAt(view.state);
    if (shown !== undefined) view.dispatch(decided(view.state, { suggestion: shown.s, accept }));
    view.focus();
  };
  const [accept, reject] = [make("button", { children: ["Accept"] }), make("button", { children: ["Reject"] })];
  accept.addEventListener("click", decide(true));
  reject.addEventListener("click", decide(false));
  floating.element.append(who, accept, reject);
  return () => {
    const shown = shownAt(view, floating);
    if (shown === undefined) {
      floating.hide();
      return;
    }
    const me = reviewOf(view.state).author?.id;
    who.textContent = `${authorOf(shown, me)} suggested${proposedBy(shown)}`;
    reject.textContent = shown.by === me ? "Withdraw" : "Reject";
    const caret = view.coordsAtPos(view.state.selection.head);
    floating.show(caret, isTouch() ? undefined : "above");
  };
};

/** A card beside the caret when it is in a suggestion. Alt-F10 goes into it, as into the bubble. */
export const suggestionCard = (): Plugin =>
  new Plugin({
    view: (view) => {
      const floating = createFloating({ editor: view.dom, attributes: { role: "dialog", "aria-label": "Suggestion", class: "floating card" }, leave: () => { view.focus(); } });
      const update = cardOf(view, floating);
      return { update, destroy: () => { floating.remove(); } };
    },
  });
