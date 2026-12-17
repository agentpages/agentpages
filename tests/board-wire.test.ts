import { createBoardDocument } from "@agentpages/board";
import { type BoardAsk, BoardAskSchema, BoardLookSchema, type BoardOp, type BoardView, type Schema, TOOL_SCHEMAS, toolInputSchema, validate } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { MAX_UPDATE_BYTES, refusalOf } from "./support/prose-live.ts";
import { uuid } from "./support/store.ts";
import { saying } from "./support/things-live.ts";

const { board_edit: EDIT, board_read: READ } = TOOL_SCHEMAS;

const ids = { opId: uuid(1), pageId: uuid(2) };

/** What a schema finds wrong, where and in words, or the value when nothing is. */
const told = <T>(schema: Schema<T>, value: unknown): unknown => {
  const result = validate(schema, value);
  return result.ok ? result.value : result.issues.map(({ path = [], message }) => `${path.join(".")}: ${message}`);
};

const OPS: BoardOp[] = [
  {
    op: "insert",
    elements: [
      { id: "a", kind: "shape", text: "Draft" },
      { id: "b", kind: "shape", shape: "diamond", text: "Approved?", size: [1, 20_000] },
      { kind: "line", from: "a", to: "b", head: "end", "stroke-width": "thin", "stroke-style": "dashed" },
      { kind: "line", from: { x: -5, y: 0 }, to: "b" },
      { kind: "group", holds: [{ kind: "pen", at: [-1_000_000, 0], points: "0,0 4,-2", color: "blue" }, { kind: "picture", file: "f1", alt: "" }] },
    ],
    arrange: { as: "flow", direction: "right", gap: 0 },
  },
  { op: "insert", elements: [{ kind: "sticky", fill: "none", "text-size": "xl", "text-align": "right" }], arrange: { as: "grid", columns: 4 }, at: { beside: "k3f9a", side: "below", gap: 8 }, in: "g" },
  { op: "place", target: { element: "m2p4q" }, at: { x: -10, y: 20 }, arrange: { as: "row" } },
  { op: "place", target: { where: {} }, at: { free: true }, arrange: { as: "tidy" } },
  { op: "set", target: { where: { kind: "sticky", fill: "yellow", in: "g", text: "Ship" } }, set: { text: "Ship v2", fill: "green", size: [320, 160] } },
  { op: "move", target: { elements: ["a", "b"] }, to: { element: "g1" }, side: "end" },
  { op: "move", target: { element: "a" }, to: { board: true }, side: "start" },
  { op: "copy", target: { element: "a" } },
  { op: "delete", target: { element: "a" }, ifHash: "9c1e22aa" },
  { op: "delete", target: { elements: ["a", "b"] }, ifHash: ["9c1e22aa", "9c1e22ab"] },
  { op: "delete", target: { element: "a" }, force: true },
];

const VIEWS: BoardView[] = [{ kind: "board" }, { kind: "element", id: "a" }, { kind: "region", box: { x: -100, y: 0, w: 1, h: 2_000_000 } }, { kind: "search", text: "ship" }];

test("[BOARD-25] [BOARD-27] [BOARD-28] every op and view of the spec is taken as it is, by the tools and by the model", () => {
  const ask: BoardAsk = { ops: OPS, files: ["f1"] };
  const views: BoardView[] = [...VIEWS, { kind: "since", seq: 4 }];
  const was = { kind: "since", was: [Uint8Array.of(1)] };

  expect(told(EDIT.params, { ...ids, ops: OPS })).toStrictEqual({ ...ids, ops: OPS });
  expect(told(BoardAskSchema, ask)).toStrictEqual(ask);
  expect(views.map((view) => told(READ.params, { pageId: ids.pageId, view }))).toStrictEqual(views.map((view) => ({ pageId: ids.pageId, view })));
  expect([...VIEWS, was].map((view) => told(BoardLookSchema, view))).toStrictEqual([...VIEWS, was]);
});

const inserting = (element: object): object => ({ op: "insert", elements: [element] });

const placing = (more: object): object => ({ op: "place", target: { element: "a" }, at: { free: true }, ...more });

