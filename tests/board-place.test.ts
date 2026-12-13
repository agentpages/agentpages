import { expect, test } from "vitest";
import { boxOn, elementOn, point } from "./support/board.ts";
import { arrow, editBoard, startBoard, sticky } from "./support/board-agent.ts";
import { refusalOf } from "./support/prose-live.ts";
import { readingOf, saying } from "./support/things-live.ts";

test("[BOARD-33] placing lines alone arranges them, and placing a line with a note without arrange uses their combined box", () => {
  const board = startBoard(
    sticky("a", [100, 100]),
    { id: "l1", kind: "line", from: point(10, 20), to: point(60, 70) },
    { id: "l2", kind: "line", from: point(10, 20), to: point(60, 70) },
    { id: "halfFrom", kind: "line", from: point(10, 20), to: "a" },
    { id: "halfTo", kind: "line", from: "a", to: point(300, 200) },
  );
  editBoard(board, { op: "place", target: { elements: ["l1", "l2"] }, at: point(0, 0), arrange: { as: "row", gap: 40 } });
  expect(elementOn(board, "l1")).toMatchObject({ from: point(0, 0), to: point(50, 50) });
  expect(elementOn(board, "l2")).toMatchObject({ from: point(90, 0), to: point(140, 50) });
  editBoard(board, { op: "place", target: { elements: ["a", "halfFrom"] }, at: point(0, 0) });
  expect(boxOn(board, "a")).toMatchObject({ x: 90, y: 80 });
  expect(elementOn(board, "halfFrom")).toMatchObject({ from: point(0, 0), to: { element: "a" } });
  editBoard(board, { op: "place", target: { element: "halfTo" }, at: point(400, 300) });
  expect(elementOn(board, "halfTo")).toMatchObject({ from: { element: "a" }, to: point(400, 300) });
  editBoard(board, { op: "place", target: { element: "halfFrom" }, at: point(50, 60) });
  expect(elementOn(board, "halfFrom")).toMatchObject({ from: point(50, 60), to: { element: "a" } });
});

test("[BOARD-3] [BOARD-4] [BOARD-33] empty groups, partial groups, and inserted point-ended lines keep their places", () => {
  const board = startBoard();
  editBoard(board, {
    op: "insert",
    elements: [
      { id: "empty", kind: "group" },
      { id: "lineOnly", kind: "group", holds: [{ id: "gl", kind: "line", from: point(10, 20), to: point(60, 70) }] },
      { id: "partial", kind: "group", holds: [sticky("fixed", [100, 100]), sticky("free")] },
      { id: "unplaced", kind: "group", holds: [sticky("u1"), sticky("u2")] },
    ],
  });
  expect(boxOn(board, "fixed")).toMatchObject({ x: 100, y: 100 });
  expect(boxOn(board, "free")).toMatchObject({ x: 380, y: 20 });
  expect([boxOn(board, "u1"), boxOn(board, "u2")]).toMatchObject([{ x: 660, y: 20 }, { x: 940, y: 20 }]);
  expect(elementOn(board, "gl")).toMatchObject({ from: point(10, 20), to: point(60, 70) });
  editBoard(board, { op: "place", target: { element: "empty" }, at: point(0, 0) });
  editBoard(board, { op: "copy", target: { element: "empty" } });
  expect(refusalOf(board.of.model.edit(board, { ops: [{ op: "copy", target: { element: "empty" }, at: { beside: "missing", side: "right" } }], files: [] }))).toMatchObject({ code: "target_none" });
  editBoard(board, { op: "insert", elements: [{ id: "empty2", kind: "group" }], arrange: { as: "row" } });
  editBoard(board, { op: "insert", elements: [{ id: "movedLine", kind: "line", from: point(10, 20), to: point(60, 70) }], at: point(200, 300) });
  expect(elementOn(board, "movedLine")).toMatchObject({ from: point(200, 300), to: point(250, 350) });
  editBoard(board, { op: "insert", elements: [{ id: "autoLine", kind: "line", from: point(10, 20), to: point(60, 70) }], arrange: { as: "row" } });
  expect(elementOn(board, "autoLine")).not.toMatchObject({ from: point(10, 20) });
  editBoard(board, {
    op: "insert",
    elements: [sticky("n"), { id: "along", kind: "line", from: point(10, 20), to: "n" }],
    at: point(500, 600),
    arrange: { as: "row" },
  });
  expect(boxOn(board, "n")).toMatchObject({ x: 500, y: 600 });
  expect(elementOn(board, "along")).toMatchObject({ from: point(510, 620), to: { element: "n" } });
});

