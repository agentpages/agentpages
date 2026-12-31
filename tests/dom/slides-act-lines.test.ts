import { expect, test } from "vitest";
import * as Y from "yjs";
import { slideEdit } from "../support/slides.ts";
import { drag, editDeck, savedBy } from "../support/slides-edit.ts";
import { onSlideIn, partsIn } from "../support/slides-view.ts";

test("[DECK-64] a line that someone left with one end is dragged by that end", async () => {
  const [deck, yjs] = [await editDeck("<section></section>"), new Y.Doc()];
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "insert", root: "elements", things: [{ id: "l", kind: "line", set: { from: { x: 300, y: 600 }, "border-top": "4px solid #000000" } }], at: { side: "end" } }] }));
  await deck.pass();
  drag(deck, { on: onSlideIn(deck, "line"), path: [{ x: 300, y: 600 }, { x: 400, y: 650 }], altKey: true });
  await deck.pass();
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "set", root: "elements", id: "l", set: { to: { x: 900, y: 650 } } }] }));
  await deck.pass();

  expect([savedBy(deck), partsIn(deck)[0]?.split(" stroke")[0]]).toStrictEqual([1, "path d=M400 650L880.2 650"]);
});
