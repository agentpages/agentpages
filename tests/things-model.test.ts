import type { ThingOp, ThingTarget } from "@agentpages/things";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { agentDoes, entriesOf, insertAt, merging, type Open, opened, personDoes, personPuts, readingOf, restoring, thing, updateOf } from "./support/things-live.ts";
import { refusalOf } from "./support/prose-live.ts";
import { seeded } from "./support/random.ts";
import { grouped, shape, shapeOf, sheetWith, SHEETS } from "./support/sheets.ts";

const move = (ids: string[], at: ThingTarget): ThingOp => ({ op: "move", root: "elements", ids, at });

const drop = (...ids: string[]): ThingOp => ({ op: "delete", root: "elements", ids, force: true });

const set = (id: string, properties: Record<string, unknown>): ThingOp => ({ op: "set", root: "elements", id, set: properties });

/** Texts with an order each, as entries. */
const ordered = (orders: Record<string, string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(orders).flatMap(([id, order]): [string, unknown][] => [[`${id}/kind`, "text"], [`${id}/place`, { order }]]));

test("[THING-1] a thing is there when it has a kind and a place and is not gone, and its other entries stay without it", () => {
  const sheet = sheetWith(thing("a"));
  merging(sheet, personPuts(sheet, { "b/kind": "text", "b/color": "#112233", "c/place": { order: "Z" }, "e/kind": "text", "e/place": { order: "Z" }, "e/gone": true }));
  const before = shape(sheet);
  merging(sheet, personPuts(sheet, { "b/place": { order: "Z" } }));

  expect([before, shape(sheet)]).toStrictEqual(["a", "a b"]);
  expect(readingOf(sheet).elements[1]?.set).toStrictEqual({ color: "#112233" });
  expect(Object.keys(readingOf(sheet).hashes)).toStrictEqual(["a", "b"]);
});

test("[THING-2] things stand in the order of their order by code unit, and then of their id", () => {
  const sheet = sheetWith(thing("m"));
  merging(sheet, personPuts(sheet, ordered({ d: "a", c: "Z", b: "Z1", e: "a", f: "9", g: "aV" })));

  expect(shape(sheet).replace("m ", "")).toBe("f c b d e g");
});

const PLACES: [ThingTarget, string][] = [
  [{ side: "start" }, "d a g(b c)"],
  [{ side: "end" }, "a g(b c) d"],
  [{ side: "before", of: "g" }, "a d g(b c)"],
  [{ side: "after", of: "g" }, "a g(b c) d"],
  [{ side: "after", of: "a" }, "a d g(b c)"],
  [{ side: "start", in: "g" }, "a g(d b c)"],
  [{ side: "end", in: "g" }, "a g(b c d)"],
  [{ side: "before", of: "c" }, "a g(b d c)"],
  [{ side: "after", of: "c" }, "a g(b c d)"],
];

test.each(PLACES)("[THING-2] [THING-3] a move to %j writes the place of what moves and nothing else", (at, after) => {
  const sheet = grouped();
  const before = entriesOf(sheet, "elements");
  merging(sheet, personDoes(sheet, move(["d"], at)));
  const now = entriesOf(sheet, "elements");

  expect(shape(sheet)).toBe(after);
  expect(Object.keys(now).filter((key) => JSON.stringify(now[key]) !== JSON.stringify(before[key]))).toStrictEqual(["d/place"]);
});

test("[THING-2] several things move in the order they are named, and one that is named twice moves once", () => {
  const sheet = grouped();
  agentDoes(sheet, move(["d", "b", "a", "d"], { side: "start" }));

  expect(shape(sheet)).toBe("d b a g(c)");
});

test("[THING-2] there is always a place between two things, however often one is put there", () => {
  const sheet = sheetWith(thing("a"), thing("m"), thing("z"));
  const yjs = opened(sheet);
  const random = seeded(5);
  const places: [string, ThingTarget][] = [["m", { side: "after", of: "a" }], ["z", { side: "before", of: "m" }], ["a", { side: "start" }], ["m", { side: "end" }], ["m", { side: "before", of: "z" }], ["z", { side: "end" }]];
  const rounds = Array.from({ length: 50 }, () =>
    places.map(([id, place]) => {
      SHEETS.edit(yjs, { ops: [move([id], place)], random });
      return shapeOf(SHEETS.read(yjs).elements);
    }),
  );

  expect(rounds[0]).toStrictEqual(["a m z", "a z m", "a z m", "a z m", "a m z", "a m z"]);
  expect(new Set(rounds.map(String)).size).toBe(1);
});

