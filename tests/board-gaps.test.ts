import type { BoardArrange, BoardBox } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { apart, boxOn } from "./support/board.ts";
import { arrow, editBoard, positions, startBoard, sticky } from "./support/board-agent.ts";

const LABELS = ["yes", "needs another look from legal", "when the customer has not paid within thirty days of the invoice that we sent, and did not answer", "two\nlines"];

const boxThere = (board: ReturnType<typeof startBoard>, id: string): BoardBox => {
  const box = boxOn(board, id);
  if (box === undefined) throw new Error(`There is no ${id}.`);
  return box;
};

/** The box of the words of a line as a view draws them: 14 high, at most 220 wide, with 6 at each side. */
const labelBox = (text: string, { x, y, w, h }: BoardBox): BoardBox => {
  const widths = text.split("\n").map((line) => line.length * 14 * 0.55);
  const [width, height] = [Math.min(220, Math.max(...widths)) + 12, widths.reduce((rows, one) => rows + Math.ceil(one / 220), 0) * 14 * 1.3];
  return { x: x + w / 2 - width / 2, y: y + h / 2 - height / 2, w: width, h: height };
};

const LAID = LABELS.flatMap((text) => (["right", "down"] as const).flatMap((direction) => [{ gap: 0 }, {}].map((gap) => ({ text, arrange: { as: "flow", direction, ...gap } as const }))));

test.each(LAID)("[BOARD-31] the words $text of a line have room between two boxes that hold long words, in $arrange", ({ text, arrange }) => {
  const board = startBoard();
  const long = "Check the order against what is in stock and ask the warehouse about all that is missing".repeat(3);
  editBoard(board, { op: "insert", elements: [{ kind: "shape", id: "a", text: long }, { kind: "shape", id: "b", text: long }, { ...arrow("a", "b"), id: "l", text }], arrange });
  const [a, b, line] = [boxThere(board, "a"), boxThere(board, "b"), boxThere(board, "l")];
  const label = labelBox(text, line);
  const length = ({ right: "w", down: "h" } as const)[arrange.direction];

  expect([a, b].every((box) => apart(box, label))).toBe(true);
  expect(line[length]).toBeGreaterThanOrEqual(label[length] + 2 * 26);
});

/** A box with so much more on every side. */
const grown = ({ x, y, w, h }: BoardBox, by: number): BoardBox => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by });

const BETWEEN = [arrow("a", "inner"), arrow("inner", "a")].flatMap((line) => [{ line, put: "b", beside: "a" }, { line, put: "a", beside: "b" }]);

test.each(BETWEEN.flatMap((one) => (["right", "left", "below", "above"] as const).map((where) => [one, where] as const)))("[BOARD-31] what is put beside an element leaves room for the words of a line: %j %s", ({ line, put, beside }, where) => {
  const board = startBoard(sticky("a", [0, 0]), { kind: "group", id: "b", holds: [sticky("inner", [900, 900])] }, { ...line, id: "l", text: "look again" });
  editBoard(board, { op: "place", target: { element: put }, at: { beside, side: where, gap: 10 } });
  const label = labelBox("look again", boxThere(board, "l"));

  expect([boxThere(board, "a"), boxThere(board, "inner")].every((box) => apart(grown(box, 30), label))).toBe(true);
});

const YES = { across: 24 + 12 + 60, down: 19 + 60 };

const NEXT: { pair: [string, string]; arrange: BoardArrange; places: number[][] }[] = [
  { pair: ["a", "b"], arrange: { as: "row" }, places: [[0, 0], [200 + YES.across, 0], [400 + 2 * YES.across, 0], [600 + 3 * YES.across, 0]] },
  { pair: ["a", "c"], arrange: { as: "row" }, places: [[0, 0], [240, 0], [480, 0], [720, 0]] },
  { pair: ["c", "b"], arrange: { as: "column" }, places: [[0, 0], [0, 200 + YES.down], [0, 400 + 2 * YES.down], [0, 600 + 3 * YES.down]] },
  { pair: ["a", "b"], arrange: { as: "grid", columns: 2, gap: 0 }, places: [[0, 0], [200 + YES.across, 0], [0, 200], [200 + YES.across, 200]] },
  { pair: ["b", "c"], arrange: { as: "grid", columns: 2, gap: 0 }, places: [[0, 0], [200, 0], [0, 200 + YES.down], [200, 200 + YES.down]] },
  { pair: ["a", "c"], arrange: { as: "grid", columns: 4, gap: 0 }, places: [[0, 0], [200, 0], [400, 0], [600, 0]] },
];

test.each(NEXT)("[BOARD-31] the words of a line between $pair have room in $arrange where they are neighbors", ({ pair: [from, to], arrange, places }) => {
  const board = startBoard();
  editBoard(board, { op: "insert", elements: [...["a", "b", "c", "d"].map((id) => sticky(id)), { ...arrow(from, to), text: "yes" }], arrange });
  expect(positions(board)).toStrictEqual(places);
});

test("[BOARD-31] a flow down leaves room for the height of words, not for their width", () => {
  const board = startBoard();
  editBoard(board, { op: "insert", elements: [sticky("a"), sticky("b"), { ...arrow("a", "b"), text: "when the customer has not paid" }], arrange: { as: "flow", direction: "down" } });
  expect(positions(board)).toStrictEqual([[0, 0], [0, 200 + 37 + 60]]);
});

test("[BOARD-31] a gap stays as it is given where no line with words is between, and where it is more than the words need", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b"), sticky("c"), arrow("a", "b"), { ...arrow("c", "b"), text: "other" }, { ...arrow("a", "c"), text: "yes" });
  editBoard(board, { op: "place", target: { element: "c" }, at: { beside: "a", side: "below", gap: 300 } });
  editBoard(board, { op: "place", target: { element: "b" }, at: { beside: "a", side: "right", gap: 10 } });
  expect(positions(board)).toStrictEqual([[0, 0], [210, 0], [0, 500]]);
  editBoard(board, { op: "place", target: { element: "c" }, at: { beside: "a", side: "below", gap: 10 } });
  expect(positions(board)).toStrictEqual([[0, 0], [210, 0], [0, 279]]);
});
