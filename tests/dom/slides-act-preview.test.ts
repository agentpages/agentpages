import { expect, test } from "vitest";
import { editDeck, letGo, pull } from "../support/slides-edit.ts";
import { onSlideIn, partsIn, press } from "../support/slides-view.ts";

const BOX = "position:absolute;width:300px;height:200px";

const BOUND = `<section><shape id="a" kind="rect" style="${BOX};left:100px;top:100px">A</shape><line from="a" to="900,200" style="border:4px solid #000000"></line></section>`;

test("[DECK-27] [DECK-64] a line bound to an element follows it while it is dragged, from the first step on", async () => {
  const deck = await editDeck(BOUND);
  const before = partsIn(deck).join("\n");
  pull(deck, { on: onSlideIn(deck, "shape"), path: [{ x: 200, y: 200 }, { x: 200, y: 500 }], altKey: true });
  const held = partsIn(deck).join("\n");
  letGo(deck);

  expect([before.split("L")[0], held.split("L")[0]]).toStrictEqual(["path d=M400 200", "path d=M400 500"]);
});

test("[DECK-27] [DECK-64] a line bound to an element goes back with it when its drag is given up", async () => {
  const deck = await editDeck(BOUND);
  const before = partsIn(deck);
  pull(deck, { on: onSlideIn(deck, "shape"), path: [{ x: 200, y: 200 }, { x: 200, y: 500 }], altKey: true });
  press("Escape");
  const given = partsIn(deck);
  letGo(deck);

  expect(given).toStrictEqual(before);
});
