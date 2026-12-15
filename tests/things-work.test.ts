import { chance, type KindRule, liveThings, opsFrom, type Thing, treeOf } from "@agentpages/things";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { agentDoes, entriesOf, invalid, merging, opened, personPuts, readingOf, saying, thing, updateOf } from "./support/things-live.ts";
import { MAX_UPDATE_BYTES, refusalOf, worked } from "./support/prose-live.ts";

const withEdit = (edit: unknown): { edit: unknown; maxUpdateBytes: number } => ({ edit, maxUpdateBytes: MAX_UPDATE_BYTES });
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

  expect(refusalOf(SHEETS.model.edit(sheet, withEdit([insert])))).toStrictEqual({ error: "LimitExceeded", code: "limit", message: "There is no place left beside a. Move a elsewhere first, such as to the other end of what it is in, and then do this again." });
  agentDoes(sheet, { op: "move", root: "elements", ids: ["a"], at: { side: other } }, insert);
  expect(shape(sheet)).toBe({ end: "a g(b c) d n", start: "n g(b c) d a" }[side]);
});

const insertBetween = (first: string, second: string): unknown => {
  const sheet = sheetWith(thing("a"), thing("b"));
  merging(sheet, personPuts(sheet, { "a/place": { order: first }, "b/place": { order: second } }));
  return refusalOf(SHEETS.model.edit(sheet, withEdit([{ op: "insert", root: "elements", things: [thing("n")], at: { side: "after", of: "a" } }])));
};

test("[THING-2] between two orders that leave no room the longer one is named, or the earlier one on a tie", () => {
  expect(insertBetween("V", `V${"0".repeat(1022)}1`)).toMatchObject({ code: "limit", message: saying(/beside b\. Move b elsewhere/u) });
  expect(insertBetween(`V${"z".repeat(1023)}`, "W")).toMatchObject({ code: "limit", message: saying(/beside a\. Move a elsewhere/u) });
  expect(insertBetween(`V${"0".repeat(1022)}1`, `V${"0".repeat(1022)}2`)).toMatchObject({ code: "limit", message: saying(/beside a\. Move a elsewhere/u) });
});

test("[THING-2] a 1,023-character prefix ending in 1 and 3 admits 2 without a false limit refusal", () => {
  const prefix = "V".repeat(1023);
  const sheet = sheetWith(thing("a"), thing("b"));
  merging(sheet, personPuts(sheet, { "a/place": { order: `${prefix}1` }, "b/place": { order: `${prefix}3` } }));
  agentDoes(sheet, { op: "insert", root: "elements", things: [thing("n")], at: { side: "after", of: "a" } });

  expect(shape(sheet)).toBe("a n b");
  expect(entriesOf(sheet, "elements")).toMatchObject({ "n/place": { order: `${prefix}2` } });
  const short = "V".repeat(1022);
  const sheet2 = sheetWith(thing("a"), thing("b"));
  merging(sheet2, personPuts(sheet2, { "a/place": { order: `${short}1` }, "b/place": { order: `${short}3` } }));
  agentDoes(sheet2, { op: "insert", root: "elements", things: [thing("n")], at: { side: "after", of: "a" } });
  expect(shape(sheet2)).toBe("a n b");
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

test("[THING-6] [THING-7] orphans inside an alive parent, nested gone parents, id 'undefined', and ring opening order", () => {
  const nested = thing("g", { kind: "group", holds: [thing("n1"), thing("n2"), thing("h1", { kind: "group", holds: [thing("d1")] }), thing("h2", { kind: "group", holds: [thing("d2")] })] });
  const sheet = sheetWith(thing("outer", { kind: "group", holds: [thing("a"), nested, thing("b")] }));
  merging(sheet, personPuts(sheet, {
    "a/place": { parent: "outer", order: "B" },
    "g/place": { parent: "outer", order: "M" },
    "b/place": { parent: "outer", order: "Z" },
    "n1/place": { parent: "g", order: "A" },
    "n2/place": { parent: "g", order: "C" },
    "h1/place": { parent: "g", order: "Z" },
    "h2/place": { parent: "g", order: "D" },
    "d1/place": { parent: "h1", order: "A" },
    "d2/place": { parent: "h2", order: "Z" },
    "g/gone": true,
    "h1/gone": true,
    "h2/gone": true,
  }));
  expect(shape(sheet)).toBe("outer(a n1 n2 d2 d1 b)");

  const undefTree = treeOf({
    things: new Map([
      ["undefined", { id: "undefined", kind: "group", place: { order: "A" }, isGone: false, properties: new Map() }],
      ["child", { id: "child", kind: "group", place: { parent: "undefined", order: "B" }, isGone: false, properties: new Map() }],
      ["top", { id: "top", kind: "group", place: { order: "C" }, isGone: false, properties: new Map() }],
    ]),
    kinds: GROUPS,
  });
  expect(undefTree.childrenOf(null).map(({ thing: { id } }) => id)).toStrictEqual(["undefined", "top"]);
  expect(undefTree.childrenOf("undefined").map(({ thing: { id } }) => id)).toStrictEqual(["child"]);

  const ringTree = treeOf({ things: new Map([groupIn("z", { parent: "a" }), groupIn("a", { parent: "z" })]), kinds: GROUPS });
  expect(ringTree.childrenOf(null).map(({ thing: { id } }) => id)).toStrictEqual(["a"]);
  expect(ringTree.childrenOf("a").map(({ thing: { id } }) => id)).toStrictEqual(["z"]);
});

const updateIn = (change: { update: Uint8Array } | null): Uint8Array => change?.update ?? new Uint8Array();

test("[THING-1] [THING-5] [THING-6] unholdable kind refusal, single-value root edit, and removing a gone-only entry", () => {
  const kinds = new Map<string, KindRule>([
    ["group", { holds: new Set(["group"]), fault: noFault }],
    ["solo", { holds: new Set(), fault: noFault }],
  ]);
  const { model } = liveThings({ things: new Map([["elements", { kinds, most: 10 }]]), values: new Map([["meta", noFault]]) }, { read: () => null, plan: (input) => ({ ops: opsFrom(input), answer: () => null }) });
  const doc = { session: "s", parts: [] as Uint8Array[] };
  expect(refusalOf(model.edit(doc, withEdit([{ op: "insert", root: "elements", things: [{ id: "g", kind: "group", holds: [{ id: "s", kind: "solo" }] }], at: { side: "end" } }])))).toMatchObject({
    code: "parent_unfit",
    message: "g is a group and holds no solo. A solo stands in nothing.",
  });
  const { change } = worked(model.edit(doc, withEdit([{ op: "set", root: "meta", set: { title: "hi" } }])));
  const metaDoc = new Y.Doc();
  Y.applyUpdate(metaDoc, updateIn(change));
  expect(metaDoc.getMap("meta").get("title")).toBe("hi");
  const sheet = sheetWith(thing("a"));
  const yjs = opened(sheet);
  merging(sheet, updateOf(yjs, () => { yjs.getMap("elements").set("ghost/gone", true); }));
  expect(merging(sheet, updateOf(yjs, () => { yjs.getMap("elements").delete("ghost/gone"); }))).toStrictEqual([[]]);
  const random = chance(new Y.Doc(), { session: "seed", parts: [] });
  expect([random(), random()]).toStrictEqual([0.5383818079717457, 0.787725243717432]);
});
