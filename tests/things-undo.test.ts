import { undoIn } from "@agentpages/things";
import { expect, test } from "vitest";
import * as Y from "yjs";

/** Two copies of one document with the roots `a` and `b`, and the undo of the first. */
const copies = (): { mine: Y.Doc; theirs: Y.Doc; undo: ReturnType<typeof undoIn>; arrive: () => void } => {
  const [mine, theirs] = [new Y.Doc(), new Y.Doc()];
  return { mine, theirs, undo: undoIn(mine, ["a", "b"]), arrive: () => { Y.applyUpdate(mine, Y.encodeStateAsUpdate(theirs)); } };
};

test("[DECK-63] the steps of an undo are numbered as they were made, and keep their numbers when undone and redone", () => {
  const { mine, undo } = copies();
  const next = (): unknown[] => [undo.undoes, undo.redoes];
  const seen = [next()];
  mine.getMap("a").set("x", 1);
  mine.getMap("a").set("x", 2);
  seen.push(next());
  undo.undo();
  seen.push(next());
  undo.redo();
  seen.push(next());

  expect(seen).toStrictEqual([[undefined, undefined], [1, undefined], [0, 1], [1, undefined]]);
});

test("[DECK-63] what another wrote under the same name in another root leaves a step whole", () => {
  const { mine, theirs, undo, arrive } = copies();
  mine.getMap("a").set("x", 1);
  theirs.getMap("b").set("x", 2);
  arrive();

  expect([undo.undo(), mine.getMap("a").has("x"), mine.getMap("b").get("x")]).toStrictEqual([true, false, 2]);
});

test("[DECK-63] what was undone is forgotten when asked", () => {
  const { mine, undo } = copies();
  mine.getMap("a").set("x", 1);
  undo.undo();
  undo.forgetUndone();

  expect([undo.redoes, undo.redo(), mine.getMap("a").has("x")]).toStrictEqual([undefined, false, false]);
});

test("[DECK-63] an undo that stopped hears of nothing more", () => {
  const { mine, undo } = copies();
  mine.getMap("a").set("x", 1);
  undo.stop();
  mine.getMap("a").set("y", 1);
  undo.undo();
  undo.redo();

  expect(mine.getMap("a").toJSON()).toStrictEqual({ y: 1 });
});

test("[DECK-63] an undo that stops while a change is made does not keep that change", () => {
  const { mine, undo } = copies();
  mine.getMap("a").observe(undo.stop.bind(undo));
  mine.getMap("a").set("x", 1);

  expect([undo.undoes, undo.undo(), mine.getMap("a").toJSON()]).toStrictEqual([undefined, false, { x: 1 }]);
});
