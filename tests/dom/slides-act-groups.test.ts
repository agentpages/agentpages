import { expect, test } from "vitest";
import { boxed, click, drag, editDeck, elementIn, lookOf, placeOf } from "../support/slides-edit.ts";
import { press, type ViewedDeck } from "../support/slides-view.ts";

const BOX = "position:absolute;width:300px;height:200px";

const TURNED = `<section><div style="${BOX};left:200px;top:200px;transform:rotate(90deg)">${boxed("A", "left:20px;top:40px")}<p>B</p></div></section>`;

/** Goes into the turned group, drags A to the right by so much, and says where A is then written to be in the group. */
const draggedRight = async (by: number): Promise<number[]> => {
  const deck = await editDeck(TURNED);
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "A") });
  drag(deck, { on: elementIn(deck, "A"), path: [{ x: 500, y: 500 }, { x: 500 + by, y: 500 }], altKey: true });
  return placeOf(deck, "A").split(" ").map(Number);
};

test("[DECK-64] an element in a group turned by 90° that is dragged to the right goes up in the group", async () => {
  const [near, far] = [await draggedRight(100), await draggedRight(150)];

  expect(far.slice(0, 2).map((at, axis) => at - Number(near[axis]))).toStrictEqual([0, -50]);
});

/** Selects what is in a group by its words, inside the group that holds it. */
const inside = (deck: ViewedDeck, words: string): void => {
  click(deck, { on: elementIn(deck, words) });
  click(deck, { on: elementIn(deck, words) });
};

test("[DECK-66] what is ungrouped in a turned group is turned as it shows, and no further", async () => {
  const deck = await editDeck(`<section><div style="${BOX};left:200px;top:200px;transform:rotate(90deg)"><div style="position:absolute;left:10px;top:10px;width:250px;height:150px">${boxed("A", "left:20px;top:30px;width:100px;height:50px")}<p>C</p></div><p>B</p></div></section>`);
  inside(deck, "CA");
  press("g", { metaKey: true, shiftKey: true });

  expect(lookOf(deck, "A").transform).toBeUndefined();
});