test("[BOARD-6] [BOARD-2] refusals distinguish set from insert allowed properties, name fields, and notice empty element targets", () => {
  const board = startBoard(sticky("a"));
  const setUnknown = refusalOf(board.of.model.edit(board, { ops: [{ op: "set", target: { element: "a" }, set: { shape: "rect" } }], files: [] }));
  const insertUnknown = refusalOf(board.of.model.edit(board, { ops: [{ op: "insert", elements: [{ kind: "sticky", shape: "rect" }] }], files: [] }));
  const badIn = refusalOf(board.of.model.edit(board, { ops: [{ op: "insert", elements: [sticky("n")], in: "missing" }], files: [] }));
  const badDelete = refusalOf(board.of.model.edit(board, { ops: [{ op: "delete", target: { element: "missing" } }], files: [] }));
  const badSet = refusalOf(board.of.model.edit(board, { ops: [{ op: "set", target: { element: "missing" }, set: { fill: "blue" } }], files: [] }));
  const unnamedEnd = refusalOf(board.of.model.edit(board, { ops: [{ op: "insert", elements: [{ kind: "sticky" }, arrow("missing", "a")] }], files: [] }));

  expect(setUnknown).toMatchObject({ code: "attribute_unknown", message: saying(/^ops\[0\] set target: sticky\.shape received "rect"\. Allowed: size, fill, text, text-size, text-align\.$/u) });
  expect(insertUnknown).toMatchObject({ code: "attribute_unknown", message: saying(/^ops\[0\] insert elements: sticky\.shape received "rect"\. Allowed: at, size, fill, text, text-size, text-align\.$/u) });
  expect(badIn).toMatchObject({ code: "target_none", message: saying(/^ops\[0\] insert elements: in received "missing"/u) });
  expect(badDelete).toMatchObject({ code: "target_none", message: saying(/^ops\[0\] delete target: target\.element received "missing"/u) });
  expect(badSet).toMatchObject({ code: "target_none", message: saying(/^ops\[0\] set target: target\.element received "missing"/u) });
  expect(unnamedEnd).toMatchObject({ code: "target_none", message: saying(/Some ids are a\.$/u) });
  expect(editBoard(board, { op: "set", target: { elements: [] }, set: { fill: "blue" } }).notices).toStrictEqual(["ops[0] set did nothing: [] matches no element."]);
});

test("[BOARD-2] properties written earlier in an edit are seen after later inserts and cleared after a delete", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b", [300, 0]));
  editBoard(
    board,
    { op: "set", target: { element: "a" }, set: { text: "v2" } },
    { op: "insert", elements: [sticky("c", [600, 0])] },
    { op: "set", target: { where: { text: "v2" } }, set: { fill: "green" } },
  );
  expect(elementOn(board, "a")).toMatchObject({ text: "v2", fill: "green" });

  const afterDelete = editBoard(
    board,
    { op: "set", target: { element: "a" }, set: { text: "gone" } },
    { op: "delete", target: { element: "a" }, force: true },
    { op: "set", target: { element: "b" }, set: { text: "v3" } },
    { op: "set", target: { where: { text: "gone" } }, set: { fill: "blue" } },
  );
  expect(readingOf(board).elements.has("a")).toBe(false);
  expect(afterDelete.notices).toStrictEqual(['ops[3] set did nothing: {"text":"gone"} matches no element.']);
});
