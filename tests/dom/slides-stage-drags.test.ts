import type { NewThing } from "@agentpages/deck";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { inside } from "../support/opened-view.ts";
import { slideEdit } from "../support/slides.ts";
import { click, editDeck, elementIn, handleIn, layAt, letGo, point, pull, saidIn, savedBy, toolIn } from "../support/slides-edit.ts";
import { onSlideIn, press, type ViewedDeck } from "../support/slides-view.ts";
import { drawFrame } from "../support/worked-in.ts";

const shape = (id: string, [left, top, width, height]: number[]): NewThing => ({ id, kind: "shape", set: { position: "absolute", left: `${String(left)}px`, top: `${String(top)}px`, width: `${String(width)}px`, height: `${String(height)}px` } });

test("[DECK-68] a frame drawn in a group that fills the slide goes on over the slide when someone deletes the group", async () => {
  const [deck, yjs] = [await editDeck("<section></section>"), new Y.Doc()];
  const backdrop: NewThing = { id: "bg", kind: "group", set: { position: "absolute", left: "0px", top: "0px", width: "1920px", height: "1080px" }, holds: [shape("a", [100, 100, 200, 200])] };
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "insert", root: "elements", things: [backdrop, shape("b", [1200, 600, 200, 200])], at: { side: "end" } }] }));
  await deck.pass();
  pull(deck, { on: onSlideIn(deck, "div"), path: [{ x: 1000, y: 500 }, { x: 1050, y: 550 }] });
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "delete", root: "elements", ids: ["bg"], force: true }] }));
  await deck.pass();
  point("pointermove", { on: inside(deck.element, ".box"), at: { x: 1300, y: 700 } });
  drawFrame();
  letGo(deck);

  expect(saidIn(deck)).toBe("Shape, 1 of 1");
});

const twoShapes = async (): Promise<{ deck: ViewedDeck; yjs: Y.Doc }> => {
  const [deck, yjs] = [await editDeck("<section></section>"), new Y.Doc()];
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "insert", root: "elements", things: [shape("a", [200, 200, 300, 200]), shape("b", [1200, 600, 200, 200])], at: { side: "end" } }] }));
  await deck.pass();
  return { deck, yjs };
};

test("[DECK-67] [DECK-68] a resize stops when someone locks the shape being resized", async () => {
  const { deck, yjs } = await twoShapes();
  click(deck, { on: onSlideIn(deck, "shape") });
  pull(deck, { on: handleIn(deck, "se"), path: [{ x: 500, y: 400 }, { x: 700, y: 550 }], altKey: true });
  const preview = onSlideIn(deck, "shape").style.width;
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "set", root: "elements", id: "a", set: { locked: true } }] }));
  await deck.pass();
  letGo(deck);
  await deck.pass();

  expect([preview, onSlideIn(deck, "shape").style.width, savedBy(deck)]).toStrictEqual(["500px", "300px", 0]);
});

test("[DECK-68] a drag of a picture that is given up after someone else moved it leaves it where they put it", async () => {
  const [deck, yjs] = [await editDeck("<section></section>"), new Y.Doc()];
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "insert", root: "elements", things: [{ ...shape("p", [200, 200, 300, 200]), kind: "picture" }], at: { side: "end" } }] }));
  await deck.pass();
  pull(deck, { on: onSlideIn(deck, "img"), path: [{ x: 300, y: 300 }, { x: 400, y: 350 }], altKey: true });
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "set", root: "elements", id: "p", set: { left: "500px" } }] }));
  await deck.pass();
  press("Escape");
  letGo(deck);

  expect([onSlideIn(deck, "img").style.left, savedBy(deck)]).toStrictEqual(["500px", 0]);
});

test("[DECK-68] a drag of what someone else partly deletes before it showed anything goes on with the rest, and the tools say so", async () => {
  const { deck, yjs } = await twoShapes();
  press("a", { ctrlKey: true });
  point("pointerdown", { on: onSlideIn(deck, "shape"), at: { x: 300, y: 300 }, altKey: true });
  point("pointermove", { on: inside(deck.element, ".box"), at: { x: 400, y: 350 }, altKey: true });
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "delete", root: "elements", ids: ["b"], force: true }] }));
  await deck.pass();
  const group = toolIn(deck, "Group").disabled;
  drawFrame();
  letGo(deck);
  await deck.pass();

  expect([group, savedBy(deck)]).toStrictEqual([true, 1]);
});

test("[DECK-64] what is put back to its place in a flow no longer shows where it was dragged", async () => {
  const deck = await editDeck('<section><div style="display:flex"><div><p>A</p></div><div><p>B</p></div><div><p>C</p></div></div></section>');
  layAt(deck, ["A", { left: 100, top: 100, width: 200, height: 100 }]);
  layAt(deck, ["B", { left: 340, top: 100, width: 200, height: 100 }]);
  layAt(deck, ["C", { left: 580, top: 100, width: 200, height: 100 }]);
  click(deck, { on: elementIn(deck, "B") });
  click(deck, { on: elementIn(deck, "B") });
  pull(deck, { on: elementIn(deck, "B"), path: [{ x: 400, y: 150 }, { x: 320, y: 150 }, { x: 280, y: 150 }] });
  const held = elementIn(deck, "B").style.getPropertyValue("translate");
  letGo(deck);
  await deck.pass();

  expect([held, elementIn(deck, "B").style.getPropertyValue("translate"), savedBy(deck)]).toStrictEqual(["-120px", "", 0]);
});

test("[DECK-67] a frame drawn from a picture that fills the slide selects what it touches on the slide", async () => {
  const [deck, yjs] = [await editDeck("<section></section>"), new Y.Doc()];
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "insert", root: "elements", things: [{ ...shape("p", [0, 0, 1920, 1080]), kind: "picture" }, shape("b", [1200, 600, 200, 200])], at: { side: "end" } }] }));
  await deck.pass();
  pull(deck, { on: onSlideIn(deck, "img"), path: [{ x: 1000, y: 500 }, { x: 1300, y: 700 }] });
  letGo(deck);

  expect(saidIn(deck)).toBe("Shape, 2 of 2");
});
