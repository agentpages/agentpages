import { createBoardDocument } from "@agentpages/board";
import type { BoardOp, NewBoardElement } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { boxOn, elementOn, idsOn, point } from "./support/board.ts";
import { arrow, editBoard, look, startBoard, sticky } from "./support/board-agent.ts";
import { readingOf, saying } from "./support/things-live.ts";
import { refusalOf } from "./support/prose-live.ts";

const a = { element: "a" };
const all = { where: {} };
const group = { element: "g" };
const boardEnd = { board: true } as const;

test("[BOARD-2] group notes, put one in front, and insert another in the group, all in one edit", () => {
  const board = startBoard(sticky("a"), sticky("b"));
  editBoard(board,
    { op: "insert", elements: [{ id: "g", kind: "group" }] },
    { op: "move", target: { elements: ["a", "b"] }, to: group, side: "end" },
    { op: "move", target: a, to: boardEnd, side: "end" },
    { op: "insert", elements: [sticky("c")], in: "g" },
    { op: "move", target: { element: "c" }, to: { element: "b" }, side: "before" },
  );
  expect(idsOn(board)).toStrictEqual(["g", "c", "b", "a"]);
  expect(readingOf(board).childrenOf("g")).toStrictEqual(["c", "b"]);
  editBoard(board, { op: "move", target: a, to: boardEnd, side: "start" }, { op: "move", target: { element: "c" }, to: a, side: "after" });
  expect(readingOf(board).childrenOf(null)).toStrictEqual(["a", "c", "g"]);
});

test("[BOARD-2] reword, recolour and resize only matching yellow notes inside a group", () => {
  const ship = { kind: "sticky", text: "Ship it" } as const;
  const holds: NewBoardElement[] = [{ id: "a", ...ship }, { id: "b", ...ship, fill: "red" }, { id: "c", ...ship, kind: "shape", fill: "yellow" }, sticky("d")];
  const board = startBoard({ id: "g", kind: "group", holds: [{ id: "inner", kind: "group", holds }] }, { id: "e", ...ship });
  const target = { where: { kind: "sticky", fill: "yellow", in: "g", text: "HIP" } } as const;
  const result = editBoard(board, { op: "set", target, set: { text: "Ship v2", fill: "green", size: [320, 160] } });
  expect(result.text).toMatch(/^    @a \w{8} sticky .* 320x160 green "Ship v2"$/u);
  expect(elementOn(board, "a")).toMatchObject({ text: "Ship v2", fill: "green", size: [320, 160] });
  expect(editBoard(board, { op: "set", target, set: { fill: "blue" } }).text).toBe("");
  expect(editBoard(board, { op: "place", target, at: { beside: "missing", side: "right" } }).notices).toStrictEqual([
    'ops[0] place did nothing: {"kind":"sticky","fill":"yellow","in":"g","text":"HIP"} matches no element.',
  ]);
  expect(look(board, { kind: "search", text: "Ship it" }).split("\n")).toHaveLength(3);
});

test("[BOARD-2] [BOARD-33] copying a group once gives fresh ids, rebinds internal lines and moves point ends with it", () => {
  const holds: NewBoardElement[] = [sticky("a", [0, 0]), sticky("b", [300, 0]), arrow("a", "b"), arrow("b", "c"), { kind: "line", from: { x: 0, y: 1 }, to: "a" }];
  const board = startBoard({ id: "g", kind: "group", holds }, sticky("c", [600, 0]));
  const result = editBoard(board, { op: "copy", target: { elements: ["g", "b", "g"] }, at: { x: 100, y: 400 } });
  const copy = [...readingOf(board).elements.values()].slice(7);
  const [g, first, second, inner, outer, loose] = copy;
  expect(result.text.split("\n")).toHaveLength(6);
  expect(g?.kind).toBe("group");
  expect(first).toMatchObject({ at: [100, 400] });
  expect(second).toMatchObject({ at: [400, 400] });
  expect(inner).toMatchObject({ from: { element: first?.id }, to: { element: second?.id }, head: "end" });
  expect(outer).toMatchObject({ from: { element: second?.id }, to: { element: "c" } });
  expect(loose).toMatchObject({ from: { x: 100, y: 401 }, to: { element: first?.id } });
  expect(readingOf(board).parentOf(String(first?.id))).toBe(g?.id);
});

test("[BOARD-5] a read hash deletes the element, and the hashes of several go in target order", () => {
  const board = startBoard(sticky("a"), sticky("b"), sticky("c"));
  const hashes = look(board).split("\n").slice(1).map((line) => String(line.split(" ")[1]));
  editBoard(board, { op: "delete", target: a, ifHash: String(hashes[0]) });
  expect(idsOn(board)).toStrictEqual(["b", "c"]);
  editBoard(board, { op: "delete", target: { elements: ["c", "b"] }, ifHash: hashes.slice(1).toReversed() });
  expect(idsOn(board)).toStrictEqual([]);
});

