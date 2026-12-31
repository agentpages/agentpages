import { expect, test } from "vitest";
import { inside } from "../support/opened-view.ts";
import { BOXES, click, drag, editDeck, editTogether, elementIn, handleIn, letGo, placeOf, point, pull, saidIn, savedBy, shownOver, toolIn, wordsIn } from "../support/slides-edit.ts";
import { inTurn } from "../support/store.ts";
import { placeIn, press, sectionIn, type ViewedDeck } from "../support/slides-view.ts";
import { drawFrame } from "../support/worked-in.ts";

const BOX = "position:absolute;width:300px;height:200px";

const COMMIT = "agentpages/state/commit";

/** Drags an element by so much. */
const move = (deck: ViewedDeck, { what = "A", x = 0, y = 0 }: { what?: string; x?: number; y?: number }): void => {
  drag(deck, { on: elementIn(deck, what), path: [{ x: 300, y: 300 }, { x: 300 + x, y: 300 + y }], altKey: true });
};

const statusOf = (deck: ViewedDeck): string => inside(deck.element, ".status").textContent;

/** Two who do something one after the other, each with what came before. */
const inOrder = async (meet: () => Promise<void>, acts: (() => void)[]): Promise<void> => {
  await inTurn(acts, (act) => {
    act();
    return meet();
  });
};

const use = (deck: ViewedDeck, ...tools: ("Undo" | "Redo")[]): void => {
  for (const name of tools) toolIn(deck, name).click();
};

const canDo = (deck: ViewedDeck): boolean[] => [toolIn(deck, "Undo"), toolIn(deck, "Redo")].map(({ disabled }) => !disabled);

test("[DECK-63] steps are taken back one by one and done again, until something else is done", async () => {
  const deck = await editDeck(BOXES);
  const seen = [canDo(deck)];
  move(deck, { x: 100 });
  move(deck, { x: 100 });
  click(deck, { on: elementIn(deck, "B") });
  press("z", { metaKey: true });
  const once = [placeOf(deck, "A"), saidIn(deck), shownOver(deck, "outline")];
  press("z", { ctrlKey: true });
  seen.push(canDo(deck));
  press("z", { ctrlKey: true });
  const twice = placeOf(deck, "A");
  press("Z", { metaKey: true, shiftKey: true });
  seen.push(canDo(deck));
  press("y", { ctrlKey: true });
  const again = [placeOf(deck, "A"), saidIn(deck)];
  use(deck, "Undo");
  move(deck, { what: "B", y: 100 });
  seen.push(canDo(deck));
  await deck.pass();

  expect(once).toStrictEqual(["300 200 300 200", "Undone", ["150 100 150 100 0"]]);
  expect([twice, again]).toStrictEqual(["200 200 300 200", ["400 200 300 200", "Done again"]]);
  expect(seen).toStrictEqual([[false, false], [false, true], [true, true], [true, false]]);
  expect(savedBy(deck)).toBe(8);
});

test("[DECK-63] dragging back to the starting point keeps redo and makes no commit", async () => {
  const deck = await editDeck(BOXES);
  move(deck, { x: 100 });
  use(deck, "Undo");
  await deck.pass();
  const before = savedBy(deck);
  const start = { x: 300, y: 300 };
  drag(deck, { on: elementIn(deck, "A"), path: [start, { x: 400, y: 300 }, start], altKey: true });
  await deck.pass();

  expect(savedBy(deck)).toBe(before);
  expect(canDo(deck)).toStrictEqual([false, true]);
  use(deck, "Redo");
  expect(placeOf(deck, "A")).toBe("300 200 300 200");
});

test("[DECK-63] an undo goes over the slides in the order of the steps, and to where each was", async () => {
  const deck = await editDeck(`${BOXES}<section><div style="${BOX};left:200px;top:200px"><p>C</p></div></section>`);
  move(deck, { x: 100 });
  press("Escape");
  press("ArrowRight");
  move(deck, { what: "C", x: 50 });
  toolIn(deck, "Add a slide").click();
  const added = placeIn(deck);
  use(deck, "Undo");
  const without = [placeIn(deck), placeOf(deck, "C")];
  use(deck, "Undo");
  const still = [placeIn(deck), placeOf(deck, "C")];
  use(deck, "Undo");
  const first = [placeIn(deck), placeOf(deck, "A"), canDo(deck)];
  use(deck, "Redo", "Redo");
  const again = [placeIn(deck), placeOf(deck, "C")];
  use(deck, "Redo");

  expect([added, without, still]).toStrictEqual(["3 / 3 browse", ["2 / 2 browse", "250 200 300 200"], ["2 / 2 browse", "200 200 300 200"]]);
  expect(first).toStrictEqual(["1 / 2 browse", "200 200 300 200", [false, true]]);
  expect([again, placeIn(deck), canDo(deck)]).toStrictEqual([["2 / 2 browse", "250 200 300 200"], "2 / 3 browse", [true, false]]);
});

