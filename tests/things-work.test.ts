import { type KindRule, liveThings, type Thing, treeOf } from "@agentpages/things";
import { expect, test } from "vitest";
import { agentDoes, entriesOf, invalid, merging, personPuts, readingOf, saying, thing } from "./support/things-live.ts";
import { refusalOf } from "./support/prose-live.ts";
import { grouped, shape, sheetWith, SHEETS } from "./support/sheets.ts";

const LONGEST = "z".repeat(1024);

test("[THING-2] an order is at most 1,024 characters", () => {
  const sheet = grouped();
  const write = (order: string): unknown => refusalOf(SHEETS.model.merge(sheet, personPuts(sheet, { "a/place": { order } })));

  expect([write(LONGEST), write(`${LONGEST}z`)]).toStrictEqual(["done", invalid("attribute_value", expect.stringContaining("at most 1024 letters and digits"))]);
});

const ENDS: [string, "start" | "end", string][] = [
  ["end", "start", LONGEST],
  ["start", "end", `${"0".repeat(1023)}1`],
];

test.each(ENDS)("[THING-2] an edit that finds no order left at the %s says what to move first, and then it can be made", (...[side, other, order]) => {
  const sheet = grouped();
  merging(sheet, personPuts(sheet, { "a/place": { order } }));
  const insert = { op: "insert", root: "elements", things: [thing("n")], at: { side } };

  expect(refusalOf(SHEETS.model.edit(sheet, [insert]))).toStrictEqual({ error: "LimitExceeded", code: "limit", message: "There is no place left beside a. Move a elsewhere first, such as to the other end of what it is in, and then do this again." });
  agentDoes(sheet, { op: "move", root: "elements", ids: ["a"], at: { side: other } }, insert);
  expect(shape(sheet)).toBe({ end: "a g(b c) d n", start: "n g(b c) d a" }[side]);
});

test("[THING-2] between two orders that leave no room the longer one is named", () => {
  const sheet = sheetWith(thing("a"), thing("b"));
  merging(sheet, personPuts(sheet, { "a/place": { order: "V" }, "b/place": { order: `V${"0".repeat(1022)}1` } }));

  expect(refusalOf(SHEETS.model.edit(sheet, [{ op: "insert", root: "elements", things: [thing("n")], at: { side: "after", of: "a" } }]))).toMatchObject({ code: "limit", message: saying(/beside b\. Move b elsewhere/u) });
});

test("[THING-2] a 1,023-character prefix ending in 1 and 3 admits 2 without a false limit refusal", () => {
  const prefix = "V".repeat(1023);
  const sheet = sheetWith(thing("a"), thing("b"));
  merging(sheet, personPuts(sheet, { "a/place": { order: `${prefix}1` }, "b/place": { order: `${prefix}3` } }));
  agentDoes(sheet, { op: "insert", root: "elements", things: [thing("n")], at: { side: "after", of: "a" } });

  expect(shape(sheet)).toBe("a n b");
  expect(entriesOf(sheet, "elements")).toMatchObject({ "n/place": { order: `${prefix}2` } });
});

/** Things that nobody made, each in the next and the last in none, as entries. */
const ghosts = (count: number): Record<string, unknown> =>
  Object.fromEntries(Array.from({ length: count }, (_, at) => [`x${String(at)}/place`, { ...(at + 1 < count && { parent: `x${String(at + 1)}` }), order: "Z" }]));

const under = (count: number): string => {
  const sheet = sheetWith(thing("a"), thing("b"), thing("n"));
  merging(sheet, personPuts(sheet, { ...ghosts(count), "a/place": { order: "A" }, "b/place": { order: "Y" }, "n/place": { parent: "x0", order: "B" } }));
  return shape(sheet);
};

test("[THING-6] what is under 64 things that are not there stands where the outermost of them would, and under 65 by its own order", () => {
  expect([under(64), under(65)]).toStrictEqual(["a b n", "a n b"]);
});