test("[BOARD-5] a changed child invalidates the hash of a group, and force deletes the group with its contents", () => {
  const board = startBoard({ kind: "group", id: "g", holds: [sticky("a")] });
  const ifHash = String(look(board).split("\n")[1]?.split(" ")[1]);
  editBoard(board, { op: "set", target: a, set: { text: "Changed" } });
  const remove = { op: "delete", target: group, ifHash } as const;
  expect(refusalOf(board.of.model.edit(board, { ops: [remove], files: [] }))).toMatchObject({ error: "Conflict", code: "guard_mismatch", message: saying(/hash is/u) });
  editBoard(board, { ...remove, force: true });
  expect(idsOn(board)).toStrictEqual([]);
});

const put = (element: NewBoardElement): BoardOp => ({ op: "insert", elements: [element] });

const failures: [string, BoardOp, RegExp][] = [
  ["target_none", { op: "set", target: { elements: ["a", "x"] }, set: { text: "no" } }, /target.elements received "x".*a, g/u],
  ["target_none", { op: "copy", target: { element: "x" } }, /target.element received "x".*a, g/u],
  ["target_none", { op: "copy", target: { where: { in: "missing" } } }, /where.in.*missing.*a, g/u],
  ["target_none", { op: "place", target: a, at: { beside: "x", side: "left" } }, /at.beside.*"x".*a, g/u],
  ["target_none", put(arrow("x", "a")), /from.*"x".*a, g/u],
  ["id_taken", put(sticky("a")), /a is the id.*Choose another/u],
  ["attribute_unknown", put({ kind: "sticky", color: "red" }), /sticky.color received "red".*fill/u],
  ["attribute_unknown", { op: "set", target: group, set: { shape: "rect" } }, /group.shape received "rect".*no properties/u],
  ["attribute_missing", put({ kind: "picture" }), /picture.file is missing.*file/u],
  ["attribute_missing", put({ kind: "pen" }), /pen.points is missing.*0,0/u],
  ["attribute_missing", put({ kind: "line", from: "a" }), /line.to is missing.*id/u],
  ["attribute_missing", put({ kind: "line", to: "a" }), /line.from is missing.*id/u],
  ["file_none", put({ kind: "picture", file: "f" }), /file received "f".*page/u],
  ["end_unfit", put(arrow("a", "a")), /from and to.*a.*different/u],
  ["end_unfit", put(arrow("a", "g")), /to received g.*sticky, text, shape or picture/u],
  ["end_unfit", put(arrow("p", "a")), /from received p.*pen/u],
  ["end_unfit", put(arrow("a", "l")), /to received l.*line/u],
  ["parent_unfit", { op: "insert", elements: [sticky("n")], in: "a" }, /a is a sticky.*group/u],
  ["parent_unfit", { op: "move", target: a, to: boardEnd, side: "after" }, /side received after.*start or end/u],
  ["parent_cycle", { op: "move", target: group, to: { element: "inner" }, side: "start" }, /to.*inner.*outside/u],
  ["at_twice", { op: "insert", elements: [sticky("s", [-1, 2])], at: { free: true } }, /s.at received \[-1,2\].*only once/u],
  ["at_twice", { op: "insert", elements: [{ kind: "group", holds: [sticky("s", [1, 2])] }], arrange: { as: "grid" } }, /s.at received \[1,2\].*only once/u],
  ["guard_missing", { op: "delete", target: a }, /without ifHash.*force/u],
  ["guard_missing", { op: "delete", target: all, ifHash: "x" }, /ifHash received "x".*each/u],
  ["guard_mismatch", { op: "delete", target: a, ifHash: "stale" }, /ifHash received "stale".*hash is/u],
];

const errorFor = (code: string): string => ["target_none", "guard_mismatch", "file_none"].includes(code) ? "Conflict" : "InvalidParams";

test.each(failures)("[BOARD-6] [BOARD-2] %s refuses the entire call and explains the field", (...[code, op, detail]) => {
  const board = startBoard(sticky("a"), { kind: "group", id: "g", holds: [{ id: "inner", kind: "group" }] }, { id: "p", kind: "pen", points: "0,0" }, { ...arrow("a", "a"), id: "l", to: { x: 500, y: 0 } });
  const before = look(board);
  const ops = [{ op: "set", target: a, set: { text: "temporary" } }, op];
  const result = refusalOf(board.of.model.edit(board, { ops, files: [] }));
  const error = errorFor(code);
  expect(result).toStrictEqual({ error, code, opIndex: 1, message: saying(detail) });
  expect(result).toMatchObject({ message: saying(/^ops\[1\] /u) });
  expect(look(board)).toBe(before);
});

