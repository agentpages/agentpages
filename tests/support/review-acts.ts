import { type CommentsCompose } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import type { Typist } from "./doc-company.ts";
import { press, type Sources } from "./doc-editor.ts";
import { type Deed, type Ledger, ledgerOf, saidIn } from "./ledger.ts";
import { type Act, wholeLetter } from "./play-people.ts";
import { below, lettersIn, note } from "./play.ts";

/** What some people and an agent review a document with, and what should come of it. */
export interface Desk {
  ledger: Ledger;
  /** What people chose to comment on, whose threads are still to begin. */
  chosen: CommentsCompose[];
  threads: Set<string>;
  sources: Sources;
}

export const deskOf = (): Desk => {
  const chosen: CommentsCompose[] = [];
  return {
    ledger: ledgerOf(),
    chosen,
    threads: new Set(),
    sources: {
      threads: {
        watch: (listener) => {
          listener({ open: [] });
          return () => {};
        },
        compose: (words) => { chosen.push(words); },
        select: () => {},
      },
    },
  };
};

/** What may happen to the spans of what is there. */
export type May = Omit<Deed, "by" | "before" | "after">;

/** Whether some act presses the keys of undo or redo. */
const isGoingBack = ({ opened: { element } }: Typist, act: () => void): boolean => {
  let isBack = false;
  const heard = ({ key, ctrlKey }: KeyboardEvent): void => { isBack ||= ctrlKey && (key === "z" || key === "y"); };
  element.addEventListener("keydown", heard, { capture: true });
  act();
  element.removeEventListener("keydown", heard, { capture: true });
  return isBack;
};

/** Writes down what a person does in their copy, and what they took away. */
const watched =
  ({ ledger }: Desk, [act, may]: [Act, May]): Act =>
  (play, person) => {
    const { view } = person.opened;
    const isSuggesting = view.dom.classList.contains("suggesting");
    const [before, letters] = [saidIn(view.state.doc), lettersIn(person)];
    const isBack = isGoingBack(person, () => { act(play, person); });
    ledger.record({ by: `person ${String(play.doc.people.indexOf(person))}`, before, after: saidIn(view.state.doc), ...may, back: isBack, ...(isSuggesting ? { suggestions: true } : {}) });
    note(play, [letters, lettersIn(person)]);
  };

/** Selects some words of one block, or puts the caret in it. */
const chooseWords: Act = ({ random }, { opened: { view } }) => {
  const { doc } = view.state;
  const places: [number, number][] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock && node.content.size > 0) places.push([pos + 1, pos + 1 + node.content.size]);
  });
  const [start, end] = places[below(random, places.length)] ?? [0, 0];
  const from = wholeLetter(doc, start + below(random, end - start));
  const to = wholeLetter(doc, Math.min(end, from + below(random, 6)));
  if (end > 0) view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, from, to)));
};

/** Comments on the words they choose, or on the cell they are in. */
const comment: Act = (play, person) => {
  chooseWords(play, person);
  press(person.opened, "Ctrl-Alt-m");
};

const barButton = ({ opened: { element } }: Typist, name: string): HTMLButtonElement | undefined => [...element.querySelectorAll<HTMLButtonElement>(".review button, .card button")].find((button) => button.textContent === name && button.closest("[hidden]") === null);

const clicking =
  (...names: string[]): Act =>
  ({ random }, person) => barButton(person, names[below(random, names.length)] ?? "")?.click();

/** Decides on the suggestion at the caret, from its card. */
const decideOne: Act = (play, person) => {
  chooseWords(play, person);
  const { view } = person.opened;
  view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.selection.$head)));
  clicking("Accept", "Reject", "Withdraw")(play, person);
};

/** What people do while they review: every act they have, and commenting, suggesting and deciding. */
export const reviewingPeople = (desk: Desk, acts: readonly Act[]): Act[] => {
  const decisions = [decideOne, decideOne, decideOne, decideOne, clicking("Accept all", "Reject all")];
  const reviews = [comment, clicking("Suggesting")].flatMap((act) => Array.from({ length: 6 }, () => act));
  return [...[...acts, ...reviews].map((act) => watched(desk, [act, {}])), ...decisions.map((act) => watched(desk, [act, { suggestions: true }]))];
};
