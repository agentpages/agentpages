import type { NewBoardElement } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { arrow, editBoard, look, startBoard, sticky } from "./support/board-agent.ts";
import { point } from "./support/board.ts";
import { saying } from "./support/things-live.ts";
import { refusalOf } from "./support/prose-live.ts";

const diagram: NewBoardElement[] = [
  { id: "a", kind: "shape", text: "Draft" },
  { id: "b", kind: "shape", shape: "diamond", text: "Approved?" },
  { id: "c", kind: "shape", text: "Ship" },
  { id: "l", ...arrow("a", "b"), head: "none" }, { id: "m", ...arrow("b", "c"), text: "yes" },
];

const drawing = [
  '@a 539a8bcb shape 0,0 160x80 rect none "Draft"',
  '@b f08a5b70 shape 240,0 165x80 diamond none "Approved?"',
  '@c 1189db12 shape 501,0 160x80 rect none "Ship"',
  "@l 2f6fb5fb line 164,40 72x0 a -> b none",
  '@m dca7481e line 409,40 88x0 b -> c "yes"',
];

test("[BOARD-3] [BOARD-8] a diagram from nothing is acknowledged in the same lines as a board read", () => {
  const board = startBoard();
  expect(look(board)).toBe("board 643d5437 0 elements box empty");
  const reply = editBoard(board, { op: "insert", elements: diagram, arrange: { as: "flow" } });
  expect(reply).toStrictEqual({ text: drawing.join("\n"), notices: [], findings: { shown: [], more: 0 } });
  expect(look(board)).toBe(["board de5178d1 5 elements box 0,0 661x80", ...drawing].join("\n"));
  const detail = look(board, { kind: "element", id: "b" });
  expect(detail.split("\n")).toStrictEqual([drawing[1],
    '{"id":"b","kind":"shape","shape":"diamond","at":[240,0],"size":[165,80],"fill":"none","color":"black","stroke-width":"medium","stroke-style":"solid","text":"Approved?","text-size":"m","text-align":"center"}',
    ...drawing.slice(3)]);
  expect(refusalOf(board.of.model.read(board, { kind: "element", id: "absent" }))).toMatchObject({ code: "target_none", error: "Conflict", message: saying(/^id received "absent"/u) });
});

test("[BOARD-8] [WHITEBOARD-12] paint order, indentation, pen steps, picture alt and point ends are visible", () => {
  const board = startBoard({ id: "g", kind: "group", holds: [{ ...sticky("s", [120, 80]), text: "Ship v1" }] },
    { id: "p", kind: "pen", points: "0,0 10,50 90,-30", color: "blue", at: [-20, -30] },
    { id: "pic", kind: "picture", file: "photo", alt: "Beach", at: [400, 0] },
    { id: "l2", kind: "line", from: point(1, 2), to: point(21, 32), head: "both" });
  const lines = [
    "board e086224f 5 elements box -20,-30 740x310",
    "@g 733d7cbe group 120,80 200x200",
    '  @s 80cf9687 sticky 120,80 200x200 yellow "Ship v1"',
    "@p 6534293c pen -20,-30 100x50 blue 3 points",
    '@pic df58f66a picture 400,0 320x240 photo "Beach"',
    "@l2 4de324b3 line 1,2 20x30 1,2 -> 21,32 both",
  ];
  expect(look(board).split("\n")).toStrictEqual(lines);
  expect(look(board, { kind: "region", box: { x: 80, y: 20, w: 40, h: 60 } })).toBe(lines.slice(1, 4).join("\n"));
  expect(look(board, { kind: "region", box: { x: 81, y: 21, w: 38, h: 58 } })).toBe("");
  expect(look(board, { kind: "search", text: "EAch" })).toBe(lines[4]);
});

test("[BOARD-8] the board cuts at 80 characters, searches whole words and keeps one line per element", () => {
  const eighty = "😀".repeat(80);
  const text = `${eighty}Ship\n"now"`;
  const board = startBoard({ id: "a", kind: "text", text, color: "teal" }, { ...sticky("b"), text: eighty }, { kind: "group", id: "g" });
  const lines = look(board).split("\n");
  expect(lines).toHaveLength(4);
  expect(lines[1]).toContain(`teal "${eighty}…"`);
  expect(lines[2]).toContain(`yellow "${eighty}"`);
  expect(lines[3]).toContain("group empty");
  expect(look(board, { kind: "search", text: "ship" })).toBe(lines[1]);
  expect(look(board, { kind: "element", id: "a" })).toContain(JSON.stringify(text));
});

test("[BOARD-8] since compares all previous parts, including order changes, disappeared lines and new elements", () => {
  const board = startBoard(sticky("a"), sticky("b"), sticky("c"));
  editBoard(board, { op: "insert", elements: [{ id: "l", ...arrow("a", "b") }] });
  const was = board.parts.slice();
  expect(look(board, { kind: "since", was })).toBe("");
  editBoard(board, { op: "move", target: { element: "b" }, side: "start", to: { board: true } },
    { op: "delete", target: { element: "a" }, force: true }, { op: "insert", elements: [sticky("new")] });
  const lines = look(board).split("\n");
  expect(look(board, { kind: "since", was }).split("\n")).toStrictEqual([`changed ${String(lines[1])}`, `new ${String(lines[3])}`, "gone @a", "gone @l"]);
  expect(look(board)).not.toContain("@l");
});

test("[BOARD-8] a region touches the drawn segment, including endpoints and edges", () => {
  const board = startBoard({ kind: "line", id: "l", from: point(-5, -5), to: point(5, 5) }, { kind: "line", id: "v", from: point(5, 0), to: point(5, 20) });
  const region = (x: number, y: number): string => look(board, { kind: "region", box: { x, y, w: 1, h: 1 } });
  expect(region(-4, 3)).toBe("");
  expect(region(0, 1)).toContain("@l");
  expect(region(5, 5).split("\n")).toStrictEqual(look(board).split("\n").slice(1));
  expect(region(4, 19)).toContain("@v");
  expect(region(6, 19)).toBe("");
});

test("[BOARD-8] a region names no group that holds nothing, which is nowhere", () => {
  const board = startBoard({ kind: "group", id: "empty" }, sticky("a", [0, 0]));
  expect(look(board, { kind: "region", box: { x: 0, y: 0, w: 10, h: 10 } })).toBe(look(board).split("\n").at(-1));
});

test("[BOARD-8] since catches rewording and changes in where the ends of a line are drawn", () => {
  const board = startBoard(sticky("a"), sticky("b"), { id: "join", ...arrow("a", "b") });
  const was = board.parts.slice();
  editBoard(board, { op: "set", target: { element: "a" }, set: { text: "ready" } },
    { op: "place", target: { element: "b" }, at: point(300, 0) });
  expect(look(board, { kind: "since", was }).split("\n")).toStrictEqual(look(board).split("\n").slice(1).map((line) => `changed ${line}`));
});

test("[BOARD-28] a region excludes elements strictly to its left, right, above, or below", () => {
  const board = startBoard(
    sticky("in", [100, 100]),
    sticky("left", [-300, 100]),
    sticky("right", [400, 100]),
    sticky("above", [100, -300]),
    sticky("below", [100, 400]),
  );
  expect(look(board, { kind: "region", box: { x: 100, y: 100, w: 200, h: 200 } })).toMatch(/^@in /u);
  expect(look(board, { kind: "region", box: { x: 100, y: 100, w: 200, h: 200 } }).split("\n")).toHaveLength(1);
});