test("[BOARD-6] [BOARD-15] count and nesting limits name the offending op", () => {
  const board = startBoard(sticky("a"));
  const { model } = createBoardDocument({ maxElements: 1 });
  expect(refusalOf(model.edit(board, { ops: [put(sticky("b"))], files: [] }))).toStrictEqual({
    error: "LimitExceeded", code: "limit", opIndex: 0, message: "ops[0] insert elements: elements would hold 2 and may hold 1: 1 too many.",
  });
  const deep = Array.from({ length: 64 }).reduce<NewBoardElement>((child) => ({ kind: "group", holds: [child] }), sticky("bottom"));
  expect(refusalOf(board.of.model.edit(board, { ops: [put(deep)], files: [] }))).toMatchObject({ code: "limit", opIndex: 0, message: saying(/bottom.*64 deep/u) });
});

test("[BOARD-25] model calls take the wire fields and report invalid values and alternatives", () => {
  const board = startBoard();
  const ask = (op: object): unknown => refusalOf(board.of.model.edit(board, { ops: [op], files: [] }));
  expect(ask({ op: "paint" })).toMatchObject({ error: "InvalidParams", code: "op_form", opIndex: 0, message: saying(/ops.0.op received "paint".*insert/u) });
  expect(ask({ op: "insert", elements: [{ kind: "star" }] })).toMatchObject({ message: saying(/kind received "star".*sticky/u) });
  expect(ask({ op: "set", target: a, set: { fill: "cyan" } })).toMatchObject({ message: saying(/fill received "cyan".*yellow/u) });
  expect(refusalOf(board.of.model.read(board, { kind: "x" }))).toMatchObject({ message: saying(/kind received "x".*board/u) });
});

test("[BOARD-2] a deleted id is taken and cannot be targeted later", () => {
  const board = startBoard(sticky("a"));
  editBoard(board, { op: "delete", target: all, force: true });
  const ask = (op: BoardOp): unknown => refusalOf(board.of.model.edit(board, { ops: [op], files: [] }));
  expect(ask(put(sticky("a")))).toMatchObject({ code: "id_taken" });
  expect(ask({ op: "copy", target: a })).toMatchObject({ code: "target_none", message: saying(/The board is empty/u) });
  expect(boxOn(board, "a")).toBeUndefined();
});

test("[BOARD-6] a missing file, invalid new end or invalid size cannot partially update a target", () => {
  const board = startBoard({ kind: "picture", file: "photo", id: "pic" }, { ...arrow("pic", "a"), id: "l" }, sticky("a"));
  const ask = (op: BoardOp): unknown => refusalOf(board.of.model.edit(board, { ops: [op], files: [] }));
  const pic = { element: "pic" };
  const edge = { element: "l" };
  expect(ask({ op: "set", target: pic, set: { file: "other" } })).toMatchObject({ code: "file_none", error: "Conflict", message: saying(/other/u) });
  expect(ask({ op: "copy", target: pic })).toMatchObject({ code: "file_none", error: "Conflict", message: saying(/photo/u) });
  expect(ask({ op: "set", target: edge, set: { from: "a" } })).toMatchObject({ code: "end_unfit" });
  expect(ask({ op: "set", target: edge, set: { to: "unknown id" } })).toMatchObject({ code: "target_none", message: saying(/unknown id.*pic/u) });
  expect(ask({ op: "set", target: { elements: ["a", "l"] }, set: { size: [5, 6] } })).toMatchObject({ code: "attribute_unknown", message: saying(/line.size.*5,6/u) });
  editBoard(board, { op: "set", target: edge, set: { from: "a", to: "pic", head: "both" } });
  expect(elementOn(board, "l")).toMatchObject({ from: a, to: pic, head: "both" });
});

test("[BOARD-6] a missing anchor, an empty anchor and an impossible placement are different failures", () => {
  const board = startBoard({ kind: "group", id: "g" }, sticky("a", [1_000_000, 20]));
  const ask = (beside: string): unknown => refusalOf(board.of.model.edit(board, { ops: [{ op: "insert", elements: [sticky("s")], at: { beside, side: "right" } }], files: [] }));
  expect(ask("s")).toMatchObject({ code: "target_none", message: saying(/at.beside.*"s".*g, a/u) });
  expect(ask("g")).toMatchObject({ code: "op_form", message: saying(/g.*with a box/u) });
  expect(ask("a")).toMatchObject({ code: "attribute_value", opIndex: 0, message: saying(/s.at.*1000240.*1000000/u) });
});

test("[BOARD-2] generated ids leave all chosen ids free, even inside a group later in the op", () => {
  const automatic: NewBoardElement = { kind: "text" };
  const [id] = idsOn(startBoard(automatic));
  const board = startBoard(automatic, { kind: "group", holds: [sticky(String(id))] });
  expect(idsOn(board)).toHaveLength(3);
  expect(elementOn(board, String(id))).toMatchObject({ kind: "sticky" });
});

