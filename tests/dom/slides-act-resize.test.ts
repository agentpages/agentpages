import { expect, test } from "vitest";
import { click, drag, editDeck, elementIn, handleIn, savedBy } from "../support/slides-edit.ts";
import { onSlideIn, press } from "../support/slides-view.ts";

const BOX = "position:absolute;width:300px;height:200px";

const PINNED = "position:absolute;left:10px;top:20px;width:100px;height:50px";

test("[DECK-65] what flows in a group keeps its size when the group grows", async () => {
  const deck = await editDeck(`<section><div style="${BOX};left:200px;top:200px"><h2 style="width:100px">B</h2></div></section>`);
  click(deck, { on: elementIn(deck, "B") });
  drag(deck, { on: handleIn(deck, "se"), path: [{ x: 500, y: 400 }, { x: 800, y: 700 }], altKey: true });

  expect(onSlideIn(deck, "h2").style.width).toBe("100px");
});

test("[DECK-65] what is pinned in a shape keeps its place and size when the shape grows, for only a group grows what it holds", async () => {
  const deck = await editDeck(`<section><shape kind="rect" style="${BOX};left:200px;top:200px"><div style="${PINNED}"><p>A</p></div></shape></section>`);
  click(deck, { on: onSlideIn(deck, "shape") });
  drag(deck, { on: handleIn(deck, "se"), path: [{ x: 500, y: 400 }, { x: 800, y: 700 }], altKey: true });
  const { left, top, width, height } = onSlideIn(deck, "shape div[data-element]").style;

  expect([onSlideIn(deck, "shape").style.width, left, top, width, height]).toStrictEqual(["600px", "10px", "20px", "100px", "50px"]);
});

test("[DECK-65] an element without a size gets the size that its handle is dragged to", async () => {
  const deck = await editDeck('<section><shape kind="rect" style="position:absolute;left:200px;top:200px;width:0px;height:0px"></shape></section>');
  click(deck, { on: onSlideIn(deck, "shape") });
  drag(deck, { on: handleIn(deck, "se"), path: [{ x: 200, y: 200 }, { x: 500, y: 400 }], altKey: true });
  const { left, top, width, height } = onSlideIn(deck, "shape").style;

  expect([left, top, width, height]).toStrictEqual(["200px", "200px", "300px", "200px"]);
});

test("[DECK-62] [DECK-63] a resize that changes nothing that is written is no commit and no step to undo", async () => {
  const deck = await editDeck('<section><div style="position:absolute;left:200px;top:200px;width:0px;height:0px"><p>A</p></div></section>');
  click(deck, { on: elementIn(deck, "A") });
  drag(deck, { on: elementIn(deck, "A"), path: [{ x: 200, y: 200 }, { x: 300, y: 200 }], altKey: true });
  drag(deck, { on: handleIn(deck, "se"), path: [{ x: 300, y: 200 }, { x: 600, y: 400 }], altKey: true });
  await deck.pass();
  const saved = savedBy(deck);
  press("z", { ctrlKey: true });

  expect([saved, onSlideIn(deck, "div").style.left]).toStrictEqual([1, "200px"]);
});