test("[THING-2] a thing that goes between two of one order stands between them, and the first of them stays", () => {
  const sheet = sheetWith(thing("a"));
  merging(sheet, personPuts(sheet, ordered({ p: "zz", q: "zz", r: "zz", s: "zzz" })));
  merging(sheet, personDoes(sheet, move(["a"], { side: "after", of: "p" })));
  const entries = entriesOf(sheet, "elements");

  expect(shape(sheet)).toBe("p a q r s");
  expect([entries["p/place"], entries["s/place"]]).toStrictEqual([{ order: "zz" }, { order: "zzz" }]);
});

test("[THING-2] an order grows by a digit in many, not with each thing that is put last", () => {
  const sheet = sheetWith(...Array.from({ length: 20 }, (_each, at) => thing(`t${String(at)}`)));
  Array.from({ length: 20 }, (_each, at) => agentDoes(sheet, move([`t${String(at)}`], { side: "end" })));
  const orders = Object.entries(entriesOf(sheet, "elements")).filter(([key]) => key.endsWith("/place")).map(([, place]) => JSON.stringify(place).length - '{"order":""}'.length);

  expect(Math.max(...orders)).toBeLessThan(6);
  Array.from({ length: 100 }, () => agentDoes(sheet, move(["t0"], { side: "end" })));
  expect(JSON.stringify(entriesOf(sheet, "elements")["t0/place"]).length).toBeLessThan(6 + '{"order":""}'.length);
});

test("[THING-2] people who put things in one place at once nearly always give them different orders", () => {
  const sheet = sheetWith(thing("a"), thing("z"));
  const random = seeded(9);
  const orders = Array.from({ length: 40 }, () => {
    const yjs = opened(sheet);
    SHEETS.edit(yjs, { ops: [move(["z"], { side: "after", of: "a" })], random });
    return JSON.stringify(yjs.getMap("elements").get("z/place"));
  });

  expect(new Set(orders).size).toBeGreaterThan(36);
  expect(new Set(orders.map((order) => order.at(-3))).size).toBeGreaterThan(10);
});

test("[THING-3] of two moves of one thing one stands, and what another person writes to it stays", () => {
  const sheet = grouped();
  const moves = [move(["d"], { side: "start" }), move(["d"], { side: "end", in: "g" }), set("d", { color: "#112233", left: "4px" }), set("d", { top: "5px" })];
  merging(sheet, ...moves.map((op) => personDoes(sheet, op)));

  expect(["d a g(b c)", "a g(b c d)"]).toContain(shape(sheet));
  expect(Object.keys(readingOf(sheet).hashes)).toHaveLength(5);
  expect(entriesOf(sheet, "elements")).toMatchObject({ "d/color": "#112233", "d/left": "4px", "d/top": "5px" });
});

/** A person who deletes the group `g`, and can take that back. */
const deleter = (sheet: Open<unknown>): { deletion: Uint8Array; undone: () => Uint8Array } => {
  const yjs = opened(sheet);
  const undo = new Y.UndoManager(yjs.getMap("elements"));
  return {
    deletion: updateOf(yjs, () => { SHEETS.edit(yjs, { ops: [drop("g")], random: seeded(1) }); }),
    undone: () => updateOf(yjs, () => { undo.undo(); }),
  };
};

test("[THING-4] a delete takes what is in a thing too, and an undo of it brings all of that back", () => {
  const sheet = grouped();
  const { deletion, undone } = deleter(sheet);
  merging(sheet, deletion);
  const gone = [shape(sheet), entriesOf(sheet, "elements")["b/gone"]];
  merging(sheet, personDoes(sheet, set("a", { color: "#112233" })), undone());

  expect([...gone, shape(sheet)]).toStrictEqual(["a d", true, "a g(b c) d"]);
});

test("[THING-6] what another person puts into a group that is deleted reads right after the group, and is in it again when the group is back", () => {
  const sheet = grouped();
  const { deletion, undone } = deleter(sheet);
  const addition = personDoes(sheet, { op: "insert", root: "elements", things: [{ id: "n", kind: "text" }, { id: "o", kind: "text" }], at: { side: "start", in: "g" } });
  merging(sheet, deletion, addition);
  const lifted = [shape(sheet), entriesOf(sheet, "elements")["n/place"]];
  merging(sheet, undone());

  expect(lifted).toStrictEqual(["a n o d", expect.objectContaining({ parent: "g" })]);
  expect(shape(sheet)).toBe("a g(n o b c) d");
});