const WRONG: [string, object, unknown[]][] = [
  ["an op that there is not", { op: "paint" }, [expect.stringMatching(/^ops\.0\.op: must be .*"insert"/u)]],
  ["a kind that there is not", inserting({ kind: "frame" }), [expect.stringMatching(/^ops\.0\.elements\.0\.kind: must be .*"sticky"/u)]],
  ["a property that there is not", inserting({ kind: "sticky", colour: "red" }), [expect.stringMatching(/^ops\.0\.elements\.0\.colour: there is no such field/u)]],
  ["a colour that is no name", inserting({ kind: "sticky", fill: "#fff" }), [expect.stringMatching(/^ops\.0\.elements\.0\.fill: must be .*"yellow"/u)]],
  ["what a group holds", inserting({ kind: "group", holds: [{ kind: "text", at: [0.5, 0] }] }), [expect.stringMatching(/^ops\.0\.elements\.0\.holds\.0\.at\.0: must be a whole number/u)]],
  ["a coordinate beyond the board", inserting({ kind: "text", at: [0, 1_000_001] }), [expect.stringMatching(/^ops\.0\.elements\.0\.at\.1: must be a whole number/u)]],
  ["a side of nothing", inserting({ kind: "text", size: [0, 1] }), [expect.stringMatching(/^ops\.0\.elements\.0\.size\.0: must be a whole number from 1/u)]],
  ["a size of one", inserting({ kind: "text", size: [1] }), [expect.stringMatching(/^ops\.0\.elements\.0\.size: must be a pair of width and height/u)]],
  ["a size of three", inserting({ kind: "text", size: [1, 1, 1] }), [expect.stringMatching(/^ops\.0\.elements\.0\.size: must be a pair of width and height/u)]],
  ["an element at of one coordinate", inserting({ kind: "sticky", at: [1] }), [expect.stringMatching(/^ops\.0\.elements\.0\.at: must be a pair of coordinates, such as \[120, -80\]/u)]],
  ["a group holding null", inserting({ kind: "group", holds: [null] }), [expect.stringMatching(/^ops\.0\.elements\.0\.holds\.0: must be an element/u)]],
  ["a target of no form", { op: "copy", target: { id: "a" } }, [expect.stringMatching(/^ops\.0\.target: must be /u)]],
  ["a blank where text", { op: "copy", target: { where: { text: " " } } }, [expect.stringMatching(/^ops\.0\.target\.where\.text: must be non-blank text/u)]],
  ["a spot of no form", placing({ at: { x: 1 } }), [expect.stringMatching(/^ops\.0\.at\.y: missing\./u)]],
  ["a spot with unknown form", placing({ at: { wrong: 1 } }), [expect.stringMatching(/^ops\.0\.at: must be /u)]],
  ["a gap below nothing", placing({ arrange: { as: "row", gap: -1 } }), [expect.stringMatching(/^ops\.0\.arrange\.gap: must be a whole number from 0/u)]],
  ["a grid without columns", placing({ arrange: { as: "grid", columns: 0 } }), [expect.stringMatching(/^ops\.0\.arrange\.columns: must be a whole number from 1/u)]],
  ["a set of a place", { op: "set", target: { element: "a" }, set: { at: [0, 0] } }, [expect.stringMatching(/^ops\.0\.set\.at: there is no such field/u)]],
  ["a move to no place", { op: "move", target: { element: "a" }, to: { id: "b" }, side: "end" }, [expect.stringMatching(/^ops\.0\.to: must be /u)]],
];

test.each(WRONG)("[BOARD-25] %s is refused, with where it is and what may stand there", (...[, op, issues]) => {
  expect(told(EDIT.params, { ...ids, ops: [op] })).toStrictEqual(issues);
});

const setting = (set: unknown): unknown => told(EDIT.params, { ...ids, ops: [{ op: "set", target: { element: "a" }, set }] });

test("[BOARD-25] an end of a line is an id or a point, and words are a text that is not too long", () => {
  expect([setting({ from: { element: "b" } }), setting({ text: "a".repeat(4001) }), setting({ points: "1" }), setting({ alt: "a".repeat(1025) }), setting(null), setting("bad")]).toStrictEqual([
    [expect.stringMatching(/^ops\.0\.set\.from: must be /u)],
    [expect.stringMatching(/^ops\.0\.set\.text: must be at most 4000 characters/u)],
    [expect.stringMatching(/^ops\.0\.set\.points: must be steps such as "0,0 4,2"/u)],
    [expect.stringMatching(/^ops\.0\.set\.alt: must be at most 1024 characters/u)],
    [expect.stringMatching(/^ops\.0\.set: /u)],
    [expect.stringMatching(/^ops\.0\.set: /u)],
  ]);
  expect([
    told(BoardAskSchema, { ops: [{ op: "set", target: { element: "a" }, set: { from: 1 } }], files: [] }),
    told(BoardAskSchema, { ops: [{ op: "copy", target: 1 }], files: [] }),
    told(BoardAskSchema, { ops: [placing({ at: 1 })], files: [] }),
    told(BoardAskSchema, { ops: [{ op: "move", target: { element: "a" }, to: 1, side: "end" }], files: [] }),
  ]).toStrictEqual([
    ["ops.0.set.from: Expected the id of an element or { x, y }"],
    ["ops.0.target: Expected { element }, { elements } or { where }"],
    ["ops.0.at: Expected { x, y }, { beside, side, gap? } or { free: true }"],
    ["ops.0.to: Expected { element } or { board: true }"],
  ]);
  expect(toolInputSchema("board_edit")).toMatchObject({
    properties: {
      ops: {
        type: "array",
        items: { properties: { elements: { items: { properties: { size: { type: "array", prefixItems: [{ type: "integer" }, { type: "integer" }], minItems: 2, maxItems: 2, items: false } } } } } },
      },
    },
  });
});

