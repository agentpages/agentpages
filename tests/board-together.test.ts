import { NOTHING, playOf, wrongIn } from "./support/things-play.ts";
import { type BoardElement, undoBoard, UNWRITTEN } from "@agentpages/board";
import type { ThingOp, Undo } from "@agentpages/things";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { BOARD_STAGE, linesIn } from "./support/board-stage.ts";
import { BOARDS, boardWith, doing, element, shapeAt } from "./support/board.ts";
import { opened } from "./support/things-live.ts";

/** Plays that end with a note hidden from everyone when people undo as Yjs does. */
const HIDDEN_BY_YJS = [1008, 1013];

test.each([942_578, 1_256_765, 7919, 15_839, ...HIDDEN_BY_YJS])("[BOARD-9] [BOARD-12] three people and an agent who move, type, bind, group, delete, undo and restore on a bad network lose, double and see nothing differently on a board (play %i)", async (seed) => {
  const play = await playOf(BOARD_STAGE, [seed, 200]);
  const { whole, waiting } = linesIn(BOARD_STAGE.of.read(play.stored));

  expect(await wrongIn(play)).toStrictEqual(NOTHING);
  expect(play.log.length).toBeGreaterThan(40);
  expect(play.edits).toBeGreaterThan(3);
  expect(Math.min(whole.length, waiting.length)).toBeGreaterThan(0);
});

interface Viewer {
  yjs: Y.Doc;
  undo: Undo;
}

const viewerOf = (yjs: Y.Doc): Viewer => ({ yjs, undo: undoBoard(yjs) });

/** Two viewers of one board, who each have at once what the other does. */
const viewersOf = (...elements: object[]): [Viewer, Viewer] => {
  const board = boardWith(...elements);
  const [one, other] = [opened(board), opened(board)];
  one.on("update", (update: Uint8Array, origin: unknown) => { if (origin !== "other") Y.applyUpdate(other, update, "other"); });
  other.on("update", (update: Uint8Array, origin: unknown) => { if (origin !== "other") Y.applyUpdate(one, update, "other"); });
  return [viewerOf(one), viewerOf(other)];
};

const does = ({ yjs }: Viewer, ...ops: ThingOp[]): void => { doing(yjs, ...ops); };

const sets = (viewer: Viewer, set: Record<string, unknown>): void => { does(viewer, { op: "set", root: "elements", id: "a", set }); };

const seenBy = ({ yjs }: Viewer, id: string): BoardElement | undefined => BOARDS.read(yjs).elements.get(id);

const idsSeenBy = ({ yjs }: Viewer): string[] => [...BOARDS.read(yjs).elements.keys()];

test("[BOARD-21] an undo takes back what its viewer wrote, and leaves what another wrote to the same property since", () => {
  const [ann, ben] = viewersOf(element("a", "sticky", { at: [0, 0], fill: "yellow", text: "Plan" }));
  sets(ann, { at: [50, 50], fill: "red" });
  sets(ben, { fill: "blue", text: "Ship" });
  ann.undo.undo();
  const undone = seenBy(ann, "a");
  ann.undo.redo();

  expect(undone).toMatchObject({ at: [0, 0], fill: "blue", text: "Ship" });
  expect(seenBy(ann, "a")).toMatchObject({ at: [50, 50], fill: "blue", text: "Ship" });
  expect(seenBy(ben, "a")).toStrictEqual(seenBy(ann, "a"));
});

test("[BOARD-21] one who writes over another's value undoes to it, and no further", () => {
  const [ann, ben] = viewersOf(element("a", "sticky", { fill: "yellow" }));
  sets(ann, { fill: "red" });
  sets(ben, { fill: "blue" });
  sets(ann, { fill: "green" });
  ann.undo.undo();
  const once = seenBy(ann, "a");
  ann.undo.undo();

  expect([once, seenBy(ann, "a"), seenBy(ben, "a")]).toMatchObject([{ fill: "blue" }, { fill: "blue" }, { fill: "blue" }]);
});

test("[BOARD-21] [BOARD-12] an undone delete brings back an element as others left it, with the lines bound to it", () => {
  const [ann, ben] = viewersOf(shapeAt("a", [0, 0]), shapeAt("b", [300, 0]), element("l", "line", { from: { element: "a" }, to: { element: "b" } }));
  does(ann, { op: "delete", root: "elements", ids: ["a"], force: true });
  const deleted = idsSeenBy(ben);
  ben.yjs.getMap("elements").set("a/text", "Ship");
  ann.undo.undo();

  expect(deleted).toStrictEqual(["b"]);
  expect([idsSeenBy(ann), idsSeenBy(ben)]).toStrictEqual([["a", "b", "l"], ["a", "b", "l"]]);
  expect(seenBy(ann, "a")).toMatchObject({ text: "Ship" });
});