test("[THING-6] a thing in things that are gone stands after the outermost of them, and one in what holds nothing or never was stands by its own order", () => {
  const sheet = sheetWith(thing("a"), thing("g", { kind: "group", holds: [thing("h", { kind: "shape", holds: [thing("b")] })] }), thing("d"), thing("e"));
  merging(sheet, personPuts(sheet, { "g/gone": true, "h/gone": true }));
  const lifted = shape(sheet);
  merging(sheet, personPuts(sheet, { "x/kind": "text", "x/place": { parent: "d", order: "V" }, "y/kind": "text", "y/place": { parent: "none", order: "1" } }));

  expect([lifted, shape(sheet)]).toStrictEqual(["a b d e", "y a b d x e"]);
});

test("[THING-6] a thing in things that are gone and stand in each other stands by its own order, and so does one in what is of no known kind", () => {
  const yjs = opened(sheetWith(thing("b")));
  const put = (entries: Record<string, unknown>): void => { Object.entries(entries).forEach(([key, value]) => { yjs.getMap("elements").set(key, value); }); };
  put({ "x/kind": "group", "x/gone": true, "x/place": { parent: "y", order: "1" }, "y/kind": "group", "y/gone": true, "y/place": { parent: "x", order: "1" } });
  put({ "a/kind": "text", "a/place": { parent: "x", order: "zz" }, "n/kind": "hologram", "n/place": { order: "zzz" }, "m/kind": "text", "m/place": { parent: "n", order: "1" } });

  expect(shapeOf(SHEETS.read(yjs).elements)).toBe("b a m");
  put({ "m/kind": 3 });
  expect(Object.keys(SHEETS.read(yjs).hashes)).toStrictEqual(["a", "b", "n"]);
});

test("[THING-6] things can be put beside one that stands after what is gone", () => {
  const sheet = grouped();
  merging(sheet, personPuts(sheet, { "g/gone": true }));
  agentDoes(sheet, move(["a"], { side: "after", of: "b" }));
  agentDoes(sheet, move(["d"], { side: "before", of: "b" }));

  expect(shape(sheet)).toBe("d b a c");
});

test("[THING-5] a change of what was removed before it came is kept, and a notice names what it shows nowhere", () => {
  const sheet = grouped();
  const late = personDoes(sheet, set("a", { color: "#112233" }), set("b", { top: "1px" }), set("d", { top: "1px" }));
  merging(sheet, personDoes(sheet, drop("a", "g")));

  expect(merging(sheet, late)).toStrictEqual([["Somebody had removed these, or moved them out of here, before this change of them came, so it shows nowhere: a, b."]]);
  expect(entriesOf(sheet, "elements")).toMatchObject({ "a/color": "#112233", "a/gone": true });
  expect(shape(sheet)).toBe("d");
});

const rings = (): ReturnType<typeof sheetWith> => sheetWith(...["p", "q", "r"].map((id) => thing(id, { kind: "group" })));

const at = (parent: string): object => ({ parent, order: "zz" });

const into = (id: string, parent: string): ThingOp => move([id], { side: "end", in: parent });

test("[THING-7] two people who put two groups into each other have the one that came last put back, with a notice", () => {
  const sheet = rings();
  const [first, second] = [personDoes(sheet, into("p", "q")), personDoes(sheet, into("q", "p"))];

  expect(merging(sheet, first, second)).toStrictEqual([[], ["Two moves put things into each other, so these went back to where they were: q."]]);
  expect(shape(sheet)).toBe("q(p) r");
});

test("[THING-7] a ring of three moves is opened, and so are those that an update brings whole", () => {
  const [sheet, whole] = [rings(), rings()];
  const moves = [into("p", "q"), into("q", "r"), into("r", "p")].map((op) => personDoes(sheet, op));

  expect(merging(sheet, ...moves).at(-1)).toStrictEqual([expect.stringContaining("were: r.")]);
  expect(shape(sheet)).toBe("r(q(p))");
  expect(merging(whole, personPuts(whole, { "n/kind": "group", "o/kind": "group", "p/place": at("q"), "q/place": at("p"), "n/place": at("o"), "o/place": at("n") }))).toStrictEqual([
    [expect.stringMatching(/were: (?:n, o, p, q|p, q, n, o)\.$/u)],
  ]);
  expect(shape(whole)).toBe("p q r n o");
});