const nested = (levels: number): object => Array.from({ length: levels }).reduce<object>((held) => ({ kind: "group", holds: [held] }), { kind: "group" });

test("[BOARD-2] [BOARD-25] an edit takes up to 100 ops and refuses 101", () => {
  const one = { op: "set", target: { element: "a" }, set: { fill: "blue" } };
  const hundred = Array.from({ length: 100 }, () => one);
  const more = [...hundred, one];

  expect(told(EDIT.params, { ...ids, ops: hundred })).toStrictEqual({ ...ids, ops: hundred });
  expect(told(EDIT.params, { ...ids, ops: more })).toStrictEqual(["ops: at most 100 ops in an edit, and the others in the next one"]);
  expect(told(BoardAskSchema, { ops: more, files: [] })).toStrictEqual(["ops: Expected at most 100 ops in an edit, and the others in the next one"]);
});

test("[BOARD-9] [BOARD-25] elements far deeper in each other than a board holds are refused before they are looked through", () => {
  expect(told(BoardAskSchema, { ops: [inserting(nested(63))], files: [] })).toStrictEqual({ ops: [inserting(nested(63))], files: [] });
  expect(told(EDIT.params, { ...ids, ops: [inserting(nested(60_000))] })).toStrictEqual(["ops: elements at most 64 deep in each other"]);
});

const reading = (view: object): unknown => told(READ.params, { pageId: ids.pageId, view });

test("[BOARD-25] views of no form are refused", () => {
  expect([reading({ kind: "outline" }), reading({ kind: "region", box: { x: 0, y: 0, w: 0, h: 1 } }), reading({ kind: "search", text: " " })]).toStrictEqual([
    [expect.stringMatching(/^view\.kind: must be .*"since"/u)],
    ["view.box.w: must be a whole number from 1 to 2000000, not 0."],
    [expect.stringMatching(/^view\.text: /u)],
  ]);
});

test("[PKG-1] an answer of board_edit names its findings, whatever the size of the boxes, and counts the rest", () => {
  const box = { x: -3_000_000, y: 0, w: 5_000_000, h: 0 };
  const shown = [
    { finding: "overlap", elements: ["a", "b"], boxes: [box, box] },
    { finding: "text_overflow", element: "a", size: [200, 300] },
    { finding: "line_crosses", line: "l", element: "a" },
    { finding: "far", element: "a" },
  ];
  const answer = { seq: 3, text: "@a 9c1e22aa", notices: [], findings: { shown, more: 2 } };

  expect(told(EDIT.result, answer)).toStrictEqual(answer);
  expect(told(READ.result, { seq: 3, text: "" })).toStrictEqual({ seq: 3, text: "" });
});

test("[BOARD-25] model validation sets opIndex only for ops[i] failures and handles root or non-object inputs", () => {
  const { model } = createBoardDocument({ maxElements: 10 });
  const edit = (input: unknown): unknown => refusalOf(model.edit({ session: "s", parts: [] }, { edit: input, by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES }));

  expect(edit(null)).toStrictEqual({ error: "InvalidParams", code: "op_form", message: saying(/^The input:/u) });
  expect(edit({ ops: [{ op: "paint" }], files: [] })).toMatchObject({ code: "op_form", opIndex: 0 });
  expect(edit({ ops: [null], files: [] })).toMatchObject({ code: "op_form", opIndex: 0 });
  expect(edit({ ops: "bad", files: [] })).toStrictEqual({ error: "InvalidParams", code: "op_form", message: saying(/^ops:/u) });
  expect(edit({ ops: [{ op: "set", target: { element: "a" }, set: {} }], files: [1] })).toStrictEqual({ error: "InvalidParams", code: "op_form", message: saying(/^files\[0\]:/u) });
});