test("[BOARD-21] an undone insert takes the element away though another wrote on it, and a redo brings it back with that", () => {
  const [ann, ben] = viewersOf(shapeAt("b", [0, 0]));
  does(ann, { op: "insert", root: "elements", things: [{ id: "a", kind: "sticky", set: { text: "Plan" } }], at: { side: "end" } });
  sets(ben, { text: "Ship" });
  ann.undo.undo();
  const undone = idsSeenBy(ben);
  ann.undo.redo();

  expect(undone).toStrictEqual(["b"]);
  expect(seenBy(ben, "a")).toMatchObject({ kind: "sticky", text: "Ship" });
});

/** Two viewers of one board, who have nothing of each other until `meet`. */
const apart = (...elements: object[]): { ann: Viewer; ben: Viewer; meet: () => void } => {
  const board = boardWith(...elements);
  const [ann, ben] = [viewerOf(opened(board)), viewerOf(opened(board))];
  const meet = (): void => {
    Y.applyUpdate(ann.yjs, Y.encodeStateAsUpdate(ben.yjs), "other");
    Y.applyUpdate(ben.yjs, Y.encodeStateAsUpdate(ann.yjs), "other");
  };
  return { ann, ben, meet };
};

test("[BOARD-21] of two who write one property at once each may undo, and it is what it was or what the other wrote, and never nothing", () => {
  const { ann, ben, meet } = apart(element("a", "sticky", { fill: "red" }));
  sets(ann, { fill: "green" });
  sets(ben, { fill: "blue" });
  meet();
  ann.undo.undo();
  const first = seenBy(ann, "a");
  meet();
  ben.undo.undo();

  expect([{ ...UNWRITTEN.sticky, fill: "red" }, { ...UNWRITTEN.sticky, fill: "blue" }]).toContainEqual({ ...first, id: undefined, kind: undefined });
  expect(seenBy(ben, "a")).toMatchObject({ fill: "red" });
});

test("[BOARD-21] when two move an element at once and each undoes theirs, it is still there", () => {
  const { ann, ben, meet } = apart(shapeAt("a", [0, 0]), shapeAt("b", [300, 0]));
  [ann, ben].forEach((viewer) => { does(viewer, { op: "move", root: "elements", ids: ["a"], at: { side: "end" } }); });
  meet();
  [ann, ben].forEach(({ undo }) => { undo.undo(); });
  meet();

  expect([idsSeenBy(ann), idsSeenBy(ben)]).toStrictEqual([["a", "b"], ["a", "b"]]);
});

test("[BOARD-21] there is nothing to undo of others, nothing to redo after a new change, and nothing once it stopped", () => {
  const { ann, ben, meet } = apart(element("a", "sticky", { fill: "red" }));
  sets(ben, { fill: "blue" });
  meet();
  const ofOthers = ann.undo.undo();
  sets(ann, { text: "Plan" });
  const own = [ann.undo.undo(), ann.undo.undo(), ann.undo.redo(), ann.undo.redo(), ann.undo.undo()];
  sets(ann, { text: "Ship" });
  const afterNew = ann.undo.redo();
  ann.undo.undo();
  ann.undo.stop();
  sets(ann, { text: "Done" });

  expect([ofOthers, own, afterNew, ann.undo.undo()]).toStrictEqual([false, [true, false, true, false, true], false, false]);
  expect(seenBy(ann, "a")).toMatchObject({ fill: "blue", text: "Done" });
});

test("[BOARD-21] an undo of several properties at once takes back those that nobody else wrote since", () => {
  const { ann, ben, meet } = apart(element("a", "sticky", { at: [0, 0], fill: "yellow", text: "Plan" }));
  sets(ann, { at: [50, 50], fill: "red", text: "Ship" });
  meet();
  sets(ben, { fill: "blue" });
  meet();
  ann.undo.undo();
  meet();

  expect(seenBy(ann, "a")).toMatchObject({ at: [0, 0], fill: "blue", text: "Plan" });
  expect(seenBy(ben, "a")).toStrictEqual(seenBy(ann, "a"));
});

test("[BOARD-21] [BOARD-9] an undone delete of a group brings back all it held, and what another moved out meanwhile stands where they put it", () => {
  const { ann, ben, meet } = apart(element("g", "group", { holds: [shapeAt("a", [0, 0]), shapeAt("b", [300, 0])] }), element("n", "sticky"));
  does(ann, { op: "delete", root: "elements", ids: ["g"], force: true });
  does(ben, { op: "move", root: "elements", ids: ["a"], at: { side: "end" } });
  meet();
  const deleted = [idsSeenBy(ann), idsSeenBy(ben)];
  ann.undo.undo();
  meet();
  const { childrenOf } = BOARDS.read(ben.yjs);

  expect(deleted).toStrictEqual([["n"], ["n"]]);
  expect([idsSeenBy(ann), idsSeenBy(ben)]).toStrictEqual([["g", "b", "n", "a"], ["g", "b", "n", "a"]]);
  expect([childrenOf("g"), childrenOf(null)]).toStrictEqual([["b"], ["g", "n", "a"]]);
});
