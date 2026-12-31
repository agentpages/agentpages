import { fromBase64, TOOL_SCHEMAS, WORDS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import type * as Y from "yjs";
import { docFrom } from "../support/prose-live.ts";
import { copySaying, rewordedOf } from "../support/slides.ts";
import { BOXES, click, editDeck, editTogether, elementIn, toolIn, wordsIn } from "../support/slides-edit.ts";
import { press, sectionIn, type ViewedDeck } from "../support/slides-view.ts";
import { call, PAGE, resultOf } from "../support/store.ts";

const idsIn = (deck: ViewedDeck): string[] => [...sectionIn(deck).querySelectorAll<HTMLElement>("[data-element]")].map(({ dataset }) => dataset.element ?? "");

const duplicate = (deck: ViewedDeck, words: string): void => {
  click(deck, { on: elementIn(deck, words) });
  toolIn(deck, "Duplicate").click();
};

const idOfWords = (deck: ViewedDeck, words: string): string => elementIn(deck, words).querySelector<HTMLElement>("[data-element]")?.dataset.element ?? "";

/** A copy of the words of an element, as the Store has them. */
const wordsInStore = async ({ target }: ViewedDeck, id: string): Promise<Y.Doc> => {
  const { state = "" } = resultOf(TOOL_SCHEMAS.state_get.result, await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: WORDS, id }]));
  return docFrom(fromBase64(state));
};

test("[DECK-100] two people who add to one slide at once both keep the words of what they added", async () => {
  const { ann, ben, meet } = await editTogether(BOXES);
  duplicate(ann, "A");
  duplicate(ben, "B");
  await meet();

  expect([ann, ben].map((deck) => wordsIn(sectionIn(deck)))).toStrictEqual([["A", "A", "B", "B"], ["A", "A", "B", "B"]]);
});

test("[DECK-100] what an agent writes in one element stays when a person adds another at once", async () => {
  const deck = await editDeck(BOXES);
  const rewrites = deck.commit(rewordedOf(idOfWords(deck, "A"), { yjs: copySaying("A"), now: { words: [{ text: "agent" }] } }));
  duplicate(deck, "B");
  await rewrites;
  await deck.pass();

  expect(wordsIn(sectionIn(deck))).toStrictEqual(["agent", "B", "B"]);
});

test("[DECK-101] an undo of a delete brings an element back with what was written in it since", async () => {
  const deck = await editDeck(BOXES);
  const id = idOfWords(deck, "A");
  click(deck, { on: elementIn(deck, "A") });
  toolIn(deck, "Delete").click();
  await deck.commit(rewordedOf(id, { yjs: copySaying("A"), now: { words: [{ text: "later" }] } }));
  await deck.pass();
  const left = wordsIn(sectionIn(deck));
  toolIn(deck, "Undo").click();

  expect([left, wordsIn(sectionIn(deck))]).toStrictEqual([["B"], ["later", "B"]]);
});

test("[DECK-99] the copy of a slide has elements of its own", async () => {
  const deck = await editDeck(BOXES);
  const was = idsIn(deck);
  toolIn(deck, "Duplicate the slide").click();
  await deck.pass();
  press("ArrowRight");
  const now = idsIn(deck);

  expect(now).toHaveLength(was.length);
  expect(now.filter((id) => was.includes(id))).toStrictEqual([]);
  const copied = idOfWords(deck, "A");
  await deck.commit(rewordedOf(copied, { yjs: await wordsInStore(deck, copied), now: { words: [{ text: "copy" }] } }));
  await deck.pass();
  const copy = wordsIn(sectionIn(deck));
  press("ArrowLeft");
  expect([copy, wordsIn(sectionIn(deck))]).toStrictEqual([["copy", "B"], ["A", "B"]]);
});

test("[DECK-99] what is added to a slide has no id that something on another slide has", async () => {
  const first = await editDeck(BOXES);
  const was = idsIn(first);
  duplicate(first, "A");
  const given = String(idsIn(first).find((id) => !was.includes(id)));
  const deck = await editDeck(`${BOXES}<section><p id="${given}">other</p></section>`);
  const before = idsIn(deck);
  duplicate(deck, "A");
  const added = idsIn(deck).filter((id) => !before.includes(id));

  expect(added).toHaveLength(2);
  expect(added).not.toContain(given);
});