test("[DECK-63] what was undone on one slide cannot be done again after a step on another", async () => {
  const deck = await editDeck(`${BOXES}<section><div style="${BOX};left:200px;top:200px"><p>C</p></div></section>`);
  move(deck, { x: 100 });
  use(deck, "Undo");
  press("Escape");
  press("ArrowRight");
  move(deck, { what: "C", x: 50 });
  const after = canDo(deck);
  use(deck, "Undo");
  const before = canDo(deck);
  use(deck, "Redo");

  expect([after, before, placeOf(deck, "C"), canDo(deck)]).toStrictEqual([[true, false], [false, true], "250 200 300 200", [true, false]]);
});

test("[DECK-63] a copy of a slide goes with one undo, and comes back with its words", async () => {
  const deck = await editDeck(BOXES);
  toolIn(deck, "Duplicate the slide").click();
  use(deck, "Undo");
  const before = placeIn(deck);
  use(deck, "Redo");
  press("ArrowRight");

  expect([before, placeIn(deck), wordsIn(sectionIn(deck))]).toStrictEqual(["1 / 1 browse", "2 / 2 browse", ["A", "B"]]);
});

test("[DECK-63] an undo leaves what another wrote since: one who wrote over it undoes to that, and no further", async () => {
  const { ann, ben, meet } = await editTogether(BOXES);
  await inOrder(meet, [() => { move(ann, { x: 100 }); }, () => { move(ben, { x: 300 }); }]);
  move(ann, { x: 50 });
  await meet();
  const all = placeOf(ben, "A");
  use(ann, "Undo");
  const once = placeOf(ann, "A");
  const left = canDo(ann);
  use(ann, "Undo");
  await meet();

  expect([all, once, left]).toStrictEqual(["650 200 300 200", "600 200 300 200", [false, true]]);
  expect([placeOf(ann, "A"), placeOf(ben, "A")]).toStrictEqual(["600 200 300 200", "600 200 300 200"]);
});

test("[DECK-63] what another wrote since stays in an undo of the rest of the step", async () => {
  const { ann, ben, meet } = await editTogether(BOXES);
  move(ann, { x: 100, y: 100 });
  await meet();
  click(ben, { on: elementIn(ben, "A") });
  drag(ben, { on: handleIn(ben, "w"), path: [{ x: 300, y: 400 }, { x: 250, y: 400 }], altKey: true });
  await meet();
  use(ann, "Undo");
  await meet();

  expect([placeOf(ann, "A"), placeOf(ben, "A")]).toStrictEqual(["250 200 350 200", "250 200 350 200"]);
});

test("[DECK-63] a step of which nothing is left is passed over, and can no longer be undone", async () => {
  const { ann, ben, meet } = await editTogether(BOXES);
  move(ann, { what: "B", x: 100 });
  await inOrder(meet, [() => { move(ann, { x: 100 }); }, () => { move(ben, { x: 300 }); }]);
  use(ann, "Undo");

  expect([placeOf(ann, "A"), placeOf(ann, "B"), canDo(ann)]).toStrictEqual(["600 200 300 200", "800 240 300 200", [false, true]]);
});

test.each(["ann", "ben"] as const)("[DECK-63] of two who move one element at once %s undoes, and it is where it was or where the other put it, and never nowhere", async (who) => {
  const { [who]: undoes, ann, ben, meet } = await editTogether(BOXES);
  move(ann, { x: 100 });
  move(ben, { x: 300 });
  await meet();
  const met = [placeOf(ann, "A"), placeOf(ben, "A")];
  use(undoes, "Undo");
  await meet();
  const after = [placeOf(ann, "A"), placeOf(ben, "A")];

  expect(["300 200 300 200", "500 200 300 200"]).toContain(met[0]);
  expect(met[1]).toBe(met[0]);
  expect(["200 200 300 200", "300 200 300 200", "500 200 300 200"]).toContain(after[0]);
  expect(after[1]).toBe(after[0]);
});

test.each(["ann", "ben"] as const)("[DECK-63] of two who order elements at once %s undoes, and no element is gone", async (who) => {
  const { [who]: undoes, ann, ben, meet } = await editTogether(BOXES);
  for (const deck of [ann, ben]) {
    click(deck, { on: elementIn(deck, "A") });
    toolIn(deck, "Bring forward").click();
  }
  await meet();
  use(undoes, "Undo");
  await meet();

  expect(wordsIn(sectionIn(ann)).toSorted((one, other) => one.localeCompare(other))).toStrictEqual(["A", "B"]);
  expect(wordsIn(sectionIn(ben))).toStrictEqual(wordsIn(sectionIn(ann)));
});

