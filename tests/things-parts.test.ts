import { createIds, faultMessage, FLAG, hashOf, idsWithin, isSame, jsonFrom, listOf, type NewThing, oneOf, type OrderStep, type PropertyFault, renamedThings, reordering, steppedTo, thingsFrom, thingsFromText, type ThingTarget, unknownFault, written } from "@agentpages/things";
import { expect, test } from "vitest";
import { seeded } from "./support/random.ts";

const ALL = ["a", "b", "c", "d"];

const STEPS: [OrderStep, string[], ThingTarget][] = [
  ["forward", ["b"], { side: "after", of: "c" }],
  ["forward", ["a", "b"], { side: "after", of: "c" }],
  ["forward", ["b", "d"], { side: "end", in: "g" }],
  ["back", ["c"], { side: "before", of: "b" }],
  ["back", ["c", "d"], { side: "before", of: "b" }],
  ["back", ["a", "c"], { side: "start", in: "g" }],
  ["front", ["a"], { side: "end", in: "g" }],
  ["rear", ["c"], { side: "start", in: "g" }],
];

test.each(STEPS)("[THING-2] a step %s of %j is one place among what they stand with, or stays in what holds them", (...[step, ids, at]) => {
  expect(steppedTo(step, { all: ALL, ids, parent: "g" })).toStrictEqual(at);
});

const MOVES: [string[], ThingTarget][] = [
  [["b"], { side: "after", of: "c" }],
  [["b"], { side: "before", of: "a" }],
  [["c", "b"], { side: "after", of: "a" }],
  [["b"], { side: "start" }],
  [["b"], { side: "end" }],
];

test.each(MOVES)("[THING-3] %j goes to %j with one move", (...[ids, at]) => {
  expect(reordering(ALL, { root: "elements", ids, at })).toStrictEqual([{ op: "move", root: "elements", ids, at }]);
});

const STAYS: [string[], ThingTarget][] = [
  [["b"], { side: "after", of: "a" }],
  [["b"], { side: "before", of: "c" }],
  [["b", "c"], { side: "after", of: "a" }],
  [["a"], { side: "start" }],
  [["d"], { side: "end" }],
];

test.each(STAYS)("[THING-3] %j is at %j already, and nothing moves it", (...[ids, at]) => {
  expect(reordering(ALL, { root: "elements", ids, at })).toStrictEqual([]);
});

test("[THING-1] new ids are none of those that are taken, nor one another", () => {
  const free = createIds([], seeded(3))();
  const next = createIds([free], seeded(3))();
  const rolls = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5].values();
  const newId = createIds([], () => Number(rolls.next().value));

  expect(`${free} ${next}`).toMatch(/^[a-z][a-z2-9]{4} [a-z][a-z2-9]{4}$/u);
  expect(next).not.toBe(free);
  expect(newId()).not.toBe(newId());
});

const GROUP: NewThing = { id: "g", kind: "group", set: { name: "One" }, holds: [{ id: "a", kind: "text" }, { kind: "text" }] };

const LINE: NewThing = { id: "l", kind: "line", set: { from: { element: "a", side: "left" }, to: { element: "z" }, at: { x: 1, y: 2 }, none: null, odd: { element: 3 }, word: "a" } };

test("[BOARD-12] a copy has ids of its own, and a line in it is bound to the copy of what it was bound to", () => {
  expect(idsWithin([GROUP, LINE])).toStrictEqual(["g", "a", "l"]);
  expect(renamedThings([GROUP, LINE], (id) => `${id}2`)).toStrictEqual([
    { id: "g2", kind: "group", set: { name: "One" }, holds: [{ id: "a2", kind: "text", set: {}, holds: [] }, { id: "2", kind: "text", set: {}, holds: [] }] },
    { id: "l2", kind: "line", set: { ...LINE.set, from: { element: "a2", side: "left" } }, holds: [] },
  ]);
});

const nested = (deep: number): object => (deep === 0 ? { kind: "text" } : { kind: "group", holds: [nested(deep - 1)] });

test("[THING-10] things from elsewhere are read when each has the form of a thing, and else none of them is", () => {
  const others = [undefined, "a", {}, [{ id: "a" }], [{ kind: "text", style: {} }], [{ kind: "group", holds: [{}] }], [nested(500)]];

  expect([thingsFrom([GROUP, LINE]), thingsFrom([nested(20)])]).toStrictEqual([[GROUP, LINE], [nested(20)]]);
  expect(others.map(thingsFrom)).toStrictEqual(Array.from(others, () => void 0));
  expect(["[", "3", JSON.stringify([GROUP])].map(thingsFromText)).toStrictEqual([undefined, undefined, [GROUP]]);
  expect(["[", "3"].map(jsonFrom)).toStrictEqual([undefined, 3]);
});

test("[THING-10] a rule allows what it says and nothing that only looks like it", () => {
  const [pair, letter] = [listOf(oneOf("a", "b"), 2), written(".", "a letter")];

  expect([[], ["a"], ["a", "b"], ["a", "c"], ["a", "a", "a"], "a"].map(pair.allows)).toStrictEqual([false, true, true, false, false, false]);
  expect(["a", "\u{1F600}", "ab", "", ["a"]].map(letter.allows)).toStrictEqual([true, true, false, false, false]);
  expect([true, false, "true", null].map(FLAG.allows)).toStrictEqual([true, true, false, false]);
  expect([pair.allowed, letter.allowed, FLAG.allowed]).toStrictEqual(["a list of 1 to 2, each a, b", "a letter", "true, false"]);
});

const FAULT: PropertyFault = { code: "style_unknown", property: "colour", received: "1", allowed: "color, top" };

test("[THING-10] a property of a look that there is not is told with those that there are", () => {
  expect(unknownFault({ code: "style_unknown", names: ["color", "top"] }, ["colour", 1])).toStrictEqual(FAULT);
  expect(faultMessage(FAULT)).toBe("There is no colour here. There are: color, top.");
  expect(faultMessage({ ...FAULT, code: "style_value" })).toBe("colour is 1, and takes color, top.");
});

test("[THING-13] a hash is of contents, and contents are the same whatever the order of their names", () => {
  expect(hashOf({ a: 1 })).toMatch(/^[0-9a-f]{8}$/u);
  expect([hashOf({ a: 1 }), hashOf({ a: 2 })]).toStrictEqual([hashOf({ a: 1 }), expect.not.stringContaining(hashOf({ a: 1 }))]);
  expect([isSame({ a: 1, b: [2] }, { b: [2], a: 1 }), isSame({ a: 1 }, { a: 1, b: 2 }), isSame([1], [2])]).toStrictEqual([true, false, false]);
});
