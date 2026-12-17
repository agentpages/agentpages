import { expect, test } from "vitest";
import { WHOLE_BOARDS } from "./support/board-stage.ts";
import { BOARDS, boardWith, element, idsOn, shapeAt, stored } from "./support/board.ts";
import { insertAt, invalid, merging, opened, personPuts, personWrites, readingOf, saying, updateOf } from "./support/things-live.ts";
import { bothAfterBroken, ODD, wrongAfterBroken } from "./support/hostile.ts";
import { refusalOf } from "./support/prose-live.ts";
import type { Random } from "./support/random.ts";

const at = (id: string): object => ({ element: id });

const plan = (): ReturnType<typeof boardWith> =>
  boardWith(shapeAt("a", [0, 0]), shapeAt("b", [300, 0]), element("g", "group", { holds: [element("c", "sticky")] }), element("l", "line", { from: at("a"), to: at("b") }));

/** What a board says to an update that somebody makes of it. */
const merged = (make: (board: ReturnType<typeof plan>) => Uint8Array): unknown => {
  const board = plan();
  return refusalOf(BOARDS.model.merge(board, { update: make(board), by: { id: "agent" } }));
};

const WRITES: [string, { put: Record<string, unknown>; refusal: object }][] = [
  ["a number that is none", { put: { "a/at": [Number.NaN, 0] }, refusal: invalid("attribute_value", saying(/^elements a: at is /u)) }],
  ["a number without end", { put: { "a/size": [Infinity, 10] }, refusal: invalid("attribute_value", saying(/^elements a: size is .*\[200,160\]/u)) }],
  ["a whole number that is too long to count with", { put: { "a/at": [10n, 0n] }, refusal: invalid("attribute_value", saying(/^elements a: at is /u)) }],
  ["an end with more in it", { put: { "l/to": { element: "b", x: 1 } }, refusal: invalid("attribute_value", saying(/^elements l: to is /u)) }],
  ["an end that says nothing", { put: { "l/to": null }, refusal: invalid("attribute_value", saying(/^elements l: to is null/u)) }],
  ["points with markup", { put: { "n/kind": "pen", "n/points": "0,0 <b>" }, refusal: invalid("attribute_value", saying(/^elements n: points is /u)) }],
  ["a kind by the name of what every object has", { put: { "n/kind": "constructor" }, refusal: invalid("attribute_value", saying(/^elements n: kind is "constructor"/u)) }],
  ["a property by the name of what every object has", { put: { "a/__proto__": "x" }, refusal: invalid("attribute_unknown", saying(/^elements a: There is no __proto__ here/u)) }],
  ["a file that is an address", { put: { "n/kind": "picture", "n/file": "https://a.io/x.png" }, refusal: invalid("attribute_value", saying(/^elements n: file is /u)) }],
];

test.each(WRITES)("[BOARD-11] a merge into a board that brings %s is refused, and says what may be there", (_name, { put, refusal }) => {
  expect(merged((board) => personPuts(board, put))).toStrictEqual(refusal);
});

test("[BOARD-11] a merge into a board that brings another root is refused", () => {
  expect(merged((board) => personWrites(board, { slide: { background: "red" } }))).toStrictEqual(invalid("update_form", "There is no root slide here. There are: elements."));
});

test.each(ODD)("[BOARD-11] a merge into a board that brings %s is refused", (_name, write) => {
  expect(merged((board) => updateOf(opened(board), write))).toStrictEqual(invalid("update_form", saying(/^The update is not one of this model/u)));
});

test("[BOARD-9] groups that are put in each other are parted, and what is in what holds nothing stands beside it", () => {
  const board = plan();
  merging(board, personPuts(board, { "h/kind": "group", "h/place": { order: "V", parent: "g" } }));
  merging(board, personPuts(board, { "g/place": { order: "V", parent: "h" } }), personPuts(board, { "b/place": { order: "V", parent: "a" } }));
  const { elements, parentOf } = readingOf(board);

  expect([...elements.keys()].toSorted()).toStrictEqual(["a", "b", "c", "g", "h", "l"]);
  expect(["g", "h"].map(parentOf)).toContain(null);
  expect([parentOf("b"), parentOf("c")]).toStrictEqual([null, "g"]);
});

test("[BOARD-12] an element whose id is a name that every object has is bound to as any other", () => {
  const board = boardWith(shapeAt("__proto__", [0, 0]), shapeAt("constructor", [300, 0]), element("toString", "line", { from: at("__proto__"), to: at("constructor") }));

  expect(idsOn(board)).toStrictEqual(["__proto__", "constructor", "toString"]);
});

/** What a board reads as once two people's updates came with bytes changed. */
const afterBroken = (random: Random): string[] => {
  const board = { ...plan(), of: WHOLE_BOARDS };
  const line = personPuts(board, { "a/at": [5, 5], "m/kind": "line", "m/place": { order: "V", parent: "g" }, "m/from": at("c"), "m/to": { x: 3, y: 4 } });
  const place = personPuts(board, { "a/at": [9, 9], "a/place": { order: "Z", parent: "g" }, "l/to": at("c") });
  return bothAfterBroken(board, { updates: [line, place], last: (document) => { stored(document, insertAt("elements", element("last", "sticky"))); }, random });
};

test("[BOARD-11] [LIVE-3] an update of a board with bytes changed is refused or merges, and the Store and everyone who has the updates have the same", () => {
  expect(wrongAfterBroken(78, afterBroken)).toStrictEqual({ different: [], stuck: [] });
});
