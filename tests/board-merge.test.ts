import { BOARD_FILLS, type BoardOp, type NewBoardElement } from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { arrow, editBoard, look, startBoard, sticky } from "./support/board-agent.ts";
import { entriesOf, merging, personPuts } from "./support/things-live.ts";

const small = fc.integer({ min: -400, max: 400 });
const side = fc.integer({ min: 1, max: 800 });
const notes = fc.array(fc.record({ at: fc.tuple(small, small), size: fc.tuple(side, side), text: fc.string(), fill: fc.constantFrom(...BOARD_FILLS) }), { minLength: 2, maxLength: 9 });

const target = { element: "s0" };
const operations: fc.Arbitrary<BoardOp> = fc.oneof(
  fc.string().map((text): BoardOp => ({ op: "set", target, set: { text } })),
  fc.record({ x: small, y: small }).map((at): BoardOp => ({ op: "place", target, at })),
  fc.constantFrom<BoardOp>(
    { op: "copy", target: { where: {} } },
    { op: "move", target, to: { element: "g" }, side: "end" },
    { op: "set", target: { element: "l" }, set: { from: { x: 5, y: 8 }, to: "s0" } },
    { op: "place", target: { where: {} }, at: { free: true }, arrange: { as: "flow" } },
  ),
);

const batch = (elements: NewBoardElement[], ops: BoardOp[]): BoardOp[] => [
  { op: "insert", elements: [...elements, { id: "g", kind: "group" }, { ...arrow("s0", "s1"), id: "l" }] },
  ...ops, { op: "delete", target: { element: "s1" }, force: true },
];

test("[BOARD-2] [BOARD-9] 200 accepted batches merge with a concurrent writer and their entries pass merge admission", () => {
  fc.assert(fc.property(notes, fc.array(operations, { maxLength: 5 }), (values, ops) => {
    const board = startBoard(sticky("base"));
    const concurrent = personPuts(board, { "base/text": "from a person" });
    editBoard(board, ...batch(values.map((value, i) => ({ ...sticky(`s${String(i)}`), ...value })), ops));
    expect(merging(board, concurrent)).toStrictEqual([[]]);
    expect(look(board)).toContain("from a person");
    const replica = startBoard();
    const written = entriesOf(board, "elements");
    expect(merging(replica, personPuts(replica, written))).toStrictEqual([[]]);
    expect(entriesOf(replica, "elements")).toStrictEqual(written);
    expect(look(replica)).toBe(look(board));
  }), { numRuns: 200 });
});