test("[DECK-68] what others write shows during a drag, and the drag goes on from there", async () => {
  const { ann, ben, meet } = await editTogether(BOXES);
  pull(ann, { on: elementIn(ann, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 300 }], altKey: true });
  move(ben, { what: "B", y: 100 });
  click(ben, { on: elementIn(ben, "A") });
  drag(ben, { on: handleIn(ben, "e"), path: [{ x: 500, y: 300 }, { x: 600, y: 300 }], altKey: true });
  await meet();
  const held = [placeOf(ann, "A"), placeOf(ann, "B"), shownOver(ann, "outline"), savedBy(ann)];
  point("pointermove", { on: inside(ann.element, ".box"), at: { x: 500, y: 300 }, altKey: true });
  drawFrame();
  letGo(ann);
  await meet();

  expect(held).toStrictEqual(["300 200 400 200", "800 340 300 200", ["150 100 200 100 0"], 0]);
  expect([placeOf(ann, "A"), placeOf(ben, "A"), savedBy(ann)]).toStrictEqual(["400 200 400 200", "400 200 400 200", 1]);
});

test("[DECK-68] a drag ends when someone deletes what it holds, and goes on with what is left", async () => {
  const { ann, ben, meet } = await editTogether(BOXES);
  click(ann, { on: elementIn(ann, "B") });
  click(ann, { on: elementIn(ann, "A"), shiftKey: true });
  pull(ann, { on: elementIn(ann, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 300 }], altKey: true });
  click(ben, { on: elementIn(ben, "B") });
  toolIn(ben, "Delete").click();
  await meet();
  const left = [wordsIn(sectionIn(ann)), placeOf(ann, "A"), shownOver(ann, "outline")];
  click(ben, { on: elementIn(ben, "A") });
  toolIn(ben, "Delete").click();
  await meet();
  letGo(ann);
  await meet();

  expect(left).toStrictEqual([["A"], "300 200 300 200", ["150 100 150 100 0"]]);
  expect([saidIn(ann), savedBy(ann), wordsIn(sectionIn(ann)), wordsIn(sectionIn(ben))]).toStrictEqual(["Someone deleted what you had hold of", 0, [], []]);
});

const FINAL = ["Unauthenticated", "Forbidden", "NotFound"] as const;

test.each(FINAL)("[DECK-69] when the Store answers %s the change is gone, and nothing more can be changed", async (denial) => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  deck.denied.set(COMMIT, denial);
  move(deck, { x: 100 });
  await deck.pass();
  const taken = point("pointerdown", { on: elementIn(deck, "A"), at: { x: 300, y: 300 } });

  expect([placeOf(deck, "A"), statusOf(deck), taken]).toStrictEqual(["200 200 300 200", "Read only. Your last changes are not saved.", true]);
  expect([shownOver(deck, "outline"), inside(deck.element, ".bar .tools").hidden, inside(deck.element, ".box").getAttribute("role")]).toStrictEqual([[], true, "group"]);
});

test("[DECK-69] a change that the Store refuses is gone, and said so until the next one, and none before it is undone", async () => {
  const deck = await editDeck(BOXES);
  move(deck, { x: 100 });
  await deck.pass();
  deck.denied.set(COMMIT, "LimitExceeded");
  move(deck, { x: 100 });
  const shown = placeOf(deck, "A");
  await deck.pass();
  const after = [placeOf(deck, "A"), statusOf(deck), canDo(deck)];
  deck.denied.clear();
  move(deck, { y: 100 });
  await deck.pass();

  expect([shown, after]).toStrictEqual(["400 200 300 200", ["300 200 300 200", "Your last change could not be saved.", [false, false]]]);
  expect([placeOf(deck, "A"), statusOf(deck), canDo(deck)]).toStrictEqual(["300 300 300 200", "", [true, false]]);
});

test("[DECK-69] a change that waits for the Store is kept, said when it takes long, and saved once", async () => {
  const deck = await editDeck(BOXES, { leaves: [COMMIT] });
  move(deck, { x: 100 });
  await deck.pass(1999);
  const told = [statusOf(deck)];
  await deck.pass(1);
  told.push(statusOf(deck));
  deck.answer();
  await deck.pass();

  expect([...told, statusOf(deck), placeOf(deck, "A")]).toStrictEqual(["", "Saving…", "", "300 200 300 200"]);
});

test("[REL-21] a person whose change gets no answer is told that they are offline, until it is saved", async () => {
  const deck = await editDeck(BOXES);
  deck.denied.set(COMMIT, "Unavailable");
  move(deck, { x: 100 });
  await deck.pass();
  const offline = statusOf(deck);
  deck.denied.clear();
  await deck.pass(5000);

  expect([offline, statusOf(deck), placeOf(deck, "A")]).toStrictEqual(["Offline, will save when reconnected", "", "300 200 300 200"]);
});