test("[THING-7] what is in a ring and not of it stays in what it is in", () => {
  const sheet = rings();
  merging(sheet, personPuts(sheet, { "a/kind": "text", "a/place": at("p"), "p/place": at("q"), "q/place": at("p") }));

  expect(shape(sheet)).toBe("p(a) q r");
});

test("[THING-7] a ring that is there before the Store mends it reads as if the first of it stood in nothing", () => {
  const yjs = opened(rings());
  yjs.getMap("elements").set("p/place", { parent: "q", order: "V" });
  yjs.getMap("elements").set("q/place", { parent: "p", order: "V" });

  expect(shapeOf(SHEETS.read(yjs).elements)).toContain("p(q)");
});

test("[THING-7] a ring that comes with a thing that was gone is opened, though nothing in it moved", () => {
  const sheet = rings();
  merging(sheet, personPuts(sheet, { "q/gone": true, "q/place": { parent: "p", order: "V" } }), personPuts(sheet, { "p/place": { parent: "q", order: "V" } }));
  const gone = shape(sheet);
  const back = updateOf(opened(sheet), (copy) => { copy.getMap("elements").delete("q/gone"); });

  expect(merging(sheet, back)).toStrictEqual([[expect.stringContaining("were: p.")]]);
  expect([gone, shape(sheet)].map((text) => text.replace(/ ?r ?/u, ""))).toStrictEqual(["p", "p(q)"]);
});

test("[THING-8] a thing that is there keeps its kind, and one that is gone can be of another", () => {
  const sheet = sheetWith(thing("a"), thing("b", { set: { tag: "h1" } }));
  merging(sheet, personDoes(sheet, drop("b")), personPuts(sheet, { "a/kind": "text" }), personPuts(sheet, { "b/kind": "line", "b/gone": true }));
  merging(sheet, updateOf(opened(sheet), (yjs) => { yjs.getMap("elements").delete("b/gone"); }));

  expect(refusalOf(SHEETS.model.merge(sheet, { update: personPuts(sheet, { "a/kind": "line" }), by: { id: "agent" } }))).toStrictEqual({ error: "InvalidParams", code: "id_taken", message: "a is a text, and stays one. Give the line an id of its own." });
  expect(readingOf(sheet).elements.map(({ id, kind }) => [id, kind])).toStrictEqual([["a", "text"], ["b", "line"]]);
});

test("[THING-9] a restore leaves every entry as it was, and what another person writes meanwhile merges with it", () => {
  const sheet = grouped();
  const entries = (): unknown[] => ["elements", "sheet"].map((root) => entriesOf(sheet, root));
  const before = entries();
  agentDoes(sheet, drop("g"), set("a", { color: "#112233" }), insertAt("elements", thing("n")), { op: "set", root: "sheet", set: { background: "#ffffff" } });
  const meanwhile = personDoes(sheet, set("d", { left: "4px" }));
  const change = restoring(sheet, 1);

  expect([entries(), change?.notices]).toStrictEqual([before, []]);
  expect(merging(sheet, meanwhile)).toStrictEqual([[]]);
  expect(readingOf(sheet).elements.at(-1)?.set).toStrictEqual({ left: "4px" });
  expect(restoring(sheet, sheet.parts.length)).toBeNull();
});

test("[THING-13] a hash is of what a thing has and holds, and not of its id, its place or the order it was written in", () => {
  const sheet = grouped();
  const hashes = (): Record<string, string> => readingOf(sheet).hashes;
  const { a, d, g } = hashes();
  agentDoes(sheet, move(["a"], { side: "end" }), set("a", { top: "1px", left: "2px" }), set("d", { left: "2px", top: "1px" }));
  const moved = hashes();
  agentDoes(sheet, set("b", { top: "1px" }));
  const changed = hashes();

  expect(a).toMatch(/^[0-9a-f]{8}$/u);
  expect([d, moved.a, moved.g]).toStrictEqual([a, moved.d, g]);
  expect([moved.a === a, changed.g === g]).toStrictEqual([false, false]);
});

test("[THING-13] the hash of a sheet is of its own properties and of all that is on it, in order", () => {
  const sheet = sheetWith(thing("a"), thing("g", { kind: "group", holds: [thing("b", { set: { top: "1px" } }), thing("c")] }));
  const hashes = [
    move(["c"], { side: "start", in: "g" }),
    { op: "set", root: "sheet", set: { width: "9px" } },
    set("a", { top: "1px" }),
  ].map((op) => {
    const { hash } = readingOf(sheet);
    agentDoes(sheet, op);
    return hash;
  });

  expect(new Set([...hashes, readingOf(sheet).hash]).size).toBe(4);
});
