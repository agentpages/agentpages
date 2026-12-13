import { TextSelection } from "prosemirror-state";
import type { Typist } from "./doc-company.ts";
import { linesOf, type Pair, pairOn } from "./doc-pair.ts";
import { inTurn } from "./store.ts";

/** What two people type, in which many letters are the same. */
export const SAID = ["one too ", "two one "] as const;

const TURNS = Array.from(SAID[0]).flatMap((_, at) => SAID.map((said, person) => ({ person, letter: said.charAt(at) })));

export const company = async (seed: number, markdown: string): Promise<Pair["doc"]> => (await pairOn([{ markdown }], { seed })).doc;

export const placeAt = ({ opened: { view } }: Typist, pos: number): void => {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
};

/** The text that a person sees. */
export const seenBy = (person: Typist): string => linesOf(person).join("\n");

/** Two people type their words letter by letter in turns, each from where their caret is. */
export const typedInTurns = async (doc: Pair["doc"], between: number): Promise<string[]> => {
  await inTurn(TURNS, async ({ person, letter }) => {
    const view = doc.people[person]?.opened.view;
    view?.dispatch(view.state.tr.insertText(letter));
    await doc.pass(between);
  });
  await doc.rest();
  return doc.people.map(seenBy);
};

/** Some words that hold what two people said whole, whoever is first. */
export const whole = (words: string): string[] => [SAID, SAID.toReversed()].map((said) => words.replace("|", said.join("")));
