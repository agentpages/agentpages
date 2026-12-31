import { expect, test } from "vitest";
import { BOXES, click, drag, editDeck, elementIn, handleIn, layAt, point, saidIn, shownOver } from "../support/slides-edit.ts";
import { copySaying, rewordedOf, slideEdit, wordsOf } from "../support/slides.ts";
import { press } from "../support/slides-view.ts";

test("[DECK-65] where a turned element is, is said with how far it is turned", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  drag(deck, { on: handleIn(deck, "turn"), path: [{ x: 350, y: 500 }, { x: 150, y: 300 }] });

  expect(saidIn(deck)).toBe("At 200, 200, 300 by 200, turned 90 degrees");
});

test("[DECK-67] what is selected with something locked has no handles", async () => {
  const deck = await editDeck(BOXES.replace('<div style="position', '<div locked style="position'));
  press("a", { ctrlKey: true });
  click(deck, { on: elementIn(deck, "A"), shiftKey: true });

  expect([saidIn(deck), shownOver(deck, "grip")]).toStrictEqual(["2 selected", []]);
});

test("[DECK-67] what a mouse was over is no longer shown once the slide is only shown", async () => {
  const deck = await editDeck(BOXES);
  point("pointermove", { on: elementIn(deck, "A"), at: { x: 0, y: 0 } });
  const over = shownOver(deck, "hover");
  press("f");

  expect([over, shownOver(deck, "hover")]).toStrictEqual([["100 100 150 100 0"], []]);
});

test("[DECK-68] what someone else writes in an element meanwhile is said of it", async () => {
  const deck = await editDeck("<section></section>");
  await deck.commit(slideEdit("s1", { ops: [{ op: "insert", root: "elements", things: [{ id: "t", kind: "text", set: { tag: "p" } }], at: { side: "end" } }] }));
  await deck.commit(wordsOf("t", { words: [{ text: "One" }] }));
  await deck.pass();
  press("Tab");
  const before = saidIn(deck);
  await deck.commit(rewordedOf("t", { yjs: copySaying("One"), now: { words: [{ text: "Two" }] } }));
  await deck.pass();
  press("Escape");
  press("Tab");

  expect([before, saidIn(deck)]).toStrictEqual(["Text: One, 1 of 1", "Text: Two, 1 of 1"]);
});

test("[DECK-67] the outline of what is selected follows it when the slide is laid out anew", async () => {
  const deck = await editDeck("<section><p>One</p></section>");
  layAt(deck, ["One", { left: 100, top: 100, width: 400, height: 50 }]);
  press("Tab");
  const before = shownOver(deck, "outline");
  layAt(deck, ["One", { left: 100, top: 100, width: 400, height: 150 }]);
  elementIn(deck, "One").dispatchEvent(new Event("load"));

  expect([before, shownOver(deck, "outline")]).toStrictEqual([["50 50 200 25 0"], ["50 50 200 75 0"]]);
});

test("[DECK-67] what is on a slide that a person changes is neither selected nor dragged by the browser", async () => {
  const deck = await editDeck(BOXES);
  const rules = [...elementIn(deck, "A").getRootNode().childNodes].filter(({ nodeName }) => nodeName === "STYLE").map(({ textContent }) => textContent).join("");

  expect(rules).toContain("user-select: none");
});
