import { expect, test } from "vitest";
import { BOXES, click, drag, editDeck, elementIn, letGo, pull, saidIn, savedBy, shownOver } from "../support/slides-edit.ts";
import { onSlideIn, press, sectionIn, type ViewedDeck } from "../support/slides-view.ts";

const LOCKED_B = BOXES.replace('<div style="position:absolute;width:300px;height:200px;left:800px', '<div locked style="position:absolute;width:300px;height:200px;left:800px');

test("[DECK-67] what is locked shows no guides while a person drags it, for it does not go anywhere", async () => {
  const deck = await editDeck(BOXES.replace('<div style="position', '<div locked style="position'));
  pull(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 340 }, { x: 905, y: 345 }] });
  const held = [shownOver(deck, "guide"), shownOver(deck, "slot")];
  letGo(deck);

  expect(held).toStrictEqual([[], []]);
});

test.each([
  ["something locked", LOCKED_B, (deck: ViewedDeck) => elementIn(deck, "B")],
  ["a line", BOXES.replace("</section>", '<line from="100,900" to="600,950" style="border:4px solid #000000"></line></section>'), (deck: ViewedDeck) => onSlideIn(deck, "line")],
])("[DECK-65] [DECK-67] elements are offered no handles to resize them while %s is among them", async (...[, html, other]) => {
  const deck = await editDeck(html);
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: other(deck), shiftKey: true });

  expect(saidIn(deck)).toBe("2 selected");
  expect(shownOver(deck, "grip")).toStrictEqual([]);
});

test("[DECK-67] a frame around what is locked does not select it", async () => {
  const deck = await editDeck(LOCKED_B);
  drag(deck, { on: sectionIn(deck), path: [{ x: 100, y: 100 }, { x: 1200, y: 500 }] });

  expect([saidIn(deck), shownOver(deck, "outline")]).toStrictEqual(["Group of 1, 1 of 2", ["100 100 150 100 0"]]);
});

test("[DECK-67] what stands in a locked group can be selected and not deleted", async () => {
  const deck = await editDeck('<section><div locked style="position:absolute;left:100px;top:100px;width:600px;height:400px"><div style="position:absolute;width:300px;height:200px;left:0px;top:0px"><p>A</p></div><p>B</p></div></section>');
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "A") });
  const said = saidIn(deck);
  press("Delete");
  await deck.pass();

  expect([said, elementIn(deck, "A").textContent, savedBy(deck)]).toStrictEqual(["Group of 1, 2 of 2", "A", 0]);
});