/** Things by their id, and how many times one was looked up. */
class Counted extends Map<string, Thing> {
  gets = 0;

  override get(id: string): Thing | undefined {
    this.gets += 1;
    return super.get(id);
  }
}

const noFault = (): undefined => {};

const GROUPS: ReadonlyMap<string, KindRule> = new Map([["group", { holds: new Set(["group"]), fault: noFault }]]);

const groupIn = (id: string, { parent, isGone = false }: { parent: string; isGone?: boolean }): [string, Thing] => [id, { id, kind: "group", place: { parent, order: "V" }, isGone, properties: new Map() }];

test("[THING-6] the way up from many things under a long chain of those that are not there is gone once", () => {
  const chain = Array.from({ length: 2000 }, (_, at) => groupIn(`x${String(at)}`, { parent: `x${String(at + 1)}`, isGone: true }));
  const things = new Counted([...chain, ...Array.from({ length: 1000 }, (_, at) => groupIn(`s${String(at)}`, { parent: "x0" }))]);

  expect(treeOf({ things, kinds: GROUPS }).childrenOf(null)).toHaveLength(1000);
  expect(things.gets).toBeLessThan(100);
});

test("[THING-7] a ring of many things is found by passing each of them a few times", () => {
  const passed: string[] = [];
  const seen = ([id, held]: [string, Thing]): [string, Thing] => [id, { ...held, get id() { passed.push(id); return id; } }];
  const ring = Array.from({ length: 1000 }, (_, at) => seen(groupIn(`a${String(at)}`, { parent: `a${String((at + 1) % 1000)}` })));

  expect(treeOf({ things: new Map(ring), kinds: GROUPS }).childrenOf(null)).toHaveLength(1);
  expect(passed.length).toBeLessThan(20_000);
});

const countedHolds = (items: readonly string[]): { holds: Set<string>; asked: () => number } => {
  let count = 0;
  const holds = new Set(items);
  const has = holds.has.bind(holds);
  holds.has = (kind: string): boolean => {
    count += 1;
    return has(kind);
  };
  return { holds, asked: () => count };
};

test("[THING-7] many rings that one merge makes are opened at once", () => {
  const { holds, asked } = countedHolds(["group"]);
  const rule = { kinds: new Map([["group", { holds, fault: noFault }]]), most: 1000 };
  const groups = { ...sheetWith(), of: { ...liveThings({ things: new Map([["elements", rule]]), values: new Map() }, { read: () => null, plan: () => ({ ops: [], answer: () => null }) }), read: () => null } };
  const pairs = Array.from({ length: 200 }, (_, at) => [`a${String(at)}`, `b${String(at)}`] as const);
  const put: Record<string, unknown> = Object.fromEntries<unknown>(pairs.flatMap(([one, other]) => [[`${one}/kind`, "group"], [`${other}/kind`, "group"], [`${one}/place`, { parent: other, order: "V" }], [`${other}/place`, { parent: one, order: "V" }]]));

  expect(merging(groups, personPuts(groups, put))).toHaveLength(1);
  expect(asked()).toBeLessThan(5 * 400);
});

test("[THING-7] when things that went back are in each other again, all that the merge moved goes back", () => {
  const sheet = sheetWith(thing("x", { kind: "group", holds: [thing("a", { kind: "group" })] }), thing("b", { kind: "group" }), thing("m"));
  const was = shape(sheet);
  const update = personPuts(sheet, { "a/place": { parent: "b", order: "V" }, "b/place": { parent: "a", order: "V" }, "x/place": { parent: "a", order: "W" }, "m/place": { parent: "b", order: "W" } });

  expect(merging(sheet, update)).toStrictEqual([["Two moves put things into each other, so these went back to where they were: a, b, m, x."]]);
  expect([shape(sheet), readingOf(sheet).elements.length]).toStrictEqual([was, 3]);
});