test("[BOARD-6] a missing reference lists ten current ids and never one of the deleted ids", () => {
  const board = startBoard(...Array.from({ length: 12 }, (_, i) => sticky(`n${String(i)}`)));
  editBoard(board, { op: "delete", target: { element: "n0" }, force: true });
  const ops = [{ op: "move", target: all, to: { element: "absent" }, side: "before" }];
  expect(refusalOf(board.of.model.edit(board, { ops, files: [] }))).toMatchObject({
    code: "target_none", message: saying(/to.element received "absent".*n1, n2, n3, n4, n5, n6, n7, n8, n9, n10\.$/u),
  });
});

test("[BOARD-2] later ops use the current ids, text, fill, position and line bindings", () => {
  const board = startBoard(sticky("a"));
  const result = editBoard(board, { op: "set", target: a, set: { text: "old" } },
    { op: "insert", elements: [sticky("b")] }, { op: "set", target: { element: "b" }, set: { text: "next", fill: "blue" } },
    { op: "place", target: { where: { text: "next", fill: "blue" } }, at: { x: -500, y: 0 } },
    { op: "insert", elements: [{ id: "l", ...arrow("b", "a") }] },
    { op: "set", target: { element: "l" }, set: { text: "connect" } });
  expect(board.parts).toHaveLength(2);
  expect(result.text).toBe(look(board).split("\n").slice(1).join("\n"));
  expect(result.text).toContain('sticky -500,0 200x200 blue "next"');
  expect(result.text).toContain('line -296,100 292x0 b -> a "connect"');
});

test("[BOARD-33] placing takes along each point end of lines placed with it, and in an arrange shifts them with the corner", () => {
  const board = startBoard(
    sticky("a", [100, 100]),
    sticky("b", [100, 400]),
    { id: "free", kind: "line", from: point(10, 20), to: point(60, 70) },
    { id: "half", kind: "line", from: point(120, 150), to: "a" },
  );
  editBoard(board, { op: "place", target: { element: "free" }, at: point(200, 300) });
  expect(elementOn(board, "free")).toMatchObject({ from: point(200, 300), to: point(250, 350) });
  editBoard(board, { op: "place", target: { elements: ["a", "b", "half"] }, at: point(500, 600), arrange: { as: "row", gap: 40 } });
  expect([boxOn(board, "a"), boxOn(board, "b")]).toStrictEqual([{ x: 500, y: 600, w: 200, h: 200 }, { x: 740, y: 600, w: 200, h: 200 }]);
  expect(elementOn(board, "half")).toMatchObject({ from: point(520, 650), to: { element: "a" } });
});

test("[BOARD-33] placing a bound line whose ends stay returns end_unfit, and placing it with an end moves the end", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b", [300, 0]), { ...arrow("a", "b"), id: "l" });
  const refused = refusalOf(board.of.model.edit(board, { ops: [{ op: "place", target: { element: "l" }, at: point(100, 100) }], files: [] }));
  expect(refused).toStrictEqual({ error: "InvalidParams", code: "end_unfit", opIndex: 0, message: saying(/l is a line from a to b/u) });
  editBoard(board, { op: "place", target: { elements: ["a", "l"] }, at: point(50, 60) });
  expect(boxOn(board, "a")).toMatchObject({ x: 50, y: 60 });
});

test("[BOARD-33] placing a group and a bound line inside it still returns end_unfit when both ends stay", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b", [300, 0]), { id: "g", kind: "group", holds: [sticky("c", [0, 300]), { ...arrow("a", "b"), id: "l" }] });
  const refused = refusalOf(board.of.model.edit(board, { ops: [{ op: "place", target: { elements: ["g", "l"] }, at: point(100, 100) }], files: [] }));
  expect(refused).toStrictEqual({ error: "InvalidParams", code: "end_unfit", opIndex: 0, message: saying(/l is a line from a to b/u) });
});

test("[BOARD-4] [BOARD-33] a point-ended line inside a new group keeps the group intact in a grid and moves with it", () => {
  const board = startBoard();
  editBoard(board, {
    op: "insert",
    elements: [
      { id: "g", kind: "group", holds: [sticky("a"), sticky("c"), { id: "l", kind: "line", from: point(10, 20), to: "a" }] },
      sticky("b"),
    ],
    at: point(500, 600),
    arrange: { as: "grid", columns: 2, gap: 40 },
  });
  expect(boxOn(board, "a")).toMatchObject({ x: 500, y: 600 });
  expect(boxOn(board, "c")).toMatchObject({ x: 740, y: 600 });
  expect(boxOn(board, "b")).toMatchObject({ x: 1100, y: 600 });
  expect(elementOn(board, "l")).toMatchObject({ from: point(510, 620), to: { element: "a" } });
});
